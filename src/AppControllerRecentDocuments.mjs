/**
 * Remembers which documents were opened or shown last, so that a view comes
 * back with the document the user worked with.
 */
export class AppControllerRecentDocuments {
    /** @type {Map<string, number>} Step of the opening by document id. */
    #opened = new Map()

    /** @type {Map<string, number>} Step of the last display by document id. */
    #shown = new Map()

    /** @type {number} */
    #step = 0

    /** @type {string} */
    #shownId = ''

    /**
     * Records documents that were opened together. They count alike, so that
     * the one that fits a view best can still be picked among them.
     * @param {{ id: string }[]} documents Opened documents.
     * @param {string} [openedWithId] Earlier document of the same project, when the rest of the project follows in the background.
     * @returns {void}
     */
    open(documents, openedWithId) {
        const step = this.#opened.get(openedWithId) || ++this.#step
        for (const { id } of documents) {
            this.#opened.set(id, step)
        }
    }

    /**
     * Records the open document each time another one comes to the front.
     * @param {string} documentId Id of the open document.
     * @returns {void}
     */
    show(documentId) {
        if (documentId === this.#shownId) return

        this.#shownId = documentId
        this.#shown.set(documentId, ++this.#step)
    }

    /**
     * Keeps the documents that were opened or shown last.
     * @template {{ id: string }} T
     * @param {T[]} documents Documents to choose from.
     * @returns {T[]} Several when they were opened together.
     */
    latest(documents) {
        const last = Math.max(...documents.map(({ id }) => this.#stepOf(id)))
        return documents.filter(({ id }) => this.#stepOf(id) === last)
    }

    /**
     * Keeps the documents that were opened last, as long as the open one is
     * still the one that was in front then.
     * @template {{ id: string }} T
     * @param {T[]} documents Documents to choose from.
     * @returns {T[]}
     */
    waiting(documents) {
        const shown = this.#stepOf(this.#shownId)
        return this.latest(documents).filter(
            ({ id }) => this.#stepOf(id) > shown
        )
    }

    /**
     * Returns the step at which a document was opened or shown last.
     * @param {string} documentId Document id.
     * @returns {number}
     */
    #stepOf(documentId) {
        return Math.max(
            this.#opened.get(documentId) || 0,
            this.#shown.get(documentId) || 0
        )
    }
}
