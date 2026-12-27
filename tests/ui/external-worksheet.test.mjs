import assert from 'node:assert/strict'
import test from 'node:test'
import { FakePage } from '../helpers/FakePage.mjs'
import { ViewerSidebarEventBinder } from '../../src/ui/ViewerSidebarEventBinder.mjs'
import { ViewerSidebarRenderer } from '../../src/ui/ViewerSidebarRenderer.mjs'

/**
 * Renders the settings for one made-up sheet.
 * @param {object} [patch] Additional viewer state.
 * @returns {import('../helpers/FakeElement.mjs').FakeElement} Sidebar.
 */
function preferences(patch = {}) {
    return FakePage.mount(
        ViewerSidebarRenderer.render({
            activeSidebarTab: 'preferences',
            activeView: 'schematic',
            documentModel: {
                sourceFormat: 'kicad',
                kind: 'schematic',
                fileName: 'local.kicad_sch'
            },
            ...patch
        })
    )
}

test('Only KiCad schematics offer external drawing sheets', () => {
    const rail = preferences()
    assert.ok(
        rail.querySelector('input[data-worksheet-file][accept=".kicad_wks"]')
    )
    assert.ok(rail.querySelector('label[for="worksheet-url"]'))
    assert.equal(rail.querySelector('[data-worksheet-reset]'), null)
    for (const patch of [
        { activeView: 'bom' },
        { documentModel: { sourceFormat: 'altium', kind: 'schematic' } },
        { documentModel: { sourceFormat: 'kicad', kind: 'pcb' } },
        {
            documentModel: {
                sourceFormat: 'kicad',
                kind: 'symbol-library',
                schematic: {}
            }
        }
    ]) {
        const panel = preferences(patch)
        assert.ok(panel.querySelector('select[data-drawing-sheet]'))
        assert.equal(panel.querySelector('[data-worksheet-open]'), null)
        assert.equal(panel.querySelector('[data-worksheet-url]'), null)
    }
})

test('Choosing a local drawing sheet can reopen the same file after editing', () => {
    const rail = preferences()
    const actions = []
    ViewerSidebarEventBinder.bindWorksheetChange(rail, (action) =>
        actions.push(action)
    )
    const input = rail.querySelector('[data-worksheet-file]')
    let opened = false
    input.addEventListener('click', () => {
        opened = true
    })
    rail.querySelector('[data-worksheet-open]').click()
    assert.equal(opened, true)
    input.dispatch('change')
    assert.deepEqual(actions, [])
    const file = { name: 'local.kicad_wks' }
    for (let attempt = 0; attempt < 2; attempt++) {
        input.files = [file]
        input.value = file.name
        input.dispatch('change')
        assert.equal(input.value, '')
    }
    assert.deepEqual(actions, [{ file }, { file }])
})

test('Only the load button submits a manually entered HTTPS address', () => {
    const rail = preferences({
        externalWorksheet: { url: 'https://ignored.invalid/remote.kicad_wks' }
    })
    const actions = []
    ViewerSidebarEventBinder.bindWorksheetChange(rail, (action) =>
        actions.push(action)
    )
    const input = rail.querySelector('[data-worksheet-url]')
    const load = rail.querySelector('[data-worksheet-load]')
    assert.equal(input.value, '')
    assert.equal(input.getAttribute('type'), 'url')
    assert.ok(input.hasAttribute('required'))
    const pattern = new RegExp('^(?:' + input.getAttribute('pattern') + ')$')
    input.reportValidity = () => pattern.test(input.value.trim())
    input.value = 'http://example.invalid/x.kicad_wks'
    load.click()
    input.value = ' https://example.invalid/x.kicad_wks '
    input.dispatch('input')
    input.dispatch('change')
    assert.deepEqual(actions, [])
    load.click()
    assert.deepEqual(actions, [{ url: input.value.trim() }])
})

test('The project override can be removed even when the drawing sheet is hidden', () => {
    const fileName = '<x> & "Title".kicad_wks'
    const rail = preferences({
        drawingSheet: 'empty',
        externalWorksheet: { fileName }
    })
    assert.equal(
        rail.querySelector('[data-worksheet-name]').textContent,
        fileName
    )
    assert.equal(rail.querySelector('x'), null)
    assert.match(
        rail.querySelector('#drawing-sheet-hint').textContent,
        /Hide the border/
    )
    const actions = []
    ViewerSidebarEventBinder.bindWorksheetChange(rail, (action) =>
        actions.push(action)
    )
    rail.querySelector('[data-worksheet-reset]').click()
    assert.deepEqual(actions, [{ reset: true }])
})

test('Loading and error states keep the last selected template visible', () => {
    const fileName = 'first.kicad_wks'
    const busy = preferences({ externalWorksheet: { fileName, loading: true } })
    assert.ok(busy.querySelector('fieldset[disabled]'))
    assert.ok(busy.querySelector('[role="status"]'))
    for (const [error, hint] of [
        ['invalid', /valid KiCad/],
        ['url', /HTTPS/],
        ['load', /local copy/],
        ['size', /too large/]
    ]) {
        const rail = preferences({ externalWorksheet: { fileName, error } })
        assert.match(rail.querySelector('[role="alert"]').textContent, hint)
        assert.equal(
            rail.querySelector('[data-worksheet-name]').textContent,
            fileName
        )
        assert.match(
            rail.querySelector('#drawing-sheet-hint').textContent,
            /selected template/
        )
        assert.equal(rail.querySelector('fieldset[disabled]'), null)
    }
})
