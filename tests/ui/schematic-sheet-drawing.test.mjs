import assert from 'node:assert/strict'
import test from 'node:test'
import { SchematicRectIndex } from '../../src/ui/SchematicRectIndex.mjs'
import { SchematicSheetDrawing } from '../../src/ui/SchematicSheetDrawing.mjs'
import { SchematicViewMount } from '../../src/ui/SchematicViewMount.mjs'
import { FakePage } from '../helpers/FakePage.mjs'

const FIRST = { minX: 10, minY: 20, maxX: 40, maxY: 30 }
const SECOND = { minX: 50, minY: 20, maxX: 80, maxY: 30 }
const NOWHERE = { minX: 1, minY: 1, maxX: 2, maxY: 2 }
const SHEET =
    '<svg class="schematic-svg" viewBox="0 0 90 90">' +
    '<rect x="0" y="0" width="90" height="90"/>' +
    '<g class="schematic-scene" transform="scale(2)">' +
    '<rect x="50.00" y="20" width="30" height="10"/><path d="M0 0"/>' +
    '<rect x="10" y="20" width="30.004" height="10"></rect></g></svg>'

/**
 * Creates what can be selected of one kind.
 * @param {string} kind Kind as in the class names.
 * @param {{ [key: string]: object[] }} places Anchors of the marks by key.
 * @returns {object}
 */
const createOverlay = (kind, places) => ({
    style: `<style class="${kind}-style">.${kind} { opacity: 0 }</style>`,
    targets: `<g class="schematic-${kind}-hit-targets"><rect x="7" y="7"/></g>`,
    marks: (key) =>
        (places[key] || []).map((anchors, index) => ({
            markup:
                `<g class="schematic-${kind}-highlight" data-key="${key}">` +
                `<rect x="${index}" y="0" width="30" height="10"/></g>`,
            ...(anchors ? { anchors } : {})
        }))
})

const createDrawing = (markup = SHEET) =>
    new SchematicSheetDrawing(markup, {
        symbols: createOverlay('symbol', {
            R1: [[FIRST]],
            R2: [[NOWHERE, SECOND], [FIRST], [FIRST]],
            R3: [[NOWHERE]]
        }),
        nets: createOverlay('net', { VCC: [null, null], N$1: [null] })
    })

/**
 * Lists the marks and the elements in front of them.
 * @param {string} markup Markup of the sheet.
 * @returns {string[]}
 */
const marksIn = (markup) => {
    const svg = FakePage.mount(markup)
    return svg
        .querySelectorAll('[data-key]')
        .map(
            (node) =>
                node.getAttribute('data-key') +
                ' behind ' +
                (node.previousElementSibling.getAttribute('x') ||
                    node.previousElementSibling.getAttribute('class') ||
                    node.previousElementSibling.localName)
        )
}

test('SchematicRectIndex finds rectangles by their rounded numbers', () => {
    const index = new SchematicRectIndex(SHEET)

    assert.deepEqual(index.find(SECOND), {
        index: 1,
        end: SHEET.indexOf('<path'),
        x: 50,
        y: 20
    })
    // The closing tag of a rectangle belongs to it.
    assert.equal(index.find(FIRST).end, SHEET.indexOf('</g></svg>'))
    assert.equal(index.find({ ...FIRST, maxX: 40.01 }), null)
    assert.equal(index.find(NOWHERE), null)
    assert.equal(index.find({ minX: 10 }), null)
    assert.equal(index.find(null), null)
})

test('SchematicRectIndex takes the first rectangle behind a place', () => {
    const rect = '<rect x="10" y="20" width="30" height="10"/>'
    const markup = rect + '<i></i>' + rect + rect

    assert.equal(new SchematicRectIndex(markup).find(FIRST).index, 0)
    const { index, end } = new SchematicRectIndex(markup, rect.length).find(
        FIRST
    )
    // The number counts from the place as well.
    assert.equal(index, 0)
    assert.equal(end, 2 * rect.length + '<i></i>'.length)
})

test('SchematicSheetDrawing puts marks right above their rectangle', () => {
    const drawing = createDrawing()

    assert.deepEqual(marksIn(drawing.select('R1').toString()), ['R1 behind 10'])
    // Later marks of one rectangle lie below the earlier ones.
    assert.match(
        drawing.select('R2').toString(),
        /x="50\.00"[^>]*><g class="schematic-symbol-highlight" data-key="R2"><rect x="0".*x="10"[^>]*><\/rect><g [^>]*><rect x="2".*<rect x="1"/s
    )
    // Marks without a rectangle lie on top, below the click targets.
    assert.deepEqual(marksIn(drawing.select('R3', 'VCC').toString()), [
        'R3 behind 10',
        'VCC behind schematic-symbol-hit-targets',
        'VCC behind schematic-net-highlight'
    ])
})

test('SchematicSheetDrawing adds styles and targets in every state', () => {
    const plain = createDrawing().select().toString()

    assert.match(
        plain,
        /^<svg [^>]*><style class="net-style">.*<style class="symbol-style">.*<rect x="0"/s
    )
    assert.match(
        plain,
        /<\/rect><g class="schematic-symbol-hit-targets">.*<g class="schematic-net-hit-targets">.*<\/g><\/g><\/svg>$/s
    )
    assert.doesNotMatch(plain, /data-key/)
    assert.equal(createDrawing().select('missing', ' ').toString(), plain)
    assert.equal(
        new SchematicSheetDrawing(SHEET).select('R1').toString(),
        SHEET
    )
})

test('SchematicSheetDrawing names its parts', () => {
    const drawing = createDrawing()

    assert.equal(drawing.markup, SHEET)
    assert.match(
        drawing.styles,
        /^<style class="net-style">.*<\/style><style class="symbol-style">.*<\/style>$/s
    )
    assert.match(
        drawing.targets,
        /^<g class="schematic-symbol-hit-targets">.*<g class="schematic-net-hit-targets">.*<\/g>$/s
    )
    const bare = new SchematicSheetDrawing(SHEET)
    assert.equal(bare.styles + bare.targets, '')
})

test('SchematicSheetDrawing tells sheets with nothing on them', () => {
    const isEmpty = (markup) => new SchematicSheetDrawing(markup).isEmpty
    const frame = '<svg class="schematic-svg"><rect x="0" y="0"/>'

    assert.equal(isEmpty(SHEET), false)
    assert.equal(isEmpty(frame + '<g class="schematic-scene"></g></svg>'), true)
    assert.equal(isEmpty('<p>Nothing to show</p>'), true)
})

test('SchematicSheetDrawing copes with sheets of other shapes', () => {
    const message = '<p>Nothing to show</p>'
    assert.equal(createDrawing(message).select('R1', 'VCC').toString(), message)

    const plain = '<svg><rect x="10" y="20" width="30" height="10"/></svg>'
    assert.match(
        createDrawing(plain).select('R1').toString(),
        /<rect x="10"[^>]*><g class="schematic-symbol-highlight".*<\/g><g class="schematic-symbol-hit-targets">.*<\/g><\/svg>$/s
    )
    assert.equal(createDrawing(plain).sceneTag, '')
})

test('SchematicViewMarkup names what is needed to find a symbol', () => {
    const { symbolMarkup } = createDrawing().select('R2')

    assert.match(
        symbolMarkup,
        /^<g class="schematic-scene" transform="scale\(2\)"><g /
    )
    assert.deepEqual(
        [...symbolMarkup.matchAll(/<rect x="(\d)"/g)].map(([, x]) => x),
        ['0', '2', '1']
    )
    assert.equal(
        createDrawing().select('', 'VCC').symbolMarkup,
        '<g class="schematic-scene" transform="scale(2)">'
    )
})

test('SchematicViewMount shows every selection on the mounted sheet', () => {
    const drawing = createDrawing()
    const content = FakePage.mount()
    const mount = new SchematicViewMount(content)
    mount.replace(drawing.select())
    const svg = content.querySelector('.schematic-svg')
    const path = svg.querySelector('path')
    const selections = [
        ['R1', ''],
        ['R1', 'VCC'],
        ['R2', 'VCC'],
        ['R2', 'N$1'],
        ['', 'N$1'],
        ['R3', ''],
        ['', '']
    ]

    for (const selection of [...selections, ...selections.toReversed()]) {
        const view = drawing.select(...selection)
        assert.equal(mount.update(view), true)
        assert.equal(content.querySelector('.schematic-svg'), svg)
        assert.equal(svg.querySelector('path'), path)
        assert.equal(
            content.innerHTML,
            FakePage.mount(view.toString()).outerHTML
        )
    }
})

test('SchematicViewMount completes a bare drawing in the page', () => {
    for (const selection of [[], ['R1', 'VCC'], ['R2', 'N$1']]) {
        const content = FakePage.mount()
        const mount = new SchematicViewMount(content)
        mount.replace(new SchematicSheetDrawing(SHEET).select())
        assert.equal(content.innerHTML, FakePage.mount(SHEET).outerHTML)
        const svg = content.querySelector('.schematic-svg')
        const path = svg.querySelector('path')
        svg.setAttribute('viewBox', '3 3 2 2')

        const drawing = createDrawing()
        const view = drawing.select(...selection)
        mount.replace(view)

        assert.equal(content.querySelector('.schematic-svg'), svg)
        assert.equal(svg.querySelector('path'), path)
        assert.equal(
            content.innerHTML,
            FakePage.mount(view.toString()).outerHTML
        )
        // From now on it is like any other sheet.
        const next = drawing.select('R3')
        assert.equal(mount.update(next), true)
        assert.equal(
            content.innerHTML,
            FakePage.mount(next.toString()).outerHTML
        )
    }
})

test('SchematicViewMount builds sheets anew that are not in the page', () => {
    const other = SHEET.replace('M0 0', 'M1 1')
    const cases = [
        [other, () => {}],
        [SHEET, (content) => (content.innerHTML = SHEET)],
        [SHEET, (content) => (content.innerHTML = '')]
    ]
    for (const [markup, change] of cases) {
        const content = FakePage.mount()
        const mount = new SchematicViewMount(content)
        mount.replace(new SchematicSheetDrawing(markup).select())
        const svg = content.querySelector('.schematic-svg')
        change(content)

        const view = createDrawing().select('R1')
        mount.replace(view)

        assert.notEqual(content.querySelector('.schematic-svg'), svg)
        assert.equal(
            content.innerHTML,
            FakePage.mount(view.toString()).outerHTML
        )
    }
})

test('SchematicViewMount leaves equal marks untouched', () => {
    const drawing = createDrawing()
    const content = FakePage.mount()
    const mount = new SchematicViewMount(content)
    mount.replace(drawing.select('R1', 'VCC'))
    const mark = content.querySelector('[data-key="R1"]')

    assert.equal(mount.update(drawing.select('R1', 'N$1')), true)
    assert.equal(content.querySelector('[data-key="R1"]'), mark)
})

test('SchematicViewMount builds sheets anew that changed in the page', () => {
    const drawing = createDrawing()
    const content = FakePage.mount()
    const mount = new SchematicViewMount(content)
    const change = (work) => {
        mount.replace(drawing.select())
        work()
        return mount.update(drawing.select('R1'))
    }

    assert.equal(
        change(() => {}),
        true
    )
    assert.equal(
        change(() =>
            content.querySelector('rect[x="10"]').setAttribute('x', '11')
        ),
        false
    )
    // After a failed update, the page no longer shows a known state.
    assert.equal(mount.update(drawing.select()), false)
    assert.equal(
        change(() => (content.innerHTML = SHEET)),
        false
    )
    assert.equal(
        change(() => (content.innerHTML = '')),
        false
    )
    mount.replace(drawing.select())
    assert.equal(mount.update(createDrawing().select()), false)
})
