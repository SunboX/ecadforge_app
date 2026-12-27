import { EcadDocumentType } from '../core/ecad/EcadDocumentType.mjs'
import { UiText } from './UiText.mjs'

/** One step up from the displayed sheet, even when the sidebar is hidden. */
export class ParentSheetButton {
    /** @type {HTMLButtonElement | null} */
    #button

    /** @type {(key: string) => string} */
    #translate

    /**
     * @param {Document} documentRef Browser document.
     * @param {(key: string) => string} translate Current locale lookup.
     * @param {() => void} onBack Open the parent of the active sheet.
     */
    constructor(documentRef, translate, onBack) {
        this.#button = documentRef.querySelector('#parentSheetButton')
        this.#translate = translate
        this.#button?.addEventListener('click', () => {
            if (!this.#button.hasAttribute('hidden')) onBack()
        })
    }

    /**
     * @param {{documentModel: object} | null} parentEntry Parent in the active branch, or null outside a subsheet.
     * @returns {void}
     */
    render(parentEntry) {
        if (!this.#button) return
        if (!parentEntry) {
            if (this.#button.hasAttribute('hidden')) return
            this.#button.setAttribute('hidden', '')
            this.#button.removeAttribute('title')
            this.#button.removeAttribute('aria-label')
            return
        }

        const label = UiText.format(this.#translate, 'view.parentSheet', {
            file: EcadDocumentType.fileName(parentEntry.documentModel)
        })
        if (this.#button.getAttribute('title') === label) return
        this.#button.removeAttribute('hidden')
        this.#button.setAttribute('title', label)
        this.#button.setAttribute('aria-label', label)
    }
}
