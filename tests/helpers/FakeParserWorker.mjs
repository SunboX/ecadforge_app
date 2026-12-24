/**
 * Parser worker that answers when a test tells it to.
 */
export class FakeParserWorker {
    #listeners = new Map()
    /** Requests of the page. */
    messages = []

    /**
     * @param {string} type Event type.
     * @param {(event: object) => void} listener Listener.
     * @returns {void}
     */
    addEventListener(type, listener) {
        this.#listeners.set(type, listener)
    }

    /**
     * @param {object} message Request of the page.
     * @returns {void}
     */
    postMessage(message) {
        this.messages.push(message)
    }

    /** @returns {void} */
    terminate() {}

    /**
     * Sends an answer to the page, which gets a copy as from a real worker.
     * @param {string} type Kind of the answer.
     * @param {object} payload Content of the answer.
     * @param {number} [request] Number of the request, by default the last one.
     * @returns {void}
     */
    answer(type, payload, request = this.messages.length - 1) {
        const { requestId } = this.messages[request]
        this.#listeners.get('message')({
            data: { type, requestId, ...structuredClone(payload) }
        })
    }
}
