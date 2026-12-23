/**
 * Keeps results that depend on a document alone. Opened documents are frozen, so
 * that their results stay valid. Other documents may still change and are read
 * again every time.
 */
export class FrozenDocumentCache {
    /** @type {WeakMap<object, any>} */
    #results = new WeakMap()

    /**
     * Returns the result for a document.
     * @template T
     * @param {unknown} documentModel Document model.
     * @param {() => T} build Computes the result.
     * @returns {T}
     */
    resolve(documentModel, build) {
        const isKept =
            documentModel !== null &&
            typeof documentModel === 'object' &&
            Object.isFrozen(documentModel)
        if (isKept && this.#results.has(documentModel)) {
            return this.#results.get(documentModel)
        }

        const result = build()
        if (isKept) this.#results.set(documentModel, result)
        return result
    }
}
