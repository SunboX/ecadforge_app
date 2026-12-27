import assert from 'node:assert/strict'
import test from 'node:test'
import { FakeViewerPage } from '../helpers/FakeViewerPage.mjs'
import { ViewerSidebarRenderer } from '../../src/ui/ViewerSidebarRenderer.mjs'

test('Drawing sheet choices, labels and hints follow the current locale', () => {
    const markup = ViewerSidebarRenderer.render(
        { activeSidebarTab: 'preferences', drawingSheet: 'unknown' },
        (key) => '‘' + key + '’'
    )
    assert.match(
        markup,
        /<label for="drawing-sheet-mode">‘drawingSheet.label’<\/label>/
    )
    assert.match(
        markup,
        /<select id="drawing-sheet-mode" data-drawing-sheet aria-describedby="drawing-sheet-hint">/
    )
    assert.match(
        markup,
        /<option value="auto" selected>‘drawingSheet.auto’<\/option>/
    )
    assert.match(
        markup,
        /<option value="source">‘drawingSheet.source’<\/option>/
    )
    assert.match(markup, /<option value="empty">‘drawingSheet.empty’<\/option>/)
    assert.match(
        markup,
        /<p id="drawing-sheet-hint">‘drawingSheet.autoHint’<\/p>/
    )
})

test('Drawing sheet preference stays keyboard accessible across changes and sidebar switches', async () => {
    const documents = await FakeViewerPage.open({
        'local/sample.kicad_sch': FakeViewerPage.SHEET
    })
    const viewer = new FakeViewerPage(documents, {
        activeDocumentId: documents[0].id,
        activeView: 'schematic'
    })
    const changes = []
    viewer.view.bindDrawingSheetChange((drawingSheet) => {
        changes.push(drawingSheet)
        viewer.show({ drawingSheet })
    })
    viewer.show({ activeSidebarTab: 'preferences' })
    /** @returns {object | null} Currently mounted drawing sheet control. */
    const getSelect = () =>
        viewer.rail.querySelector('select[data-drawing-sheet]')
    assert.equal(getSelect().querySelector('[selected]').value, 'auto')
    viewer.rail.dispatch('change')
    getSelect().value = 'bad'
    getSelect().dispatch('change')
    assert.deepEqual(changes, [])

    for (const [mode, hint] of [
        ['source', /when enabled in the file/],
        ['empty', /Hide the border and title block/],
        ['auto', /Altium imports open without/]
    ]) {
        const select = getSelect()
        select.focus()
        select.value = mode
        select.dispatch('change')
        assert.equal(viewer.page.activeElement === getSelect(), true)
        assert.match(
            viewer.rail.querySelector('#drawing-sheet-hint').textContent,
            hint
        )
        viewer.show({ activeSidebarTab: 'project' })
        assert.equal(getSelect(), null)
        viewer.show({ activeSidebarTab: 'preferences' })
        assert.equal(getSelect().querySelector('[selected]').value, mode)
    }
    assert.deepEqual(changes, ['source', 'empty', 'auto'])
})
