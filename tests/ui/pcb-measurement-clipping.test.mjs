import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EcadRendererService } from '../../src/core/ecad/EcadRendererService.mjs'
import { PcbMeasurementActionHandler } from '../../src/ui/PcbMeasurementActionHandler.mjs'
import { PcbMeasurementRenderer } from '../../src/ui/PcbMeasurementRenderer.mjs'
import { createNativePcbBuffer } from '../helpers/FakeNativePcbBuffers.mjs'
import { XmlReader } from '../helpers/XmlReader.mjs'

const encode = (text) => new TextEncoder().encode(text).buffer

const KICAD = `(kicad_pcb (version 20221018) (generator pcbnew)
 (layers (0 "F.Cu" signal) (31 "B.Cu" signal) (37 "F.SilkS" user) (44 "Edge.Cuts" user))
 (net 0 "") (net 1 "A&B")
 (gr_rect (start 0 0) (end 40 30) (stroke (width 0.1) (type default)) (fill none) (layer "Edge.Cuts"))
 (gr_text "A<B>" (at 20 5) (layer "F.SilkS") (effects (font (size 2 2) (thickness 0.3))))
 (segment (start 5 5) (end 30 20) (width 0.4) (layer "F.Cu") (net 1)))`

const GERBER = `%FSLAX46Y46*%
%MOMM*%
%TF.FileFunction,Copper,L1,Top*%
%ADD10C,1.0*%
D10*
X10000000Y10000000D02*
X40000000Y30000000D01*
M02*`

const CIRCUIT_JSON = JSON.stringify([
    {
        type: 'pcb_board',
        pcb_board_id: 'board',
        center: { x: 0, y: 0 },
        width: 40,
        height: 30
    },
    {
        type: 'pcb_smtpad',
        pcb_smtpad_id: 'pad',
        shape: 'rect',
        x: 2,
        y: 3,
        width: 2,
        height: 1,
        layer: 'top'
    }
])

const BOARDS = {
    'made/board.PcbDoc': () =>
        createNativePcbBuffer(
            [
                {
                    designator: 'U1',
                    footprint: 'BOX <A&B>',
                    comment: '4,7 k\u03a9'
                }
            ],
            {
                outline: [
                    { x: 0, y: 0 },
                    { x: 1800, y: 0 },
                    { x: 1800, y: 1800 },
                    { x: 0, y: 1800 }
                ]
            }
        ),
    'made/board.kicad_pcb': () => encode(KICAD),
    'made/board.gtl': () => encode(GERBER),
    'made/board.circuit.json': () => encode(CIRCUIT_JSON)
}

/**
 * Measures an area of a board and presses the button for the SVG clipping.
 * @param {string} fileName Name of the board file.
 * @returns {{ drawing: string, view: string, clipping: string }} Drawing, the same with the marks of the tool, and the written file.
 */
function clip(fileName) {
    const documentModel = EcadParserService.parseArrayBuffer(
        fileName,
        BOARDS[fileName]()
    )
    const bounds = { minX: 1, minY: 2, maxX: 9, maxY: 8 }
    const drawing = EcadRendererService.renderPcb(documentModel)
    const view = PcbMeasurementRenderer.injectOverlay(
        drawing,
        {
            tool: 'bounds',
            // Shows the snap targets too.
            mode: 'bounds',
            start: { x: bounds.minX, y: bounds.minY },
            end: { x: bounds.maxX, y: bounds.maxY }
        },
        documentModel
    )
    const files = []
    PcbMeasurementActionHandler.handle(
        { action: 'export-svg', bounds },
        {
            documentModel,
            markup: view,
            downloadBytes: (_name, bytes) =>
                files.push(new TextDecoder().decode(bytes))
        }
    )

    return { drawing, view, clipping: files[0] }
}

for (const fileName of Object.keys(BOARDS)) {
    test(`a measured area of ${fileName} becomes a file of its own`, () => {
        const { drawing, view, clipping } = clip(fileName)

        const end = drawing
            .slice(0, drawing.lastIndexOf('</svg>') + 6)
            .slice(-60)

        // The buttons of the tool are drawings behind the drawing.
        assert.match(view, /<\/svg>[\s\S]*<div class="pcb-measurement-tools"/u)
        assert.match(view, /pcb-measurement-action"[\s\S]*<\/svg>/u)
        assert.equal(XmlReader.fault(clipping), '')
        // The area is measured in millimeters, Altium boards are drawn in mil.
        const unitsPerMm = fileName.endsWith('.PcbDoc') ? 1000 / 25.4 : 1
        const [, , width, height] = clipping
            .match(/^<svg [^>]*\sviewBox="([^"]*)"/u)[1]
            .split(' ')
            .map(Number)
        assert.ok(Math.abs(width - 8 * unitsPerMm) < 0.001)
        assert.ok(Math.abs(height - 6 * unitsPerMm) < 0.001)
        assert.ok(clipping.endsWith(end))
        assert.doesNotMatch(clipping, /pcb-measurement|foreignObject|<button/u)
    })
}
