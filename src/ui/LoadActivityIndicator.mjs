import { ViewerModeClassRenderer } from './ViewerModeClassRenderer.mjs'

/** Shows the most recently started operation that still has work to do. */
export class LoadActivityIndicator {
    #node
    #home
    #content
    #scrollingTabs
    #detail
    #label
    #bar
    #locale
    #numberFormat
    #counter
    #translate
    #jobs = new Map()
    #fallback = ''
    #isLandingLoad = false
    #isViewerOpen = false
    #hasScrolled = false

    /**
     * @param {HTMLElement} node Persistent indicator outside the viewer panels.
     * @param {(key: string) => string} translate UI translator.
     */
    constructor(node, translate) {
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
        this.#translate = translate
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
        const update = (key, completed, total, detail, fraction = 0) => {
            if (!this.#jobs.has(id) || this.#jobs.get(id).finished) return
            const value = Math.max(
                this.#jobs.get(id).fraction,
                Math.min(1, fraction)
            )
            this.#jobs.set(id, {
                key,
                operation,
                completed,
                total,
                detail,
                fraction: value
            })
            this.#render()
        }
        this.#jobs.set(id, { key, operation, fraction: 0 })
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
                    setTimeout(remove, 550)
                } else remove()
            }
        }
    }

    /** Moves the visible indicator beside the active loading message, or into the viewer toolbar during background work. */
    place() {
        // The search passes every element of a drawing.
        if (!this.#node.hidden) this.#place()
    }

    /** Puts the indicator into its current place. */
    #place() {
        if (!this.#content) return
        const host =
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

    /** Updates native progress semantics and the visible phase and count. */
    #render() {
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
        const fraction = job?.fraction ?? 0
        const operation = job?.operation || 'import'
        const overall = this.#translate(
            operation === 'scene'
                ? 'progress.sceneTotal'
                : 'progress.importTotal'
        )
        this.#bar.setAttribute?.('aria-label', overall)
        if (this.#node.dataset) this.#node.dataset.operation = operation
        this.#bar.max = 1
        this.#bar.value = fraction
        this.#counter.textContent =
            this.#numberFormat.format(Math.floor(fraction * 1000) / 10) +
            ' % ' +
            this.#translate('progress.overall')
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
    }
}
