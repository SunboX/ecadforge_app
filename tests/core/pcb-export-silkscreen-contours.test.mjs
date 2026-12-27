import assert from 'node:assert/strict'
import test from 'node:test'
import { PcbAssemblyExportService } from '../../src/core/PcbAssemblyExportService.mjs'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import {
    ASSEMBLY_READERS,
    covers
} from '../helpers/AssemblyExportTriangles.mjs'

/** A 20 by 10 mm board with an outside label and two strokes crossing opposite edges. */
const BOARD = `(kicad_pcb (version 20240108) (generator pcbnew)
 (general (thickness 1.6))
 (layers (0 "F.Cu" signal) (31 "B.Cu" signal) (36 "B.SilkS" user) (37 "F.SilkS" user) (44 "Edge.Cuts" user))
 (gr_rect (start 40 30) (end 60 40) (stroke (width 0.1) (type solid)) (fill none) (layer "Edge.Cuts"))
 (gr_text "Q23" (at 50 25) (layer "F.SilkS") (effects (font (size 1 1) (thickness 0.15))))
 (gr_line (start 38 32) (end 45 32) (stroke (width 0.25) (type solid)) (layer "F.SilkS"))
 (gr_line (start 55 38) (end 62 38) (stroke (width 0.25) (type solid)) (layer "B.SilkS")))`

for (const [format, read] of Object.entries(ASSEMBLY_READERS)) {
    test(`silkscreen stops at both board edges in a ${format} export`, async (t) => {
        const documentModel = EcadParserService.parseArrayBuffer(
            'board.kicad_pcb',
            new TextEncoder().encode(BOARD).buffer
        )
        const service = new PcbAssemblyExportService({
            boardTextureRenderer: null
        })
        t.after(() => service.dispose())
        const { bytes } = await service.export({
            documentModel,
            format,
            includeModels: false,
            renderFallbackBodies: false
        })
        const triangles = await read(new Uint8Array(bytes))
        for (const sign of [1, -1]) {
            const ink = triangles.filter((corners) =>
                corners.every(([, height]) => sign * height > 0.81)
            )
            assert.ok(
                ink.some((corners) =>
                    covers(
                        corners.map(([x, , y]) => [x, y]),
                        [-sign * 9.99, -sign * 3]
                    )
                )
            )
            assert.ok(
                ink
                    .flat()
                    .every(
                        ([x, , y]) =>
                            Math.abs(x) <= 10.00001 && Math.abs(y) <= 5.00001
                    )
            )
        }
    })
}
