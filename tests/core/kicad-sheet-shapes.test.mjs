import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EcadRendererService } from '../../src/core/ecad/EcadRendererService.mjs'

const STROKE = '(stroke (width 0.2) (type default))'

/**
 * Opens a fake KiCad sheet the way the app does and draws it.
 * @param {string} graphics Graphics of the sheet.
 * @returns {Promise<string>}
 */
async function draw(graphics) {
    const source = `(kicad_sch (version 20260306) (generator "fake")
        (uuid "00000000-0000-0000-0000-000000000001") (paper "A4")
        (lib_symbols) ${graphics})`
    const { documents } = await EcadParserService.parseEntries(
        [
            {
                name: 'fake.kicad_sch',
                buffer: new TextEncoder().encode(source).buffer
            }
        ],
        { worker: false }
    )
    return EcadRendererService.renderSchematic(documents[0])
}

/**
 * Returns the first mark of the drawing with a class.
 * @param {string} svg Drawing.
 * @param {string} name Class name.
 * @returns {string}
 */
function mark(svg, name) {
    const found = new RegExp(`<\\w+ class="${name} [^>]*>`, 'u').exec(svg)
    assert.ok(found, 'missing mark ' + name)
    return found[0]
}

test('KiCad sheets show their rule areas as a closed dashed frame', async () => {
    const svg = await draw(`(rule_area (exclude_from_sim no) (in_bom yes)
        (on_board yes) (dnp no)
        (polyline (pts (xy 20 20) (xy 60 20) (xy 60 40))
            (stroke (width 0) (type dash)) (fill (type none))))`)
    const area = mark(svg, 'schematic-rule-area')

    assert.match(area, / d="M 20 20 L 60 20 L 60 40[^"]* Z"/u)
    assert.match(area, / fill="none"/u)
    assert.match(area, / stroke-dasharray="/u)
})

test('KiCad sheets keep open polylines open', async () => {
    const svg = await draw(`(polyline (pts (xy 80 20) (xy 90 40) (xy 100 20))
        ${STROKE} (fill (type none)))`)

    assert.match(
        mark(svg, 'schematic-polygon'),
        / d="M 80 20 L 90 40 L 100 20"/u
    )
})

test('KiCad sheets hatch a shape instead of filling it', async () => {
    const svg = await draw(`(rectangle (start 120 20) (end 140 40) ${STROKE}
        (fill (type hatch)))`)

    assert.match(mark(svg, 'schematic-hatch'), / fill="none"/u)
    assert.match(mark(svg, 'schematic-rect'), / fill="none"/u)
    assert.doesNotMatch(svg, /schematic-shape-fill/u)
})
