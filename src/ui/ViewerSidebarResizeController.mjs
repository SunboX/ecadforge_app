/** Custom property that holds the chosen width of the sidebar column. */
const WIDTH_PROPERTY = '--viewer-sidebar-width'

/** Class of the handle while it is dragged. */
const DRAGGING_CLASS = 'is-dragging'

/** Narrowest sidebar in pixels that still shows its lists and fields. */
const MIN_SIDEBAR_WIDTH = 320

/** Pixels that always stay for the drawing and the gap beside the sidebar. */
const RESERVED_VIEW_WIDTH = 340

/** Pixels that one press of an arrow key moves the handle. */
const KEY_STEP = 16

/**
 * Lets the user drag the edge between the viewer sidebar and the drawing. The
 * chosen width is kept in the browser and applies to later visits as well.
 * Without a chosen width the stylesheet decides.
 */
export class ViewerSidebarResizeController {
    /** @type {HTMLElement | null} */
    #stage

    /** @type {HTMLElement | null} */
    #sidebar

    /** @type {HTMLElement | null} */
    #handle

    /** @type {{ getItem?: Function, setItem?: Function, removeItem?: Function } | null} */
    #storage

    /** @type {{ pointerId: number, startX: number, startWidth: number, hasMoved: boolean } | null} */
    #drag

    /**
     * @param {Document} documentRef Browser document.
     * @param {{ storage?: Storage | null, ResizeObserver?: typeof ResizeObserver }} [options] Browser storage and the observer that reports layout changes.
     */
    constructor(
        documentRef,
        { storage = null, ResizeObserver = globalThis.ResizeObserver } = {}
    ) {
        this.#stage = documentRef.querySelector('#viewerStage')
        this.#sidebar = documentRef.querySelector('#documentRail')
        this.#handle = documentRef.querySelector('#sidebarResizeHandle')
        this.#storage = storage
        this.#drag = null
        if (!this.#stage || !this.#sidebar || !this.#handle) return

        const storedWidth = this.#readStoredWidth()
        if (storedWidth !== null) this.#applyWidth(storedWidth)
        this.#bindHandle()
        if (typeof ResizeObserver !== 'function') return
        const observer = new ResizeObserver(() => this.#describeWidth())
        observer.observe(this.#stage)
        observer.observe(this.#sidebar)
    }

    /**
     * Storage key of the chosen width in pixels.
     * @returns {string}
     */
    static get STORAGE_KEY() {
        return 'ecadforge.sidebarWidth'
    }

    /**
     * Binds pointer and keyboard input of the handle.
     * @returns {void}
     */
    #bindHandle() {
        const listeners = {
            pointerdown: (event) => this.#startDrag(event),
            pointermove: (event) => this.#moveDrag(event),
            pointerup: (event) => this.#endDrag(event),
            // The browser may take the pointer away, for example for a gesture.
            lostpointercapture: (event) => this.#endDrag(event),
            dblclick: () => this.#reset(),
            keydown: (event) => this.#handleKeyDown(event)
        }
        for (const [type, listener] of Object.entries(listeners)) {
            this.#handle.addEventListener(type, listener)
        }
    }

    /**
     * Starts dragging with the main button, a finger, or a pen.
     * @param {PointerEvent} event Pointer event.
     * @returns {void}
     */
    #startDrag(event) {
        if (event.button !== 0 || this.#drag) return
        this.#drag = {
            pointerId: event.pointerId,
            startX: event.clientX,
            startWidth: this.#measureSidebar(),
            hasMoved: false
        }
        // The handle keeps the pointer over the drawing and outside the window.
        this.#handle.setPointerCapture(event.pointerId)
        this.#handle.classList.add(DRAGGING_CLASS)
    }

    /**
     * Lets the edge follow the pointer.
     * @param {PointerEvent} event Pointer event.
     * @returns {void}
     */
    #moveDrag(event) {
        if (event.pointerId !== this.#drag?.pointerId) return
        const distance = event.clientX - this.#drag.startX
        // A click without movement must not turn the default into a choice.
        if (distance === 0 && !this.#drag.hasMoved) return
        this.#drag.hasMoved = true
        this.#applyWidth(this.#drag.startWidth + distance)
    }

    /**
     * Ends dragging and keeps the width that the user sees.
     * @param {PointerEvent} event Pointer event.
     * @returns {void}
     */
    #endDrag(event) {
        if (event.pointerId !== this.#drag?.pointerId) return
        const { hasMoved } = this.#drag
        this.#drag = null
        this.#handle.classList.remove(DRAGGING_CLASS)
        if (hasMoved) this.#storeVisibleWidth()
    }

    /**
     * Moves the edge with the keyboard.
     * @param {KeyboardEvent} event Key event.
     * @returns {void}
     */
    #handleKeyDown(event) {
        if (event.altKey || event.ctrlKey || event.metaKey) return
        const width = {
            ArrowLeft: () => this.#measureSidebar() - KEY_STEP,
            ArrowRight: () => this.#measureSidebar() + KEY_STEP,
            Home: () => MIN_SIDEBAR_WIDTH,
            End: () => this.#maxWidth()
        }[event.key]?.()
        if (width === undefined) return
        event.preventDefault()
        this.#applyWidth(width)
        this.#storeVisibleWidth()
    }

    /**
     * Returns to the width of the stylesheet and forgets the chosen one.
     * @returns {void}
     */
    #reset() {
        this.#stage.style.removeProperty(WIDTH_PROPERTY)
        this.#describeWidth()
        try {
            this.#storage?.removeItem?.(
                ViewerSidebarResizeController.STORAGE_KEY
            )
        } catch (_error) {
            // Storage may be unavailable in restricted browser contexts.
        }
    }

    /**
     * Sets the wanted width. The browser keeps it within the limits, also when
     * the window changes later, so a wide sidebar comes back in a wide window.
     * @param {number} width Wanted width in pixels.
     * @returns {void}
     */
    #applyWidth(width) {
        this.#stage.style.setProperty(
            WIDTH_PROPERTY,
            `clamp(${MIN_SIDEBAR_WIDTH}px, ${Math.round(width)}px, 100% - ${RESERVED_VIEW_WIDTH}px)`
        )
        this.#describeWidth()
    }

    /**
     * Tells assistive technology where the edge is and how far it can go.
     * @returns {void}
     */
    #describeWidth() {
        const width = Math.round(this.#measureSidebar())
        this.#handle.setAttribute('aria-valuemin', String(MIN_SIDEBAR_WIDTH))
        this.#handle.setAttribute('aria-valuemax', String(this.#maxWidth()))
        this.#handle.setAttribute('aria-valuenow', String(width))
        this.#handle.setAttribute('aria-valuetext', `${width} px`)
    }

    /**
     * Returns the width that the sidebar has on the screen.
     * @returns {number}
     */
    #measureSidebar() {
        return this.#sidebar.getBoundingClientRect().width
    }

    /**
     * Returns the widest sidebar that the current window allows.
     * @returns {number}
     */
    #maxWidth() {
        const stageWidth = this.#stage.getBoundingClientRect().width
        return Math.max(
            MIN_SIDEBAR_WIDTH,
            Math.round(stageWidth) - RESERVED_VIEW_WIDTH
        )
    }

    /**
     * Reads the width chosen on an earlier visit.
     * @returns {number | null}
     */
    #readStoredWidth() {
        try {
            const width = Number(
                this.#storage?.getItem?.(
                    ViewerSidebarResizeController.STORAGE_KEY
                )
            )
            return Number.isFinite(width) && width > 0 ? width : null
        } catch (_error) {
            return null
        }
    }

    /**
     * Keeps the visible width for later visits.
     * @returns {void}
     */
    #storeVisibleWidth() {
        try {
            this.#storage?.setItem?.(
                ViewerSidebarResizeController.STORAGE_KEY,
                String(Math.round(this.#measureSidebar()))
            )
        } catch (_error) {
            // The width still applies until the page is closed.
        }
    }
}
