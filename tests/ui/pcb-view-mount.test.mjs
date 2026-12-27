import assert from 'node:assert/strict'
import test from 'node:test'
import { PcbBaseDrawing } from '../../src/ui/PcbBaseDrawing.mjs'
import { PcbViewMarkup } from '../../src/ui/PcbViewMarkup.mjs'
import { PcbViewMount } from '../../src/ui/PcbViewMount.mjs'
import { FakePage } from '../helpers/FakePage.mjs'

const NET_STYLE = 'pcb-net-highlight-style'
const OPACITY_STYLE = 'pcb-object-opacity-style'
const LAYER_STYLE = 'pcb-layer-visibility-style'
const PREVIEW_STYLE = 'pcb-object-opacity-preview-style'
const MARKER =
    '<g class="pcb-component-selection-marker"><rect x="1" y="2"/></g>'

const createDrawing = () =>
    new PcbBaseDrawing(
        '<section class="svg-panel"><svg class="pcb-svg" viewBox="0 0 9 9">' +
            '<style>.a { fill: red }</style><g class="board"></g>' +
            '</svg></section>'
    )

/**
 * Creates a view of a drawing.
 * @param {PcbBaseDrawing} drawing Drawing.
 * @param {object} [parts] Parts that differ from a plain view.
 * @returns {PcbViewMarkup}
 */
const createView = (drawing, parts = {}) =>
    new PcbViewMarkup({
        attributes: { 'data-side': 'top' },
        toolbar: '<div class="pcb-view__toolbar"><button>Flip</button></div>',
        drawing,
        styles: [],
        marks: '',
        tools: '<div class="pcb-measurement-tools"></div>',
        gate: '<div class="gate"></div>',
        ...parts
    })

/**
 * Mounts a view and changes it.
 * @param {(drawing: PcbBaseDrawing) => PcbViewMarkup[]} createViews Returns the views to show one after the other.
 * @returns {{ content: any, mount: PcbViewMount, svg: any, views: PcbViewMarkup[] }}
 */
const showFirst = (createViews) => {
    const content = FakePage.mount()
    const mount = new PcbViewMount(content)
    const views = createViews(createDrawing())
    mount.replace(views[0])
    return { content, mount, svg: content.querySelector('.pcb-svg'), views }
}

/**
 * Returns the markup that a page holds after it was built from a view.
 * @param {PcbViewMarkup} view View.
 * @returns {string}
 */
const freshMarkup = (view) => {
    const content = FakePage.mount()
    content.innerHTML = view.toString()
    return content.innerHTML
}

/**
 * Returns the content of the drawing in a view.
 * @param {string} markup Markup of the view.
 * @returns {string}
 */
const svgMarkup = (markup) => /<svg [^>]*>(.*)<\/svg>/s.exec(markup)[1]

test('PcbViewMarkup joins the parts around the unchanging drawing', () => {
    const view = createView(createDrawing(), {
        attributes: { 'data-net': 'A & "B"' },
        styles: [
            { name: NET_STYLE, rules: '[data-net="A"] > b { opacity: 1 }' },
            { name: LAYER_STYLE, rules: 'c {}', attributes: { 'data-n': '2' } }
        ],
        marks: MARKER
    })

    assert.equal(
        view.toString(),
        '<section class="pcb-view" data-net="A &amp; &quot;B&quot;">' +
            '<div class="pcb-view__toolbar"><button>Flip</button></div>' +
            '<div class="pcb-view__content"><section class="svg-panel">' +
            '<svg class="pcb-svg" viewBox="0 0 9 9">' +
            '<style class="pcb-net-highlight-style">[data-net=&quot;A&quot;] &gt; b { opacity: 1 }</style>' +
            '<style class="pcb-layer-visibility-style" data-n="2">c {}</style>' +
            '<style>.a { fill: red }</style><g class="board"></g>' +
            MARKER +
            '</svg></section><div class="pcb-measurement-tools"></div>' +
            '<div class="gate"></div></div></section>'
    )
})

test('PcbViewMarkup shows messages that hold no drawing', () => {
    const view = createView(new PcbBaseDrawing('<p>Nothing to show</p>'), {
        styles: [{ name: NET_STYLE, rules: 'a {}' }],
        marks: MARKER
    })

    assert.match(
        view.toString(),
        /<div class="pcb-view__content"><p>Nothing to show<\/p><div class="pcb-measurement-tools">/
    )
    assert.doesNotMatch(view.toString(), /style|marker/)
})

test('PcbBaseDrawing remembers what its markup contains', () => {
    const drawing = createDrawing()
    const { start, end } = drawing.content

    assert.equal(
        drawing.markup.slice(start, end),
        '<style>.a { fill: red }</style><g class="board"></g>'
    )
    assert.equal(drawing.includes('class="board"'), true)
    assert.equal(drawing.includes('class="other"'), false)
    assert.equal(drawing.includes('class="other"'), false)
    assert.equal(drawing.parts, drawing.parts)
    assert.equal(drawing.isEmpty, false)
    const message = new PcbBaseDrawing('<p></p>')
    assert.deepEqual(message.content, { start: 7, end: 7 })
    assert.equal(message.isEmpty, true)
})

test('PcbViewMount covers moved parts only in the page', () => {
    const drawing = new PcbBaseDrawing(
        '<section class="svg-panel"><svg class="pcb-svg" viewBox="0 0 9 9">' +
            '<g class="pads"><g transform="translate(1 2)"></g></g>' +
            '</svg></section>'
    )
    const content = FakePage.mount()
    const mount = new PcbViewMount(content)
    assert.equal(mount.svgMarkup, '')

    const view = createView(drawing)
    mount.replace(view)
    assert.equal(content.querySelectorAll('.svg-paint-cover').length, 1)
    assert.equal(svgMarkup(mount.svgMarkup), svgMarkup(freshMarkup(view)))

    const marked = createView(drawing, { marks: MARKER })
    assert.equal(mount.update(marked), true)
    assert.equal(content.querySelectorAll('.svg-paint-cover').length, 1)
    assert.equal(svgMarkup(mount.svgMarkup), svgMarkup(freshMarkup(marked)))
})

test('PcbViewMount hands out the drawing as the page shows it', () => {
    const { mount, svg } = showFirst((drawing) => [createView(drawing)])

    // What is lit belongs to the picture, how it is moved does not.
    svg.querySelector('.board').classList.add('is-lit')
    svg.classList.add('is-panning')
    svg.setAttribute('viewBox', '3 3 2 2')
    svg.style.transform = 'scale(2)'

    assert.equal(
        mount.svgMarkup,
        '<svg class="pcb-svg" viewBox="0 0 9 9">' +
            '<style>.a { fill: red }</style><g class="board is-lit"></g></svg>'
    )
})

test('PcbViewMount hands out messages that hold no drawing', () => {
    const { mount, views } = showFirst(() => [
        createView(new PcbBaseDrawing('<p>Nothing to show</p>'))
    ])

    assert.equal(mount.svgMarkup, views[0].toString())
})

test('PcbViewMount keeps the drawing for every other state', () => {
    const style = (name, rules) => ({ name, rules })
    const { content, mount, svg, views } = showFirst((drawing) => [
        createView(drawing),
        createView(drawing, {
            styles: [style(NET_STYLE, 'a {}'), style(LAYER_STYLE, 'b {}')],
            marks: MARKER
        }),
        createView(drawing, {
            attributes: { 'data-side': 'top', 'data-pcb-net': 'A & B' },
            styles: [
                style(NET_STYLE, 'a > c {}'),
                style(OPACITY_STYLE, 'd {}'),
                style(LAYER_STYLE, 'b {}')
            ],
            marks: MARKER + '<g class="pcb-measurement-overlay"></g>'
        }),
        createView(drawing, {
            styles: [style(LAYER_STYLE, 'e {}')],
            toolbar: '<div class="pcb-view__toolbar"><i></i></div>',
            tools: '<div class="pcb-measurement-tools is-open"></div>'
        }),
        createView(drawing)
    ])
    const board = svg.querySelector('.board')

    for (const view of [...views.slice(1), ...views.toReversed()]) {
        assert.equal(mount.update(view), true)
        assert.equal(content.querySelector('.pcb-svg'), svg)
        assert.equal(svg.querySelector('.board'), board)
        assert.equal(svg.innerHTML, svgMarkup(freshMarkup(view)))
        assert.equal(
            content.querySelector('.pcb-view__toolbar').outerHTML +
                content.querySelector('.pcb-measurement-tools').outerHTML,
            view.toolbar + view.tools
        )
    }
})

test('PcbViewMount leaves equal styles and marks untouched', () => {
    const parts = {
        styles: [
            { name: NET_STYLE, rules: 'a {}' },
            { name: LAYER_STYLE, rules: 'b {}', attributes: { 'data-n': '1' } }
        ],
        marks: MARKER
    }
    const { content, mount, svg, views } = showFirst((drawing) => [
        createView(drawing, parts),
        createView(drawing, { ...parts, styles: [...parts.styles] })
    ])
    const nodes = [...svg.children]
    const texts = nodes.map((node) => node.firstChild)
    content.ownerDocument.changes = []

    assert.equal(mount.update(views[1]), true)

    assert.deepEqual(content.ownerDocument.changes, [])
    assert.equal(svg.children.length, nodes.length)
    nodes.forEach((node, index) => {
        assert.equal(svg.children[index], node)
        assert.equal(node.firstChild, texts[index])
    })
})

test('PcbViewMount ends the live preview of an opacity slider', () => {
    const { mount, svg, views } = showFirst((drawing) => [
        createView(drawing, { marks: MARKER }),
        createView(drawing, { marks: MARKER })
    ])
    const marker = svg.lastElementChild
    svg.insertAdjacentHTML(
        'beforeend',
        `<style class="${PREVIEW_STYLE}">x {}</style>`
    )

    assert.equal(mount.update(views[1]), true)

    assert.equal(svg.querySelector('.' + PREVIEW_STYLE), null)
    assert.equal(svg.lastElementChild, marker)
})

test('PcbViewMount builds another drawing or a changed page anew', () => {
    const { content, mount, views } = showFirst((drawing) => [
        createView(drawing),
        createView(drawing, { marks: MARKER }),
        createView(createDrawing())
    ])
    const before = content.innerHTML

    assert.equal(mount.update(views[2]), false)
    assert.equal(content.innerHTML, before)

    // Something else took the place of the view.
    content.innerHTML = '<svg class="pcb-svg"></svg>'
    assert.equal(mount.update(views[1]), false)
    content.innerHTML = '<p></p>'
    assert.equal(mount.update(views[1]), false)
    mount.replace(views[1])
    assert.equal(mount.update(views[0]), true)
    assert.equal(content.innerHTML, before)
    assert.equal(new PcbViewMount(content).update(views[0]), false)
})

test('PcbViewMount shows a drawing that lies in the page as if it was new', () => {
    const { content, mount, svg, views } = showFirst((drawing) => [
        createView(drawing, { marks: MARKER }),
        createView(drawing)
    ])
    svg.setAttribute('viewBox', '3 3 2 2')

    mount.replace(views[1])

    assert.equal(content.querySelector('.pcb-svg'), svg)
    assert.equal(content.innerHTML, freshMarkup(views[1]))

    // A page that shows it already stays untouched.
    content.ownerDocument.changes = []
    mount.replace(views[1])
    assert.deepEqual(content.ownerDocument.changes, [])
})

test('board controls and side changes keep the same background download indicator', () => {
    const { content, mount, views } = showFirst((drawing) => [
        createView(drawing),
        createView(drawing, {
            toolbar:
                '<div class="pcb-view__toolbar"><button>Measure</button></div>'
        }),
        createView(createDrawing(), { attributes: { 'data-side': 'bottom' } })
    ])
    const activity = content.ownerDocument.createElement('div')
    activity.setAttribute('class', 'load-activity')
    content.querySelector('.pcb-view__toolbar').append(activity)

    assert.equal(mount.update(views[1]), true)
    assert.equal(content.querySelector('.load-activity'), activity)
    mount.replace(views[2])
    assert.equal(content.querySelector('.load-activity'), activity)
    assert.equal(
        activity.parentElement,
        content.querySelector('.pcb-view__toolbar')
    )
})

test('PcbViewMount hands the focus on when the toolbar changes', () => {
    const toolbar = (state) =>
        `<div class="pcb-view__toolbar"><button data-act="flip" data-state="${state}"></button></div>`
    const { content, mount, views } = showFirst((drawing) => [
        createView(drawing, { toolbar: toolbar('off') }),
        createView(drawing, { toolbar: toolbar('on') }),
        createView(createDrawing(), { toolbar: toolbar('off') })
    ])
    const page = content.ownerDocument
    const button = content.querySelector('button')
    button.focus()

    assert.equal(mount.update(views[1]), true)

    assert.notEqual(page.activeElement, button)
    assert.equal(page.activeElement, content.querySelector('button'))
    assert.equal(page.activeElement.getAttribute('data-state'), 'on')

    mount.replace(views[2])
    assert.equal(page.activeElement, content.querySelector('button'))
    assert.equal(page.activeElement.getAttribute('data-state'), 'off')
})
