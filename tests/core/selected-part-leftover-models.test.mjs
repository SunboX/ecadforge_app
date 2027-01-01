import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { SelectedPartExportService } from '../../src/core/SelectedPartExportService.mjs'

const FOLDER = 'parts/BAR-12/3D/'
const RIGHT = '${KIPRJMOD}/' + FOLDER + 'bar.wrl'

/**
 * Reads a KiCad board with one part.
 * @param {{ path: string, turn?: number }[]} models Model entries in the order of the file.
 * @returns {object} Document model.
 */
function readBoard(models) {
    const entries = models.map(
        ({ path, turn = 0 }) =>
            `(model "${path}" (offset (xyz 0 0 0)) (scale (xyz 1 1 1))
            (rotate (xyz 0 0 ${turn})))`
    )
    const source = `(kicad_pcb (version 20240108) (generator pcbnew)
        (general (thickness 1.6)) (paper "A4")
        (layers (0 "F.Cu" signal) (31 "B.Cu" signal) (44 "Edge.Cuts" user))
        (gr_rect (start 0 0) (end 40 40) (stroke (width 0.05) (type default))
         (fill none) (layer "Edge.Cuts"))
        (footprint "Made:Bar" (layer "F.Cu") (at 15 20)
        (property "Reference" "J1" (at 0 -8) (layer "F.SilkS"))
        (pad "1" smd rect (at 0 0) (size 1 1) (layers "F.Cu"))
        ${entries.join('\n')}))`

    return EcadParserService.parseArrayBuffer(
        'neutral.kicad_pcb',
        new TextEncoder().encode(source).buffer
    )
}

/**
 * Creates a model file of the project.
 * @param {string} relativePath Place of the file in the project.
 * @returns {object} Session asset.
 */
function asset(relativePath) {
    return {
        name: relativePath.split('/').at(-1),
        relativePath,
        format: 'wrl',
        file: new TextEncoder().encode(
            '#VRML V2.0 utf8\nShape { geometry IndexedFaceSet { coord' +
                ' Coordinate { point [ 0 0 0, 1 0 0, 1 1 0 ] }' +
                ` coordIndex [ 0,1,2,-1 ] } } # ${relativePath}\n`
        )
    }
}

/**
 * Exports the part and lists what the files show.
 * @param {string} format Target format.
 * @param {object} documentModel Document model.
 * @param {object[]} sessionAssets Model files of the project.
 * @returns {Promise<{ files: string[], turns: number[], diagnostics: string[] }>} Places of the packed model files, and the turns of the models that the footprint shows.
 */
async function exported(format, documentModel, sessionAssets) {
    const { entries, manifest } = await new SelectedPartExportService().export({
        format,
        documentId: 'board',
        selectedComponentKey: 'J1',
        documentModel,
        sessionAssets
    })
    const text = (pattern) => {
        const entry = entries.find(({ path }) => pattern.test(path))
        return entry ? new TextDecoder().decode(entry.bytes) : ''
    }
    const rows = JSON.parse(text(/\.circuit\.json$/u) || '[]')
    const footprint = text(/\.kicad_mod$/u)

    return {
        files: entries
            .filter(({ path }) => /^models\/.*\.wrl$/u.test(path))
            .map(({ bytes }) =>
                new TextDecoder().decode(bytes).split('# ').at(-1).trim()
            ),
        turns:
            format === 'kicad'
                ? [
                      ...footprint.matchAll(
                          /\(rotate\s+\(xyz\s+\S+\s+\S+\s+([^\s)]+)/gu
                      )
                  ].map((match) => Number(match[1]))
                : rows
                      .filter((row) => row.type === 'cad_component')
                      .map((row) => row.model_rotation.z),
        diagnostics: (manifest.diagnostics || []).map(({ code }) => code)
    }
}

test('exported parts hold the model of a leftover entry no second time', async () => {
    const files = [asset(FOLDER + 'bar.wrl')]
    const old = { path: 'bar.wrl', turn: 90 }

    for (const models of [
        [old, { path: RIGHT }],
        [{ path: RIGHT }, old],
        [{ path: '${KIPRJMOD}/old/bar.wrl', turn: 90 }, { path: RIGHT }]
    ]) {
        const documentModel = readBoard(models)
        for (const format of ['kicad', 'circuitjson', 'altium']) {
            const part = await exported(format, documentModel, files)
            assert.deepEqual(part.files, [FOLDER + 'bar.wrl'], format)
            if (format !== 'altium') assert.deepEqual(part.turns, [0], format)
        }
    }
})

test('exported parts leave out another file that only an old entry names', async () => {
    const files = [asset('archive/old-bar.wrl'), asset(FOLDER + 'bar.wrl')]
    const documentModel = readBoard([
        { path: 'old-bar.wrl', turn: 90 },
        { path: RIGHT }
    ])

    for (const format of ['kicad', 'circuitjson', 'altium']) {
        const part = await exported(format, documentModel, files)
        assert.deepEqual(part.files, [FOLDER + 'bar.wrl'], format)
        assert.ok(
            !part.diagnostics.includes('selected_part_model_asset_missing')
        )
    }
})

test('exported parts keep every model that is meant', async () => {
    const files = [asset(FOLDER + 'bar.wrl'), asset(FOLDER + 'cap.wrl')]

    for (const format of ['kicad', 'circuitjson']) {
        // The only entry of a part still finds its file by the name.
        assert.deepEqual(
            (
                await exported(
                    format,
                    readBoard([{ path: 'bar.wrl', turn: 90 }]),
                    files
                )
            ).turns,
            [90]
        )
        // One file can stand in several places of a part.
        assert.deepEqual(
            (
                await exported(
                    format,
                    readBoard([{ path: RIGHT, turn: 90 }, { path: RIGHT }]),
                    files
                )
            ).turns,
            [90, 0]
        )
        // Different files belong together.
        assert.deepEqual(
            (
                await exported(
                    format,
                    readBoard([
                        { path: RIGHT },
                        { path: '${KIPRJMOD}/' + FOLDER + 'cap.wrl', turn: 90 }
                    ]),
                    files
                )
            ).files.sort(),
            [FOLDER + 'bar.wrl', FOLDER + 'cap.wrl']
        )
    }
})
