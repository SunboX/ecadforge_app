import assert from 'node:assert/strict'
import test from 'node:test'
import { PcbViewController } from '../../src/ui/PcbViewController.mjs'
import { FakeGerberApp } from '../helpers/FakeGerberApp.mjs'
import { FakeGerberPackage } from '../helpers/FakeGerberPackage.mjs'
import { FakePage } from '../helpers/FakePage.mjs'
import { FakeViewerPage } from '../helpers/FakeViewerPage.mjs'

/** Board side of each file. Those that go through the board have none. */
const SIDES = {
    F_Cu: 'top',
    B_Cu: 'bottom',
    F_Mask: 'top',
    B_Mask: 'bottom',
    F_Paste: 'top',
    B_Paste: 'bottom',
    F_SilkS: 'top',
    B_SilkS: 'bottom',
    Edge_Cuts: '',
    PTH: '',
    NPTH: ''
}
const TOP_BOARD = 'F_Cu B_Cu F_SilkS Edge_Cuts PTH NPTH'
const BOTTOM_BOARD = 'F_Cu B_Cu B_SilkS Edge_Cuts PTH NPTH'

/**
 * Describes what the app shows for chosen files.
 * @param {string} files Names of the files.
 * @param {string} side Board side.
 * @returns {object}
 */
const chosen = (files, side) => ({
    mode: 'separated',
    side,
    button: side,
    files,
    marked: files
})

/**
 * Describes what the app shows for the whole board.
 * @param {string} side Board side.
 * @param {string} [files] Names of the visible files.
 * @returns {object}
 */
const board = (side, files = side === 'bottom' ? BOTTOM_BOARD : TOP_BOARD) => ({
    mode: 'composite',
    side,
    button: side,
    files,
    marked: 'Composite'
})

/**
 * Compares two parts of the board to a thousandth of a millimeter.
 * @param {{ [edge: string]: number }} actual Part in view.
 * @param {{ [edge: string]: number }} expected Expected part.
 * @param {string} message Message.
 * @returns {void}
 */
const assertSection = (actual, expected, message) => {
    for (const [edge, value] of Object.entries(expected)) {
        assert.ok(
            Math.abs(actual[edge] - value) < 0.001,
            `${message}, ${edge}: ${actual[edge]} instead of ${value}`
        )
    }
}

test('Choosing a Gerber file shows its layer and its side', async () => {
    const app = await FakeGerberApp.open()
    assert.deepEqual(app.shown, board('top'))

    for (const start of ['top', 'bottom']) {
        for (const [name, side] of Object.entries(SIDES)) {
            app.chooseBoard()
            app.turn(start)
            assert.deepEqual(app.shown, board(start))

            app.choose(name)
            assert.deepEqual(app.shown, chosen(name, side || start))
        }
    }
})

test('Gerber files tell their layer when their names do not', async () => {
    const app = await FakeGerberApp.open({
        board: FakeGerberPackage.numbered()
    })
    assert.deepEqual(app.shown, board('top', '1 2 7 9 PTH NPTH'))
    app.turn('bottom')
    assert.deepEqual(app.shown, board('bottom', '1 2 8 9 PTH NPTH'))

    for (const [index, side] of Object.values(SIDES).slice(0, 9).entries()) {
        const name = String(index + 1)
        app.choose(name)
        // The outline comes last and is seen from the side in view.
        assert.deepEqual(app.shown, chosen(name, side || 'bottom'))
    }
})

test('Choosing another Gerber file switches over to it', async () => {
    const app = await FakeGerberApp.open()

    for (const [name, side] of [
        ['F_Cu', 'top'],
        ['B_Mask', 'bottom'],
        // An outline and drills are seen from the side in view.
        ['Edge_Cuts', 'bottom'],
        ['F_SilkS', 'top'],
        ['PTH', 'top']
    ]) {
        app.choose(name)
        assert.deepEqual(app.shown, chosen(name, side))
    }

    app.choose('B_Paste')
    app.choose('B_Paste')
    assert.deepEqual(app.shown, board('bottom'))
})

test('Ctrl and Cmd add Gerber files and take them away again', async () => {
    const app = await FakeGerberApp.open()
    app.choose('F_Cu')

    for (const [name, event, files, side] of [
        ['F_Mask', { ctrlKey: true }, 'F_Cu F_Mask', 'top'],
        // Files of both sides leave the board as it lies.
        ['B_Cu', { metaKey: true }, 'F_Cu B_Cu F_Mask', 'top'],
        ['F_Cu', { ctrlKey: true }, 'B_Cu F_Mask', 'top'],
        ['F_Mask', { metaKey: true }, 'B_Cu', 'bottom']
    ]) {
        app.choose(name, event)
        assert.deepEqual(app.shown, chosen(files, side))
    }

    app.choose('B_Cu', { ctrlKey: true })
    assert.deepEqual(app.shown, board('bottom'))

    app.choose('F_Cu')
    app.choose('F_Paste', { ctrlKey: true })
    app.choose('F_Cu')
    assert.deepEqual(app.shown, chosen('F_Cu', 'top'))
})

test('All Gerber files show the same part of the board', async () => {
    const app = await FakeGerberApp.open()
    const whole = app.section
    // The outline is 0.1 mm wide, and 4 mm stay free around it.
    assertSection(
        whole,
        { minX: -4.05, minY: -4.05, maxX: 44.05, maxY: 34.05 },
        'whole board'
    )

    for (const name of Object.keys(SIDES)) {
        app.choose(name)
        assertSection(app.section, whole, name)
        app.turn('bottom')
        assertSection(app.section, whole, name + ' from the bottom')
    }

    app.chooseBoard()
    app.zoomIn()
    const zoomed = app.section
    assert.ok(zoomed.maxX - zoomed.minX < (whole.maxX - whole.minX) / 2)
    for (const name of Object.keys(SIDES)) {
        app.choose(name)
        assertSection(app.section, zoomed, name + ' zoomed in')
    }
    app.chooseBoard()
    assertSection(app.section, zoomed, 'whole board zoomed in')
})

test('A Gerber file outside of the board shows up in full', async () => {
    const path = 'made/board-notes.gbr'
    const app = await FakeGerberApp.open({
        board: {
            ...FakeGerberPackage.FILES,
            [path]: FakeGerberPackage.FILES['made/board-F_Paste.gtp'].replace(
                'X300000Y90000',
                'X900000Y90000'
            )
        }
    })

    app.choose('notes')

    assert.equal(app.shown.files, 'notes')
    // One pad lies at 90, 9. It is 1.8 mm wide, and 4 mm stay free around it.
    assertSection(
        app.section,
        { minX: -4.05, minY: -4.05, maxX: 94.9, maxY: 34.05 },
        'notes'
    )
})

test('A chosen Gerber file can be turned over', async () => {
    const app = await FakeGerberApp.open()
    app.choose('F_Cu')

    app.turn('bottom')
    assert.deepEqual(app.shown, chosen('F_Cu', 'bottom'))
    // The view is built anew for another language.
    app.set({ locale: 'de' })
    assert.deepEqual(app.shown, chosen('F_Cu', 'bottom'))

    app.choose('F_Mask')
    assert.deepEqual(app.shown, chosen('F_Mask', 'top'))
})

test('Each Gerber package keeps its own chosen file', async () => {
    const app = await FakeGerberApp.open({
        board: FakeGerberPackage.FILES,
        other: FakeGerberPackage.FILES
    })
    app.choose('B_Mask')

    app.set({ activeDocumentId: 'other' })
    // The next board opens on the side that was in view.
    assert.deepEqual(app.shown, board('bottom'))
    app.choose('F_Paste')

    app.set({ activeDocumentId: 'board' })
    assert.deepEqual(app.shown, chosen('B_Mask', 'bottom'))
    app.set({ activeView: 'bom' })
    app.set({ activeView: 'pcb' })
    assert.deepEqual(app.shown, chosen('B_Mask', 'bottom'))
    app.set({ activeDocumentId: 'other' })
    assert.deepEqual(app.shown, chosen('F_Paste', 'top'))
})

test('A click on a chosen Gerber file hits nothing of the others', async () => {
    const [{ documentModel }] = await FakeViewerPage.open(
        FakeGerberPackage.FILES
    )

    for (const [name, side, x, y, role] of [
        ['F_Cu', 'top', 30, 9, 'top-copper'],
        ['B_Cu', 'bottom', 33, 14, 'bottom-copper'],
        ['NPTH', 'top', 36, 4, 'nonplated-drill'],
        // Masks and paste cannot be selected. The copper below is not drawn.
        ['F_Paste', 'top', 30, 9],
        ['B_Mask', 'bottom', 33, 14]
    ]) {
        const hits = []
        const content = FakePage.mount()
        const controller = new PcbViewController(content, documentModel, {
            gerberRenderMode: 'separated',
            gerberLayerId: FakeGerberPackage.layerId(documentModel, name),
            onInteractionCandidatesChange: ({ candidates }) =>
                hits.push([...new Set(candidates.map((hit) => hit.role))])
        })
        const svg = content.querySelector('.pcb-svg')
        svg.box = { left: 0, top: 0, width: 481, height: 381 }
        assert.equal(svg.getAttribute('data-render-side'), side, name)

        // Ten pixels are a millimeter. From below, x counts from the right.
        svg.dispatch('click', {
            button: 0,
            clientX: 10 * (side === 'top' ? x + 4.05 : 44.05 - x),
            clientY: 10 * (34.05 - y)
        })

        assert.deepEqual(hits, [role ? [role] : []], name)
        controller.dispose()
    }
})
