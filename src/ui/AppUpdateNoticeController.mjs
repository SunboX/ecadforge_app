/**
 * Shows next to the version number that a newer version is available, for as
 * long as the page stays on the older one.
 */
export class AppUpdateNoticeController {
    /** @type {HTMLElement | null} */
    #noticeNode

    /** @type {HTMLElement | null} */
    #reloadNode
    #onAvailable
    #available = false

    /**
     * @param {Document} documentRef Browser document.
     * @param {() => void} [onAvailable] Called once when an update first appears.
     */
    constructor(documentRef, onAvailable) {
        this.#onAvailable = onAvailable
        this.#noticeNode = documentRef.querySelector('#appUpdate')
        this.#reloadNode = documentRef.querySelector('#appUpdateReload')
    }

    /**
     * Calls back when the visitor asks for the new version.
     * @param {() => void} callback Click callback.
     * @returns {void}
     */
    bindReload(callback) {
        this.#reloadNode?.addEventListener('click', () => callback())
    }

    /**
     * Shows or hides the notice.
     * @param {boolean} isAvailable Whether a newer version is available.
     * @returns {void}
     */
    setAvailable(isAvailable) {
        if (isAvailable) this.#noticeNode?.removeAttribute('hidden')
        else this.#noticeNode?.setAttribute('hidden', 'hidden')
        if (this.#noticeNode && isAvailable && !this.#available)
            this.#onAvailable?.()
        this.#available = isAvailable
    }
}
