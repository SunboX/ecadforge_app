import { ViewerModeClassRenderer } from './ViewerModeClassRenderer.mjs'

/** Body class that lets the open document fill the window. */
const FULLSCREEN_CLASS = 'is-viewer-fullscreen'

/**
 * Lets the open document fill the screen. The whole page enters the browser's
 * fullscreen mode, so that messages and dialogs outside the viewer stay
 * visible, and a body class takes away everything around the document. Where a
 * browser has no fullscreen mode for pages, as on the iPhone, or refuses it,
 * the document fills the window instead.
 */
export class ViewerFullscreenController {
    /** @type {Document} */
    #document

    /** @type {HTMLButtonElement | null} */
    #button

    /** @type {HTMLElement | null} */
    #labelNode

    /** @type {(key: string) => string} */
    #translate

    /** @type {boolean} */
    #isActive

    /**
     * @param {Document} documentRef Browser document.
     * @param {{ translate: (key: string) => string }} options Translation of the button texts.
     */
    constructor(documentRef, { translate }) {
        this.#document = documentRef
        this.#button = documentRef.querySelector('#fullscreenToggle')
        this.#labelNode = documentRef.querySelector('#fullscreenToggleLabel')
        this.#translate = translate
        this.#isActive = false
        this.#button?.addEventListener('click', () => this.toggle())
        documentRef.addEventListener('fullscreenchange', () =>
            this.#handleFullscreenChange()
        )
        documentRef.addEventListener('keydown', (event) =>
            this.#handleKeyDown(event)
        )
    }

    /**
     * Whether the open document fills the screen or the window.
     * @returns {boolean}
     */
    get isActive() {
        return this.#isActive
    }

    /**
     * Leaves fullscreen when no document is open any more, because the landing
     * page has no button to leave it.
     * @param {{ documentModel: any, earlyDrawing?: any }} snapshot App state snapshot.
     * @returns {void}
     */
    render(snapshot) {
        if (this.#isActive && !ViewerModeClassRenderer.isViewerMode(snapshot)) {
            void this.leave()
        }
    }

    /**
     * Switches between the page and the filled screen.
     * @returns {Promise<void>}
     */
    toggle() {
        return this.#isActive ? this.leave() : this.enter()
    }

    /**
     * Fills the screen with the open document.
     * @returns {Promise<void>}
     */
    async enter() {
        this.#setActive(true)
        const root = this.#document.documentElement
        if (typeof root.requestFullscreen !== 'function') return
        try {
            await root.requestFullscreen({ navigationUI: 'hide' })
        } catch (_error) {
            // The browser refused, so the document fills the window only.
            return
        }
        // The user may have left again before the browser had answered.
        if (!this.#isActive) await this.#exitBrowserFullscreen()
    }

    /**
     * Returns to the page around the open document.
     * @returns {Promise<void>}
     */
    async leave() {
        this.#setActive(false)
        await this.#exitBrowserFullscreen()
    }

    /**
     * Ends the browser's fullscreen mode if it is on.
     * @returns {Promise<void>}
     */
    async #exitBrowserFullscreen() {
        if (!this.#document.fullscreenElement) return
        try {
            await this.#document.exitFullscreen()
        } catch (_error) {
            // It has already ended, for example with the Escape key.
        }
    }

    /**
     * Follows the browser when its fullscreen mode ends without the button.
     * @returns {void}
     */
    #handleFullscreenChange() {
        if (!this.#document.fullscreenElement) this.#setActive(false)
    }

    /**
     * Lets Escape leave a document that only fills the window. In fullscreen
     * mode the browser handles the key itself, and an open dialog comes first.
     * @param {KeyboardEvent} event Key event.
     * @returns {void}
     */
    #handleKeyDown(event) {
        if (event.key !== 'Escape' || event.defaultPrevented) return
        if (!this.#isActive || this.#document.fullscreenElement) return
        if (this.#document.querySelector('dialog[open]')) return
        void this.leave()
    }

    /**
     * Updates the layout and names what the button does next. The translation
     * keys stay in the markup, so a change of the language renames it too.
     * @param {boolean} isActive Whether the document fills the screen.
     * @returns {void}
     */
    #setActive(isActive) {
        if (isActive === this.#isActive) return
        this.#isActive = isActive
        this.#document.body.classList.toggle(FULLSCREEN_CLASS, isActive)

        const key = isActive ? 'view.fullscreenExit' : 'view.fullscreenEnter'
        const label = this.#translate(key)
        if (this.#labelNode) {
            this.#labelNode.setAttribute('data-i18n', key)
            this.#labelNode.textContent = label
        }
        this.#button?.setAttribute('data-i18n-attr', `title:${key}`)
        this.#button?.setAttribute('title', label)
    }
}
