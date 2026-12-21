import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadDocumentComponents } from '../../src/core/ecad/EcadDocumentComponents.mjs'
import { EcadRendererService } from '../../src/core/ecad/EcadRendererService.mjs'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'

const { PINS } = FakePartDocuments
const PATH = 'made/parts.kicad_sym'

/**
 * Writes a fake symbol that extends another one and states only its value.
 * @param {string} name Symbol name.
 * @param {string} base Name of the symbol it extends.
 * @returns {string}
 */
function derived(name, base) {
    return `(symbol "${name}" (extends "${base}")
        (property "Reference" "U" (at 0 7.62 0) (effects (font (size 1.27 1.27))))
        (property "Value" "${name}" (at 0 -7.62 0) (effects (font (size 1.27 1.27)))))`
}

/**
 * Opens a fake symbol library.
 * @param {string[]} symbols Symbols of the library.
 * @returns {Promise<{ id: string, documentModel: object }[]>}
 */
function openLibrary(symbols) {
    return FakePartDocuments.open({
        [PATH]: `(kicad_symbol_lib (version 20251024) (generator "fake")
            ${symbols.join('\n')})`
    })
}

/**
 * Counts the lines and shapes of a library preview.
 * @param {{ documentModel: object }} library Opened library.
 * @returns {Record<string, number>} Counts by kind.
 */
function drawing({ documentModel }) {
    const svg = EcadRendererService.renderSchematic(documentModel)
    const kinds = [
        ...svg.matchAll(
            /class="(?:schematic-shape )?(schematic-(?:wire|shape--[a-z]+))"/gu
        )
    ].map(([, kind]) => kind)
    return Object.fromEntries(
        [...new Set(kinds)].map((kind) => [
            kind,
            kinds.filter((other) => other === kind).length
        ])
    )
}

/**
 * Lists the names of the symbols that the app shows for a library.
 * @param {{ documentModel: object }} library Opened library.
 * @returns {string[]}
 */
function listed({ documentModel }) {
    return EcadDocumentComponents.resolve(documentModel)
        .map(({ designator }) => designator)
        .sort()
}

const BASE = FakePartDocuments.symbol({ name: 'UNEVEN' })
// The one that extends a derived symbol stands before both of its bases.
const FAMILY = [derived('TWICE', 'ONCE'), BASE, derived('ONCE', 'UNEVEN')]

test('the preview of a KiCad library draws symbols that extend another one like their base', async () => {
    const [base] = await openLibrary([BASE])
    const [family] = await openLibrary(FAMILY)
    const single = drawing(base)

    assert.equal(single['schematic-wire'] >= PINS.length, true)
    assert.equal(single['schematic-shape--rect'], 1)
    assert.deepEqual(
        drawing(family),
        Object.fromEntries(
            Object.entries(single).map(([kind, count]) => [kind, count * 3])
        )
    )
    assert.equal(listed(family).length, 3)
})

test('a KiCad part export of a symbol that extends another one brings the pins of its base', async () => {
    const documents = await openLibrary(FAMILY)
    for (const part of ['ONCE', 'TWICE']) {
        const result = await FakePartDocuments.export('kicad', documents, {
            active: PATH,
            part
        })
        const path = result.paths.find((name) =>
            /^kicad\/[^/]*\.kicad_sym$/u.test(name)
        )

        assert.deepEqual(FakePartDocuments.pinsOf(result.tree(path)), [
            [...PINS]
        ])
        assert.match(result.text(path), /\(rectangle /u)
        assert.doesNotMatch(result.text(path), /extends/u)
    }
})

test('a KiCad library opens with a warning when the base of a symbol is missing', async () => {
    const [library] = await openLibrary([BASE, derived('ALONE', 'ABSENT')])
    const [base] = await openLibrary([BASE])

    assert.equal(listed(library).includes('ALONE'), true)
    assert.deepEqual(drawing(library), drawing(base))
    assert.deepEqual(
        library.documentModel.diagnostics
            .filter(({ message }) => message.includes('"ALONE"'))
            .map(({ severity }) => severity),
        ['warning']
    )
})
