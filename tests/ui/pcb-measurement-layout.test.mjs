import assert from 'node:assert/strict'
import test from 'node:test'
import { PcbMeasurementLayout } from '../../src/ui/PcbMeasurementLayout.mjs'

const PANEL = { left: 100, top: 50, right: 900, bottom: 550 }
const TOOLS = { width: 156, height: 28 }

/**
 * Creates a page with one mark and the buttons of a measured area.
 * @param {{ a: number, d: number, e: number, f: number } | null} matrix Way from the drawing to the window.
 * @param {{ panel?: object, area?: string }} [options] Box of the panel and the drawn area.
 * @returns {{ content: object, svg: object, mark: object, tools: object, observers: object[], setMatrix: (next: object) => void }}
 */
function createPage(matrix, { panel = PANEL, area = '10 10 20 5' } = {}) {
    let current = matrix
    const observers = []
    const attributes = { 'data-pcb-measure-mark': '12 14' }
    const mark = {
        getAttribute: (name) => attributes[name] ?? null,
        setAttribute: (name, value) => (attributes[name] = value)
    }
    /** Keeps what it follows. */
    class ResizeObserver {
        /** @param {() => void} callback Called on a new size. */
        constructor(callback) {
            this.callback = callback
            this.targets = []
            observers.push(this)
        }

        /** @param {object} target Followed node. */
        observe(target) {
            this.targets.push(target)
        }

        /** Forgets all nodes. */
        disconnect() {
            this.targets = []
        }
    }
    const svg = {
        ownerDocument: { defaultView: { ResizeObserver } },
        getScreenCTM: () => current,
        getBoundingClientRect: () => panel,
        querySelectorAll: () => [mark]
    }
    const tools = {
        style: {},
        offsetWidth: TOOLS.width,
        offsetHeight: TOOLS.height,
        offsetParent: { getBoundingClientRect: () => panel },
        getAttribute: () => area
    }
    const content = {
        querySelector: (selector) => (selector === '.pcb-svg' ? svg : tools)
    }

    return {
        content,
        svg,
        mark,
        tools,
        observers,
        setMatrix: (next) => (current = next)
    }
}

test('marks keep their size in pixels in every unit and at every zoom', () => {
    // From a small view of a board in mils to a close view in millimeters.
    for (const a of [0.05, 1, 16, 400]) {
        const { content, mark } = createPage({ a, d: a, e: 0, f: 0 })
        new PcbMeasurementLayout(content).update()

        const [, position, scale] = mark
            .getAttribute('transform')
            .match(/^translate\(([^)]*)\) scale\(([^)]*)\)$/)
        assert.equal(position, '12 14')
        assert.ok(Math.abs(Number(scale) * a - 1) < 1e-9)
    }
})

test('buttons lie centered below the measured area', () => {
    const { content, tools } = createPage({ a: 10, d: 10, e: 100, f: 50 })
    new PcbMeasurementLayout(content).update()

    // The area ends at y 150 of the panel, its center lies at x 200.
    assert.equal(tools.style.top, '160px')
    assert.equal(tools.style.left, 200 - TOOLS.width / 2 + 'px')
})

test('buttons stay visible when the area reaches beyond the panel', () => {
    const near = createPage({ a: 100, d: 100, e: 100, f: 50 })
    new PcbMeasurementLayout(near.content).update()
    assert.equal(near.tools.style.left, 800 - TOOLS.width - 8 + 'px')
    assert.equal(near.tools.style.top, 500 - TOOLS.height - 8 + 'px')

    const before = createPage({ a: 10, d: 10, e: -900, f: -900 })
    new PcbMeasurementLayout(before.content).update()
    assert.equal(before.tools.style.left, '8px')
    assert.equal(before.tools.style.top, '8px')
})

test('the size of the panel is followed until the view is closed', () => {
    const page = createPage({ a: 10, d: 10, e: 100, f: 50 })
    const layout = new PcbMeasurementLayout(page.content)
    layout.observe(page.svg)
    assert.equal(
        page.mark.getAttribute('transform'),
        'translate(12 14) scale(0.1)'
    )

    page.setMatrix({ a: 5, d: 5, e: 100, f: 50 })
    page.observers[0].callback()
    assert.equal(
        page.mark.getAttribute('transform'),
        'translate(12 14) scale(0.2)'
    )

    layout.dispose()
    assert.deepEqual(page.observers[0].targets, [])
})

test('a drawing that is not displayed keeps its marks', () => {
    const { content, mark } = createPage(null)
    new PcbMeasurementLayout(content).update()

    assert.equal(mark.getAttribute('transform'), null)
})
