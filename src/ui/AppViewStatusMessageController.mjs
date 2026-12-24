import { ViewerModeClassRenderer } from './ViewerModeClassRenderer.mjs'

/** Time a message stays open when it neither reports an error nor work in progress. */
const NOTE_DURATION_MS = 8000

/** Time a repeated message is gone before it comes back. */
const REPEAT_DELAY_MS = 150

/** Statuses whose message stays until it is closed or replaced. */
const LASTING_STATUSES = new Set(['error', 'loading'])

/**
 * Shows status messages where they can be seen: in a box over the open
 * document, or in the status line of the landing page, which is not displayed
 * while a document is open.
 */
export class AppViewStatusMessageController {
    /** @type {HTMLElement | null} */
    #landingNode

    /** @type {HTMLElement | null} */
    #boxNode

    /** @type {HTMLElement | null} */
    #textNode

    /** @type {HTMLElement | null} */
    #dismissNode

    /** @type {boolean} */
    #isDocumentOpen

    /** @type {ReturnType<typeof setTimeout> | undefined} */
    #timer

    /**
     * @param {Document} documentRef Browser document.
     */
    constructor(documentRef) {
        this.#landingNode = documentRef.querySelector('#statusMessage')
        this.#boxNode = documentRef.querySelector('#viewerStatus')
        this.#textNode = documentRef.querySelector('#viewerStatusMessage')
        this.#dismissNode = documentRef.querySelector('#viewerStatusDismiss')
        this.#isDocumentOpen = false
        this.#timer = undefined
        this.#dismissNode?.addEventListener('click', () => this.#closeBox())
    }

    /**
     * Shows the message of an app state change over the open document. The
     * landing page renders the messages of the app state itself.
     * @param {{ parseStatus: string, statusMessage: string, documentModel: any, earlyDrawing?: any }} snapshot App state snapshot.
     * @param {PropertyKey[][] | null} [changedPaths] Changed state paths, or null when unknown.
     * @returns {void}
     */
    render(snapshot, changedPaths = null) {
        this.#isDocumentOpen = ViewerModeClassRenderer.isViewerMode(snapshot)
        if (!this.#isDocumentOpen) {
            this.#closeBox()
            return
        }

        // A state change names the message even when its text stays the same,
        // so a repeated failure is reported again. Any other change, such as
        // another tab, must not bring back a message that was closed.
        if (
            !changedPaths ||
            changedPaths.some(([root]) => root === 'statusMessage')
        ) {
            this.show(snapshot.statusMessage, snapshot.parseStatus)
        }
    }

    /**
     * Shows one message in the place that is visible right now.
     * @param {string} message Localized message.
     * @param {string} [status] Kind of the message: `ready`, `loading`, or `error`.
     * @returns {void}
     */
    show(message, status = 'ready') {
        const text = String(message || '').trim()

        if (!this.#isDocumentOpen) {
            this.#showOnLandingPage(text)
            return
        }

        const isRepeated = Boolean(text) && this.#textNode?.textContent === text
        this.#closeBox()
        if (!text) return

        if (isRepeated) {
            // The same text put back at once is neither noticed nor announced.
            this.#timer = setTimeout(
                () => this.#openBox(text, status),
                REPEAT_DELAY_MS
            )
            return
        }

        this.#openBox(text, status)
    }

    /**
     * Writes one message into the status line of the landing page.
     * @param {string} text Message text.
     * @returns {void}
     */
    #showOnLandingPage(text) {
        if (!this.#landingNode) return

        this.#landingNode.textContent = text
        this.#landingNode.removeAttribute('hidden')
    }

    /**
     * Opens the box over the document with one message.
     * @param {string} text Message text.
     * @param {string} status Kind of the message.
     * @returns {void}
     */
    #openBox(text, status) {
        if (!this.#boxNode || !this.#textNode) return

        this.#textNode.textContent = text
        this.#boxNode.setAttribute('data-status', status)
        this.#dismissNode?.removeAttribute('hidden')
        if (!LASTING_STATUSES.has(status)) this.#scheduleClose()
    }

    /**
     * Empties the box over the document. The text node stays in the page,
     * because screen readers only announce changes of a node they know.
     * @returns {void}
     */
    #closeBox() {
        clearTimeout(this.#timer)
        if (this.#textNode) this.#textNode.textContent = ''
        this.#boxNode?.removeAttribute('data-status')
        this.#dismissNode?.setAttribute('hidden', 'hidden')
    }

    /**
     * Closes the box after a while, but not while it is pointed at or focused.
     * @returns {void}
     */
    #scheduleClose() {
        this.#timer = setTimeout(() => {
            if (this.#boxNode?.matches?.(':hover, :focus-within')) {
                this.#scheduleClose()
                return
            }
            this.#closeBox()
        }, NOTE_DURATION_MS)
    }
}
