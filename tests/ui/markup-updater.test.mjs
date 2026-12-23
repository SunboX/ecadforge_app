import assert from 'node:assert/strict'
import test from 'node:test'
import { MarkupUpdater } from '../../src/ui/MarkupUpdater.mjs'
import { FakePage } from '../helpers/FakePage.mjs'

/**
 * Renders a list with one row per name.
 * @param {{ [name: string]: string }} rows Row markup by name.
 * @param {string} [panel] Name of the shown panel.
 * @returns {string}
 */
const list = (rows, panel = 'nets') =>
    `<section class="panel" data-panel="${panel}"><ul>` +
    Object.entries(rows)
        .map(([name, content]) => `<li data-row="${name}">${content}</li>`)
        .join('') +
    '</ul></section>'

/**
 * Finds a row of a list.
 * @param {any} mount Mount node.
 * @param {string} name Row name.
 * @returns {any}
 */
const row = (mount, name) => mount.querySelector(`[data-row="${name}"]`)

test('MarkupUpdater touches only the rows that differ', () => {
    const mount = FakePage.mount()
    mount.innerHTML = list({ A: 'one', B: 'two', C: 'three' })
    const rows = ['A', 'B', 'C'].map((name) => row(mount, name))
    const next = list({ A: 'one', B: '<b class="on">2</b>', C: 'three' })

    mount.ownerDocument.changes = []
    assert.equal(MarkupUpdater.update(mount, next), true)

    assert.equal(mount.innerHTML, FakePage.mount(next).outerHTML)
    assert.deepEqual(
        ['A', 'B', 'C'].map((name) => row(mount, name)),
        rows
    )
    assert.deepEqual(
        mount.ownerDocument.changes.filter(
            ([node]) => node.localName === 'li' && mount.contains(node)
        ),
        []
    )
})

test('MarkupUpdater adds, changes and removes attributes and rows', () => {
    const mount = FakePage.mount()
    const button = '<button class="off" data-old="1">A &amp; B</button>'
    mount.innerHTML = list({ A: button, B: 'two', C: 'three' })
    const node = mount.querySelector('button')
    const next = list({
        A: '<button class="on" aria-pressed="true">A &amp; B</button>',
        B: 'two'
    })

    assert.equal(MarkupUpdater.update(mount, next), true)

    assert.equal(mount.querySelector('button'), node)
    assert.equal(node.hasAttribute('data-old'), false)
    assert.equal(mount.innerHTML, FakePage.mount(next).outerHTML)

    const longer = list({ A: 'x', B: 'two', C: 'three', D: 'four' })
    assert.equal(MarkupUpdater.update(mount, longer), true)
    assert.equal(mount.innerHTML, FakePage.mount(longer).outerHTML)
})

test('MarkupUpdater leaves markup alone that shows something else', () => {
    const mount = FakePage.mount()
    const shown = list({ A: 'one' })
    mount.innerHTML = shown

    for (const other of [
        list({ A: 'one' }, 'layers'),
        '<div class="panel" data-panel="nets"></div>',
        '',
        shown + shown
    ]) {
        assert.equal(MarkupUpdater.update(mount, other), false)
        assert.equal(mount.innerHTML, FakePage.mount(shown).outerHTML)
    }

    mount.innerHTML = ''
    assert.equal(MarkupUpdater.update(mount, shown), false)
})

test('MarkupUpdater does nothing on pages that cannot parse markup', () => {
    const mount = { ownerDocument: { createElement: () => ({}) } }

    assert.equal(MarkupUpdater.update(mount, list({ A: 'one' })), false)
    assert.equal(MarkupUpdater.update({}, list({ A: 'one' })), false)
    assert.equal(MarkupUpdater.update(null, ''), false)
})

test('MarkupUpdater replaces controls that a user has changed', () => {
    const markup = list({
        A: '<input type="checkbox" data-id="switch">',
        B: '<input type="range" value="40" data-id="slider">',
        C: '<select data-id="list"><option selected>1</option><option>2</option></select>',
        D: '<input type="range" value="70" data-id="untouched">'
    })
    const mount = FakePage.mount()
    mount.innerHTML = markup
    const find = (id) => mount.querySelector(`[data-id="${id}"]`)
    const before = new Map(
        ['switch', 'slider', 'list', 'untouched'].map((id) => [id, find(id)])
    )
    before.get('switch').checked = true
    before.get('slider').value = '55'
    before.get('list').options[0].selected = false
    before.get('list').options[1].selected = true

    assert.equal(MarkupUpdater.update(mount, markup), true)

    assert.equal(mount.innerHTML, FakePage.mount(markup).outerHTML)
    for (const id of ['switch', 'slider', 'list']) {
        assert.notEqual(find(id), before.get(id), id)
    }
    assert.equal(find('switch').checked, false)
    assert.equal(find('slider').value, '40')
    assert.equal(find('untouched'), before.get('untouched'))
})

test('MarkupUpdater replaces a control whose markup differs as a whole', () => {
    const mount = FakePage.mount()
    mount.innerHTML = list({ A: '<input type="range" value="40">' })
    const input = mount.querySelector('input')
    const next = list({ A: '<input type="range" value="80">' })

    assert.equal(MarkupUpdater.update(mount, next), true)

    // An entered value would hide the attribute of a control that stays.
    assert.notEqual(mount.querySelector('input'), input)
    assert.equal(mount.querySelector('input').value, '80')
})

test('MarkupUpdater keeps or replaces elements of other code as a whole', () => {
    const mount = FakePage.mount()
    const host = (state) =>
        list({ A: `<div data-host data-state="${state}"></div>`, B: 'x' })
    mount.innerHTML = host('1')
    const node = mount.querySelector('[data-host]')
    node.innerHTML = '<b>filled by other code</b>'

    const options = { wholeElements: '[data-host]' }
    assert.equal(MarkupUpdater.update(mount, host('2'), options), true)

    assert.notEqual(mount.querySelector('[data-host]'), node)
    assert.equal(mount.querySelector('[data-host]').innerHTML, '')
})

test('MarkupUpdater turns one kind of element into another', () => {
    const mount = FakePage.mount()
    mount.innerHTML = list({ A: '<b>1</b>text', B: '<svg><g></g></svg>' })
    const next = list({ A: 'text<i>1</i>', B: '<g></g>' })

    assert.equal(MarkupUpdater.update(mount, next), true)

    assert.equal(mount.innerHTML, FakePage.mount(next).outerHTML)
    assert.equal(
        row(mount, 'B').firstElementChild.namespaceURI,
        'http://www.w3.org/1999/xhtml'
    )
})
