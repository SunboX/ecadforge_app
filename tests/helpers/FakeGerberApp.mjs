import { AppControllerPcbStateHandlers } from '../../src/AppControllerPcbStateHandlers.mjs'
import { AppState } from '../../src/core/AppState.mjs'
import { PcbBoardFrame } from '../../src/core/PcbBoardFrame.mjs'
import { SvgViewBoxParser } from '../../src/ui/SvgViewBoxParser.mjs'
import { FakeGerberPackage } from './FakeGerberPackage.mjs'
import { FakeViewerPage } from './FakeViewerPage.mjs'

/**
 * Operates the app with opened Gerber packages, without a browser. Files are
 * called by the part of their name that tells the layer, such as `F_Cu`.
 */
export class FakeGerberApp {
    #state
    #viewer

    /**
     * @param {{ id: string, documentModel: object }[]} documents Opened documents.
     */
    constructor(documents) {
        this.#viewer = new FakeViewerPage(documents)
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

    /**
     * Opens packages. The parser reads their files like those of a user.
     * @param {{ [id: string]: { [path: string]: string } }} [packages] Files by path, for each document id.
     * @returns {Promise<FakeGerberApp>}
     */
    static async open(packages = { board: FakeGerberPackage.FILES }) {
        const documents = []
        for (const [id, files] of Object.entries(packages)) {
            const [{ documentModel }] = await FakeViewerPage.open(files)
            documents.push({ id, documentModel })
        }
        return new FakeGerberApp(documents)
    }

    /** @returns {any} Drawing in the page. */
    get drawing() {
        const { drawing } = this.#viewer
        drawing.box = { left: 0, top: 0, width: 800, height: 600 }
        return drawing
    }

    /**
     * Returns what a user sees of the package.
     * @returns {{ mode: string, side: string, button: string, files: string, marked: string }} Kind and side of the drawing, pressed side button, drawn files, and marked rows of the project sidebar.
     */
    get shown() {
        const { drawing } = this
        const hiding = drawing
            .querySelectorAll('.pcb-layer-visibility-style')
            .map((style) => style.textContent)
            .join('')
        const files = drawing
            .querySelectorAll('.gerber-layer')
            .filter(
                (layer) =>
                    !hiding.includes(
                        `[data-layer-id='${layer.getAttribute('data-layer-id')}']`
                    )
            )
            .map((layer) => layer.getAttribute('data-file-name'))

        return {
            mode: drawing.getAttribute('data-render-mode'),
            side: drawing.getAttribute('data-render-side'),
            button: this.#viewer.content
                .querySelector('[data-pcb-view-side][aria-pressed="true"]')
                .getAttribute('data-pcb-view-side'),
            files: FakeGerberApp.#names(files),
            marked: FakeGerberApp.#names(
                this.#rail('project')
                    .querySelectorAll(
                        '[data-gerber-render-mode][aria-pressed="true"]'
                    )
                    .map((row) => row.querySelector('strong').textContent)
            )
        }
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
     * Returns the part of the board in view.
     * @returns {{ minX: number, minY: number, maxX: number, maxY: number }} Bounds in millimeters.
     */
    get section() {
        const { drawing } = this
        const { minX, minY, width, height } = SvgViewBoxParser.parse(
            drawing.getAttribute('viewBox')
        )
        return PcbBoardFrame.resolve(
            drawing,
            this.#state.getSnapshot().documentModel
        ).boundsToBoard({ x: minX, y: minY, width, height })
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
     * Clicks a file in the project sidebar.
     * @param {string} name Name of the file.
     * @param {object} [event] Fields of the click, such as pressed keys.
     * @returns {void}
     */
    choose(name, event = {}) {
        this.#rail('project')
            .querySelectorAll('[data-gerber-render-mode="separated"]')
            .find(
                (row) =>
                    FakeGerberApp.#names([
                        row.querySelector('strong').textContent
                    ]) === name
            )
            .dispatch('click', event)
    }

    /**
     * Clicks the row of the whole board in the project sidebar.
     * @returns {void}
     */
    chooseBoard() {
        this.#rail('project')
            .querySelector('[data-gerber-render-mode="composite"]')
            .dispatch('click')
    }

    /**
     * Clicks a button of the layer list.
     * @param {'only' | 'toggle'} action Button of a row.
     * @param {string} names Files that the row stands for.
     * @returns {void}
     */
    pressLayer(action, names) {
        this.#rail('layers')
            .querySelectorAll(`[data-pcb-layer-action="${action}"]`)
            .find(
                (button) =>
                    FakeGerberApp.#names(
                        JSON.parse(button.getAttribute('data-pcb-layer-keys'))
                    ) === names
            )
            .dispatch('click')
    }

    /**
     * Clicks a preset of the layer list.
     * @param {string} preset Name of the preset.
     * @returns {void}
     */
    pressPreset(preset) {
        this.#rail('layers')
            .querySelector(`[data-pcb-layer-preset="${preset}"]`)
            .dispatch('click')
    }

    /**
     * Presses a key while the board has the focus.
     * @param {string} key Key.
     * @returns {void}
     */
    pressKey(key) {
        this.#viewer.page.body.dispatch('keydown', { key })
    }

    /**
     * Clicks a side button above the board.
     * @param {'top' | 'bottom'} side Board side.
     * @returns {void}
     */
    turn(side) {
        this.#viewer.content
            .querySelector(`[data-pcb-view-side="${side}"]`)
            .dispatch('click')
    }

    /**
     * Clicks a place of the board.
     * @param {number} x Place in millimeters.
     * @param {number} y Place in millimeters.
     * @returns {string} Kinds of the objects that the sidebar lists for the click.
     */
    click(x, y) {
        const { drawing } = this
        const { minX, minY, width, height } = SvgViewBoxParser.parse(
            drawing.getAttribute('viewBox')
        )
        const place = PcbBoardFrame.resolve(
            drawing,
            this.#state.getSnapshot().documentModel
        ).toDrawing({ x, y })
        // Ten pixels are a millimeter.
        const box = { left: 0, top: 0, width: 10 * width, height: 10 * height }
        drawing.box = box
        drawing.dispatch('click', {
            button: 0,
            clientX: 10 * (place.x - minX),
            clientY: 10 * (place.y - minY)
        })
        return this.#viewer.rail
            .querySelectorAll('[data-pcb-interaction-candidate] strong')
            .map((kind) => kind.textContent)
            .join(' ')
    }

    /**
     * Zooms into a place of the drawing until it is about three times as large.
     * @returns {void}
     */
    zoomIn() {
        const { drawing } = this
        for (let step = 0; step < 36; step += 1) {
            drawing.dispatch('wheel', {
                deltaY: -1,
                clientX: 250,
                clientY: 420
            })
        }
    }

    /**
     * Opens a tab of the sidebar.
     * @param {string} tab Name of the tab.
     * @returns {any} Sidebar.
     */
    #rail(tab) {
        if (this.#state.getSnapshot().activeSidebarTab !== tab) {
            this.set({ activeSidebarTab: tab })
        }
        return this.#viewer.rail
    }

    /**
     * Shortens paths to the names of the layers, in the order of the package.
     * Files with other names come first.
     * @param {string[]} paths Paths or labels.
     * @returns {string}
     */
    static #names(paths) {
        const order = Object.keys(FakeGerberPackage.FILES)
        return [...paths]
            .sort(
                (left, right) =>
                    order.indexOf(left) - order.indexOf(right) ||
                    left.localeCompare(right)
            )
            .map((path) => path.replace(/^.*\/board-|\.\w+$/g, ''))
            .join(' ')
    }
}
