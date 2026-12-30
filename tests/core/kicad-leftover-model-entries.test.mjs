import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EcadScene3dService } from '../../src/core/ecad/EcadScene3dService.mjs'
import { PcbAssemblyExportService } from '../../src/core/PcbAssemblyExportService.mjs'

const BODY_MM = [12, 4, 2]
const VRML_UNIT_MM = 2.54
const FOLDER = 'parts/BAR-12/3D/'

/**
 * Writes one part with the given 3D models.
 * @param {string} designator Reference of the part.
 * @param {number} x Place on the board in millimeters.
 * @param {{ path: string, x?: number, turn?: number }[]} models Model entries in the order of the file.
 * @returns {string}
 */
function footprint(designator, x, models) {
    const entries = models.map(
        (model) =>
            `(model "${model.path}" (offset (xyz ${model.x || 0} 0 0))
            (scale (xyz 1 1 1)) (rotate (xyz 0 0 ${model.turn || 0})))`
    )

    return `(footprint "Made:Bar" (layer "F.Cu") (at ${x} 20)
        (property "Reference" "${designator}" (at 0 -8) (layer "F.SilkS"))
        (pad "1" smd rect (at -4 0) (size 1 1) (layers "F.Cu"))
        (pad "2" smd rect (at 4 0) (size 1 1) (layers "F.Cu"))
        ${entries.join('\n')})`
}

/**
 * Reads a KiCad board of 90 x 40 mm with the given parts.
 * @param {string[]} parts Parts of the board.
 * @returns {object} Document model.
 */
function readBoard(parts) {
    const source = `(kicad_pcb (version 20240108) (generator pcbnew)
        (general (thickness 1.6)) (paper "A4")
        (layers (0 "F.Cu" signal) (31 "B.Cu" signal) (44 "Edge.Cuts" user))
        (gr_rect (start 0 0) (end 90 40) (stroke (width 0.05) (type default))
         (fill none) (layer "Edge.Cuts"))
        ${parts.join('\n')})`

    return EcadParserService.parseArrayBuffer(
        'neutral.kicad_pcb',
        new TextEncoder().encode(source).buffer
    )
}

/**
 * Creates the model of a bar that stands on the middle of its bottom.
 * @param {string} relativePath Place of the file in the project.
 * @returns {object} Session asset.
 */
function barAsset(relativePath) {
    const [x, y, z] = BODY_MM.map((size) => size / VRML_UNIT_MM)
    const points = [0, z].flatMap((height) => [
        `${-x / 2} ${-y / 2} ${height}`,
        `${x / 2} ${-y / 2} ${height}`,
        `${x / 2} ${y / 2} ${height}`,
        `${-x / 2} ${y / 2} ${height}`
    ])
    const faces =
        '0,3,2,1,-1,4,5,6,7,-1,0,1,5,4,-1,1,2,6,5,-1,2,3,7,6,-1,3,0,4,7,-1'

    return {
        name: relativePath.split('/').at(-1),
        relativePath,
        format: 'wrl',
        payloadText:
            '#VRML V2.0 utf8\nShape { geometry IndexedFaceSet { coord' +
            ` Coordinate { point [ ${points.join(', ')} ] }` +
            ` coordIndex [ ${faces} ] } }\n`
    }
}

/**
 * Lists the turns of the models that a scene draws for each part.
 * @param {object} scene Scene description.
 * @returns {Record<string, number[]>} Turns in degrees by reference.
 */
function drawnTurns(scene) {
    const turns = {}
    for (const placement of scene.externalPlacements) {
        if (!placement.externalModel) continue
        const list = (turns[placement.designator] ||= [])
        list.push(Math.abs(placement.modelTransform.rotationDeg.z))
    }

    return turns
}

/**
 * Exports a board and measures the bodies of one part from above.
 * @param {object} documentModel Document model.
 * @param {object[]} sessionAssets Model files of the project.
 * @param {string} designator Reference of the part.
 * @returns {Promise<number[]>} Width and depth in millimeters.
 */
async function exportedSize(documentModel, sessionAssets, designator) {
    const { bytes } = await new PcbAssemblyExportService({
        boardTextureRenderer: null
    }).export({
        format: 'wrl',
        documentModel,
        sessionAssets,
        renderFallbackBodies: false
    })
    const points = new TextDecoder()
        .decode(bytes)
        .split('DEF ')
        .filter((shape) => shape.startsWith('component_' + designator))
        .flatMap((shape) => shape.match(/point \[([^\]]*)\]/u)[1].split(','))
        .map((point) => point.trim().split(/\s+/u).map(Number))
        .filter((point) => point.length === 3)

    // The exported file has its height on the second axis.
    return [0, 2].map((axis) => {
        const values = points.map((point) => point[axis])

        return Number((Math.max(...values) - Math.min(...values)).toFixed(2))
    })
}

test('KiCad parts with a leftover model entry are drawn once, as in KiCad', async () => {
    const right = '${KIPRJMOD}/' + FOLDER + 'bar.wrl'
    const documentModel = readBoard([
        // The entry without a folder comes from a part library. KiCad skips it.
        footprint('J1', 15, [{ path: 'bar.wrl', turn: 90 }, { path: right }]),
        footprint('J2', 45, [{ path: right }, { path: 'bar.wrl', turn: 90 }]),
        // The only entry of a part still finds its file by the name.
        footprint('J3', 75, [{ path: 'bar.wrl', turn: 90 }])
    ])
    const sessionAssets = [barAsset(FOLDER + 'bar.wrl')]

    for (const scene of [
        EcadScene3dService.build(documentModel, { sessionAssets }),
        await EcadScene3dService.prepare(documentModel, { sessionAssets })
    ]) {
        assert.deepEqual(drawnTurns(scene), { J1: [0], J2: [0], J3: [90] })
    }
    for (const [designator, size] of [
        ['J1', [12, 4]],
        ['J2', [12, 4]],
        ['J3', [4, 12]]
    ]) {
        assert.deepEqual(
            await exportedSize(documentModel, sessionAssets, designator),
            size,
            designator
        )
    }
})

test('KiCad parts that show one model several times keep all of them', async () => {
    const path = '${KIPRJMOD}/' + FOLDER + 'bar.wrl'
    const documentModel = readBoard([
        footprint('J1', 45, [
            { path, x: -10 },
            { path, x: 10, turn: 90 }
        ])
    ])
    const sessionAssets = [barAsset(FOLDER + 'bar.wrl')]

    assert.deepEqual(
        drawnTurns(EcadScene3dService.build(documentModel, { sessionAssets })),
        { J1: [0, 90] }
    )
    assert.deepEqual(
        await exportedSize(documentModel, sessionAssets, 'J1'),
        [28, 12]
    )
})
