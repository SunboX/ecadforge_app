/** Class of the viewer stage while the sidebar of the 3D view is hidden. */
const COLLAPSED_CLASS = 'is-scene-3d-controls-collapsed'

/** Attribute of both buttons, its value is the action of the button. */
const ACTION_ATTRIBUTE = 'data-scene-3d-controls-action'

/**
 * Hides and shows the sidebar inside the 3D view. The choice is kept in the
 * browser and applies to every board and to later visits. It is a class of the
 * stage, because the 3D view itself is replaced with every other board.
 */
export class Scene3dControlsToggleController {
    /** @type {HTMLElement | null} */
    #stage

    /** @type {{ getItem?: Function, setItem?: Function } | null} */
    #storage

    /**
     * @param {Document} documentRef Browser document.
     * @param {{ storage?: Storage | null }} [options] Browser storage.
     */
    constructor(documentRef, { storage = null } = {}) {
        this.#stage = documentRef.querySelector('#viewerStage')
        this.#storage = storage
        if (!this.#stage) return

        this.#apply(this.#readStoredChoice())
        this.#stage.addEventListener('click', (event) =>
            this.#handleClick(event)
        )
    }

    /**
     * Storage key of the choice.
     * @returns {string}
     */
    static get STORAGE_KEY() {
        return 'ecadforge.scene3dControlsCollapsed'
    }

    /**
     * Hides or shows the sidebar when one of its two buttons is pressed.
     * @param {MouseEvent} event Click event.
     * @returns {void}
     */
    #handleClick(event) {
        const button = event.target?.closest?.(`[${ACTION_ATTRIBUTE}]`)
        if (!button) return

        const isCollapsed = button.getAttribute(ACTION_ATTRIBUTE) === 'hide'
        this.#apply(isCollapsed)
        this.#storeChoice(isCollapsed)
        // The pressed button is gone now, so the other one takes the focus.
        this.#stage
            .querySelector(
                `[${ACTION_ATTRIBUTE}="${isCollapsed ? 'show' : 'hide'}"]`
            )
            ?.focus()
    }

    /**
     * Lets the stylesheet hide or show the sidebar.
     * @param {boolean} isCollapsed Whether the sidebar is hidden.
     * @returns {void}
     */
    #apply(isCollapsed) {
        this.#stage.classList.toggle(COLLAPSED_CLASS, isCollapsed)
    }

    /**
     * Reads the choice of an earlier visit. The sidebar is shown by default.
     * @returns {boolean}
     */
    #readStoredChoice() {
        try {
            return (
                this.#storage?.getItem?.(
                    Scene3dControlsToggleController.STORAGE_KEY
                ) === 'true'
            )
        } catch (_error) {
            return false
        }
    }

    /**
     * Keeps the choice for later visits.
     * @param {boolean} isCollapsed Whether the sidebar is hidden.
     * @returns {void}
     */
    #storeChoice(isCollapsed) {
        try {
            this.#storage?.setItem?.(
                Scene3dControlsToggleController.STORAGE_KEY,
                String(isCollapsed)
            )
        } catch (_error) {
            // The choice still applies until the page is closed.
        }
    }
}
