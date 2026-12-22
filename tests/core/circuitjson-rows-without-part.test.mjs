import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadDocumentBom } from '../../src/core/ecad/EcadDocumentBom.mjs'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EcadRendererService } from '../../src/core/ecad/EcadRendererService.mjs'
import { EcadScene3dService } from '../../src/core/ecad/EcadScene3dService.mjs'
import { PcbAssemblyExportService } from '../../src/core/PcbAssemblyExportService.mjs'
import { SelectedPartBoardRows } from '../../src/core/SelectedPartBoardRows.mjs'

const PART = 'pcb_part_1'
const TEXT_FIELDS = {
    font: 'tscircuit2024',
    font_size: 1.5,
    layer: 'top',
    anchor_alignment: 'center'
}

/**
 * Writes an invented board with texts, a path, and a housing beside its part.
 * @param {{ pcb_component_id?: string }} owner Part the rows of the board name.
 * @returns {object[]} CircuitJSON rows.
 */
function boardRows(owner) {
    return [
        {
            type: 'pcb_board',
            pcb_board_id: 'pcb_board_1',
            center: { x: 0, y: 0 },
            width: 30,
            height: 20,
            thickness: 1.6,
            num_layers: 2,
            material: 'fr4'
        },
        {
            type: 'source_component',
            source_component_id: 'source_part_1',
            name: 'R1',
            ftype: 'simple_resistor',
            resistance: 1000
        },
        {
            type: 'pcb_component',
            pcb_component_id: PART,
            source_component_id: 'source_part_1',
            center: { x: -8, y: 0 },
            width: 3,
            height: 1.5,
            rotation: 0,
            layer: 'top'
        },
        {
            type: 'pcb_smtpad',
            pcb_smtpad_id: 'pcb_pad_1',
            pcb_component_id: PART,
            shape: 'rect',
            layer: 'top',
            x: -9,
            y: 0,
            width: 1,
            height: 1,
            port_hints: ['1']
        },
        {
            type: 'pcb_silkscreen_text',
            pcb_silkscreen_text_id: 'text_1',
            text: 'BOARD',
            anchor_position: { x: 4, y: 5 },
            ...TEXT_FIELDS,
            ...owner
        },
        {
            type: 'pcb_fabrication_note_text',
            pcb_fabrication_note_text_id: 'note_1',
            text: 'NOTE',
            anchor_position: { x: 4, y: -5 },
            ...TEXT_FIELDS,
            ...owner
        },
        {
            type: 'pcb_fabrication_note_path',
            pcb_fabrication_note_path_id: 'path_1',
            layer: 'top',
            route: [
                { x: 0, y: -8 },
                { x: 8, y: -8 }
            ],
            stroke_width: 0.2,
            ...owner
        }
    ]
}

/**
 * Opens rows like a file.
 * @param {object[]} rows CircuitJSON rows.
 * @returns {object} Document model.
 */
function open(rows) {
    return EcadParserService.parseArrayBuffer(
        'board.circuit.json',
        new TextEncoder().encode(JSON.stringify(rows)).buffer
    )
}

test('rows without a part are drawn like rows that name one', async () => {
    const free = open(boardRows({}))
    const owned = open(boardRows({ pcb_component_id: PART }))
    for (const text of ['BOARD', 'NOTE']) {
        assert.match(
            EcadRendererService.renderPcb(free, { side: 'top' }),
            RegExp(text)
        )
    }
    const scenes = await Promise.all(
        [free, owned].map((document) =>
            EcadScene3dService.prepare(document, { sessionAssets: [] })
        )
    )
    const [texts, ownedTexts] = scenes.map((scene) =>
        scene.detail.silkscreen.top.texts.map(({ value, text, x, y }) => ({
            text: value ?? text,
            x,
            y
        }))
    )
    assert.equal(texts.length > 0, true)
    assert.deepEqual(texts, ownedTexts)
    assert.equal(scenes[0].components.length, 1)
})

test('rows without a part change neither the parts list nor the part', () => {
    const document = open(boardRows({}))
    const bom = EcadDocumentBom.resolve(document)
    assert.deepEqual(
        bom.map((row) => row.designators),
        [['R1']]
    )
    const { model } = document
    const rowsOf = (component) =>
        SelectedPartBoardRows.collect({ elements: model, component }).map(
            (row) => row.type
        )
    const component = model.find((row) => row.type === 'pcb_component')
    assert.deepEqual(rowsOf(component), ['pcb_component', 'pcb_smtpad'])

    // A part without an id of its own does not take over the rows of the board.
    const { pcb_component_id: _id, ...unnamed } = component
    assert.deepEqual(
        SelectedPartBoardRows.collect({
            elements: [unnamed, ...model.filter((row) => row !== component)],
            component: unnamed
        }).map((row) => row.type),
        ['pcb_component']
    )
})

test('boards with rows without a part export to every format', async () => {
    const documentModel = open([
        ...boardRows({}),
        {
            type: 'cad_component',
            cad_component_id: 'cad_housing',
            source_component_id: 'source_part_1',
            position: { x: 0, y: 0, z: 5 }
        }
    ])
    for (const format of ['wrl', 'glb', 'step']) {
        const result = await new PcbAssemblyExportService({
            boardTextureRenderer: null
        }).export({ format, documentModel, sessionAssets: [] })
        const size = result.bytes?.length ?? result.text?.length ?? 0
        assert.equal(size > 1000, true, format)
    }
})
