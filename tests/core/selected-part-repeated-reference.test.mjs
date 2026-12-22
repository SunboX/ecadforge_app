import assert from 'node:assert/strict'
import test from 'node:test'
import { SExpressionTree } from 'kicad-toolkit/extensions'
import { EcadDocumentComponents } from '../../src/core/ecad/EcadDocumentComponents.mjs'
import { SelectedPartStitchedModelExporter } from '../../src/core/SelectedPartStitchedModelExporter.mjs'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'

const { child, children } = SExpressionTree

/** Keepout inside of the fake footprint, as the file states it for a board. */
const KEEPOUT = `(zone (net 0) (net_name "") (layers "F.Cu" "B.Cu")
    (uuid "22220000-0000-0000-0000-000000000001") (name "Antenna") (hatch edge 0.5)
    (connect_pads (clearance 0)) (min_thickness 0.25)
    (keepout (tracks not_allowed) (vias not_allowed) (pads allowed)
        (copperpour not_allowed) (footprints allowed))
    (polygon (pts (xy 61 62) (xy 65 62) (xy 65 64) (xy 61 64))))`

/**
 * Exports one part of a fake board for KiCad.
 * @param {string[]} footprints Footprints on the board.
 * @param {(rows: object[]) => string} [keyOf] Picks the key of the part.
 * @returns {Promise<Array>} Tree of the footprint file.
 */
async function exportFootprint(footprints, keyOf = () => 'U1') {
    const documents = await FakePartDocuments.open({
        'made/part.kicad_pcb': FakePartDocuments.board(footprints)
    })
    const result = await FakePartDocuments.export('kicad', documents, {
        part: keyOf(EcadDocumentComponents.resolve(documents[0].documentModel))
    })
    const path = result.paths.find((entry) =>
        /^kicad\/[^/]+\.kicad_mod$/u.test(entry)
    )
    return result.tree(path)
}

test('a part that shares its reference is exported with its own pads', async () => {
    const pads = [
        [['1', -2, 0, 0, 1, 0.5]],
        [
            ['1', -1, 0, 0, 0.6, 0.4],
            ['2', 1, 0, 0, 0.6, 0.4]
        ]
    ]
    const footprints = pads.map((list, index) =>
        FakePartDocuments.footprint({ x: 60 + 20 * index, pads: list })
    )

    // The reference names the first of them, the id of a row any of them.
    assert.deepEqual(
        FakePartDocuments.padsOf(await exportFootprint(footprints)),
        pads[0]
    )
    assert.deepEqual(
        FakePartDocuments.padsOf(
            await exportFootprint(footprints, (rows) => rows[1].pcbComponentId)
        ),
        pads[1]
    )
})

test('the keepout of a part is exported with it', async () => {
    const footprint = await exportFootprint([
        FakePartDocuments.footprint({ more: KEEPOUT })
    ])
    const [zone] = children(footprint, 'zone')
    const points = children(child(child(zone, 'polygon'), 'pts'), 'xy').map(
        (point) => point.slice(1).map((value) => Math.round(value))
    )

    assert.equal(child(zone, 'name')[1], 'Antenna')
    assert.deepEqual(child(zone, 'layers').slice(1).sort(), ['B.Cu', 'F.Cu'])
    assert.deepEqual(points.sort().map(String), ['1,2', '1,4', '5,2', '5,4'])
    assert.equal(child(child(zone, 'keepout'), 'pads')[1], 'allowed')
    assert.equal(child(child(zone, 'keepout'), 'tracks')[1], 'not_allowed')
})

test('files of a part with a shared reference carry the reference, not the key', async () => {
    const documents = await FakePartDocuments.open({
        'made/part.kicad_pcb': FakePartDocuments.board([
            FakePartDocuments.footprint(),
            FakePartDocuments.footprint({ x: 80 })
        ])
    })
    const [first, second] = EcadDocumentComponents.resolve(
        documents[0].documentModel
    )
    const { manifest, paths } = await FakePartDocuments.export(
        'kicad',
        documents,
        { part: second.componentKey }
    )

    assert.notEqual(first.componentKey, second.componentKey)
    assert.equal(manifest.selectedPart.designator, 'U1')
    assert.ok(paths.every((path) => !path.includes(second.componentKey)))
})

test('the stitched model holds the bodies of the exported part only', async () => {
    const body = (key, x) => ({
        componentKey: key,
        designator: 'U1',
        mountSide: 'top',
        rotationDeg: 0,
        positionMil: { x, y: 0, z: 0 },
        geometry: {
            kind: 'box',
            sizeMil: { x: 40, y: 20, z: 10 }
        }
    })
    const requested = []
    const exporter = new SelectedPartStitchedModelExporter({
        modelMeshLoader: (placement) => {
            requested.push(placement.componentKey)
            return []
        }
    })
    const placement = (key, x) => ({
        ...body(key, x),
        externalModel: { name: key + '.step', format: 'step' }
    })
    await exporter.append(
        { models: [], entries: [], diagnostics: [] },
        { designator: 'U1', componentKey: 'second' },
        {
            sceneDescription: {
                components: [],
                externalPlacements: ['first', 'second'].flatMap(
                    (key, index) => [
                        placement(key, 1000 * index),
                        placement(key, 1000 * index + 50)
                    ]
                )
            }
        },
        'LAND'
    )

    assert.deepEqual([...new Set(requested)], ['second'])
})
