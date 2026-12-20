import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { SchematicViewRenderer } from '../../src/ui/SchematicViewRenderer.mjs'
import { SchematicAreaProbe as Probe } from '../helpers/SchematicAreaProbe.mjs'

const FONT = '(effects (font (size 1.27 1.27)))'
const STYLE = '(stroke (width 0.254) (type default)) (fill (type none))'
const BOX = `(rectangle (start -7.62 5.08) (end 7.62 -5.08) ${STYLE})`

/**
 * Creates one library symbol.
 * @param {string} name Neutral symbol name.
 * @param {...string} units Graphics of every unit.
 * @returns {string}
 */
function createSymbol(name, ...units) {
    const bodies = units.map(
        (unit, index) => `(symbol "${name}_${index + 1}_1" ${unit})`
    )

    return (
        `(symbol "Made:${name}" (property "Reference" "U" (at 0 0 0) ${FONT})` +
        ` (property "Value" "${name}" (at 0 0 0) ${FONT}) ${bodies.join(' ')})`
    )
}

/**
 * Places one library symbol on the sheet.
 * @param {string} name Symbol name.
 * @param {string} designator Neutral designator.
 * @param {number[]} origin Origin of the symbol.
 * @param {{ angle?: number, unit?: number }} [placement] Angle and shown unit.
 * @returns {string}
 */
function placeSymbol(name, designator, [x, y], { angle = 0, unit = 1 } = {}) {
    return (
        `(symbol (lib_id "Made:${name}") (at ${x} ${y} ${angle}) (unit ${unit})` +
        ` (uuid "${designator}-${unit}")` +
        ` (property "Reference" "${designator}" (at ${x} ${y - 12} 0) ${FONT})` +
        ` (property "Value" "${name}" (at ${x} ${y + 12} 0) ${FONT}))`
    )
}

/**
 * Draws a sheet with one symbol of every kind.
 * @param {string} selectedKey Selected component key.
 * @returns {Promise<string>} Rendered schematic markup.
 */
async function drawSheet(selectedKey) {
    const pin =
        '(pin passive line (at -10.16 0 0) (length 2.54)' +
        ` (name "A" ${FONT}) (number "1" ${FONT}))`
    const source = `(kicad_sch (version 20231120) (generator "made")
        (uuid "sheet") (paper "A4")
        (lib_symbols
            ${createSymbol('BOX', BOX + pin)}
            ${createSymbol('ZIG', `(polyline (pts (xy -5.08 0) (xy -2.54 2.54) (xy 2.54 -2.54) (xy 5.08 0)) ${STYLE})`)}
            ${createSymbol('TWIN', BOX, BOX)})
        ${placeSymbol('BOX', 'U1', [50, 50])}
        ${placeSymbol('ZIG', 'R1', [100, 50])}
        ${placeSymbol('BOX', 'U2', [150, 50], { angle: 90 })}
        ${placeSymbol('TWIN', 'U3', [50, 120])}
        ${placeSymbol('TWIN', 'U3', [200, 120], { unit: 2 })}
        (sheet (at 220 30) (size 40 30) (stroke (width 0.1524) (type solid))
            (uuid "child")
            (property "Sheetname" "CHILD" (at 220 29 0) ${FONT})
            (property "Sheetfile" "child.kicad_sch" (at 220 61 0) ${FONT}))
        (sheet_instances (path "/" (page "1"))))`
    const { documents } = await EcadParserService.parseEntries([
        {
            name: 'areas.kicad_sch',
            buffer: new TextEncoder().encode(source).buffer
        }
    ])

    return SchematicViewRenderer.render(documents[0], selectedKey)
}

/**
 * Verifies the drawing of native KiCad symbols is covered and framed: one with
 * a rectangle, one of lines only, and one that is turned.
 */
test('KiCad symbols are covered where they are drawn', async () => {
    const extents = {
        U1: [42.38, 44.92, 57.62, 55.08],
        R1: [94.92, 47.46, 105.08, 52.54],
        U2: [144.92, 42.38, 155.08, 57.62]
    }

    for (const [key, extent] of Object.entries(extents)) {
        const markup = await drawSheet(key)
        const frames = Probe.frames(markup)

        Probe.assertCovered(markup, key, extent)
        assert.equal(frames.length, 1)
        Probe.assertFramed(frames[0], extent)
    }
})

/**
 * Verifies the symbol of a child sheet is covered and framed over its box.
 */
test('a KiCad sheet symbol is covered', async () => {
    const extent = [220, 30, 260, 60]
    const key = Probe.pick(await drawSheet(''), 240, 45)
    const markup = await drawSheet(key)

    assert.notEqual(key, '')
    Probe.assertCovered(markup, key, extent)
    Probe.assertFramed(Probe.frames(markup)[0], extent)
})

/**
 * Verifies the units of one KiCad component never share an area that spans the
 * sheet between them.
 */
test('KiCad units of one component keep their own areas', async () => {
    const markup = await drawSheet('U3')

    assert.equal(Probe.pick(markup, 50, 120), 'U3')
    assert.equal(Probe.pick(markup, 200, 120), 'U3')
    assert.equal(Probe.pick(markup, 125, 120), '')
    assert.equal(Probe.frames(markup).length, 2)
})
