import { PcbAssemblyModelMeshLoader } from 'pcb-scene3d-viewer/scene3d'

/**
 * Reads the 3D models of exports. All exports share one loader, which knows a
 * model by its content. A second export of a board is therefore fast, and other
 * boards may use the same names for other models.
 */
export class ExportModelMeshLoader {
    /** @type {((placement: object) => Promise<object | object[]> | object | object[]) | null} */
    #callback

    /** @type {{ loader: PcbAssemblyModelMeshLoader, exports: number, isReleased: boolean } | null} */
    #shared

    /**
     * @param {((placement: object) => Promise<object | object[]> | object | object[]) | PcbAssemblyModelMeshLoader} [modelMeshLoader] Function or loader to use in place of an own loader.
     */
    constructor(modelMeshLoader) {
        this.#callback =
            typeof modelMeshLoader === 'function' ? modelMeshLoader : null
        this.#shared =
            modelMeshLoader instanceof PcbAssemblyModelMeshLoader
                ? ExportModelMeshLoader.#share(modelMeshLoader)
                : null
    }

    /**
     * Runs one export.
     * @template T
     * @param {(loadPlacement: (placement: object) => Promise<object | object[]> | object | object[]) => Promise<T>} run Export. It gets a function that reads the model of a placement.
     * @param {object | null} [networkOptions] Loader options of an export that may download models. It gets a loader of its own, whose limits count for this export.
     * @returns {Promise<T>} Result of the export.
     */
    async use(run, networkOptions = null) {
        if (this.#callback) return await run(this.#callback)

        if (networkOptions) {
            const loader = new PcbAssemblyModelMeshLoader(networkOptions)
            try {
                return await run((placement) => loader.loadPlacement(placement))
            } finally {
                loader.dispose()
            }
        }

        this.#shared ||= ExportModelMeshLoader.#share(
            new PcbAssemblyModelMeshLoader()
        )
        const shared = this.#shared
        shared.exports += 1
        try {
            return await run((placement) =>
                shared.loader.loadPlacement(placement)
            )
        } finally {
            shared.exports -= 1
            ExportModelMeshLoader.#disposeUnused(shared)
        }
    }

    /**
     * Forgets the models that were read. Exports that are still running keep
     * theirs until they end, later ones start with a new loader.
     * @returns {void}
     */
    release() {
        const shared = this.#shared
        this.#shared = null
        if (!shared) return
        shared.isReleased = true
        ExportModelMeshLoader.#disposeUnused(shared)
    }

    /**
     * Wraps a loader that several exports use.
     * @param {PcbAssemblyModelMeshLoader} loader Loader.
     * @returns {{ loader: PcbAssemblyModelMeshLoader, exports: number, isReleased: boolean }} Loader with the number of its running exports.
     */
    static #share(loader) {
        return { loader, exports: 0, isReleased: false }
    }

    /**
     * Disposes a released loader once no export needs it any more.
     * @param {{ loader: PcbAssemblyModelMeshLoader, exports: number, isReleased: boolean }} shared Shared loader.
     * @returns {void}
     */
    static #disposeUnused({ loader, exports, isReleased }) {
        if (isReleased && !exports) loader.dispose()
    }
}
