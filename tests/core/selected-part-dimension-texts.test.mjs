import assert from 'node:assert/strict'
import test from 'node:test'
import { SExpressionTree } from 'kicad-toolkit/extensions'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'

const { child, children } = SExpressionTree

/**
 * Opens a made-up board with one turned part, which has an arrow with a text.
 * KiCad stores such an arrow with its places and angles on the board.
 * @param {number} angle Angle of the part and of the text.
 * @param {boolean} isBottom Whether the part lies on the bottom.
 * @returns {Promise<object[]>}
 */
async function openPart(angle, isBottom) {
    const layer = isBottom ? 'B.Cu' : 'F.Cu'
    return FakePartDocuments.open({
        'made/part.kicad_pcb': FakePartDocuments.board([
            FakePartDocuments.footprint({
                angle,
                isBottom,
                more: `(dimension (type leader) (layer "${layer}")
                    (pts (xy 66 64) (xy 67 62))
                    (format (units 0) (units_format 0) (precision 2)
                        (override_value "7L"))
                    (style (thickness 0.2) (arrow_length 1.27)
                        (text_position_mode 0) (text_frame 1) (extension_offset 0))
                    (gr_text "7L" (at 70 60 ${angle}) (layer "${layer}")
                        (effects (font (size 1.2 1.2) (thickness 0.15))
                            ${isBottom ? '(justify mirror)' : ''})))`
            })
        ])
    })
}

/**
 * Brings an angle into the range from 0 up to 360 degrees.
 * @param {number} angle Angle in degrees.
 * @returns {number}
 */
const positive = (angle) => ((angle % 360) + 360) % 360

/** Verifies that the text of an arrow is as readable as in KiCad. */
test('texts at arrows of turned parts do not stand on their head', async () => {
    // Stated angle, and the one that KiCad draws on the board.
    const cases = [
        [90, 90],
        [180, 0],
        [270, 90]
    ]
    for (const isBottom of [false, true]) {
        for (const [stated, drawn] of cases) {
            const label = `${isBottom ? 'bottom' : 'top'} at ${stated}`
            const documents = await openPart(stated, isBottom)
            const { documentModel } = documents[0]
            const rows = Array.isArray(documentModel)
                ? documentModel
                : documentModel.model
            const row = rows.find(({ text }) => text === '7L')
            assert.equal(
                positive(row.ccw_rotation),
                positive(isBottom ? -drawn : drawn),
                label
            )

            const result = await FakePartDocuments.export('kicad', documents)
            const root = result.tree(
                result.paths.find((path) =>
                    /^kicad\/[^/]+\.kicad_mod$/u.test(path)
                )
            )
            const text = children(root, 'fp_text').find(
                (node) => node[2] === '7L'
            )
            // The part lies in the library without its turn on the board.
            // KiCad flips a part around its horizontal axis, which turns a
            // text by half a turn.
            assert.equal(
                positive(Number(child(text, 'at')[3] || 0)),
                positive(isBottom ? 180 + stated - drawn : drawn - stated),
                label
            )
        }
    }
})
