import { ProgressFill } from './ProgressFill.mjs'
import { ProgressGlide } from './ProgressGlide.mjs'
import { ViewerModeClassRenderer } from './ViewerModeClassRenderer.mjs'

/** Milliseconds between two numbers while the bar moves on by itself. */
const TICK = 100

/** Shows the most recently started operation that still has work to do. */
export class LoadActivityIndicator {
    #node
    #home
    #content
    #scrollingTabs
    #detail
    #label
    #bar
    #fill
    #now
    #onLoadingChange
    #loading = false
    #reportedFraction
    #locale
    #numberFormat
    #counter
    #translate
    #jobs = new Map()
    #fallback = ''
    #isLandingLoad = false
    #isViewerOpen = false
    #hasScrolled = false

    /** @type {ProgressGlide | null} Movement that the bar shows. */
    #glide = null

    /** Requests for the next picture and for the one after a while. */
    #frame = 0
    #timer = 0

    /**
     * @param {HTMLElement} node Persistent indicator outside the viewer panels.
     * @param {(key: string) => string} translate UI translator.
     * @param {() => number} [now] Clock in milliseconds.
     * @param {(loading: boolean, fraction?: number) => void} [onLoadingChange] Work and its visible progress.
     */
    constructor(
        node,
        translate,
        now = () => performance.now(),
        onLoadingChange
    ) {
        this.#onLoadingChange = onLoadingChange
        this.#node = node
        this.#home = node.parentElement
        this.#content = node.ownerDocument?.getElementById('viewContent')
        // Below this width the tabs scroll and the indicator between them too.
        this.#scrollingTabs =
            node.ownerDocument?.defaultView?.matchMedia?.('(max-width: 860px)')
        this.#detail = node.querySelector('[data-load-detail]')
        this.#label = node.querySelector('[data-load-label]')
        this.#counter = node.querySelector('[data-load-count]')
        this.#bar = node.querySelector('progress')
        this.#fill = new ProgressFill(node.querySelector('[data-load-fill]'))
        this.#translate = translate
        this.#now = now
    }

    /**
     * Tracks loading before a parser or renderer can report its own progress.
     * @param {string} message Localized status, or an empty string when idle.
     */
    setFallback(message) {
        if (this.#fallback === message) return
        this.#fallback = message
        this.#render()
    }

    /**
     * Starts an independent activity. Late callbacks cannot reopen a finished job.
     * @param {string} key Initial translation key.
     * @param {'import' | 'scene'} [operation] Overall work represented by the bar.
     * @returns {{update: Function, finish: Function}} Scoped progress callbacks.
     */
    start(key, operation = 'import') {
        const id = Symbol()
        const glide = new ProgressGlide()
        const update = (key, completed, total, detail, fraction, pace) => {
            const job = this.#jobs.get(id)
            if (!job || job.finished) return
            Object.assign(job, { key, completed, total, detail })
            // A step without a fraction only has another name.
            if (fraction !== undefined) {
                job.isMeasured = true
                job.fraction = Math.max(job.fraction, Math.min(1, fraction))
                glide.report(job.fraction, pace, this.#now())
            }
            this.#render()
        }
        this.#jobs.set(id, {
            key,
            operation,
            fraction: 0,
            isMeasured: false,
            glide
        })
        this.#render()
        return {
            update,
            finish: () => {
                const job = this.#jobs.get(id)
                if (!job || job.finished) return
                const remove = () => {
                    if (this.#jobs.delete(id)) this.#render()
                }
                if (job.fraction === 1) {
                    job.finished = true
                    this.#reportLoading()
                    setTimeout(remove, 550)
                } else remove()
            }
        }
    }

    /** Moves the visible indicator beside the active loading message, or into the viewer toolbar during background work. The landing page hides the whole viewer, so a load that starts there is shown below its opening controls. */
    place() {
        // The search passes every element of a drawing.
        if (!this.#node.hidden) this.#place()
    }

    /** Puts the indicator into its current place. */
    #place() {
        if (!this.#content) return
        const host =
            this.#node.ownerDocument?.querySelector?.(
                'body:not(.is-viewer-mode) #dropZone .start-notice'
            ) ||
            this.#content.querySelector(
                '.viewer-loading, [data-scene-3d-loading]:not([hidden]) .scene-3d__loading-content'
            ) ||
            this.#content.querySelector('.scene-3d__toolbar') ||
            (this.#scrollingTabs?.matches ? this.#content : this.#home)
        if (host && this.#node.parentElement !== host)
            host.appendChild(this.#node)
    }

    /**
     * Keeps a load started on the landing page in sight: first the indicator,
     * then the opened document or the reason why nothing was opened. Opening a
     * document replaces the long landing page by a much shorter one, so the
     * place scrolled to for the indicator does not fit afterwards.
     * @param {{ parseStatus: string, documentModel: any, earlyDrawing?: any }} snapshot State that is already rendered.
     * @returns {void}
     */
    follow(snapshot) {
        const isOpen = ViewerModeClassRenderer.isViewerMode(snapshot)
        const isLandingLoad = snapshot.parseStatus === 'loading' && !isOpen
        // The first drawing of a document that could not be read after all.
        const isClosedByError =
            this.#isViewerOpen && !isOpen && snapshot.parseStatus === 'error'
        this.#isViewerOpen = isOpen
        // Later progress must not pull back someone who scrolled on.
        if (isLandingLoad === this.#isLandingLoad && !isClosedByError) return
        this.#isLandingLoad = isLandingLoad

        if (isLandingLoad) {
            this.#hasScrolled = !this.#isInView(this.#node)
            if (this.#hasScrolled) this.#scrollTo(this.#node, 'center')
            return
        }

        if (!isOpen && snapshot.parseStatus !== 'error') return
        const target = isOpen
            ? this.#home?.closest('.view-tabs')
            : this.#node.ownerDocument.getElementById('landingStatusMessage')
        if (target && (this.#hasScrolled || !this.#isInView(target)))
            this.#scrollTo(target, isOpen ? 'start' : 'center')
    }

    /**
     * Returns whether an element is completely visible in the window.
     * @param {HTMLElement} element Displayed element.
     * @returns {boolean}
     */
    #isInView(element) {
        const { top, bottom } = element.getBoundingClientRect()
        return (
            top >= 0 && bottom <= element.ownerDocument.defaultView.innerHeight
        )
    }

    /**
     * Scrolls an element into view at once. The rest of a smooth scroll would
     * be added to the next one when a small file opens before it has ended.
     * @param {HTMLElement} element Target element.
     * @param {'start' | 'center'} block Vertical place in the window.
     * @returns {void}
     */
    #scrollTo(element, block) {
        element.scrollIntoView({
            block,
            inline: 'nearest',
            behavior: 'instant'
        })
    }

    /** Count unfinished work only. The final 100% can linger after completion. */
    #reportLoading() {
        const job = [...this.#jobs.values()].findLast((item) => !item.finished)
        const loading = Boolean(job || this.#fallback)
        const fraction = job?.isMeasured
            ? Math.max(job.fraction, job.glide.at(this.#now()))
            : undefined
        if (loading === this.#loading && fraction === this.#reportedFraction)
            return
        this.#loading = loading
        this.#reportedFraction = fraction
        this.#onLoadingChange?.(loading, fraction)
    }

    /** Updates the visible phase and count, and asks for the next picture of the bar. */
    #render() {
        this.#reportLoading()
        const job = [...this.#jobs.values()].at(-1)
        const label = job ? this.#translate(job.key) : this.#fallback
        if (label && (this.#node.hidden || !this.#node.isConnected))
            this.#place()
        this.#node.hidden = !label
        if (!label) return
        if (this.#label.textContent !== label) this.#label.textContent = label
        const locale =
            this.#node.ownerDocument?.documentElement?.lang || undefined
        if (!this.#numberFormat || locale !== this.#locale) {
            this.#locale = locale
            this.#numberFormat = new Intl.NumberFormat(locale)
        }
        const operation = job?.operation || 'import'
        const overall = this.#translate(
            operation === 'scene'
                ? 'progress.sceneTotal'
                : 'progress.importTotal'
        )
        this.#bar.setAttribute?.('aria-label', overall)
        if (this.#node.dataset) this.#node.dataset.operation = operation
        const items =
            Number.isFinite(job?.completed) && job.total > 0
                ? this.#numberFormat.format(job.completed) +
                  ' / ' +
                  this.#numberFormat.format(job.total)
                : ''
        if (this.#detail)
            this.#detail.textContent = [items, job?.detail]
                .filter(Boolean)
                .join(' · ')
        this.#requestPicture()
    }

    /**
     * Draws the bar with the next picture of the page. Whatever a busy page has
     * shown until then is where the bar goes on.
     * @returns {void}
     */
    #requestPicture() {
        const page = this.#node.ownerDocument?.defaultView
        if (!page?.requestAnimationFrame) {
            this.#draw()
            return
        }
        this.#frame ||= page.requestAnimationFrame(() => {
            this.#frame = 0
            this.#draw(page)
        })
    }

    /**
     * Moves the bar and updates its number and the native progress semantics.
     * @param {Window} [page] Window that can draw again after a while.
     * @returns {void}
     */
    #draw(page) {
        if (this.#node.hidden) return

        const job = [...this.#jobs.values()].at(-1)
        const now = this.#now()
        const glide = job?.glide || new ProgressGlide()
        if (glide.turn(now) || glide !== this.#glide) {
            this.#glide = glide
            this.#fill.move(glide.course(now))
        }

        const fraction = Math.max(job?.fraction ?? 0, glide.at(now))
        // The displayed percentage also advances between worker reports.
        this.#reportLoading()
        this.#bar.max = 1
        this.#bar.value = fraction
        // A download or a search cannot tell how far it is. The style sheet
        // shows that work goes on, instead of a bar that stands still at 0 %.
        const isWaiting = !job?.isMeasured
        this.#node.toggleAttribute('data-waiting', isWaiting)
        if (isWaiting) this.#bar.removeAttribute('value')
        this.#counter.textContent =
            this.#numberFormat.format(Math.floor(fraction * 1000) / 10) +
            ' % ' +
            this.#translate('progress.overall')
        if (page && glide.isMoving(now)) {
            this.#timer ||= page.setTimeout(() => {
                this.#timer = 0
                this.#requestPicture()
            }, TICK)
        }
    }
}
