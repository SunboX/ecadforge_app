import assert from 'node:assert/strict'
import test from 'node:test'
import { AppControllerParserData } from '../../src/AppControllerParserData.mjs'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EcadScene3dService } from '../../src/core/ecad/EcadScene3dService.mjs'
import { FakeProjectArchives } from '../helpers/FakeProjectArchives.mjs'

const BODY = [
    '#VRML V2.0 utf8',
    'Shape { geometry IndexedFaceSet {',
    'coord Coordinate { point [ 0 0 0, 1 0 0, 0 1 0, 0 0 1 ] }',
    'coordIndex [ 0 2 1 -1 0 1 3 -1 1 2 3 -1 2 0 3 -1 ] } }'
].join('\n')

/** Models that the parts of the board name, in the order of the file. */
const PARTS = {
    // The place is right.
    J1: ['${KIPRJMOD}/parts/a/bar.wrl'],
    // Only the name of the file is still right.
    J2: ['bar.wrl'],
    J3: ['C:/library/3D/BAR.wrl'],
    // The first entry remained from a part library.
    J4: ['bar.wrl', '${KIPRJMOD}/parts/a/bar.wrl'],
    // Two folders hold a file of this name.
    J5: ['twin.wrl'],
    J6: ['${KIPRJMOD}/parts/b/twin.wrl']
}

/** Files of the project beside its board. */
const MODELS = ['parts/a/bar.wrl', 'parts/a/twin.wrl', 'parts/b/twin.wrl']

/**
 * Writes a KiCad board of 90 x 40 mm with the parts above.
 * @returns {string} File text.
 */
function board() {
    const footprints = Object.entries(PARTS).map(
        ([designator, models], index) =>
            `(footprint "Made:Bar" (layer "F.Cu") (at ${10 + index * 14} 20)
            (property "Reference" "${designator}" (at 0 -8) (layer "F.SilkS"))
            (pad "1" smd rect (at 0 0) (size 1 1) (layers "F.Cu"))
            ${models
                .map(
                    (path) =>
                        `(model "${path}" (offset (xyz 0 0 0))
                        (scale (xyz 1 1 1)) (rotate (xyz 0 0 0)))`
                )
                .join('\n')})`
    )

    return `(kicad_pcb (version 20240108) (generator pcbnew)
        (general (thickness 1.6)) (paper "A4")
        (layers (0 "F.Cu" signal) (31 "B.Cu" signal) (44 "Edge.Cuts" user))
        (gr_rect (start 0 0) (end 90 40) (stroke (width 0.05) (type default))
         (fill none) (layer "Edge.Cuts"))
        ${footprints.join('\n')})`
}

/**
 * Opens the project as an archive, the way the app does.
 * @returns {Promise<{ documentModel: object, sessionAssets: object[] }>}
 */
async function openArchive() {
    const { documents, assets } = await EcadParserService.parseEntries([
        {
            name: 'pack.zip',
            buffer: FakeProjectArchives.zip({
                'made.kicad_pcb': board(),
                ...Object.fromEntries(MODELS.map((path) => [path, BODY]))
            })
        }
    ])

    return {
        documentModel: documents[0],
        sessionAssets: assets.map((asset) =>
            AppControllerParserData.buildParsedAsset(asset)
        )
    }
}

/**
 * Opens the project as a folder, the way the app does.
 * @returns {Promise<{ documentModel: object, sessionAssets: object[] }>}
 */
async function openFolder() {
    const { documents } = await EcadParserService.parseEntries([
        {
            name: 'pack/made.kicad_pcb',
            buffer: new TextEncoder().encode(board()).buffer
        }
    ])

    return {
        documentModel: documents[0],
        sessionAssets: MODELS.map((path) =>
            AppControllerParserData.buildCompanionAsset(
                Object.assign(new File([BODY], path.split('/').at(-1)), {
                    webkitRelativePath: 'pack/' + path
                })
            )
        )
    }
}

/**
 * Lists the models that a scene draws for each part.
 * @param {{ documentModel: object, sessionAssets: object[] }} project Opened project.
 * @returns {Record<string, string[]>} Places of the files by reference.
 */
function drawnModels({ documentModel, sessionAssets }) {
    const scene = EcadScene3dService.build(documentModel, { sessionAssets })
    const drawn = {}
    for (const placement of scene.externalPlacements) {
        // A part whose file was not found keeps an empty reference.
        if (!placement.externalModel?.relativePath) continue
        const list = (drawn[placement.designator] ||= [])
        list.push(placement.externalModel.relativePath)
    }

    return drawn
}

test('KiCad parts have the same models from an archive as from a folder', async () => {
    const archive = drawnModels(await openArchive())

    assert.deepEqual(archive, {
        J1: ['pack/parts/a/bar.wrl'],
        J2: ['pack/parts/a/bar.wrl'],
        J3: ['pack/parts/a/bar.wrl'],
        J4: ['pack/parts/a/bar.wrl'],
        J6: ['pack/parts/b/twin.wrl']
    })
    assert.deepEqual(drawnModels(await openFolder()), archive)
})

test('Files of an archive and of a folder have names of the same kind', async () => {
    const [archive, folder] = await Promise.all([openArchive(), openFolder()])
    const files = ({ sessionAssets }) =>
        sessionAssets
            .map(({ name, relativePath }) => name + ' ' + relativePath)
            .sort()

    assert.deepEqual(files(archive), [
        'bar.wrl pack/parts/a/bar.wrl',
        'twin.wrl pack/parts/a/twin.wrl',
        'twin.wrl pack/parts/b/twin.wrl'
    ])
    assert.deepEqual(files(folder), files(archive))
})
