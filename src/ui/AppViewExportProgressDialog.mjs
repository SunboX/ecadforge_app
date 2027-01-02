/**
 * Renders a modal progress dialog for long-running exports.
 */
export class AppViewExportProgressDialog {
    /** @type {Document} */
    #document
    #onLoadingChange

    /** @type {HTMLElement | null} */
    #node

    /** @type {HTMLElement | null} */
    #titleNode

    /** @type {HTMLElement | null} */
    #messageNode

    /** @type {HTMLProgressElement | null} */
    #progressNode

    /** @type {number | undefined | null} Percent, undefined while indeterminate, null while closed. */
    #percent = null

    /**
     * @param {Document} documentRef Browser document.
     * @param {{ onLoadingChange?: (visible: boolean, fraction?: number) => void }} [options] Reports the displayed share from zero to one when known.
     */
    constructor(documentRef, options = {}) {
        this.#document = documentRef
        this.#onLoadingChange = options.onLoadingChange
        this.#node = null
        this.#titleNode = null
        this.#messageNode = null
        this.#progressNode = null
    }

    /**
     * Shows the export progress dialog.
     * @param {{ title?: string, message?: string, value?: number }} progress Initial progress state.
     * @returns {void}
     */
    show(progress = {}) {
        this.update(progress)
    }

    /**
     * Updates the visible progress state.
     * @param {{ title?: string, message?: string, value?: number }} progress Progress update.
     * @returns {void}
     */
    update(progress = {}) {
        if (!this.#node) {
            this.#create()
        }

        const title = String(progress.title || '')
        if (title && this.#titleNode) {
            this.#titleNode.textContent = title
        }

        if (this.#messageNode) {
            this.#messageNode.textContent = String(progress.message || '')
        }

        const percent = AppViewExportProgressDialog.#clampProgress(
            progress.value
        )
        if (percent === this.#percent) return
        this.#percent = percent
        if (percent === undefined) {
            this.#progressNode.removeAttribute('value')
            this.#progressNode.removeAttribute('aria-valuenow')
            this.#onLoadingChange?.(true)
        } else {
            this.#progressNode.value = percent
            this.#progressNode.setAttribute('aria-valuenow', String(percent))
            this.#onLoadingChange?.(true, percent / 100)
        }
    }

    /**
     * Hides and removes the progress dialog.
     * @returns {void}
     */
    hide() {
        if (!this.#node) return
        this.#node.remove?.()
        this.#node = null
        this.#titleNode = null
        this.#messageNode = null
        this.#progressNode = null
        this.#percent = null
        this.#onLoadingChange?.(false)
    }

    /**
     * Creates the dialog DOM.
     * @returns {void}
     */
    #create() {
        const node = this.#document.createElement('div')
        const panel = this.#document.createElement('div')
        const title = this.#document.createElement('h2')
        const message = this.#document.createElement('p')
        const progress = this.#document.createElement('progress')

        node.classList.add('export-progress-dialog')
        node.setAttribute('role', 'dialog')
        node.setAttribute('aria-modal', 'true')
        node.setAttribute('aria-labelledby', 'export-progress-title')

        panel.classList.add('export-progress-dialog__panel')
        title.classList.add('export-progress-dialog__title')
        title.setAttribute('id', 'export-progress-title')
        title.setAttribute('data-export-progress-title', 'true')
        message.classList.add('export-progress-dialog__message')
        message.setAttribute('data-export-progress-message', 'true')
        progress.classList.add('export-progress-dialog__bar')
        progress.setAttribute('data-export-progress-bar', 'true')
        progress.setAttribute('role', 'progressbar')
        progress.setAttribute('aria-valuemin', '0')
        progress.setAttribute('aria-valuemax', '100')
        progress.max = 100

        panel.appendChild(title)
        panel.appendChild(message)
        panel.appendChild(progress)
        node.appendChild(panel)
        this.#registerFakeSelector(node, '[data-export-progress-title]', title)
        this.#registerFakeSelector(
            node,
            '[data-export-progress-message]',
            message
        )
        this.#registerFakeSelector(node, '[data-export-progress-bar]', progress)
        this.#document.body?.appendChild(node)

        this.#node = node
        this.#titleNode = title
        this.#messageNode = message
        this.#progressNode = progress
    }

    /**
     * Registers child selectors on lightweight test fakes when available.
     * @param {HTMLElement} node Root node.
     * @param {string} selector Child selector.
     * @param {HTMLElement} child Child node.
     * @returns {void}
     */
    #registerFakeSelector(node, selector, child) {
        node.registerChild?.(selector, child)
    }

    /**
     * Clamps a progress value to the progress element range.
     * @param {number | undefined} value Candidate progress value.
     * @returns {number | undefined} Displayed percentage or no estimate.
     */
    static #clampProgress(value) {
        if (!Number.isFinite(value)) return undefined
        return Math.min(Math.max(Math.round(value), 0), 100)
    }
}
