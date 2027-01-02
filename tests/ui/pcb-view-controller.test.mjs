import assert from 'node:assert/strict'
import test from 'node:test'
import { BoardHoverFeedback } from '../../src/ui/BoardHoverFeedback.mjs'
import { PcbViewController } from '../../src/ui/PcbViewController.mjs'
import { FakePcbDrawing } from '../helpers/FakePcbDrawing.mjs'

/**
 * Minimal classList implementation for viewport controller tests.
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
 * Minimal event target used by fake DOM nodes.
 */
class FakeEventTarget {
    /** @type {Map<string, Set<(event: any) => void>>} */
    #listeners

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

    /**
     * @param {string} type Event type.
     * @returns {number}
     */
    getListenerCount(type) {
        return this.#listeners.get(type)?.size || 0
    }
}

/**
 * Minimal generic fake node.
 */
class FakeNode extends FakeEventTarget {
    /** @type {Map<string, string>} */
    #attributes

    constructor() {
        super()
        this.#attributes = new Map()
        this.classList = new FakeClassList()
        this.style = {}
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
     * @param {string} name Attribute name.
     * @returns {string | null}
     */
    getAttribute(name) {
        return this.#attributes.get(name) || null
    }

    /**
     * @param {string} _selector Selector.
     * @returns {FakeNode | null}
     */
    closest(_selector) {
        return null
    }
}

/**
 * Minimal document node for SVG viewport document-level listeners.
 */
class FakeDocument extends FakeEventTarget {
    constructor() {
        super()
        this.documentElement = { classList: new FakeClassList() }
    }
}

/**
 * Minimal rendered PCB SVG node.
 */
class FakeSvgElement extends FakeNode {
    /**
     * @param {FakeDocument} ownerDocument Owner document.
     * @param {string} viewBox SVG viewBox.
     */
    constructor(ownerDocument, viewBox) {
        super()
        this.ownerDocument = ownerDocument
        this.setAttribute('viewBox', viewBox)
    }

    /**
     * @returns {{ left: number, top: number, width: number, height: number }}
     */
    getBoundingClientRect() {
        return { left: 0, top: 0, width: 400, height: 200 }
    }
}

/**
 * Minimal PCB side selector button.
 */
class FakePcbSideButton extends FakeNode {
    /**
     * @param {string} side PCB side.
     * @param {string} pressed Pressed state.
     */
    constructor(side, pressed) {
        super()
        this.setAttribute('data-pcb-view-side', side)
        this.setAttribute('aria-pressed', pressed)
    }

    /**
     * @param {string} selector Selector.
     * @returns {FakePcbSideButton | null}
     */
    closest(selector) {
        return selector === '[data-pcb-view-side]' ? this : null
    }
}

/**
 * Minimal Gerber composite toggle button.
 */
class FakeGerberCompositeButton extends FakeNode {
    constructor() {
        super()
        this.setAttribute('data-pcb-view-gerber-composite', 'toggle')
    }

    /**
     * @param {string} selector Selector.
     * @returns {FakeGerberCompositeButton | null}
     */
    closest(selector) {
        return selector === '[data-pcb-view-gerber-composite]' ? this : null
    }
}

/**
 * Minimal content node that reparses rendered PCB view markup.
 */
class FakeContentNode extends FakeEventTarget {
    /** @type {FakeDocument} */
    #ownerDocument

    /** @type {FakeSvgElement | null} */
    #svg

    /** @type {Map<string, FakePcbSideButton>} */
    #buttonsBySide

    /** @type {FakeGerberCompositeButton | null} */
    #gerberCompositeButton

    /**
     * @param {FakeDocument} ownerDocument Owner document.
     */
    constructor(ownerDocument) {
        super()
        this.#ownerDocument = ownerDocument
        this.#svg = null
        this.#buttonsBySide = new Map()
        this.#gerberCompositeButton = null
        this._innerHTML = ''
        this.renderCount = 0
    }

    /**
     * @param {string} value Markup.
     */
    set innerHTML(value) {
        this.renderCount += 1
        this._innerHTML = String(value)
        this.#svg = null
        this.#buttonsBySide = new Map()
        this.#gerberCompositeButton = null

        const svgMatch = this._innerHTML.match(
            /<svg[^>]*class="[^"]*\bpcb-svg\b[^"]*"[^>]*viewBox="([^"]+)"/
        )
        if (svgMatch) {
            this.#svg = FakePcbDrawing.connect(
                new FakeSvgElement(this.#ownerDocument, svgMatch[1]),
                this._innerHTML
            )
        }

        for (const match of this._innerHTML.matchAll(
            /<button[^>]*data-pcb-view-side="([^"]+)"[^>]*aria-pressed="([^"]+)"[^>]*>/g
        )) {
            this.#buttonsBySide.set(
                match[1],
                new FakePcbSideButton(match[1], match[2])
            )
        }

        if (this._innerHTML.includes('data-pcb-view-gerber-composite')) {
            this.#gerberCompositeButton = new FakeGerberCompositeButton()
        }
    }

    /**
     * @returns {string}
     */
    get innerHTML() {
        return this._innerHTML || ''
    }

    /**
     * @param {string} selector Selector.
     * @returns {FakeSvgElement | FakePcbSideButton | null}
     */
    querySelector(selector) {
        if (selector === '.pcb-svg') {
            return this.#svg
        }

        if (selector === '[data-pcb-view-gerber-composite]') {
            return this.#gerberCompositeButton
        }

        const sideMatch = selector.match(/^\[data-pcb-view-side="([^"]+)"\]$/)
        if (sideMatch) {
            return this.#buttonsBySide.get(sideMatch[1]) || null
        }

        return null
    }

    /**
     * @param {string} side PCB side.
     * @returns {void}
     */
    clickPcbSide(side) {
        const button = this.#buttonsBySide.get(side)
        if (!button) {
            return
        }

        this.dispatch('click', { target: button, preventDefault() {} })
    }

    /**
     * Clicks the Gerber composite toggle.
     * @returns {void}
     */
    clickGerberCompositeToggle() {
        if (!this.#gerberCompositeButton) {
            return
        }

        this.dispatch('click', {
            target: this.#gerberCompositeButton,
            preventDefault() {}
        })
    }

    /**
     * Dispatches a click on the rendered PCB SVG.
     * @param {number} clientX Client x coordinate.
     * @param {number} clientY Client y coordinate.
     * @returns {void}
     */
    clickPcbBoard(clientX, clientY) {
        if (!this.#svg) {
            return
        }

        this.dispatch('click', {
            target: this.#svg,
            clientX,
            clientY,
            preventDefault() {}
        })
    }

    /**
     * Dispatches a mousemove on the rendered PCB SVG.
     * @param {number} clientX Client x coordinate.
     * @param {number} clientY Client y coordinate.
     * @returns {void}
     */
    movePcbPointer(clientX, clientY) {
        if (!this.#svg) {
            return
        }

        this.dispatch('mousemove', {
            target: this.#svg,
            clientX,
            clientY
        })
    }
}

/**
 * Builds PCB controller fixtures.
 */
class PcbViewControllerFixture {
    /**
     * @returns {object}
     */
    static createAltiumPcbDocument() {
        return {
            kind: 'pcb',
            fileName: 'side-toggle.PcbDoc',
            summary: { title: 'side-toggle' },
            pcb: {
                boardOutline: {
                    minX: 0,
                    minY: 0,
                    widthMil: 100,
                    heightMil: 100,
                    segments: [
                        { type: 'line', x1: 0, y1: 0, x2: 100, y2: 0 },
                        { type: 'line', x1: 100, y1: 0, x2: 100, y2: 100 },
                        { type: 'line', x1: 100, y1: 100, x2: 0, y2: 100 },
                        { type: 'line', x1: 0, y1: 100, x2: 0, y2: 0 }
                    ]
                },
                layers: [{ name: 'Top Layer', layerId: 1 }],
                primitiveLayers: [
                    { name: 'Top Overlay', layerId: 33 },
                    { name: 'Bottom Overlay', layerId: 34 }
                ],
                texts: [
                    {
                        text: 'TOP_SIDE_MARK',
                        x: 20,
                        y: 20,
                        height: 8,
                        layerId: 33,
                        visible: true
                    },
                    {
                        text: 'BOTTOM_SIDE_MARK',
                        x: 40,
                        y: 40,
                        height: 8,
                        layerId: 34,
                        visible: true
                    }
                ],
                components: [],
                pads: []
            },
            bom: []
        }
    }

    /**
     * @returns {object}
     */
    static createSelectableAltiumPcbDocument() {
        const documentModel = PcbViewControllerFixture.createAltiumPcbDocument()
        documentModel.fileName = 'board-selection.PcbDoc'
        documentModel.pcb.layers = [
            { name: 'Top Layer', layerId: 1 },
            { name: 'Bottom Layer', layerId: 32 }
        ]
        documentModel.pcb.tracks = [
            {
                x1: 0,
                y1: 50,
                x2: 100,
                y2: 50,
                width: 10,
                layerId: 1,
                netName: 'SENSE'
            }
        ]
        documentModel.pcb.vias = [
            {
                x: 50,
                y: 50,
                diameter: 20,
                holeDiameter: 8,
                netName: 'SENSE'
            }
        ]
        documentModel.pcb.pads = [
            {
                x: 50,
                y: 50,
                sizeTopX: 24,
                sizeTopY: 24,
                rotation: 0,
                componentIndex: 0,
                layerId: 1,
                netName: 'SENSE'
            }
        ]
        documentModel.pcb.regions = [
            {
                layerId: 1,
                netName: 'SENSE',
                points: [
                    { x: 0, y: 0 },
                    { x: 100, y: 0 },
                    { x: 100, y: 100 },
                    { x: 0, y: 100 }
                ]
            }
        ]
        documentModel.pcb.components = [
            {
                componentIndex: 0,
                designator: 'U1',
                x: 50,
                y: 50,
                rotation: 0,
                layer: 'TOP',
                pattern: 'QFN'
            }
        ]

        return documentModel
    }

    /**
     * @returns {object}
     */
    static createGerberPcbDocument() {
        return {
            sourceFormat: 'gerber',
            kind: 'pcb',
            fileName: 'synthetic-fabrication',
            pcb: {
                bounds: { minX: 0, minY: 0, maxX: 4, maxY: 3 },
                fabrication: {
                    layers: [
                        {
                            id: 'gerber-top',
                            fileName: 'sample-F_Cu.gtl',
                            role: 'top-copper',
                            side: 'top',
                            primitives: [
                                {
                                    type: 'flash',
                                    shape: 'circle',
                                    x: 1,
                                    y: 1,
                                    diameter: 0.5
                                }
                            ],
                            drills: []
                        },
                        {
                            id: 'gerber-bottom',
                            fileName: 'sample-B_Cu.gbl',
                            role: 'bottom-copper',
                            side: 'bottom',
                            primitives: [
                                {
                                    type: 'flash',
                                    shape: 'circle',
                                    x: 2,
                                    y: 2,
                                    diameter: 0.5
                                }
                            ],
                            drills: []
                        }
                    ]
                }
            },
            bom: []
        }
    }

    /**
     * Parses a rendered SVG viewBox for fixture coordinate calculations.
     * @param {string | null} value ViewBox attribute.
     * @returns {{ minX: number, minY: number, width: number, height: number }}
     */
    static parseViewBox(value) {
        const [minX, minY, width, height] = String(value || '')
            .trim()
            .split(/\s+/u)
            .map(Number)

        return { minX, minY, width, height }
    }
}

/**
 * Verifies the PCB controller renders and switches between board sides.
 */
test('PcbViewController switches PCB sides from the toolbar', () => {
    const fakeDocument = new FakeDocument()
    const content = new FakeContentNode(fakeDocument)
    const controller = new PcbViewController(
        content,
        PcbViewControllerFixture.createAltiumPcbDocument()
    )

    const topButton = content.querySelector('[data-pcb-view-side="top"]')
    const bottomButton = content.querySelector('[data-pcb-view-side="bottom"]')
    const topSvg = content.querySelector('.pcb-svg')

    assert.equal(topButton?.getAttribute('aria-pressed'), 'true')
    assert.equal(bottomButton?.getAttribute('aria-pressed'), 'false')
    assert.match(content.innerHTML, /data-pcb-view-active-side="top"/)
    assert.match(content.innerHTML, /pcb-svg--top/)
    assert.match(content.innerHTML, />TOP_SIDE_MARK<\/title>/)
    assert.doesNotMatch(content.innerHTML, />BOTTOM_SIDE_MARK<\/title>/)
    assert.equal(topSvg?.getListenerCount('wheel'), 1)

    content.clickPcbSide('bottom')

    const pressedTopButton = content.querySelector('[data-pcb-view-side="top"]')
    const pressedBottomButton = content.querySelector(
        '[data-pcb-view-side="bottom"]'
    )
    const bottomSvg = content.querySelector('.pcb-svg')

    assert.equal(topSvg?.getListenerCount('wheel'), 0)
    assert.equal(pressedTopButton?.getAttribute('aria-pressed'), 'false')
    assert.equal(pressedBottomButton?.getAttribute('aria-pressed'), 'true')
    assert.match(content.innerHTML, /data-pcb-view-active-side="bottom"/)
    assert.match(content.innerHTML, /pcb-svg--bottom/)
    assert.match(content.innerHTML, />BOTTOM_SIDE_MARK<\/title>/)
    assert.doesNotMatch(content.innerHTML, />TOP_SIDE_MARK<\/title>/)
    assert.equal(bottomSvg?.getListenerCount('wheel'), 1)

    controller.dispose()

    assert.equal(bottomSvg?.getListenerCount('wheel'), 0)
})

/**
 * Verifies Gerber PCB hit testing uses fabrication-space coordinates after
 * the renderer maps Y-up fabrication output into SVG space.
 */
test('PcbViewController maps Gerber visual hits back to fabrication coordinates', () => {
    const fakeDocument = new FakeDocument()
    const content = new FakeContentNode(fakeDocument)
    const candidateChanges = []
    const controller = new PcbViewController(
        content,
        PcbViewControllerFixture.createGerberPcbDocument(),
        {
            documentId: 'doc-1',
            onInteractionCandidatesChange: (change) => {
                candidateChanges.push(change)
            }
        }
    )

    const viewBox = PcbViewControllerFixture.parseViewBox(
        content.querySelector('.pcb-svg')?.getAttribute('viewBox')
    )
    const clientX = ((2 - viewBox.minX) / viewBox.width) * 400
    const visualY = viewBox.minY + (viewBox.minY + viewBox.height) - 2
    const clientY = ((visualY - viewBox.minY) / viewBox.height) * 200

    content.clickPcbBoard(clientX, clientY)

    assert.equal(candidateChanges.length, 1)
    assert.equal(Math.round(candidateChanges[0].point.x), 2)
    assert.equal(Math.round(candidateChanges[0].point.y), 2)
    assert.equal(candidateChanges[0].selectedCandidate.role, 'bottom-copper')

    controller.dispose()
})

/**
 * Verifies a selected bottom-side footprint opens on the side where it can be
 * highlighted.
 */
test('PcbViewController opens the side containing the selected component', () => {
    const fakeDocument = new FakeDocument()
    const content = new FakeContentNode(fakeDocument)
    const documentModel = PcbViewControllerFixture.createAltiumPcbDocument()
    documentModel.pcb.layers.push({ name: 'Bottom Layer', layerId: 32 })
    documentModel.pcb.components = [
        {
            componentIndex: 0,
            designator: 'J1',
            x: 40,
            y: 40,
            rotation: 0,
            layer: 'BOTTOM',
            pattern: 'CONN'
        }
    ]
    const controller = new PcbViewController(content, documentModel, {
        selectedComponentKey: 'J1'
    })

    assert.match(content.innerHTML, /data-pcb-view-active-side="bottom"/)
    assert.match(content.innerHTML, /pcb-svg--bottom/)
    assert.match(content.innerHTML, />BOTTOM_SIDE_MARK<\/title>/)
    assert.doesNotMatch(content.innerHTML, />TOP_SIDE_MARK<\/title>/)

    controller.dispose()
})

/**
 * Verifies remounting the same PCB view keeps the user's zoom and pan
 * position instead of returning to the renderer default viewBox.
 */
test('PcbViewController preserves PCB viewport when remounted for the same side', () => {
    const fakeDocument = new FakeDocument()
    const content = new FakeContentNode(fakeDocument)
    const documentModel = PcbViewControllerFixture.createAltiumPcbDocument()
    const controller = new PcbViewController(content, documentModel)
    const firstSvg = content.querySelector('.pcb-svg')

    firstSvg?.setAttribute('viewBox', '10 20 30 40')
    controller.dispose()

    const remountedController = new PcbViewController(content, documentModel)
    const remountedSvg = content.querySelector('.pcb-svg')

    assert.equal(firstSvg?.getListenerCount('wheel'), 0)
    assert.equal(remountedSvg?.getAttribute('viewBox'), '10 20 30 40')
    assert.equal(remountedSvg?.getListenerCount('wheel'), 1)

    remountedController.dispose()
})

/**
 * Verifies selecting a component from outside the board pans the preserved PCB
 * viewport to the selected footprint marker.
 */
test('PcbViewController centers selected component after remounting a preserved viewport', () => {
    const fakeDocument = new FakeDocument()
    const content = new FakeContentNode(fakeDocument)
    const documentModel =
        PcbViewControllerFixture.createSelectableAltiumPcbDocument()
    const controller = new PcbViewController(content, documentModel)
    const firstSvg = content.querySelector('.pcb-svg')

    firstSvg?.setAttribute('viewBox', '0 0 20 20')
    controller.dispose()

    const remountedController = new PcbViewController(content, documentModel, {
        selectedComponentKey: 'U1'
    })
    const remountedSvg = content.querySelector('.pcb-svg')

    assert.equal(remountedSvg?.getAttribute('viewBox'), '40 40 20 20')

    remountedController.dispose()
})

/**
 * Verifies PCB SVG clicks are converted into board-space hit-test requests and
 * selectable overlap candidates are reported in selection-priority order.
 */
test('PcbViewController reports prioritized selectable PCB click candidates', () => {
    const fakeDocument = new FakeDocument()
    const content = new FakeContentNode(fakeDocument)
    const candidateChanges = []
    const controller = new PcbViewController(
        content,
        PcbViewControllerFixture.createSelectableAltiumPcbDocument(),
        {
            documentId: 'doc-1',
            onInteractionCandidatesChange: (change) => {
                candidateChanges.push(change)
            }
        }
    )
    const svg = content.querySelector('.pcb-svg')

    svg?.setAttribute('viewBox', '0 0 100 100')
    content.clickPcbBoard(200, 100)

    assert.equal(candidateChanges.length, 1)
    assert.equal(candidateChanges[0].documentId, 'doc-1')
    assert.deepEqual(
        candidateChanges[0].candidates.map((candidate) => candidate.type),
        ['track', 'pad', 'via', 'component']
    )
    assert.equal(candidateChanges[0].point.x, 50)
    assert.equal(candidateChanges[0].point.y, 50)

    controller.dispose()
})

/**
 * Verifies PCB trace clicks emit selected net state from hit-test candidates.
 */
test('PcbViewController selects a net-backed PCB click candidate', () => {
    const fakeDocument = new FakeDocument()
    const content = new FakeContentNode(fakeDocument)
    const selections = []
    const controller = new PcbViewController(
        content,
        PcbViewControllerFixture.createSelectableAltiumPcbDocument(),
        {
            documentId: 'doc-1',
            hiddenObjects: ['components'],
            onNetSelectionChange: (change) => {
                selections.push(change)
            }
        }
    )
    const svg = content.querySelector('.pcb-svg')

    svg?.setAttribute('viewBox', '0 0 100 100')
    content.clickPcbBoard(40, 100)

    assert.deepEqual(selections, [
        {
            documentId: 'doc-1',
            netName: 'SENSE',
            source: 'pcb-board'
        }
    ])

    controller.dispose()
})

/**
 * Verifies PCB click selection can feed the existing selected component state
 * path when the top visible hit candidate is component-backed.
 */
test('PcbViewController selects a component-backed PCB click candidate', () => {
    const fakeDocument = new FakeDocument()
    const content = new FakeContentNode(fakeDocument)
    const selections = []
    const controller = new PcbViewController(
        content,
        PcbViewControllerFixture.createSelectableAltiumPcbDocument(),
        {
            documentId: 'doc-1',
            hiddenObjects: ['tracks'],
            onComponentSelectionChange: (change) => {
                selections.push(change)
            }
        }
    )
    const svg = content.querySelector('.pcb-svg')

    svg?.setAttribute('viewBox', '0 0 100 100')
    content.clickPcbBoard(200, 100)

    assert.deepEqual(selections, [
        {
            documentId: 'doc-1',
            componentKey: 'U1',
            source: 'pcb-board'
        }
    ])

    controller.dispose()
})

/**
 * Verifies component-backed PCB hits expose the browser pointing-hand cursor.
 */
test('PcbViewController shows pointer cursor over component-backed PCB hits', () => {
    const fakeDocument = new FakeDocument()
    const content = new FakeContentNode(fakeDocument)
    const controller = new PcbViewController(
        content,
        PcbViewControllerFixture.createSelectableAltiumPcbDocument(),
        {
            documentId: 'doc-1',
            hiddenObjects: ['tracks']
        }
    )
    const svg = content.querySelector('.pcb-svg')

    svg?.setAttribute('viewBox', '0 0 100 100')
    content.movePcbPointer(200, 100)

    assert.equal(svg?.style.cursor, 'pointer')

    content.movePcbPointer(700, 350)

    assert.equal(svg?.style.cursor, '')

    controller.dispose()
})

/**
 * Verifies clicking empty PCB space clears the selected component path.
 */
test('PcbViewController clears PCB component selection when clicking empty board space', () => {
    const fakeDocument = new FakeDocument()
    const content = new FakeContentNode(fakeDocument)
    const selections = []
    const controller = new PcbViewController(
        content,
        PcbViewControllerFixture.createSelectableAltiumPcbDocument(),
        {
            documentId: 'doc-1',
            selectedComponentKey: 'U1',
            onComponentSelectionChange: (change) => {
                selections.push(change)
            }
        }
    )
    const svg = content.querySelector('.pcb-svg')

    svg?.setAttribute('viewBox', '0 0 100 100')
    content.clickPcbBoard(700, 350)

    assert.deepEqual(selections, [
        {
            documentId: 'doc-1',
            componentKey: '',
            source: 'pcb-board'
        }
    ])

    controller.dispose()
})

/**
 * Verifies clicking empty PCB space clears selected net state.
 */
test('PcbViewController clears PCB net selection when clicking empty board space', () => {
    const fakeDocument = new FakeDocument()
    const content = new FakeContentNode(fakeDocument)
    const selections = []
    const controller = new PcbViewController(
        content,
        PcbViewControllerFixture.createSelectableAltiumPcbDocument(),
        {
            documentId: 'doc-1',
            selectedNetName: 'SENSE',
            onNetSelectionChange: (change) => {
                selections.push(change)
            }
        }
    )
    const svg = content.querySelector('.pcb-svg')

    svg?.setAttribute('viewBox', '0 0 100 100')
    content.clickPcbBoard(700, 350)

    assert.deepEqual(selections, [
        {
            documentId: 'doc-1',
            netName: '',
            source: 'pcb-board'
        }
    ])

    controller.dispose()
})

/** @returns {object} A board with a trace extending beyond the component. */
function createInteractiveBoard() {
    const page = new FakeDocument()
    const content = new FakeContentNode(page)
    const calls = []
    new BoardHoverFeedback((cue) => calls.push(cue)).bind(page)
    content.dispatchEvent = (event) => {
        assert.equal(event.bubbles, true)
        page.dispatch(event.type, event)
    }
    const model = PcbViewControllerFixture.createSelectableAltiumPcbDocument()
    model.pcb.tracks[0].x2 = 350
    const controller = new PcbViewController(content, model)
    const target = content.querySelector('.pcb-svg')
    target.setAttribute('viewBox', '0 0 400 100')
    /** Completes a stationary tap on the current drawing. */
    function tap() {
        const target = content.querySelector('.pcb-svg')
        const point = { clientX: 300, clientY: 100 }
        content.dispatch('touchstart', { target, touches: [point] })
        content.dispatch('touchend', {
            target,
            type: 'touchend',
            isTrusted: true,
            touches: [],
            changedTouches: [point]
        })
    }
    return { content, calls, controller, target, tap }
}

test('PCB hover reports each clickable component and net once per mouse entry', () => {
    const { content, calls, controller, target, tap } = createInteractiveBoard()
    /** Moves along a trace through a component and across empty space. */
    function move(clientX, options = {}) {
        content.dispatch('mousemove', {
            target,
            clientX,
            clientY: 100,
            isTrusted: true,
            ...options
        })
    }

    move(300, { buttons: 1 })
    move(300, { isTrusted: false })
    move(300, { sourceCapabilities: { firesTouchEvents: true } })
    assert.deepEqual(calls, [])
    move(300)
    move(305)
    move(50)
    move(51)
    move(300)
    assert.deepEqual(calls, ['netHover', 'componentHover', 'netHover'])
    move(300, { clientY: 10 })
    move(300)
    move(410)
    move(300)
    content.dispatch('mouseleave')
    move(300)
    assert.deepEqual(calls.slice(3), ['netHover', 'netHover', 'netHover'])

    calls.length = 0
    const measure = new FakeNode()
    measure.setAttribute('data-pcb-measure-tool', 'distance')
    measure.closest = (selector) =>
        selector === '[data-pcb-measure-tool]' ? measure : null
    content.dispatch('click', { target: measure })
    const measuring = content.querySelector('.pcb-svg')
    measuring.setAttribute('viewBox', '0 0 400 100')
    move(50, { target: measuring })
    assert.equal(measuring.style.cursor, 'crosshair')
    assert.deepEqual(calls, [])
    content.dispatch('click', {
        target: measuring,
        isTrusted: true,
        clientX: 50,
        clientY: 100
    })
    tap()
    assert.deepEqual(calls, ['tap', 'tap'])
    controller.dispose()
})

test('PCB selection cues follow hits and ignore drags and touch compatibility clicks', () => {
    const { content, calls, controller, target, tap } = createInteractiveBoard()
    const point = { target, clientX: 300, clientY: 100, isTrusted: true }

    content.dispatch('click', { ...point, isTrusted: false })
    content.dispatch('click', { ...point, clientY: 10 })
    content.dispatch('mousedown', { ...point, button: 0 })
    content.dispatch('click', { ...point, clientX: 50 })
    assert.deepEqual(calls, [])
    content.dispatch('click', point)
    content.dispatch('click', { ...point, clientX: 50 })
    assert.deepEqual(calls, ['netSelect', 'componentSelect'])

    tap()
    content.dispatch('click', { ...point, pointerType: 'touch' })
    assert.deepEqual(calls, ['netSelect', 'componentSelect', 'netSelect'])
    controller.dispose()
})
