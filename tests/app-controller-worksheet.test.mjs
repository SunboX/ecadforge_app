import assert from 'node:assert/strict'
import test from 'node:test'
import { AppControllerWorksheet } from '../src/AppControllerWorksheet.mjs'
import { AppState } from '../src/core/AppState.mjs'
import { FakeProjectArchives } from './helpers/FakeProjectArchives.mjs'
import { FakeViewerPage } from './helpers/FakeViewerPage.mjs'

const SHEET = FakeViewerPage.SHEET
const TEMPLATE = '(kicad_wks (tbtext "A" (pos 12 14)))'
const ADDRESS = 'https://example.invalid/forms/a%20b.kicad_wks?key=private'
const LIMIT = 16 * 1024 * 1024

/**
 * Parses the files, opens one batch and captures the sidebar callback.
 * @param {Record<string, string>} [files] Project files.
 * @returns {Promise<object>} App state, documents, current selection and user action.
 */
async function open(files = { 'a.kicad_sch': SHEET }) {
    const documents = (await FakeViewerPage.open(files)).map((entry) => ({
        ...entry,
        opening: 1
    }))
    const state = new AppState({
        documents,
        activeDocumentId: documents[0].id,
        parseStatus: 'ready',
        activeView: 'schematic'
    })
    let choose
    new AppControllerWorksheet().bind(
        {
            bindWorksheetChange(callback) {
                choose = callback
            }
        },
        state
    )
    return {
        documents,
        state,
        choose,
        selection: () => state.getSnapshot().externalWorksheet
    }
}

/**
 * Supplies a fresh in-memory response for each request.
 * @param {import('node:test').TestContext} t Test context.
 * @returns {Function} Recorded fetch.
 */
function stubDownload(t) {
    return t.mock.method(
        globalThis,
        'fetch',
        async () => new Response(TEMPLATE)
    )
}

/**
 * Holds a download until after a user action, even if the request was cancelled.
 * @param {import('node:test').TestContext} t Test context.
 * @returns {{finish: Function, request: Function}} Response trigger and recorded fetch.
 */
function delayDownload(t) {
    let finish
    const response = new Promise((resolve) => {
        finish = () => resolve(new Response(TEMPLATE))
    })
    const request = t.mock.method(globalThis, 'fetch', () => response)
    return { finish, request }
}

test('A local template overrides a blank project sheet, respects Hide and resets to the project', async (t) => {
    const request = stubDownload(t)
    const { state, choose, selection, documents } = await open({
        'a.kicad_pro': JSON.stringify({
            schematic: { page_layout_descr_file: 'blank.kicad_wks' }
        }),
        'blank.kicad_wks': '(kicad_wks (version 20231118))',
        'a.kicad_sch': SHEET
    })
    const viewer = new FakeViewerPage(documents)
    state.subscribe((snapshot) => viewer.view.render(snapshot))
    const layout = () =>
        viewer.drawing.querySelector(
            '.schematic-worksheet, .sheet-frame, .sheet-title-block'
        )
    assert.equal(layout(), null)
    await choose({ file: new File([TEMPLATE], 'a.kicad_wks') })
    const original = selection().worksheet
    assert.equal(original.texts[0].text, 'A')
    assert.ok(viewer.drawing.querySelector('.schematic-worksheet'))
    state.setValue('drawingSheet', 'empty')
    assert.equal(layout(), null)
    state.setValue('drawingSheet', 'source')
    assert.ok(viewer.drawing.querySelector('.schematic-worksheet'))
    for (const file of [
        new File([TEMPLATE], 'a.txt'),
        new File([new Uint8Array([0xff])], 'b.kicad_wks'),
        new File(['(kicad_sch)'], 'c.kicad_wks')
    ]) {
        await choose({ file })
        assert.equal(selection().error, 'invalid')
        assert.equal(selection().fileName, 'a.kicad_wks')
        assert.equal(selection().worksheet, original)
        assert.ok(viewer.drawing.querySelector('.schematic-worksheet'))
    }
    await choose({ reset: true })
    assert.ok(!selection())
    assert.equal(layout(), null)
    assert.equal(request.mock.callCount(), 0)
})

test('Only explicit HTTPS downloads run and a failed replacement retains the last valid template', async (t) => {
    const request = stubDownload(t)
    const { choose, selection } = await open({
        'a.kicad_pro': JSON.stringify({
            schematic: { page_layout_descr_file: ADDRESS }
        }),
        'a.kicad_sch': SHEET
    })
    assert.equal(request.mock.callCount(), 0)
    await choose({ url: ADDRESS })
    assert.equal(request.mock.callCount(), 1)
    const [url, options] = request.mock.calls[0].arguments
    assert.equal(url, ADDRESS)
    assert.equal(options.credentials, 'omit')
    assert.equal(options.referrerPolicy, 'no-referrer')
    assert.equal(options.redirect, 'error')
    assert.equal(selection().fileName, 'a b.kicad_wks')
    assert.doesNotMatch(
        JSON.stringify(selection()),
        /example\.invalid|key=private/u
    )
    const original = selection().worksheet
    assert.equal(original.summary.textCount, 1)
    request.mock.mockImplementation(
        async () => new Response('', { status: 404 })
    )
    await choose({ url: ADDRESS })
    assert.equal(selection().error, 'load')
    assert.equal(selection().loading, false)
    assert.equal(selection().worksheet, original)
})

test('Malformed addresses, other protocols and embedded credentials never trigger a request', async (t) => {
    const request = stubDownload(t)
    const { choose, selection } = await open()
    for (const url of [
        'a.kicad_wks',
        'http://example.invalid/a.kicad_wks',
        'file:///a.kicad_wks',
        'https://user@example.invalid/a.kicad_wks',
        'https://:pass@example.invalid/a.kicad_wks'
    ]) {
        await choose({ url })
        assert.equal(selection().error, 'url')
    }
    assert.equal(request.mock.callCount(), 0)
})

test('Other formats and views ignore even an explicit worksheet action', async (t) => {
    const request = stubDownload(t)
    const imported = await open({ 'a.SchDoc': FakeProjectArchives.SHEET })
    await imported.choose({ url: ADDRESS })
    assert.ok(!imported.selection())
    const native = await open()
    native.state.setValue('activeView', 'pcb')
    await native.choose({ url: ADDRESS })
    assert.ok(!native.selection())
    assert.equal(request.mock.callCount(), 0)
})

test('Oversized files are rejected before reading and oversized downloads are cancelled', async (t) => {
    const request = stubDownload(t)
    const { choose, selection } = await open()
    const file = new File([], 'a.kicad_wks')
    Object.defineProperty(file, 'size', { value: LIMIT + 1 })
    const read = t.mock.method(file, 'arrayBuffer')
    await choose({ file })
    assert.equal(selection().error, 'size')
    assert.equal(read.mock.callCount(), 0)

    const chunk = new Uint8Array(LIMIT / 16)
    for (const declared of [true, false]) {
        const cancel = t.mock.fn()
        // Keep one last chunk queued at the size limit so cancellation is observable.
        const stream = new ReadableStream({
            start(controller) {
                if (declared) {
                    controller.enqueue(new TextEncoder().encode(TEMPLATE))
                } else {
                    for (let i = 0; i < 18; i += 1) controller.enqueue(chunk)
                }
                controller.close()
            },
            cancel
        })
        const headers = declared ? { 'content-length': String(LIMIT + 1) } : {}
        request.mock.mockImplementation(
            async () => new Response(stream, { headers })
        )
        await choose({ url: ADDRESS })
        assert.equal(selection().error, 'size')
        assert.equal(cancel.mock.callCount(), 1)
    }
})

test('A download follows the initiating project across tabs but not other projects or openings', async (t) => {
    const { finish } = delayDownload(t)
    const { state, documents, choose, selection } = await open({
        'a/a.kicad_pro': '{}',
        'a/a.kicad_sch': SHEET,
        'a/b.kicad_sch': SHEET,
        'c/c.kicad_pro': '{}',
        'c/c.kicad_sch': SHEET
    })
    const [first, sibling, other] = documents
    const reopened = { ...first, id: 'reopened', opening: 2 }
    state.setValue('documents', [...documents, reopened])
    const pending = choose({ url: ADDRESS })
    const loading = selection().loading
    state.setValue('activeDocumentId', other.id)
    await choose({ file: new File([TEMPLATE], 'c.kicad_wks') })
    finish()
    await pending
    assert.equal(loading, true)
    assert.equal(selection().fileName, 'c.kicad_wks')
    state.setValue('activeDocumentId', reopened.id)
    assert.ok(!selection())
    state.setValue('activeDocumentId', sibling.id)
    assert.equal(selection().fileName, 'a b.kicad_wks')
    await choose({ reset: true })
    state.setValue('activeDocumentId', first.id)
    assert.ok(!selection())
    state.setValue('activeDocumentId', other.id)
    assert.equal(selection().fileName, 'c.kicad_wks')
})

test('Standalone sheets are isolated and a late download cannot restore a closed tab', async (t) => {
    const { finish } = delayDownload(t)
    const { state, documents, choose, selection } = await open({
        'a.kicad_sch': SHEET,
        'b.kicad_sch': SHEET
    })
    const pending = choose({ url: ADDRESS })
    state.setValue('activeDocumentId', documents[1].id)
    const otherSelection = selection()
    state.setValue('documents', [documents[1]])
    finish()
    await pending
    assert.ok(!otherSelection)
    state.patch({ documents, activeDocumentId: documents[0].id })
    assert.ok(!selection())
})

for (const reset of [true, false]) {
    test(
        'A later ' +
            (reset ? 'reset' : 'file selection') +
            ' wins over a slow HTTPS response',
        async (t) => {
            const { request, finish } = delayDownload(t)
            const { choose, selection } = await open()
            const pending = choose({ url: ADDRESS })
            await choose(
                reset
                    ? { reset }
                    : { file: new File([TEMPLATE], 'b.kicad_wks') }
            )
            finish()
            await pending
            assert.equal(
                request.mock.calls[0].arguments[1].signal.aborted,
                true
            )
            if (reset) assert.ok(!selection())
            else assert.equal(selection().fileName, 'b.kicad_wks')
        }
    )
}
