const MM_PER_INCH = 25.4

/**
 * Stands in for the worker that reads STEP models. A made-up model is a text
 * that states the height of a block, so that an exported file shows which model
 * a part got.
 */
export class FakeStepWorker {
    /** @type {number[]} Heights of the models in the order they were read. */
    static read = []

    /** @type {number} Workers that have not been stopped. */
    static running = 0

    /** @type {(() => void) | null} Called when a worker begins to read. */
    static onRead = null

    /** @type {Set<(event: { data: { result: object } }) => void>} */
    #listeners = new Set()

    /**
     * Starts a worker.
     */
    constructor() {
        FakeStepWorker.running += 1
    }

    /**
     * Lets the 3D library use this worker, and forgets earlier ones.
     * @returns {void}
     */
    static install() {
        FakeStepWorker.read = []
        FakeStepWorker.running = 0
        FakeStepWorker.onRead = null
        globalThis.Worker = FakeStepWorker
    }

    /**
     * Writes a made-up model.
     * @param {number} height Height of the block in millimeters.
     * @returns {string} File text.
     */
    static model(height) {
        return `ISO-10303-21;\nHEIGHT ${height} MM`
    }

    /**
     * Reads the height of a made-up model.
     * @param {string | Uint8Array} content File.
     * @returns {number} Height in millimeters.
     */
    static heightOf(content) {
        const text =
            typeof content === 'string'
                ? content
                : new TextDecoder().decode(content)
        return Number(/^HEIGHT (\S+) MM$/mu.exec(text)?.[1])
    }

    /**
     * @param {string} type Event type.
     * @param {(event: { data: { result: object } }) => void} listener Listener.
     * @returns {void}
     */
    addEventListener(type, listener) {
        if (type === 'message') this.#listeners.add(listener)
    }

    /**
     * @param {string} _type Event type.
     * @param {(event: { data: { result: object } }) => void} listener Listener.
     * @returns {void}
     */
    removeEventListener(_type, listener) {
        this.#listeners.delete(listener)
    }

    /**
     * Reads a model and answers later, as a worker does.
     * @param {{ buffer: Uint8Array }} request File of the model.
     * @returns {void}
     */
    postMessage({ buffer }) {
        const height = FakeStepWorker.heightOf(buffer)
        FakeStepWorker.read.push(height)
        FakeStepWorker.onRead?.()
        setTimeout(() => {
            for (const listener of this.#listeners) {
                listener({ data: { result: FakeStepWorker.#block(height) } })
            }
        })
    }

    /**
     * Stops the worker.
     * @returns {void}
     */
    terminate() {
        FakeStepWorker.running -= 1
    }

    /**
     * Builds the answer for a block of 4 mm by 4 mm. The 3D library asks for
     * inches.
     * @param {number} height Height in millimeters.
     * @returns {object}
     */
    static #block(height) {
        const corners = [0, height]
            .flatMap((z) => [
                [-2, -2, z],
                [2, -2, z],
                [2, 2, z],
                [-2, 2, z]
            ])
            .flat()
            .map((value) => value / MM_PER_INCH)
        const faces = [
            [0, 3, 2, 1],
            [4, 5, 6, 7],
            [0, 1, 5, 4],
            [1, 2, 6, 5],
            [2, 3, 7, 6],
            [3, 0, 4, 7]
        ]
        return {
            success: true,
            meshes: [
                {
                    name: 'block',
                    attributes: {
                        position: { array: Float32Array.from(corners) },
                        normal: { array: [] }
                    },
                    index: {
                        array: Uint32Array.from(
                            faces.flatMap(([a, b, c, d]) => [a, b, c, a, c, d])
                        )
                    }
                }
            ]
        }
    }
}
