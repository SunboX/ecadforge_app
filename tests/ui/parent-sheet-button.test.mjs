import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { ParentSheetButton } from '../../src/ui/ParentSheetButton.mjs'
import { FakePage } from '../helpers/FakePage.mjs'

const html = await readFile(
    new URL('../../src/index.html', import.meta.url),
    'utf8'
)
const tabs = html.match(/<nav\s+class="panel view-tabs"[\s\S]*?<\/nav>/u)[0]

test('the parent control is a separate button that opens one level up only inside a subsheet', () => {
    const page = FakePage.mount(tabs).ownerDocument
    const button = page.querySelector('#parentSheetButton')
    let clicks = 0
    const back = new ParentSheetButton(page, null, () => clicks++)
    assert.equal(button.getAttribute('type'), 'button')
    assert.equal(button.hasAttribute('data-view'), false)
    assert.equal(button.hasAttribute('hidden'), true)
    assert.ok(button.querySelector('[data-i18n="view.back"]'))
    back.render({ documentModel: { source: { fileName: 'a/b.kicad_sch' } } })
    assert.equal(button.hasAttribute('hidden'), false)
    assert.equal(button.getAttribute('title'), 'Back to a/b.kicad_sch')
    assert.equal(button.getAttribute('aria-label'), 'Back to a/b.kicad_sch')
    button.click()
    assert.equal(clicks, 1)
    back.render(null)
    assert.equal(button.hasAttribute('hidden'), true)
    assert.equal(button.hasAttribute('title'), false)
    assert.equal(button.hasAttribute('aria-label'), false)
    button.click()
    assert.equal(clicks, 1)
})

test('the accessible destination follows parent and locale changes without parsing markup', () => {
    const page = FakePage.mount(tabs).ownerDocument
    const button = page.querySelector('#parentSheetButton')
    let message = 'Back to {file}'
    const back = new ParentSheetButton(
        page,
        () => message,
        () => {}
    )
    back.render({ documentModel: { fileName: 'a.kicad_sch' } })
    message = 'Zurück zu {file}'
    back.render({ documentModel: { fileName: 'b&<c>.kicad_sch' } })
    assert.equal(button.getAttribute('aria-label'), 'Zurück zu b&<c>.kicad_sch')
    assert.equal(button.getAttribute('title'), 'Zurück zu b&<c>.kicad_sch')
    assert.equal(button.querySelector('c'), null)
})
