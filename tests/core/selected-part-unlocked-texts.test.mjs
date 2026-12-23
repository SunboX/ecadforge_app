import assert from 'node:assert/strict'
import test from 'node:test'
import { SExpressionTree } from 'kicad-toolkit/extensions'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'

const { child, children } = SExpressionTree

/**
 * Brings an angle into the range from 0 up to 360 degrees.
 * @param {number} angle Angle in degrees.
 * @returns {number}
 */
const positive = (angle) => ((angle % 360) + 360) % 360

/**
 * Exports a made-up part with a text of each kind to KiCad.
 * @param {number} partAngle Angle of the part on its board.
 * @param {number} textAngle Angle of both texts on the board.
 * @param {boolean} isBottom Whether the part lies on the bottom.
 * @returns {Promise<Map<string, Array>>} Text nodes of the exported footprint by their text.
 */
async function exportTexts(partAngle, textAngle, isBottom) {
    const layer = isBottom ? 'B.SilkS' : 'F.SilkS'
    const text = (value, y, mark) =>
        `(fp_text user "${value}" (at 4 ${y} ${textAngle}) ${mark} (layer "${layer}")
            (effects (font (size 1 1) (thickness 0.15))
                ${isBottom ? '(justify mirror)' : ''}))`
    const documents = await FakePartDocuments.open({
        'made/part.kicad_pcb': FakePartDocuments.board([
            FakePartDocuments.footprint({
                angle: partAngle,
                isBottom,
                more: text('FREE', 2, '(unlocked yes)') + text('KEPT', 5, '')
            })
        ])
    })
    const result = await FakePartDocuments.export('kicad', documents)
    const root = result.tree(
        result.paths.find((path) => /^kicad\/[^/]+\.kicad_mod$/u.test(path))
    )
    return new Map(children(root, 'fp_text').map((node) => [node[2], node]))
}

/** Verifies that texts KiCad may put on their head stay that way. */
test('unlocked texts of parts keep their mark and angle in KiCad footprints', async () => {
    for (const isBottom of [false, true]) {
        for (const partAngle of [0, 90]) {
            for (const textAngle of [0, 45, 180, 225, 270]) {
                const label = `${isBottom ? 'bottom' : 'top'}, part ${partAngle}, text ${textAngle}`
                const texts = await exportTexts(partAngle, textAngle, isBottom)
                assert.equal(
                    child(texts.get('FREE'), 'unlocked')?.[1],
                    'yes',
                    label
                )
                // The part lies in the library without its turn on the board,
                // and from the bottom it is flipped around its horizontal axis.
                assert.equal(
                    positive(Number(child(texts.get('FREE'), 'at')[3] || 0)),
                    positive(
                        isBottom
                            ? 180 + partAngle - textAngle
                            : textAngle - partAngle
                    ),
                    label
                )
            }
        }
    }
})

/** Verifies that the mark is not given to readable texts that lack it. */
test('texts without the mark get none in KiCad footprints', async () => {
    // A part from the bottom is flipped, which can put its texts on their
    // head; only the top shows whether the mark comes from the text.
    for (const textAngle of [0, 90]) {
        const texts = await exportTexts(0, textAngle, false)
        assert.equal(Boolean(child(texts.get('KEPT'), 'unlocked')), false)
    }
})
