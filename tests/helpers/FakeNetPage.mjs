import { AppControllerPcbStateHandlers } from '../../src/AppControllerPcbStateHandlers.mjs'
import { AppState } from '../../src/core/AppState.mjs'
import { FakeNetBoards } from './FakeNetBoards.mjs'
import { FakeViewerPage } from './FakeViewerPage.mjs'

const PIXELS_PER_MM = 10

/**
 * A page with the board of all fake nets. Its list and its drawing answer
 * clicks like the app.
 */
export class FakeNetPage {
    #viewer
    #side = 'top'

    /**
     * @param {{ id: string, documentModel: object }[]} documents Opened documents. The first one is shown.
     */
    constructor(documents) {
        const shown = {
            activeDocumentId: documents[0].id,
            activeSidebarTab: 'nets',
            activeView: 'pcb',
            parseStatus: 'ready'
        }
        this.state = new AppState({ documents, ...shown })
        this.#viewer = new FakeViewerPage(documents, shown)
        AppControllerPcbStateHandlers.bind(this.#viewer.view, this.state)
        this.state.subscribe((snapshot) => this.#viewer.show(snapshot))
        this.#viewer.show(this.state.getSnapshot())
        this.turnTo('top')
    }

    /**
     * Opens the KiCad board.
     * @returns {Promise<FakeNetPage>}
     */
    static async kicad() {
        return new FakeNetPage(
            await FakeViewerPage.open({
                'made/board.kicad_pcb': FakeNetBoards.board()
            })
        )
    }

    /**
     * Opens the rows of the KiCad board, saved as CircuitJSON.
     * @returns {Promise<FakeNetPage>}
     */
    static async circuitJson() {
        const [{ documentModel }] = await FakeViewerPage.open({
            'made/board.kicad_pcb': FakeNetBoards.board()
        })
        return new FakeNetPage(
            await FakeViewerPage.open({
                'made/board.json': JSON.stringify(documentModel.model)
            })
        )
    }

    /** @returns {any} Drawing in the page. */
    get drawing() {
        return this.#viewer.drawing
    }

    /** @returns {any[]} Rows of the net list. */
    get rows() {
        return this.#viewer.rail.querySelectorAll('[data-pcb-net-key]')
    }

    /** @returns {string[]} Names in the pressed rows. */
    get pressed() {
        return this.rows
            .filter((row) => row.getAttribute('aria-pressed') === 'true')
            .map(FakeNetPage.nameIn)
    }

    /** @returns {string[]} Names in the rows that the pointer previews. */
    get previewed() {
        return this.rows
            .filter((row) => row.classList.contains('is-preview'))
            .map(FakeNetPage.nameIn)
    }

    /** @returns {any[]} Shapes of the drawing that light up, without their copies above it. */
    get lit() {
        return this.drawing
            .querySelectorAll('.pcb-net-highlight')
            .filter((shape) => !shape.closest('.pcb-net-spotlight'))
    }

    /** @returns {any} Layer above the drawing that holds the selected net, or null. */
    get spotlight() {
        return this.drawing.querySelector('.pcb-net-spotlight')
    }

    /**
     * Returns the name that a row shows.
     * @param {any} row Row of the list.
     * @returns {string}
     */
    static nameIn(row) {
        return row.querySelector('.viewer-sidebar__component-ref').textContent
    }

    /**
     * Returns the vertical place of a shape. The copper of every net lies in a
     * row of its own.
     * @param {any} shape Shape of the drawing.
     * @returns {number}
     */
    static rowOf(shape) {
        // A grouped via carries the connection on the group and the
        // coordinates on the ring inside it.
        const ring = shape.querySelector('.pcb-via')
        if (ring) return FakeNetPage.rowOf(ring)
        const read = (name) => shape.getAttribute(name)
        const corners = (read('d') || read('points'))?.match(/-?[\d.]+/gu)
        // An area begins at its upper edge.
        if (corners) return Number(corners[1]) + 1
        return read('height')
            ? Number(read('y')) + Number(read('height')) / 2
            : Number(read('y1') ?? read('cy'))
    }

    /**
     * Presses the row with a name.
     * @param {string} name Shown name.
     * @returns {void}
     */
    press(name) {
        this.rows
            .find((row) => FakeNetPage.nameIn(row) === name)
            .dispatch('click')
    }

    /**
     * Types into the search field of the list.
     * @param {string} text Text.
     * @returns {string[]} Names in the rows that stay.
     */
    search(text) {
        const field = this.#viewer.rail.querySelector('[data-net-filter]')
        field.value = text
        field.dispatch('input')
        return this.#viewer.rail
            .querySelectorAll('[data-net-search]')
            .filter((shell) => shell.getAttribute('hidden') === null)
            .map(FakeNetPage.nameIn)
    }

    /**
     * Shows one side of the board.
     * @param {'top' | 'bottom'} side Side.
     * @returns {void}
     */
    turnTo(side) {
        this.#side = side
        this.#viewer.content
            .querySelector(`[data-pcb-view-side="${side}"]`)
            .dispatch('click')
        const [, , width, height] = this.#viewBox
        this.drawing.box = {
            left: 0,
            top: 0,
            width: width * PIXELS_PER_MM,
            height: height * PIXELS_PER_MM
        }
    }

    /**
     * Presses a button of the board view.
     * @param {string} selector Selector.
     * @returns {void}
     */
    pressTool(selector) {
        this.#viewer.content.querySelector(selector).dispatch('click')
    }

    /**
     * Sends an event of the pointer to the drawing.
     * @param {'click' | 'mousemove'} type Event type.
     * @param {number} x Horizontal place on the board.
     * @param {number} y Vertical place on the board.
     * @returns {void}
     */
    point(type, x, y) {
        const [left, top] = this.#viewBox
        const [first, last] = FakeNetBoards.EDGES
        const drawnX = this.#side === 'bottom' ? first + last - x : x
        this.drawing.dispatch(type, {
            button: 0,
            buttons: 0,
            clientX: (drawnX - left) * PIXELS_PER_MM,
            clientY: (y - top) * PIXELS_PER_MM
        })
    }

    /** @returns {number[]} Shown part of the drawing. */
    get #viewBox() {
        return this.drawing.getAttribute('viewBox').split(' ').map(Number)
    }
}
