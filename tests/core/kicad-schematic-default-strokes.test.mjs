import assert from 'node:assert/strict'
import test from 'node:test'

import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EcadRendererService } from '../../src/core/ecad/EcadRendererService.mjs'

/**
 * Builds a fake KiCad sheet with a wire, a bus, a frame, and a placed symbol
 * that all share one stroke.
 * @param {string} color Stored stroke color or an empty string.
 * @returns {string}
 */
function sheetSource(color) {
    const stroke = `(stroke (width 0) (type default) ${color})`
    const effects = '(effects (font (size 1.27 1.27)))'
    return `(kicad_sch (version 20211123) (generator eeschema)
  (uuid 20000000-0000-0000-0000-000000000000) (paper "A4")
  (lib_symbols
    (symbol "Fake:Part" (in_bom yes) (on_board yes)
      (property "Reference" "U" (id 0) (at 0 7 0) ${effects})
      (symbol "Part_0_1"
        (rectangle (start -5 5) (end 5 -5) ${stroke} (fill (type background))))
      (symbol "Part_1_1"
        (pin input line (at -7.54 0 0) (length 2.54)
          (name "A" ${effects}) (number "1" ${effects})))))
  (wire (pts (xy 20 20) (xy 60 20)) ${stroke}
    (uuid 20000000-0000-0000-0000-000000000001))
  (bus (pts (xy 20 30) (xy 60 30)) ${stroke}
    (uuid 20000000-0000-0000-0000-000000000002))
  (polyline (pts (xy 20 40) (xy 60 40)) ${stroke}
    (uuid 20000000-0000-0000-0000-000000000003))
  (symbol (lib_id "Fake:Part") (at 100 60 0) (unit 1)
    (uuid 20000000-0000-0000-0000-000000000004)
    (property "Reference" "U1" (id 0) (at 100 50 0) ${effects})))`
}

/**
 * Loads a fake sheet through the project loader and draws it.
 * @param {string} color Stored stroke color or an empty string.
 * @returns {Promise<string>} Schematic markup.
 */
async function drawSheet(color) {
    const { documents } = await EcadParserService.parseEntries(
        [
            {
                name: 'fake.kicad_sch',
                buffer: new TextEncoder().encode(sheetSource(color)).buffer
            }
        ],
        { worker: false }
    )
    return EcadRendererService.renderSchematic(documents[0])
}

/**
 * Verifies a sheet of KiCad 6, which stores four zeros for every stroke
 * without a chosen color, shows the same lines as a newer one, which leaves
 * the color out.
 */
test('KiCad sheets show strokes that state no color of their own', async () => {
    const sheet = await drawSheet('(color 0 0 0 0)')

    assert.equal((sheet.match(/<line class="schematic-line/gu) || []).length, 3)
    assert.match(
        sheet,
        /<line class="schematic-line"[^>]* stroke="var\(--schematic-default-ink-color\)"/u
    )
    assert.doesNotMatch(sheet, /stroke="rgba\(0,0,0,0\)"/u)
    assert.equal(sheet, await drawSheet(''))
})
