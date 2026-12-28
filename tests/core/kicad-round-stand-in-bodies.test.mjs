import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadScene3dService } from '../../src/core/ecad/EcadScene3dService.mjs'
import { PcbAssemblyExportService } from '../../src/core/PcbAssemblyExportService.mjs'
import { ASSEMBLY_READERS } from '../helpers/AssemblyExportTriangles.mjs'
import { FakeViewerPage } from '../helpers/FakeViewerPage.mjs'

const MM_PER_MIL = 0.0254

/** Width of the made-up cans in millimeters. */
const WIDTH = 10

/** Middle of the board, and of the can on each face, in millimeters. */
const BOARD_MIDDLE = [30, 30]
const CANS = { top: [18, 20], bottom: [40, 38] }

/**
 * Opens a board with one round part on each face. Their outline is a circle,
 * straight lines only draw a small plus sign. No part names a 3D model.
 * @returns {Promise<object>} Document model.
 */
async function openBoard() {
    const can = (reference, [x, y], side) => `
        (footprint "Made:CP_Can" (layer "${side}.Cu") (at ${x} ${y})
         (property "Reference" "${reference}" (at 0 0 0) (layer "${side}.Fab"))
         (fp_line (start -4 -2) (end -3 -2) (layer "${side}.Fab"))
         (fp_line (start -3.5 -2.5) (end -3.5 -1.5) (layer "${side}.Fab"))
         (fp_circle (center 0 0) (end ${WIDTH / 2} 0) (layer "${side}.Fab"))
         (pad "1" smd rect (at -2 0) (size 1.6 1.6) (layers "${side}.Cu"))
         (pad "2" smd rect (at 2 0) (size 1.6 1.6) (layers "${side}.Cu")))`
    const [{ documentModel }] = await FakeViewerPage.open({
        'made/cans.kicad_pcb': `(kicad_pcb (version 20241229) (generator "pcbnew")
         (general (thickness 1.6))
         (layers (0 "F.Cu" signal) (2 "B.Cu" signal) (25 "Edge.Cuts" user)
          (33 "B.Fab" user) (35 "F.Fab" user))
         (gr_rect (start 0 0) (end 60 60) (stroke (width 0.05) (type solid))
          (fill none) (layer "Edge.Cuts"))
         ${can('C1', CANS.top, 'F')} ${can('C2', CANS.bottom, 'B')})`
    })
    return documentModel
}

/**
 * Compares lengths up to a tenth of a millimeter, because files hold round
 * bodies with flat sides.
 * @param {number[]} actual Lengths in millimeters.
 * @param {number[]} expected Lengths in millimeters.
 * @param {string} label Name of the checked thing.
 */
function near(actual, expected, label) {
    assert.ok(
        actual.length === expected.length &&
            actual.every(
                (value, index) => Math.abs(value - expected[index]) < 0.1
            ),
        `${label}: ${actual.join(', ')} mm, expected ${expected.join(', ')} mm`
    )
}

test('round KiCad parts without a model have their full size in 3D', async () => {
    const { components } = EcadScene3dService.build(await openBoard())
    assert.equal(components.length, 2)
    for (const { designator, measuredBody } of components) {
        const { width, depth } = measuredBody.body.sizeMil
        near(
            [width * MM_PER_MIL, depth * MM_PER_MIL],
            [WIDTH, WIDTH],
            designator
        )
    }
})

test('exported files hold round KiCad parts without a model in their full size', async () => {
    const documentModel = await openBoard()
    const service = new PcbAssemblyExportService({ boardTextureRenderer: null })

    for (const [format, read] of Object.entries(ASSEMBLY_READERS)) {
        const { bytes } = await service.export({ format, documentModel })
        const corners = (await read(new Uint8Array(bytes))).flat()
        for (const [face, middle] of Object.entries(CANS)) {
            // Nothing but a part reaches 1 mm beyond the board of 1.6 mm.
            const up = face === 'top' ? 1 : -1
            const body = corners.filter(([, height]) => height * up > 1.8)
            const reach = [0, 2].flatMap((axis, index) => {
                const places = body.map((corner) => corner[axis])
                const offset = middle[index] - BOARD_MIDDLE[index]
                return [Math.min(...places), Math.max(...places)].map(
                    (place) => place - offset
                )
            })
            near(
                reach,
                [-WIDTH / 2, WIDTH / 2, -WIDTH / 2, WIDTH / 2],
                `${format}, ${face}`
            )
        }
    }
})
