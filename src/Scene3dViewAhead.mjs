import { SessionAssetSignature } from './core/SessionAssetSignature.mjs'

/** How long a scene waits for its view, in milliseconds. */
const SCENE_LIFETIME = 30000

/**
 * Keeps the worker of the next 3D view ready, and the scene of a board whose
 * view is about to open. A scene belongs to the view that takes it, and one
 * that nobody takes is dropped after a while.
 */
export class Scene3dViewAhead {
    /** @type {() => { prepareScene: Function, dispose: () => void }} */
    #startClient

    /** @type {{ prepareScene: Function, dispose: () => void } | null} */
    #client = null

    /** @type {{ documentModel: object, assets: string, scene: Promise<any>, report: ((row: object) => void) | undefined } | null} */
    #prepared = null

    /** @type {ReturnType<typeof setTimeout> | undefined} */
    #timer

    /**
     * @param {() => { prepareScene: Function, dispose: () => void }} startClient Starts a worker that prepares scenes.
     */
    constructor(startClient) {
        this.#startClient = startClient
    }

    /**
     * Starts the worker of the next view.
     * @returns {void}
     */
    start() {
        this.#client ??= this.#startClient()
    }

    /**
     * Prepares the scene of a board whose view is about to open.
     * @param {object} documentModel Document of the board.
     * @param {any[]} sessionAssets Files with models.
     * @param {object} workerDocument Part of the document that the worker needs.
     * @returns {void}
     */
    prepare(documentModel, sessionAssets, workerDocument) {
        const assets = SessionAssetSignature.of(sessionAssets)
        if (
            this.#prepared?.documentModel !== documentModel ||
            this.#prepared.assets !== assets
        ) {
            this.#drop()
            this.start()
            const prepared = { documentModel, assets, report: undefined }
            prepared.scene = this.#client.prepareScene(
                workerDocument,
                sessionAssets,
                (row) => prepared.report?.(row)
            )
            // The view asks for the scene again when this one failed.
            prepared.scene.catch(() => {})
            this.#prepared = prepared
        }
        clearTimeout(this.#timer)
        this.#timer = setTimeout(() => this.#drop(), SCENE_LIFETIME)
        // Outside of a page the timer must not keep the process alive.
        this.#timer?.unref?.()
    }

    /**
     * Hands over what is ready for a view.
     * @param {object} documentModel Document of the view.
     * @returns {{ client: { prepareScene: Function, dispose: () => void }, takeScene: (sessionAssets: any[], onProgress?: (row: object) => void) => Promise<any> | null }} Worker of the view, and its scene if there is one for these files. It can be taken once.
     */
    take(documentModel) {
        // A worker that is busy with another board would let the view wait.
        if (this.#prepared && this.#prepared.documentModel !== documentModel) {
            this.#drop()
        }
        clearTimeout(this.#timer)
        this.start()
        const client = this.#client
        let prepared = this.#prepared
        this.#client = null
        this.#prepared = null
        return {
            client,
            takeScene: (sessionAssets, onProgress) => {
                const taken = prepared
                prepared = null
                if (taken?.assets !== SessionAssetSignature.of(sessionAssets)) {
                    return null
                }
                taken.report = onProgress
                return taken.scene
            }
        }
    }

    /**
     * Forgets a scene that nobody took, and ends the work on it.
     * @returns {void}
     */
    #drop() {
        clearTimeout(this.#timer)
        if (!this.#prepared) return
        this.#client?.dispose()
        this.#client = null
        this.#prepared = null
    }
}
