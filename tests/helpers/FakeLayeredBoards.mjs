import { createNativePcbBuffer } from './FakeNativePcbBuffers.mjs'
import { FakeNativePcbDrawings } from './FakeNativePcbDrawings.mjs'

const MM_PER_MIL = 0.0254
const HEIGHT = 1000
const NO_PART = 0xffff
const MULTI_LAYER = 74

/** Copper layers by their numbers, with the words that poured areas have for them. */
const COPPER = new Map([
    [1, 'TOP'],
    [2, 'MID1'],
    [3, 'MID2'],
    [32, 'BOTTOM']
])

/** Names of the copper layers: as Altium gives them, and as a designer may. */
const NAMES = {
    usual: ['Top Layer', 'Mid Layer 1', 'Mid Layer 2', 'Bottom Layer'],
    own: ['Parts', 'Ground', 'Signals', 'Far Side'],
    'the other side’s': ['Top Layer', 'Bottom Ground', 'Top Signals', 'Front']
}

/**
 * Writes made-up Altium boards with two inner layers. Every copper layer has a
 * row of its own on the board, with every kind of shape.
 */
export class FakeLayeredBoards {
    /** @returns {string[]} Ways in which a board can name its layers. */
    static get namings() {
        return Object.keys(NAMES)
    }

    /**
     * Lists the layers that hold copper.
     * @param {string} naming Way in which the board names its layers.
     * @returns {Map<number, string>} Names by the numbers of the layers.
     */
    static layers(naming) {
        return new Map([
            ...[...COPPER.keys()].map((layer, index) => [
                layer,
                NAMES[naming][index]
            ]),
            [MULTI_LAYER, 'Multi-Layer']
        ])
    }

    /**
     * Lists places to click at. The file counts up, and the board counts down.
     * @returns {{ kind: string, layer: number, x: number, y: number }[]} Kinds of objects, the numbers of their layers, and their places in millimeters.
     */
    static places() {
        const at = (kind, layer, x, y) => ({
            kind,
            layer,
            x: x * MM_PER_MIL,
            y: (HEIGHT - y) * MM_PER_MIL
        })
        return [
            ...[...COPPER.keys()].map((layer) =>
                at('track', layer, 200, FakeLayeredBoards.#row(layer))
            ),
            at('pad', 1, 1000, FakeLayeredBoards.#row(1)),
            at('pad', 32, 1000, FakeLayeredBoards.#row(32)),
            at('pad', MULTI_LAYER, 1000, FakeLayeredBoards.#row(2)),
            at('via', MULTI_LAYER, 1000, FakeLayeredBoards.#row(3))
        ]
    }

    /**
     * Returns the files of a board.
     * @param {string} naming Way in which the board names its layers.
     * @param {boolean} hasStack Whether the board lists the layers of its stack.
     * @returns {{ [path: string]: Uint8Array }} Content by path.
     */
    static files(naming, hasStack) {
        const names = FakeLayeredBoards.layers(naming)
        const layerNames = Object.fromEntries(names)
        if (hasStack) {
            // Rows of the stack follow the first name as further fields.
            layerNames[1] += [...COPPER.keys()]
                .map(
                    (layer, index) =>
                        `|V9_STACK_LAYER${index}_NAME=${names.get(layer)}` +
                        `|V9_STACK_LAYER${index}_LAYERID=${layer === 32 ? 0x0100ffff : 0x01000000 + layer}`
                )
                .join('')
        }
        const part = (designator, side, pad) => ({
            designator,
            footprint: 'BOX',
            side,
            pads: [{ name: '1', x: 1000, ...pad }]
        })

        return {
            'made/board.PcbDoc': new Uint8Array(
                createNativePcbBuffer(
                    [
                        part('R1', 'top', { y: FakeLayeredBoards.#row(1) }),
                        part('R2', 'bottom', { y: FakeLayeredBoards.#row(32) }),
                        part('J1', 'top', {
                            y: FakeLayeredBoards.#row(2),
                            layer: MULTI_LAYER,
                            hole: 20
                        })
                    ],
                    {
                        outline: [
                            { x: 0, y: 0 },
                            { x: 1200, y: 0 },
                            { x: 1200, y: HEIGHT },
                            { x: 0, y: HEIGHT }
                        ],
                        layerNames,
                        records: FakeLayeredBoards.#records()
                    }
                )
            )
        }
    }

    /**
     * Returns the height at which the shapes of a copper layer lie.
     * @param {number} layer Number of the layer.
     * @returns {number} Place in mil.
     */
    static #row(layer) {
        return 800 - 200 * [...COPPER.keys()].indexOf(layer)
    }

    /**
     * Encodes the shapes of all copper layers.
     * @returns {Record<string, Uint8Array[]>} Records by the name of their storage.
     */
    static #records() {
        const draw = FakeNativePcbDrawings
        const each = (encode) =>
            [...COPPER.keys()].map((layer) =>
                encode({ layer, owner: NO_PART }, FakeLayeredBoards.#row(layer))
            )

        return {
            Tracks6: each((drawing, y) =>
                draw.track({ ...drawing, width: 20 }, [
                    [100, y],
                    [300, y]
                ])
            ),
            Arcs6: each((drawing, y) =>
                draw.arc({ ...drawing, width: 20 }, [400, y], 40, [0, 180])
            ),
            Fills6: each((drawing, y) =>
                draw.fill(
                    drawing,
                    [
                        [500, y - 40],
                        [560, y + 40]
                    ],
                    0
                )
            ),
            Regions6: each((drawing, y) =>
                draw.region(drawing, [
                    [600, y - 40],
                    [660, y - 40],
                    [660, y + 40]
                ])
            ),
            Polygons6: each(({ layer }, y) =>
                FakeLayeredBoards.#pouredArea(layer, [
                    [700, y - 60],
                    [800, y - 60],
                    [800, y + 60],
                    [700, y + 60]
                ])
            ),
            Vias6: [draw.via({}, [1000, FakeLayeredBoards.#row(3)])]
        }
    }

    /**
     * Encodes a poured area, which states its layer as a word only.
     * @param {number} layer Number of the layer.
     * @param {[number, number][]} corners Corners in mil.
     * @returns {Uint8Array}
     */
    static #pouredArea(layer, corners) {
        const fields = [...corners, corners[0]].map(
            ([x, y], index) =>
                `|KIND${index}=0|VX${index}=${x}mil|VY${index}=${y}mil`
        )
        const text = new TextEncoder().encode(
            `|SELECTION=FALSE|LAYER=${COPPER.get(layer)}${fields.join('')}\0`
        )
        const bytes = new Uint8Array(4 + text.length)
        new DataView(bytes.buffer).setUint32(0, text.length, true)
        bytes.set(text, 4)
        return bytes
    }
}
