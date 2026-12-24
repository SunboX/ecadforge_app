import { AppControllerParserData } from './AppControllerParserData.mjs'
import { AppControllerWorkerRequests } from './AppControllerWorkerRequests.mjs'

/**
 * Reads source files in the parser worker. When no worker can run, the page
 * reads them itself.
 */
export class AppControllerParserClient {
    /** @type {{ parseArrayBuffer?: (fileName: string, buffer: ArrayBuffer) => object, parseEntries?: (entries: { name: string, buffer: ArrayBuffer }[], options?: object) => Promise<object> | object }} */
    #parser

    /** @type {Worker | null} */
    #worker = null

    /** @type {number} */
    #requestSequence = 1

    /** @type {Map<string, { resolve: (result: object) => void, reject: (error: Error) => void, progress?: object, earlyDrawing?: import('./AppControllerEarlyDrawing.mjs').AppControllerEarlyDrawing, normalizing: boolean, abortController: AbortController }>} */
    #requests = new Map()

    /**
     * @param {{ parseArrayBuffer?: (fileName: string, buffer: ArrayBuffer) => object, parseEntries?: (entries: { name: string, buffer: ArrayBuffer }[], options?: object) => Promise<object> | object }} parser Parser that runs in the page.
     */
    constructor(parser) {
        this.#parser = parser
    }

    /**
     * Starts the parser worker.
     * @param {() => Worker} createWorker Worker factory.
     * @returns {void}
     */
    start(createWorker) {
        const worker = createWorker()
        worker.addEventListener('message', (event) => {
            this.#handleMessage(event?.data || {})
        })
        for (const type of ['error', 'messageerror']) {
            worker.addEventListener(type, (event) => {
                this.#handleFailure(event)
            })
        }
        this.#worker = worker
    }

    /**
     * Reads one batch of source files, in the page when the worker fails.
     * @param {{ name: string, buffer: ArrayBuffer }[]} entries Source entries.
     * @param {{ progress?: object, earlyDrawing?: import('./AppControllerEarlyDrawing.mjs').AppControllerEarlyDrawing }} [receivers] Receivers of what the worker tells before it is done.
     * @returns {Promise<{ documents: object[], assets: object[], diagnostics: object[], project: object | null }>}
     */
    async parse(entries, receivers = {}) {
        if (this.#worker) {
            try {
                return await AppControllerWorkerRequests.parse(
                    this.#worker,
                    this.#requests,
                    'parse-request-' + this.#requestSequence++,
                    entries,
                    receivers
                )
            } catch (error) {
                if (!AppControllerWorkerRequests.isFailure(error)) throw error
                this.#worker = AppControllerWorkerRequests.terminate(
                    this.#worker
                )
            }
        }
        return this.#parseInPage(entries, receivers.progress)
    }

    /**
     * Ends the worker and all open requests.
     * @returns {void}
     */
    dispose() {
        AppControllerWorkerRequests.rejectAll(
            this.#requests,
            new Error('Parser worker terminated.')
        )
        this.#worker = AppControllerWorkerRequests.terminate(this.#worker)
    }

    /**
     * Reads one batch of source files without a worker.
     * @param {{ name: string, buffer: ArrayBuffer }[]} entries Source entries.
     * @param {object} [progress] Request-scoped activity.
     * @returns {Promise<{ documents: object[], assets: object[], diagnostics: object[], project: object | null }>}
     */
    async #parseInPage(entries, progress) {
        if (typeof this.#parser.parseEntries === 'function') {
            return AppControllerParserData.normalizeParseResult(
                await this.#parser.parseEntries(
                    entries,
                    progress
                        ? { onProgress: (row) => progress.report(row) }
                        : {}
                )
            )
        }

        return AppControllerParserData.normalizeParseResult({
            documents: entries.map((entry) =>
                this.#parser.parseArrayBuffer(entry.name, entry.buffer)
            )
        })
    }

    /**
     * Routes one worker payload to the matching request.
     * @param {{ type?: string, requestId?: string, progress?: object, drawing?: object, documents?: object[], assets?: object[], diagnostics?: object[], project?: object, message?: string }} payload Worker message.
     * @returns {void}
     */
    #handleMessage(payload) {
        const matched = AppControllerWorkerRequests.match(
            this.#requests,
            String(payload.requestId || '')
        )
        if (!matched) return
        const { requestId, request } = matched
        if (request.normalizing) return

        if (payload.type === 'parser:progress') {
            if (payload.progress) request.progress?.report(payload.progress)
            return
        }
        if (payload.type === 'parser:drawing') {
            if (payload.drawing) request.earlyDrawing?.receive(payload.drawing)
            return
        }

        /**
         * Settles the request of this payload.
         * @param {'resolve' | 'reject'} action Settlement action.
         * @param {unknown} value Parse result or error.
         * @returns {boolean} Whether the request was settled.
         */
        const settle = (action, value) =>
            AppControllerWorkerRequests.settle(
                this.#requests,
                requestId,
                request,
                action,
                value
            )
        if (payload.type === 'parser:success') {
            request.progress?.update('progress.preparingView')
            request.normalizing = true
            void AppControllerParserData.normalizeStructuredCloneParseResultAsync(
                payload,
                { signal: request.abortController.signal }
            ).then(
                (result) => settle('resolve', result),
                (error) => settle('reject', error)
            )
            return
        }

        const error = new Error(payload.message || 'Parser worker failed.')
        if (AppControllerWorkerRequests.isRecoverableResponseError(error)) {
            error.workerFailure = true
        }
        settle('reject', error)
    }

    /**
     * Rejects all requests when the module worker itself cannot run.
     * @param {{ message?: string, error?: Error, preventDefault?: () => void }} event Failure event.
     * @returns {void}
     */
    #handleFailure(event) {
        event?.preventDefault?.()
        const message = String(
            event?.message ||
                event?.error?.message ||
                'Parser worker failed to load.'
        )
        const error = new Error('Parser worker failed: ' + message)
        error.workerFailure = true
        AppControllerWorkerRequests.rejectAll(this.#requests, error)
        this.#worker = AppControllerWorkerRequests.terminate(this.#worker)
    }
}
