import assert from 'node:assert/strict'
import test from 'node:test'
import { AppControllerDocumentSelection } from '../../src/AppControllerDocumentSelection.mjs'
import { DocumentPreferredViewResolver } from '../../src/DocumentPreferredViewResolver.mjs'
import { EcadDocumentType } from '../../src/core/ecad/EcadDocumentType.mjs'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EcadRendererService } from '../../src/core/ecad/EcadRendererService.mjs'

const FAKE_SYMBOL_LIBRARY = `(kicad_symbol_lib (version 20231120) (generator "fake")
  (symbol "Fake_Part" (in_bom yes) (on_board yes)
    (property "Reference" "U" (at 0 7.62 0) (effects (font (size 1.27 1.27))))
    (property "Value" "Fake_Part" (at 0 -7.62 0) (effects (font (size 1.27 1.27))))
    (symbol "Fake_Part_0_1"
      (rectangle (start -5.08 5.08) (end 5.08 -5.08)
        (stroke (width 0.254) (type default)) (fill (type none))))
    (symbol "Fake_Part_1_1"
      (pin input line (at -7.62 0 0) (length 2.54)
        (name "A" (effects (font (size 1.27 1.27))))
        (number "1" (effects (font (size 1.27 1.27))))))))
`

const FAKE_FOOTPRINT = `(footprint "Fake_Pad_Pair" (version 20240108) (generator "fake")
  (layer "F.Cu")
  (pad "1" smd rect (at -1 0) (size 1 1) (layers "F.Cu" "F.Paste" "F.Mask"))
  (pad "2" smd rect (at 1 0) (size 1 1) (layers "F.Cu" "F.Paste" "F.Mask")))
`

const FAKE_SCHEMATIC = `(kicad_sch (version 20231120) (generator "fake")
  (uuid "00000000-0000-0000-0000-000000000001")
  (paper "A4")
  (lib_symbols)
  (text "Fake sheet" (at 25.4 25.4 0) (effects (font (size 1.27 1.27)))))
`

const FAKE_BOARD = `(kicad_pcb (version 20240108) (generator "fake")
  (general (thickness 1.6))
  (layers (0 "F.Cu" signal) (31 "B.Cu" signal) (44 "Edge.Cuts" user))
  (gr_rect (start 0 0) (end 10 10) (layer "Edge.Cuts")
    (stroke (width 0.1) (type default))))
`

/**
 * Encodes fake KiCad source text as an intake entry.
 * @param {string} name Project-relative entry path.
 * @param {string} text Source text.
 * @returns {{ name: string, buffer: ArrayBuffer }}
 */
function entry(name, text) {
    return { name, buffer: new TextEncoder().encode(text).buffer }
}

/**
 * Parses fake entries and wraps documents like the controller session.
 * @param {{ name: string, buffer: ArrayBuffer }[]} entries Intake entries.
 * @returns {Promise<{ id: string, documentModel: object }[]>}
 */
async function loadSession(entries) {
    const result = await EcadParserService.parseEntries(entries, {
        worker: false
    })
    return result.documents.map((documentModel, index) => ({
        id: 'doc-' + index,
        documentModel
    }))
}

/**
 * Finds one session document by its source path.
 * @param {{ id: string, documentModel: object }[]} documents Session docs.
 * @param {string} fileName Source path.
 * @returns {{ id: string, documentModel: object }}
 */
function byName(documents, fileName) {
    const found = documents.find(
        (item) => EcadDocumentType.fileName(item.documentModel) === fileName
    )
    assert.ok(found, 'missing document ' + fileName)
    return found
}

test('KiCad symbol and footprint libraries render their parts instead of an empty sheet', async () => {
    const documents = await loadSession([
        entry('Lab/parts/fake.kicad_sym', FAKE_SYMBOL_LIBRARY),
        entry('Lab/parts/fake.pretty/Fake_Pad_Pair.kicad_mod', FAKE_FOOTPRINT)
    ])
    const symbolLibrary = byName(documents, 'Lab/parts/fake.kicad_sym')
    const footprint = byName(
        documents,
        'Lab/parts/fake.pretty/Fake_Pad_Pair.kicad_mod'
    )

    assert.equal(EcadDocumentType.isLibrary(symbolLibrary.documentModel), true)
    assert.equal(EcadDocumentType.isLibrary(footprint.documentModel), true)

    const schematicSvg = EcadRendererService.renderSchematic(
        symbolLibrary.documentModel
    )
    assert.doesNotMatch(schematicSvg, /Drop schematic file/u)
    assert.match(schematicSvg, /schematic-svg--circuitjson/u)

    const pcbSvg = EcadRendererService.renderPcb(footprint.documentModel)
    assert.doesNotMatch(pcbSvg, /No PCB entities/u)
    assert.match(pcbSvg, /<svg[^>]*pcb-svg/u)
})

test('KiCad symbol libraries show their symbols side by side with readable names', async () => {
    const names = ['Fake_Part', 'Fake_Other_Part']
    const symbols = /\(symbol "Fake_Part"[\s\S]*\)(?=\)\s*$)/u.exec(
        FAKE_SYMBOL_LIBRARY
    )[0]
    const [library] = await loadSession([
        entry(
            'fake.kicad_sym',
            FAKE_SYMBOL_LIBRARY.replace(
                symbols,
                names
                    .map((name) => symbols.replaceAll('Fake_Part', name))
                    .join('\n')
            )
        )
    ])
    const svg = EcadRendererService.renderSchematic(library.documentModel)
    const height = Number(/viewBox="[^"]* ([\d.]+)"/u.exec(svg)[1])
    const texts = new Map(
        [
            ...svg.matchAll(
                /<text class="schematic-text" x="([^"]*)" y="([^"]*)"[^>]* font-size="([^"]*)"[^>]*>([^<]*)</gu
            )
        ].map(([, x, y, size, text]) => [
            text,
            { x: Number(x), y: Number(y), size: Number(size) }
        ])
    )

    const [first, second] = names.map((name) => texts.get(name))
    assert.equal(Math.hypot(first.x - second.x, first.y - second.y) > 10, true)
    for (const { size } of [first, second]) {
        assert.equal(size / height > 0.02, true)
    }
})

test('KiCad symbol libraries stand upright and fill only what KiCad fills', async () => {
    const [library] = await loadSession([
        entry('fake.kicad_sym', FAKE_SYMBOL_LIBRARY)
    ])
    const svg = EcadRendererService.renderSchematic(library.documentModel)
    const height = (text) =>
        Number(
            new RegExp(
                `<text class="schematic-text" x="[^"]*" y="([^"]*)"[^>]*>${text}<`,
                'u'
            ).exec(svg)[1]
        )

    // KiCad counts y upwards in a library, so the reference stands on top.
    assert.equal(height('U') < 0, true)
    assert.equal(height('Fake_Part') > 0, true)
    assert.match(svg, /<rect class="schematic-shape[^>]* fill="none"/u)
})

test('Folder loads activate root design documents ahead of nested copies and libraries', async () => {
    const documents = await loadSession([
        entry('Lab/archive/copy-01/lab.kicad_pcb', FAKE_BOARD),
        entry('Lab/archive/copy-01/lab.kicad_sch', FAKE_SCHEMATIC),
        entry('Lab/archive/copy-01/parts/fake.kicad_sym', FAKE_SYMBOL_LIBRARY),
        entry('Lab/parts/fake.kicad_sym', FAKE_SYMBOL_LIBRARY),
        entry('Lab/lab.kicad_sch', FAKE_SCHEMATIC),
        entry('Lab/lab.kicad_pcb', FAKE_BOARD)
    ])
    const rootBoard = byName(documents, 'Lab/lab.kicad_pcb')
    const rootSchematic = byName(documents, 'Lab/lab.kicad_sch')
    const loadedView = DocumentPreferredViewResolver.resolve(
        rootBoard.documentModel
    )

    const loadedId = AppControllerDocumentSelection.resolveLoadedDocumentId(
        documents,
        loadedView,
        { adoptPreferredView: true }
    )
    assert.equal(loadedId, rootBoard.id)

    const patch = AppControllerDocumentSelection.buildCompatibleViewPatch(
        'schematic',
        { documents, activeDocumentId: loadedId, activeView: loadedView }
    )
    assert.equal(patch.activeDocumentId, rootSchematic.id)
})
