import assert from 'node:assert/strict'
import test from 'node:test'
import { PcbViewRenderer } from '../../src/ui/PcbViewRenderer.mjs'

const NETS = ['SENSE', 'SENSE', 'SENSE', 'RETURN', 'RETURN', 'SENSE']

/**
 * Builds an Altium board with a row of tracks.
 * @returns {object} Document model.
 */
function altiumBoard() {
    return {
        sourceFormat: 'altium',
        kind: 'pcb',
        fileName: 'made.PcbDoc',
        pcb: {
            boardOutline: { widthMil: 400, heightMil: 400, segments: [] },
            components: [],
            pads: [],
            vias: [],
            layers: [{ layerId: 1, name: 'Top Layer' }],
            tracks: NETS.map((netName, index) => ({
                x1: 50 + index * 20,
                y1: 60,
                x2: 70 + index * 20,
                y2: 60,
                width: 10,
                layerId: 1,
                netName
            }))
        }
    }
}

/**
 * Builds a KiCad board with a row of tracks.
 * @returns {object} Document model.
 */
function kicadBoard() {
    return {
        sourceFormat: 'kicad',
        kind: 'pcb',
        fileName: 'made.kicad_pcb',
        pcb: {
            boardOutline: { widthMil: 400, heightMil: 400, segments: [] },
            components: [],
            pads: [],
            tracks: [],
            vias: [],
            layers: [{ name: 'F.Cu' }],
            kicadBoard: {
                title: 'Made board',
                bounds: {
                    minX: 0,
                    minY: 0,
                    maxX: 10,
                    maxY: 10,
                    width: 10,
                    height: 10
                },
                outlines: [],
                pads: [],
                texts: [],
                drawings: NETS.map((netName, index) => ({
                    type: 'segment',
                    layer: 'F.Cu',
                    material: 'copper',
                    side: 'front',
                    start: { x: 1 + index, y: 2 },
                    end: { x: 2 + index, y: 2 },
                    strokeWidth: 0.2,
                    netName
                }))
            }
        }
    }
}

for (const [name, board, className] of [
    ['Altium', altiumBoard, 'pcb-track'],
    ['KiCad', kicadBoard, 'pcb-segment']
]) {
    test(`neighboring tracks of one net on ${name} boards share an element`, () => {
        const html = PcbViewRenderer.render(
            board(),
            'top',
            null,
            [],
            [],
            '',
            {},
            'SENSE'
        )
        const tracks = html.match(
            new RegExp(
                `<(?:line|path)[^>]* class="${className}[ "][^>]*>`,
                'gu'
            )
        )

        assert.deepEqual(
            tracks.map((track) => [
                track.match(/^<(\w+)/u)[1],
                track.match(/ data-pcb-net-name="([^"]*)"/u)[1],
                (track.match(/M\d/gu) || ['line']).length
            ]),
            [
                ['path', 'SENSE', 3],
                ['path', 'RETURN', 2],
                ['line', 'SENSE', 1]
            ]
        )
        assert.match(html, /class="pcb-net-highlight-style"/u)
    })
}
