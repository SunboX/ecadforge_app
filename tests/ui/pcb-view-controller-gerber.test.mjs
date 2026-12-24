import assert from 'node:assert/strict'
import test from 'node:test'
import { PcbViewController } from '../../src/ui/PcbViewController.mjs'
import { FakeGerberPackage } from '../helpers/FakeGerberPackage.mjs'
import { FakePcbDrawing } from '../helpers/FakePcbDrawing.mjs'
import { FakeViewerPage } from '../helpers/FakeViewerPage.mjs'

/**
 * Minimal event target for controller tests.
 */
class FakeEventTarget {
    #listeners

    /**
     * Creates an empty fake event target.
     */
    constructor() {
        this.#listeners = new Map()
    }

    /**
     * @param {string} type Event type.
     * @param {(event: any) => void} listener Listener.
     * @returns {void}
     */
    addEventListener(type, listener) {
        if (!this.#listeners.has(type)) {
            this.#listeners.set(type, new Set())
        }
        this.#listeners.get(type).add(listener)
    }

    /**
     * @param {string} type Event type.
     * @param {(event: any) => void} listener Listener.
     * @returns {void}
     */
    removeEventListener(type, listener) {
        this.#listeners.get(type)?.delete(listener)
    }

    /**
     * @param {string} type Event type.
     * @param {any} event Event payload.
     * @returns {void}
     */
    dispatch(type, event = {}) {
        for (const listener of this.#listeners.get(type) || []) {
            listener(event)
        }
    }
}

/**
 * Minimal class list for viewport controller tests.
 */
class FakeClassList {
    /**
     * @returns {void}
     */
    add() {}

    /**
     * @returns {void}
     */
    remove() {}
}

/**
 * Minimal fake owner document.
 */
class FakeDocument extends FakeEventTarget {
    /**
     * Creates a fake owner document.
     */
    constructor() {
        super()
        this.documentElement = { classList: new FakeClassList() }
    }
}

/**
 * Minimal SVG element for viewBox-based hit tests.
 */
class FakeSvgElement extends FakeEventTarget {
    #attributes

    /**
     * @param {FakeDocument} ownerDocument Owner document.
     * @param {string} viewBox SVG viewBox.
     */
    constructor(ownerDocument, viewBox) {
        super()
        this.ownerDocument = ownerDocument
        this.#attributes = new Map([['viewBox', viewBox]])
        this.style = {}
    }

    /**
     * @param {string} name Attribute name.
     * @returns {string | null}
     */
    getAttribute(name) {
        return this.#attributes.get(name) || null
    }

    /**
     * @param {string} name Attribute name.
     * @param {string} value Attribute value.
     * @returns {void}
     */
    setAttribute(name, value) {
        this.#attributes.set(name, String(value))
    }

    /**
     * @returns {{ left: number, top: number, width: number, height: number }}
     */
    getBoundingClientRect() {
        return { left: 0, top: 0, width: 400, height: 200 }
    }
}

/**
 * Minimal PCB view mount node.
 */
class FakeContentNode extends FakeEventTarget {
    #ownerDocument
    #svg

    /**
     * @param {FakeDocument} ownerDocument Owner document.
     */
    constructor(ownerDocument) {
        super()
        this.#ownerDocument = ownerDocument
        this.#svg = null
        this._innerHTML = ''
    }

    /**
     * @param {string} value Markup.
     */
    set innerHTML(value) {
        this._innerHTML = String(value)
        const svgMatch = this._innerHTML.match(
            /<svg[^>]*class="[^"]*\bpcb-svg\b[^"]*"[^>]*viewBox="([^"]+)"/
        )
        this.#svg = svgMatch
            ? FakePcbDrawing.connect(
                  new FakeSvgElement(this.#ownerDocument, svgMatch[1]),
                  this._innerHTML
              )
            : null
    }

    /**
     * @returns {string}
     */
    get innerHTML() {
        return this._innerHTML
    }

    /**
     * @param {string} selector Selector.
     * @returns {FakeSvgElement | null}
     */
    querySelector(selector) {
        return selector === '.pcb-svg' ? this.#svg : null
    }

    /**
     * @param {number} clientX Client x coordinate.
     * @param {number} clientY Client y coordinate.
     * @returns {void}
     */
    clickPcbBoard(clientX, clientY) {
        if (!this.#svg) return

        this.dispatch('click', {
            target: this.#svg,
            clientX,
            clientY,
            preventDefault() {}
        })
    }
}

/**
 * Opens a compact two-sided Gerber package: a pad on the top at 1, 1 and a
 * track on the bottom from 6, 2 to 8, 2.
 * @returns {Promise<object>}
 */
async function openGerberDocument() {
    const layer = (commands) =>
        `%FSLAX34Y34*%\n%MOMM*%\n%ADD10C,0.5*%\nG01*\nD10*\n${commands}\nM02*\n`
    const [{ documentModel }] = await FakeViewerPage.open({
        'made/board-F_Cu.gtl': layer('X10000Y10000D03*'),
        'made/board-B_Cu.gbl': layer('X60000Y20000D02*\nX80000Y20000D01*')
    })
    return documentModel
}

/**
 * Parses a viewBox value.
 * @param {string | null} value Raw viewBox value.
 * @returns {{ minX: number, minY: number, width: number, height: number }}
 */
function parseViewBox(value) {
    const [minX, minY, width, height] = String(value || '')
        .trim()
        .split(/\s+/u)
        .map(Number)
    return { minX, minY, width, height }
}

/**
 * Verifies Gerber render mode can be driven by an external sidebar selection
 * without creating separate documents.
 */
test('PcbViewController applies external Gerber render selections', async () => {
    const fakeDocument = new FakeDocument()
    const content = new FakeContentNode(fakeDocument)
    const documentModel = await openGerberDocument()
    const [topCopper, bottomCopper] = ['F_Cu', 'B_Cu'].map((name) =>
        FakeGerberPackage.layerId(documentModel, name)
    )
    const controller = new PcbViewController(content, documentModel)

    assert.match(content.innerHTML, /data-render-mode="composite"/)
    assert.match(
        content.innerHTML,
        /<g class="gerber-layer gerber-role-top-copper[^"]*"/
    )
    assert.match(
        content.innerHTML,
        /<g class="gerber-layer gerber-role-bottom-copper[^"]*"/
    )

    controller.setGerberRenderSelection({
        renderMode: 'separated',
        layerId: topCopper
    })

    assert.match(content.innerHTML, /data-render-mode="separated"/)
    assert.match(
        content.innerHTML,
        /<g class="gerber-layer gerber-role-top-copper[^"]*"/
    )
    assert.doesNotMatch(
        content.innerHTML,
        /<g class="gerber-layer gerber-role-bottom-copper[^"]*"/
    )

    controller.setGerberRenderSelection({
        renderMode: 'separated',
        layerIds: [topCopper, bottomCopper]
    })

    assert.match(content.innerHTML, /data-render-mode="separated"/)
    assert.match(
        content.innerHTML,
        /<g class="gerber-layer gerber-role-top-copper[^"]*"/
    )
    assert.match(
        content.innerHTML,
        /<g class="gerber-layer gerber-role-bottom-copper[^"]*"/
    )

    controller.setGerberRenderSelection({
        renderMode: 'composite',
        layerId: bottomCopper
    })

    assert.match(content.innerHTML, /data-render-mode="composite"/)
    assert.match(
        content.innerHTML,
        /<g class="gerber-layer gerber-role-top-copper[^"]*"/
    )
    assert.match(
        content.innerHTML,
        /<g class="gerber-layer gerber-role-bottom-copper[^"]*"/
    )

    controller.dispose()
})

test('PcbViewController maps mirrored Gerber bottom hits to fabrication coordinates', async () => {
    const fakeDocument = new FakeDocument()
    const content = new FakeContentNode(fakeDocument)
    const candidateChanges = []
    const controller = new PcbViewController(
        content,
        await openGerberDocument(),
        {
            side: 'bottom',
            onInteractionCandidatesChange: (change) => {
                candidateChanges.push(change)
            }
        }
    )
    const viewBox = parseViewBox(
        content.querySelector('.pcb-svg')?.getAttribute('viewBox')
    )
    const visualX = viewBox.minX + (viewBox.minX + viewBox.width) - 6
    const visualY = viewBox.minY + (viewBox.minY + viewBox.height) - 2
    const clientX = ((visualX - viewBox.minX) / viewBox.width) * 400
    const clientY = ((visualY - viewBox.minY) / viewBox.height) * 200

    content.clickPcbBoard(clientX, clientY)

    assert.equal(candidateChanges.length, 1)
    assert.equal(Math.round(candidateChanges[0].point.x), 6)
    assert.equal(Math.round(candidateChanges[0].point.y), 2)
    assert.equal(candidateChanges[0].selectedCandidate.role, 'bottom-copper')

    controller.dispose()
})

/**
 * Verifies that the shown section of a drawing does not move the clicks.
 */
test('PcbViewController maps Gerber hits of a zoomed drawing on both sides', async () => {
    const documentModel = await openGerberDocument()
    for (const side of ['top', 'bottom']) {
        const content = new FakeContentNode(new FakeDocument())
        const points = []
        const controller = new PcbViewController(content, documentModel, {
            side,
            onInteractionCandidatesChange: ({ point }) => points.push(point)
        })
        const svg = content.querySelector('.pcb-svg')
        const board = parseViewBox(svg.getAttribute('viewBox'))
        const drawn = {
            x: side === 'bottom' ? 2 * board.minX + board.width - 6 : 6,
            y: 2 * board.minY + board.height - 2
        }

        // The point lies at a quarter of the width and half of the height.
        svg.setAttribute('viewBox', `${drawn.x - 1} ${drawn.y - 1} 4 2`)
        content.clickPcbBoard(100, 100)

        assert.equal(points.length, 1, side)
        assert.ok(Math.abs(points[0].x - 6) < 1e-6, side)
        assert.ok(Math.abs(points[0].y - 2) < 1e-6, side)

        controller.dispose()
    }
})
