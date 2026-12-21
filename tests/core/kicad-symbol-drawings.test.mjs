import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadDocumentBom } from '../../src/core/ecad/EcadDocumentBom.mjs'
import { EcadDocumentComponents } from '../../src/core/ecad/EcadDocumentComponents.mjs'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EcadRendererService } from '../../src/core/ecad/EcadRendererService.mjs'

const FONT = '(effects (font (size 1.27 1.27)))'
const STROKE = '(stroke (width 0.2) (type default)) (fill (type none))'
const BODY = `(rectangle (start -5.08 5.08) (end 5.08 -5.08) ${STROKE})`

/**
 * Writes one pin of a fake symbol.
 * @param {number} number Pin number.
 * @param {string} shape Pin shape.
 * @param {string} place Position and angle.
 * @returns {string}
 */
function pin(number, shape, place) {
    return `(pin passive ${shape} (at ${place}) (length 2.54)
        (name "~" ${FONT}) (number "${number}" ${FONT}))`
}

/**
 * Writes a fake symbol with two units, each with a text, whose first unit also
 * has a second body style.
 * @param {string} name Symbol name.
 * @returns {string}
 */
function symbol(name) {
    return `(symbol "${name}" (in_bom yes) (on_board yes)
        (property "Reference" "X" (at 0 7.62 0) ${FONT})
        (property "Value" "PART" (at 0 -7.62 0) ${FONT})
        (symbol "PART_1_1" ${BODY} (text "FIRST" (at 0 2.54 0) ${FONT})
            ${pin(1, 'line', '-7.62 0 0')} ${pin(2, 'inverted', '7.62 0 180')})
        (symbol "PART_2_1" ${BODY} (text "SECOND" (at 0 2.54 900) ${FONT})
            ${pin(3, 'line', '-7.62 0 0')})
        (symbol "PART_1_2" (circle (center 0 0) (radius 3) ${STROKE})
            (text "OTHER" (at 0 0 0) ${FONT})))`
}

/**
 * Opens a fake KiCad file the way the app does.
 * @param {string} name File name.
 * @param {string} source Source text.
 * @returns {Promise<object>}
 */
async function open(name, source) {
    const { documents } = await EcadParserService.parseEntries(
        [{ name, buffer: new TextEncoder().encode(source).buffer }],
        { worker: false }
    )
    return documents[0]
}

/**
 * Opens a fake symbol library.
 * @returns {Promise<object>}
 */
function openLibrary() {
    return open(
        'fake.kicad_sym',
        `(kicad_symbol_lib (version 20251024) (generator "fake")
            ${symbol('PART')})`
    )
}

/**
 * Opens a fake sheet with placed units of the fake symbol.
 * @param {{ reference: string, unit: number, x: number, angle?: number }[]} units Placed units.
 * @returns {Promise<object>}
 */
function openSheet(units) {
    const placed = units.map(
        ({ reference, unit, x, angle = 0 }) =>
            `(symbol (lib_id "Fake:PART") (at ${x} 60 ${angle}) (unit ${unit})
                (in_bom yes) (on_board yes) (dnp no) (uuid "${reference}-${unit}")
                (property "Reference" "${reference}" (at ${x} 50 0) ${FONT})
                (property "Value" "PART" (at ${x} 70 0) ${FONT}))`
    )
    return open(
        'fake.kicad_sch',
        `(kicad_sch (version 20250114) (generator "fake") (uuid "sheet")
            (paper "A4") (lib_symbols ${symbol('Fake:PART')})
            ${placed.join('\n')})`
    )
}

/**
 * Lists the drawn texts of a library preview.
 * @param {string} svg Drawing.
 * @returns {Map<string, { x: number, y: number, upright: boolean }>} Texts by content.
 */
function previewTexts(svg) {
    return new Map(
        [
            ...svg.matchAll(
                /<text class="schematic-text" x="([^"]*)" y="([^"]*)"([^>]*)>([^<]*)</gu
            )
        ].map(([, x, y, rest, text]) => [
            text,
            { x: Number(x), y: Number(y), upright: rest.includes('rotate(270') }
        ])
    )
}

test('KiCad sheets show the texts inside of symbols, also of turned ones', async () => {
    const svg = EcadRendererService.renderSchematic(
        await openSheet([
            { reference: 'X1', unit: 1, x: 40 },
            { reference: 'X1', unit: 2, x: 80 },
            { reference: 'X2', unit: 1, x: 120, angle: 90 }
        ])
    )
    const drawn = [
        ...svg.matchAll(
            /<g class="schematic-text" aria-label="(FIRST|SECOND|OTHER)"([^>]*)>/gu
        )
    ].map(([, text, rest]) => [
        text,
        /data-component="([^"]*)"/u.exec(rest)?.[1],
        /transform="([^"]*)"/u.exec(rest)?.[1] || ''
    ])

    // The second body style stays away, and the text of a turned symbol turns
    // with it around its own place.
    assert.deepEqual(drawn, [
        ['FIRST', 'X1', ''],
        ['SECOND', 'X1', 'rotate(-90 80 57.46)'],
        ['FIRST', 'X2', 'rotate(-90 117.46 60)']
    ])
})

test('KiCad symbol libraries show the units of a symbol with their texts side by side', async () => {
    const library = await openLibrary()
    const texts = previewTexts(EcadRendererService.renderSchematic(library))
    const [one, two] = ['XA', 'XB'].map((name) => texts.get(name))

    assert.equal(one.y, two.y)
    assert.equal(Math.abs(two.x - one.x) > 10.16, true)
    assert.equal(texts.get('FIRST').x, one.x)
    assert.equal(texts.get('FIRST').upright, false)
    assert.equal(texts.get('SECOND').x, two.x)
    assert.equal(texts.get('SECOND').upright, true)
    assert.equal(texts.has('OTHER'), false)
})

test('KiCad symbol libraries list a symbol with several units once', async () => {
    const library = await openLibrary()

    assert.equal(EcadDocumentComponents.resolve(library).length, 1)
    assert.deepEqual(
        EcadDocumentBom.resolve(library).map((row) => row.quantity),
        [1]
    )
})

test('KiCad symbol libraries mark an inverted pin with a circle', async () => {
    const svg = EcadRendererService.renderSchematic(await openLibrary())
    const circles = [
        ...svg.matchAll(
            /<circle class="schematic-shape[^"]*" cx="([^"]*)" cy="([^"]*)" r="([^"]*)"/gu
        )
    ].map((match) => match.slice(1).map(Number))

    // One circle touches the body at 5.08 and sits on the pin; the circle of
    // the second body style is not drawn.
    assert.equal(circles.length, 1)
    const [[x, y, radius]] = circles
    assert.equal(Math.abs(x - radius - 5.08) < 1e-6, true)
    assert.equal(y, 0)
})
