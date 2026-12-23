import { AppView } from '../../src/ui/AppView.mjs'
import { FakePage } from './FakePage.mjs'
import { FakePartDocuments } from './FakePartDocuments.mjs'

const VIEWER = `<main>
    <span id="statusMessage"></span>
    <select id="localeSelect"><option value="en">EN</option></select>
    <div id="viewTabs"></div>
    <div id="viewerStage"><aside id="documentRail"></aside><div id="viewContent" class="viewer-main"></div></div>
</main>`

/**
 * Shows fake files in the views of the app, without a browser.
 */
export class FakeViewerPage {
    /** Board with parts on both sides and nets with special names. */
    static BOARD = FakePartDocuments.board([
        FakeViewerPage.#part('R1', 60, 60, ['1', 'N$1'], ['2', 'A&B <1>']),
        FakeViewerPage.#part('R2', 80, 60, ['1', 'N$1'], ['3', 'GND']),
        FakeViewerPage.#part('C&1', 70, 80, ['3', 'GND'], ['2', 'A&B <1>'], {
            isBottom: true
        })
    ]).replace(
        /\)\s*$/,
        `(net 0 "") (net 1 "N$1") (net 2 "A&B <1>") (net 3 "GND")
        (segment (start 60 60) (end 80 60) (width 0.25) (layer "F.Cu") (net 1))
        (segment (start 60 64) (end 70 80) (width 0.25) (layer "B.Cu") (net 2))
        (via (at 75 75) (size 0.8) (drill 0.4) (layers "F.Cu" "B.Cu") (net 3)))`
    )

    /** Sheet with two parts and a wire between them. */
    static SHEET = FakePartDocuments.sheet([
        { reference: 'U1', place: '(at 50.8 63.5 0)' },
        { reference: 'U2', place: '(at 101.6 63.5 0)' }
    ]).replace(
        /\)\s*$/,
        `(wire (pts (xy 59.69 63.5) (xy 93.98 60.96)) (stroke (width 0) (type default)) (uuid "00000000-0000-4000-8000-000000000001"))
        (label "BUS$1" (at 59.69 63.5 0) (effects (font (size 1.27 1.27))) (uuid "00000000-0000-4000-8000-000000000002")))`
    )

    #snapshot
    #page

    /**
     * @param {{ id: string, documentModel: object }[]} documents Opened documents.
     * @param {object} [state] Fields of the app state.
     * @param {object} [options] Options of the view.
     */
    constructor(documents, state = {}, options = {}) {
        this.#page = new FakePage()
        this.#page.body.innerHTML = VIEWER
        this.content = this.#page.querySelector('#viewContent')
        this.content.box = { left: 0, top: 0, width: 800, height: 600 }
        this.rail = this.#page.querySelector('#documentRail')
        this.view = new AppView(this.#page, { storage: null, ...options })
        this.#snapshot = {
            activeSidebarTab: 'components',
            locale: 'en',
            parseStatus: 'ready',
            statusMessage: '',
            documents,
            hiddenPcbLayers: {},
            hiddenPcbObjects: {},
            pcbObjectOpacities: {},
            selectedPcbComponents: {},
            selectedNets: {},
            ...state
        }
    }

    /**
     * Opens fake files like the app, which freezes their documents.
     * @param {{ [path: string]: string }} files Contents by path.
     * @returns {Promise<{ id: string, documentModel: object }[]>}
     */
    static async open(files) {
        const documents = await FakePartDocuments.open(files)
        for (const { documentModel } of documents) {
            FakeViewerPage.#freeze(documentModel)
        }
        return documents
    }

    /** @returns {FakePage} Page around the views. */
    get page() {
        return this.#page
    }

    /** @returns {object} Shown state. */
    get snapshot() {
        return this.#snapshot
    }

    /** @returns {any} Drawing in the page. */
    get drawing() {
        return this.content.querySelector('.pcb-svg, .schematic-svg')
    }

    /**
     * Shows a state of the app.
     * @param {object} [patch] Changed fields.
     * @returns {void}
     */
    show(patch = {}) {
        this.#snapshot = { ...this.#snapshot, ...patch }
        const { documents, activeDocumentId } = this.#snapshot
        this.#snapshot.documentModel =
            documents.find(({ id }) => id === activeDocumentId)
                ?.documentModel || null
        this.view.render(this.#snapshot)
    }

    /**
     * Returns the views of a page that shows the same state from the start.
     * @returns {{ content: string, rail: string }}
     */
    fresh() {
        const other = new FakeViewerPage(this.#snapshot.documents, {
            ...this.#snapshot
        })
        other.show()
        return other.markup()
    }

    /**
     * Returns what the views show. The order of attributes and the shown part of
     * the drawing do not count.
     * @returns {{ content: string, rail: string }}
     */
    markup() {
        return {
            content: FakeViewerPage.#text(this.content),
            rail: FakeViewerPage.#text(this.rail)
        }
    }

    /**
     * Writes the content of an element with sorted attributes.
     * @param {any} element Element.
     * @returns {string}
     */
    static #text(element) {
        return element.childNodes
            .map((node) => {
                if (!node.attributes) return node.outerHTML
                const attributes = node.attributes
                    .filter(
                        ({ name, value }) =>
                            value !== '' &&
                            !(name === 'viewBox' && node.localName === 'svg')
                    )
                    .map(
                        ({ name, value }) => ` ${name}=${JSON.stringify(value)}`
                    )
                    .sort()
                    .join('')
                return `<${node.localName}${attributes}>${FakeViewerPage.#text(node)}\n`
            })
            .join('')
    }

    /**
     * Writes a part with two pads.
     * @param {string} reference Reference.
     * @param {number} x Place.
     * @param {number} y Place.
     * @param {string[]} first Number and name of the net at the first pad.
     * @param {string[]} second Number and name of the net at the second pad.
     * @param {object} [options] Further options.
     * @returns {string}
     */
    static #part(reference, x, y, first, second, options = {}) {
        const nets = { 1: first, 2: second }
        return FakePartDocuments.footprint({
            reference,
            x,
            y,
            pads: [
                ['1', -1, 0, 0, 1, 0.5],
                ['2', 1, 0, 0, 1, 0.5]
            ],
            ...options
        }).replace(
            /\(pad "([12])" smd [^]*?\(layers [^)]*\)/g,
            (pad, number) =>
                `${pad} (net ${nets[number][0]} "${nets[number][1]}")`
        )
    }

    /**
     * Freezes a document with all of its content.
     * @param {any} value Value.
     * @returns {void}
     */
    static #freeze(value) {
        if (!value || typeof value !== 'object' || Object.isFrozen(value)) {
            return
        }
        Object.freeze(value)
        for (const part of Object.values(value)) FakeViewerPage.#freeze(part)
    }
}
