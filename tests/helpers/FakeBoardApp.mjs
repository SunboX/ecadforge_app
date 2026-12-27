import assert from 'node:assert/strict'
import { AppControllerPcbStateHandlers } from '../../src/AppControllerPcbStateHandlers.mjs'
import { AppState } from '../../src/core/AppState.mjs'
import { PcbBoardFrame } from '../../src/core/PcbBoardFrame.mjs'
import { SvgViewBoxParser } from '../../src/ui/SvgViewBoxParser.mjs'
import { FakeViewerPage } from './FakeViewerPage.mjs'

/**
 * Operates the board view of the app with opened documents of any format,
 * without a browser.
 */
export class FakeBoardApp {
    #state
    #viewer

    /**
     * @param {{ id: string, documentModel: object }[]} documents Opened documents.
     * @param {{ translate?: (key: string) => string }} [options] Options of the views, such as another language.
     */
    constructor(documents, options = {}) {
        this.#viewer = new FakeViewerPage(documents, {}, options)
        this.#state = new AppState({
            activeView: 'pcb',
            documents,
            parseStatus: 'ready'
        })
        AppControllerPcbStateHandlers.bind(this.#viewer.view, this.#state)
        this.#state.subscribe((snapshot, changedPaths) =>
            this.#viewer.view.render(snapshot, changedPaths)
        )
        this.#viewer.view.render(this.#state.getSnapshot())
    }

    /** @returns {any} Drawing in the page. */
    get drawing() {
        const { drawing } = this.#viewer
        drawing.box = { left: 0, top: 0, width: 800, height: 600 }
        return drawing
    }

    /** @returns {FakeViewerPage} Page with the views. */
    get viewer() {
        return this.#viewer
    }

    /** @returns {object} State of the app. */
    get snapshot() {
        return this.#state.getSnapshot()
    }

    /**
     * Returns the rules that fade or hide kinds of shapes in the drawing.
     * @returns {string}
     */
    get objectRules() {
        return this.drawing
            .querySelectorAll('.pcb-object-opacity-style')
            .map((style) => style.textContent)
            .join('')
    }

    /**
     * Tells whether the drawing shows board at a place. It draws round edges as
     * short lines.
     * @param {number} x Place in millimeters.
     * @param {number} y Place in millimeters.
     * @returns {boolean}
     */
    showsBoard(x, y) {
        const shapes = this.drawing.querySelectorAll('.pcb-board')
        assert.equal(shapes.length, 1)
        assert.equal(shapes[0].getAttribute('fill-rule'), 'evenodd')
        const contours = shapes[0]
            .getAttribute('d')
            .split('M')
            .slice(1)
            .map((contour) =>
                [...contour.matchAll(/(-?[\d.]+) (-?[\d.]+)/gu)].map(
                    (match) => [Number(match[1]), Number(match[2])]
                )
            )
        // Every crossed line changes between board and cutout.
        return (
            contours.flatMap((points) =>
                points.filter(([startX, startY], index) => {
                    const [endX, endY] = points[(index + 1) % points.length]
                    return (
                        startY > y !== endY > y &&
                        x <
                            startX +
                                ((y - startY) * (endX - startX)) /
                                    (endY - startY)
                    )
                })
            ).length %
                2 ===
            1
        )
    }

    /**
     * Changes the state of the app.
     * @param {object} patch Changed fields.
     * @returns {void}
     */
    set(patch) {
        this.#state.patch(patch)
    }

    /**
     * Clicks a side button above the board.
     * @param {'top' | 'bottom'} side Board side.
     * @returns {void}
     */
    turn(side) {
        this.#press(`[data-pcb-view-side="${side}"]`)
    }

    /**
     * Clicks a place of the board.
     * @param {number} x Place in millimeters.
     * @param {number} y Place in millimeters.
     * @returns {string[]} Names of the objects that the sidebar lists for the click.
     */
    click(x, y) {
        this.point('click', x, y)
        return this.listed.map(({ kind }) => kind)
    }

    /**
     * Selects the objects of an area with the measuring tool.
     * @param {[number, number]} from Corner in millimeters.
     * @param {[number, number]} to Opposite corner in millimeters.
     * @returns {{ kind: string, detail: string }[]} Rows of the sidebar for the objects.
     */
    selectArea(from, to) {
        this.#press('[data-pcb-measure-tool="bounds"]')
        this.point('click', ...from)
        this.point('click', ...to)
        this.#press('[data-pcb-measure-action="select"]')
        return this.listed
    }

    /** @returns {{ kind: string, detail: string }[]} Rows of the sidebar for the clicked or selected objects. */
    get listed() {
        return this.#viewer.rail
            .querySelectorAll('[data-pcb-interaction-candidate]')
            .map((row) => ({
                kind: row.querySelector('strong').textContent,
                detail: row.querySelector('span').textContent
            }))
    }

    /**
     * Sends an event of the pointer to a place of the board.
     * @param {'click' | 'mousemove'} type Event type.
     * @param {number} x Place in millimeters.
     * @param {number} y Place in millimeters.
     * @returns {void}
     */
    point(type, x, y) {
        const { drawing } = this
        const { minX, minY, width, height } = SvgViewBoxParser.parse(
            drawing.getAttribute('viewBox')
        )
        const place = PcbBoardFrame.resolve(
            drawing,
            this.snapshot.documentModel
        ).toDrawing({ x, y })
        // Ten pixels are one unit of the drawing.
        drawing.box = {
            left: 0,
            top: 0,
            width: 10 * width,
            height: 10 * height
        }
        drawing.dispatch(type, {
            button: 0,
            buttons: 0,
            clientX: 10 * (place.x - minX),
            clientY: 10 * (place.y - minY)
        })
    }

    /**
     * Presses a button beside the drawing.
     * @param {string} selector Selector of the button.
     * @returns {void}
     */
    #press(selector) {
        this.#viewer.content.querySelector(selector).dispatch('click')
    }
}
