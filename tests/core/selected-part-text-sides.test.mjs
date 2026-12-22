import assert from 'node:assert/strict'
import test from 'node:test'
import { AltiumLibraryProbe } from '../helpers/AltiumLibraryProbe.mjs'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'

const MILLIMETERS = 0.0254

/**
 * Texts with the width in which Altium Designer draws them, in sixths of their
 * height, and with their sides as KiCad 10 draws them: the first letter of a
 * text on the left, the middle of a centered one, and the last letter of a text
 * on the right. These count from the place, in parts of the size, for a pen of
 * 15 percent of the size.
 */
const DRAWN = [
    ['C12', 15, { left: 0.289, center: 0, right: -0.289 }],
    ['GND', 16, { left: 0.289, center: 0, right: -0.289 }],
    ['PIN 1', 25, { left: 0.337, center: 0.024, right: -0.29 }],
    ['NOTE', 22, { left: 0.337, center: 0.024, right: -0.29 }]
]

/** Places of the texts by the side and the angle of their part. */
const PLACEMENTS = [
    { isBottom: false, turn: 0 },
    { isBottom: false, turn: 37 },
    { isBottom: true, turn: 90 }
]

/**
 * Exports a made-up KiCad part with one text and reads the text back.
 * @param {object} look Text, size, angle, alignment, font, and side of the part.
 * @returns {Promise<{ along: number, height: number }>} Place of the first letter along the reading direction, counted from the place of the text in KiCad, and height, in millimeters.
 */
async function exported({
    text,
    size,
    angle = 0,
    align,
    face = '',
    isMirrored = false,
    isInverted = false,
    placement: { isBottom, turn } = PLACEMENTS[0]
}) {
    const [x, y] = [3, 2]
    const placed = (isBottom ? 180 - angle : angle) + turn
    const justify = [
        align === 'center' ? '' : align,
        isMirrored !== isBottom ? 'mirror' : ''
    ].join(' ')
    const more = `(fp_text user "${text}"
        (at ${x} ${isBottom ? y : -y} ${((placed % 360) + 360) % 360})
        (unlocked yes)
        (layer "${isBottom ? 'B' : 'F'}.SilkS"${isInverted ? ' knockout' : ''})
        (effects (font ${face && `(face "${face}")`} (size ${size} ${size})
            (thickness ${0.15 * size})) ${justify.trim() && `(justify ${justify})`}))`
    const documents = await FakePartDocuments.open({
        'made/part.kicad_pcb': FakePartDocuments.board([
            FakePartDocuments.footprint({ isBottom, angle: turn, more })
        ])
    })
    const result = await FakePartDocuments.export('altium', documents)
    const found = AltiumLibraryProbe.footprint(
        result.bytes('altium/LAND.PcbLib')
    ).texts.find((item) => item.text === text)
    const radians = (found.rotation * Math.PI) / 180
    const along =
        (found.x * MILLIMETERS - x) * Math.cos(radians) +
        (found.y * MILLIMETERS - y) * Math.sin(radians)
    return {
        along: isMirrored ? -along : along,
        height: found.height * MILLIMETERS
    }
}

/**
 * Returns the side of a text that its alignment names.
 * @param {number} first Place of the first letter.
 * @param {number} width Width of the text.
 * @param {string} align Alignment.
 * @returns {number}
 */
function sideOf(first, width, align) {
    return first + { left: 0, center: width / 2, right: width }[align]
}

for (const placement of PLACEMENTS) {
    const name =
        (placement.isBottom ? 'bottom' : 'top') + ' at ' + placement.turn

    test(`texts of a KiCad part keep their sides in Altium, ${name}`, async () => {
        for (const [text, sixths, sides] of DRAWN) {
            for (const [align, side] of Object.entries(sides)) {
                for (const look of [
                    { size: 1 },
                    { size: 2, angle: 90 },
                    { size: 1.2, angle: 30, isMirrored: true }
                ]) {
                    const { along, height } = await exported({
                        text,
                        align,
                        placement,
                        ...look
                    })
                    const found = sideOf(along, (sixths / 6) * height, align)
                    // The room beside a letter differs by a step of 1/21.
                    assert.ok(
                        Math.abs(found / look.size - side) < 0.05,
                        [text, align, look.size, found].join(' ')
                    )
                }
            }
        }
    })
}

test('texts of other fonts have less room beside them', async () => {
    for (const align of ['left', 'center', 'right']) {
        const look = { text: 'HOLE', size: 1, align, face: 'Arial' }
        const { along } = await exported(look)
        const side = { left: 0.06, center: 0, right: -0.06 }[align]
        assert.ok(Math.abs(sideOf(along, 22 / 6, align) - side) < 0.001, align)
    }
})

test('inverted texts bring the room of the font Arial', async () => {
    const look = { text: 'HOLE', size: 1, align: 'left', isInverted: true }
    const { along: other } = await exported({ ...look, face: 'Arial' })
    const { along: stroke } = await exported(look)

    assert.ok(Math.abs(other) < 0.001)
    assert.ok(Math.abs(stroke - (4 / 21 + 0.099 - 0.06)) < 0.001)
})
