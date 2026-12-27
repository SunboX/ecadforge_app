import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EcadScene3dService } from '../../src/core/ecad/EcadScene3dService.mjs'
import { createNativePcbBuffer } from '../helpers/FakeNativePcbBuffers.mjs'

/**
 * Encodes one KiCad footprint with two pads.
 * @param {string} designator Footprint reference.
 * @param {string} value Footprint value.
 * @param {number} x Board position in millimeters.
 * @returns {string} Footprint source.
 */
function kicadFootprint(designator, value, x) {
    return (
        `(footprint "Fixture:Passive" (layer "F.Cu") (at ${x} 5)` +
        ` (property "Reference" "${designator}" (at 0 -1) (layer "F.SilkS"))` +
        ` (property "Value" "${value}" (at 0 1) (layer "F.Fab"))` +
        ' (pad "1" smd rect (at -1 0) (size 1 1) (layers "F.Cu"))' +
        ' (pad "2" smd rect (at 1 0) (size 1 1) (layers "F.Cu")))'
    )
}

/**
 * Parses one board as the app does and reads one field of its 3D components.
 * @param {string} fileName Board file name.
 * @param {ArrayBuffer} buffer Board bytes.
 * @param {(component: object) => string} read Field reader.
 * @returns {Promise<Record<string, string>[]>} Fields by designator of the
 * directly built and of the prepared scene.
 */
async function sceneFields(fileName, buffer, read) {
    const documentModel = EcadParserService.parseArrayBuffer(fileName, buffer)
    const scenes = [
        EcadScene3dService.build(documentModel),
        await EcadScene3dService.prepare(documentModel)
    ]

    return scenes.map((scene) =>
        Object.fromEntries(
            scene.components.map((component) => [
                component.designator,
                read(component)
            ])
        )
    )
}

/**
 * Encodes a KiCad board with two valued parts and one without a value.
 * @returns {ArrayBuffer} Board bytes.
 */
function createKicadBoard() {
    const source =
        '(kicad_pcb (version 20240108) (generator pcbnew)' +
        ' (general (thickness 1.6)) (paper "A4")' +
        ' (layers (0 "F.Cu" signal) (31 "B.Cu" signal)' +
        ' (37 "F.SilkS" user) (44 "Edge.Cuts" user) (49 "F.Fab" user))' +
        ' (gr_rect (start 0 0) (end 30 10)' +
        ' (stroke (width 0.05) (type default)) (fill none)' +
        ' (layer "Edge.Cuts"))' +
        kicadFootprint('C1', '100n', 5) +
        kicadFootprint('R1', '4k7', 15) +
        kicadFootprint('J1', '', 25) +
        ')'

    return new TextEncoder().encode(source).buffer
}

test('3D components of KiCad boards carry their value', async () => {
    const expected = { C1: '100n', R1: '4k7', J1: '' }

    assert.deepEqual(
        await sceneFields(
            'neutral.kicad_pcb',
            createKicadBoard(),
            ({ value }) => value
        ),
        [expected, expected]
    )
})

test('3D components of KiCad boards carry their footprint', async () => {
    const footprint = 'Fixture:Passive'
    const expected = { C1: footprint, R1: footprint, J1: footprint }

    assert.deepEqual(
        await sceneFields(
            'neutral.kicad_pcb',
            createKicadBoard(),
            (component) => component.footprint
        ),
        [expected, expected]
    )
})

test('KiCad footprint transforms place the 3D component and its pad on the board', async () => {
    const source = `(kicad_pcb (version 20260616)
        (gr_rect (start 20 5) (end 35 20) (layer "Edge.Cuts"))
        (footprint "Made:Contact" (layer "F.Cu")
            (transform (translate 25.4 12.7) (rotate 90) (scale 1 1))
            (property "Reference" "J1" (at 0 2 90) (layer "F.SilkS"))
            (pad "1" smd rect (at 2.54 0 90) (size 1 2) (layers "F.Cu"))
            (model "body.step")))`
    const board = EcadParserService.parseArrayBuffer(
        'made.kicad_pcb',
        new TextEncoder().encode(source).buffer
    )
    const scene = await EcadScene3dService.prepare(board)
    const { boardPositionMil, rotationDeg } = scene.components[0]
    const [pad] = scene.detail.pads

    assert.deepEqual([boardPositionMil.x, boardPositionMil.y], [1000, 500])
    assert.equal(rotationDeg, 90)
    assert.deepEqual([pad.x, pad.y], [1000, 400])
})

test('3D components of Altium boards carry their comment as value', async () => {
    const expected = { C1: '100nF', R1: '4k7', J1: '' }

    assert.deepEqual(
        await sceneFields(
            'neutral.PcbDoc',
            createNativePcbBuffer([
                { designator: 'C1', footprint: 'CHIP_SMALL', comment: '100nF' },
                { designator: 'R1', footprint: 'CHIP_SMALL', comment: '4k7' },
                { designator: 'J1', footprint: 'CHIP_LARGE' }
            ]),
            ({ value }) => value
        ),
        [expected, expected]
    )
})
