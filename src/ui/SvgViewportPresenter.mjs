import { SvgViewportGeometry } from './SvgViewportGeometry.mjs'

/** @typedef {import('./SvgViewportGeometry.mjs').SvgViewBox} SvgViewBox */

/** Drawings with more elements take too long to be drawn for every frame. */
const HEAVY_ELEMENT_COUNT = 2000
/** A picture that is enlarged or reduced more than this is drawn anew. */
const MAX_PICTURE_SCALE = 2
/** Pause after which a gesture counts as finished, in milliseconds. */
const REST_DELAY = 140
/** Further pause after which the drawing gives its own layer back. */
const DROP_DELAY = 1500
/** What the parent takes over while the drawing moves inside it. */
const STAGE_STYLES = [
    'backgroundAttachment',
    'backgroundClip',
    'backgroundColor',
    'backgroundImage',
    'backgroundOrigin',
    'backgroundPosition',
    'backgroundRepeat',
    'backgroundSize',
    'borderRadius'
]
/** A drawing with these styles can be moved without being drawn again. */
const LIFTED_STYLES = {
    background: 'none',
    borderColor: 'transparent',
    borderRadius: '0',
    boxShadow: 'none',
    overflow: 'visible',
    transformOrigin: '0 0',
    willChange: 'transform'
}

/**
 * Shows parts of an SVG drawing.
 *
 * With every new viewBox the browser lays out and paints the whole drawing,
 * which takes several frames for large boards and sheets. While somebody drags
 * or zooms such a drawing, only the finished picture is moved and scaled. It is
 * drawn anew as soon as it comes to rest.
 */
export class SvgViewportPresenter {
    /** @type {any} */
    #svg
    /** @type {() => boolean} */
    #canMovePicture
    /** @type {() => void} */
    #onDraw
    /** @type {boolean | null} */
    #isHeavy = null
    /** @type {SvgViewBox | null} */
    #drawnViewBox = null
    /** @type {SvgViewBox | null} */
    #wantedViewBox = null
    /** @type {{ left: number, top: number, width: number, height: number } | null} */
    #clientBox = null
    /** @type {{ stage: any, frame: { left: number, top: number, right: number, bottom: number } } | null} */
    #lift = null
    /** @type {any} */
    #timer = null
    /** @type {any} */
    #sizeObserver

    /**
     * @param {any} svg SVG element.
     * @param {{ canMovePicture?: () => boolean, onDraw?: () => void }} [options] Whether a moved picture is good enough at the moment, and what follows every new viewBox.
     */
    constructor(svg, { canMovePicture = () => true, onDraw = () => {} } = {}) {
        this.#svg = svg
        this.#canMovePicture = canMovePicture
        this.#onDraw = onDraw
        this.#sizeObserver = this.#observeSize()
    }

    /**
     * Tells whether the drawing is not drawn yet where the user sees it.
     * @returns {boolean}
     */
    get isMoving() {
        return this.#wantedViewBox !== this.#drawnViewBox
    }

    /**
     * Tells whether the parent shows nothing but the drawing. All room beside a
     * picture that was made smaller belongs to the drawing then.
     * @returns {boolean}
     */
    get fillsParent() {
        return Boolean(this.#lift || this.#findStage())
    }

    /**
     * Resolves where a viewBox would be in the window.
     * @param {SvgViewBox} viewBox Shown part of the drawing.
     * @returns {{ left: number, top: number, scaleX: number, scaleY: number } | null}
     */
    geometry(viewBox) {
        return this.#resolve(this.#readClientBox(), viewBox)
    }

    /**
     * Draws a part of the drawing at once.
     * @param {SvgViewBox} viewBox Part to show.
     * @returns {void}
     */
    show(viewBox) {
        this.#draw(viewBox)
    }

    /**
     * Shows a part of the drawing as one of many steps of a gesture.
     * @param {SvgViewBox} viewBox Part to show.
     * @returns {void}
     */
    move(viewBox) {
        if (!this.#movesPicture()) {
            this.#draw(viewBox)
        } else if (!this.#lift) {
            this.#liftUp()
            this.#draw(viewBox)
        } else {
            this.#movePicture(viewBox)
        }
        this.#waitForRest()
    }

    /**
     * Draws the part that the picture was moved to.
     * @returns {void}
     */
    settle() {
        if (this.isMoving) this.#draw(this.#wantedViewBox)
        this.#clientBox = null
    }

    /**
     * Finishes everything that is still open.
     * @returns {void}
     */
    dispose() {
        this.#sizeObserver?.disconnect()
        globalThis.clearTimeout(this.#timer)
        this.settle()
        this.#dropDown()
    }

    /**
     * Ends the running step whenever the drawing gets another size, as in
     * fullscreen. Its picture and its known place belong to the size before.
     * @returns {any} Observer, or null in pages without one.
     */
    #observeSize() {
        const Observer = this.#svg.ownerDocument?.defaultView?.ResizeObserver
        if (!Observer) return null

        let isKnown = false
        const observer = new Observer(() => {
            // The first call only tells the present size.
            if (isKnown) this.settle()
            isKnown = true
        })
        observer.observe(this.#svg)
        return observer
    }

    /**
     * Returns the place of the drawing in the window. It is read only once per
     * gesture, because reading it in between makes the browser lay out the
     * drawing each time. The picture is never moved before.
     * @returns {{ left: number, top: number, width: number, height: number }}
     */
    #readClientBox() {
        if (!this.#clientBox) {
            const { left, top, width, height } =
                this.#svg.getBoundingClientRect()
            this.#clientBox = { left, top, width, height }
            this.#waitForRest()
        }
        return this.#clientBox
    }

    /**
     * Writes a viewBox, which makes the browser draw it.
     * @param {SvgViewBox} viewBox Part to show.
     * @returns {void}
     */
    #draw(viewBox) {
        const isMoved = this.isMoving
        this.#wantedViewBox = { ...viewBox }
        this.#drawnViewBox = this.#wantedViewBox
        if (isMoved) this.#svg.style.transform = ''
        this.#svg.setAttribute(
            'viewBox',
            [viewBox.x, viewBox.y, viewBox.width, viewBox.height]
                .map((value) => SvgViewportPresenter.#formatNumber(value))
                .join(' ')
        )
        this.#onDraw()
    }

    /**
     * Moves the finished picture to where another viewBox shows it.
     * @param {SvgViewBox} viewBox Part to show.
     * @returns {void}
     */
    #movePicture(viewBox) {
        const { frame } = this.#lift
        const { width, height } = this.#readClientBox()
        const box = {
            left: frame.left,
            top: frame.top,
            width: width - frame.left - frame.right,
            height: height - frame.top - frame.bottom
        }
        const drawn = this.#resolve(box, this.#drawnViewBox)
        const wanted = this.#resolve(box, viewBox)
        const scale = wanted?.scaleX / drawn?.scaleX
        // The comparisons are also false without a place to draw in.
        if (
            !(scale <= MAX_PICTURE_SCALE && scale >= 1 / MAX_PICTURE_SCALE) ||
            Math.abs(wanted.scaleY / drawn.scaleY / scale - 1) > 1e-6
        ) {
            this.#draw(viewBox)
            return
        }

        const left =
            wanted.left -
            viewBox.x * wanted.scaleX -
            scale * (drawn.left - this.#drawnViewBox.x * drawn.scaleX)
        const top =
            wanted.top -
            viewBox.y * wanted.scaleY -
            scale * (drawn.top - this.#drawnViewBox.y * drawn.scaleY)
        this.#wantedViewBox = { ...viewBox }
        this.#svg.style.transform =
            'translate(' + left + 'px, ' + top + 'px) scale(' + scale + ')'
    }

    /**
     * Tells whether the picture has to be moved because drawing takes too long.
     * @returns {boolean}
     */
    #movesPicture() {
        this.#isHeavy ??=
            // Embedded pictures are decoded again for every size.
            Boolean(this.#svg.querySelector?.('image')) ||
            this.#svg.getElementsByTagName?.('*').length > HEAVY_ELEMENT_COUNT
        return this.#isHeavy && this.#canMovePicture() && this.fillsParent
    }

    /**
     * Finds the parent that can clip the drawing in its place.
     * @returns {any} Parent, or null when it has another size.
     */
    #findStage() {
        const stage = this.#svg.parentElement
        const outer = stage?.getBoundingClientRect()
        const inner = this.#svg.getBoundingClientRect()
        return outer &&
            ['left', 'top', 'width', 'height'].every(
                (side) => Math.abs(outer[side] - inner[side]) < 1
            )
            ? stage
            : null
    }

    /**
     * Puts the drawing on a layer of its own that reaches beyond its box, so
     * that parts from outside come into view when it is moved. Its parent shows
     * the background and the frame meanwhile and cuts it off.
     * @returns {void}
     */
    #liftUp() {
        const stage = this.#findStage()
        // The drawing is about to change, which makes reading expensive.
        this.#readClientBox()
        const style = this.#svg.ownerDocument.defaultView.getComputedStyle(
            this.#svg
        )
        const frame = {
            left: parseFloat(style.borderLeftWidth) || 0,
            top: parseFloat(style.borderTopWidth) || 0,
            right: parseFloat(style.borderRightWidth) || 0,
            bottom: parseFloat(style.borderBottomWidth) || 0
        }
        const shadows = [
            'inset 0 0 0 ' + frame.top + 'px ' + style.borderTopColor,
            style.boxShadow
        ]
        const stageStyles = {
            ...Object.fromEntries(
                STAGE_STYLES.map((name) => [name, style[name]])
            ),
            boxShadow: shadows
                .filter((shadow) => shadow && shadow !== 'none')
                .join(', '),
            overflow: 'hidden'
        }
        this.#lift = { stage, frame }
        Object.assign(stage.style, stageStyles)
        Object.assign(this.#svg.style, LIFTED_STYLES)
    }

    /**
     * Makes the drawing a normal part of the page again.
     * @returns {void}
     */
    #dropDown() {
        if (!this.#lift) return

        const { stage } = this.#lift
        this.#lift = null
        for (const name of [...STAGE_STYLES, 'boxShadow', 'overflow']) {
            stage.style[name] = ''
        }
        for (const name of Object.keys(LIFTED_STYLES)) {
            this.#svg.style[name] = ''
        }
    }

    /**
     * Waits until no further step of a gesture follows.
     * @returns {void}
     */
    #waitForRest() {
        globalThis.clearTimeout(this.#timer)
        this.#timer = globalThis.setTimeout(() => {
            this.settle()
            if (!this.#lift) return
            this.#timer = globalThis.setTimeout(
                () => this.#dropDown(),
                DROP_DELAY
            )
        }, REST_DELAY)
    }

    /**
     * Resolves the place of a viewBox inside a box.
     * @param {{ left: number, top: number, width: number, height: number }} box Box.
     * @param {SvgViewBox} viewBox Shown part of the drawing.
     * @returns {{ left: number, top: number, scaleX: number, scaleY: number } | null}
     */
    #resolve(box, viewBox) {
        return SvgViewportGeometry.resolve(
            box,
            viewBox,
            this.#svg.getAttribute('preserveAspectRatio')
        )
    }

    /**
     * Formats one viewBox number without noisy floating-point tails.
     * @param {number} value Number.
     * @returns {string}
     */
    static #formatNumber(value) {
        return String(Number(value.toFixed(4)))
    }
}
