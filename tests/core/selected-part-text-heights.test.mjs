import assert from 'node:assert/strict'
import test from 'node:test'
import { AltiumLibraryProbe } from '../helpers/AltiumLibraryProbe.mjs'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'

const MILLIMETERS = 0.0254

/**
 * Feet of the letter `H` above the place of a text as KiCad 10 draws them, in
 * parts of the text size, by the font, the pen, and the vertical alignment.
 */
const FEET = [
    ['', 0.1, { top: -1.041, middle: -0.456, bottom: 0.129 }],
    ['', 0.15, { top: -1.039, middle: -0.454, bottom: 0.131 }],
    ['', 0.2, { top: -1.036, middle: -0.451, bottom: 0.134 }],
    ['Arial', 0.15, { top: -1, middle: -0.415, bottom: 0.17 }]
]

/** Sizes and angles of the texts. */
const LOOKS = [
    { size: 1, angle: 0 },
    { size: 2, angle: 90 },
    { size: 1.2, angle: 30 }
]

/** Texts in every font, alignment, size, and angle, plain and inverted. */
const TEXTS = FEET.flatMap(([face, pen, places]) =>
    Object.entries(places).flatMap(([align, feet]) =>
        LOOKS.flatMap((look) =>
            [false, true].map((isInverted) => ({
                ...look,
                face,
                pen: pen * look.size,
                align,
                feet,
                isInverted
            }))
        )
    )
).map((text, index) => ({
    ...text,
    text: 'R' + index,
    x: (index % 9) * 3,
    y: Math.floor(index / 9) * 3
}))

/**
 * Opens a fake KiCad board with all texts in one part.
 * @param {boolean} isBottom Whether the part is on the bottom side. KiCad turns it over around its horizontal axis and mirrors its texts.
 * @param {number} turn Angle of the part.
 * @returns {Promise<object[]>}
 */
function openBoard(isBottom, turn) {
    const more = TEXTS.map((text) => {
        const angle = (isBottom ? 180 - text.angle : text.angle) + turn
        const justify = [
            'left',
            text.align === 'middle' ? '' : text.align,
            isBottom ? 'mirror' : ''
        ]
        return `(fp_text user "${text.text}"
            (at ${text.x} ${isBottom ? text.y : -text.y} ${((angle % 360) + 360) % 360})
            (unlocked yes)
            (layer "${isBottom ? 'B' : 'F'}.SilkS"${text.isInverted ? ' knockout' : ''})
            (effects (font ${text.face ? `(face "${text.face}")` : ''}
                (size ${text.size} ${text.size}) (thickness ${text.pen}))
                (justify ${justify.join(' ')})))`
    })
    return FakePartDocuments.open({
        'made/part.kicad_pcb': FakePartDocuments.board([
            FakePartDocuments.footprint({
                isBottom,
                angle: turn,
                more: more.join(' ')
            })
        ])
    })
}

for (const [side, turn] of [
    ['top', 0],
    ['top', 37],
    ['bottom', 0],
    ['bottom', 90]
]) {
    test(`texts of a KiCad part keep their height in Altium, ${side} at ${turn}`, async () => {
        const documents = await openBoard(side === 'bottom', turn)
        const result = await FakePartDocuments.export('altium', documents)
        const { texts } = AltiumLibraryProbe.footprint(
            result.bytes('altium/LAND.PcbLib')
        )

        for (const text of TEXTS) {
            const found = texts.find((item) => item.text === text.text)
            const radians = (text.angle * Math.PI) / 180
            const rise = text.feet * text.size
            const right = found.x * MILLIMETERS - text.x
            const up = found.y * MILLIMETERS - text.y
            const off = Math.abs(
                up * Math.cos(radians) - right * Math.sin(radians) - rise
            )
            assert.ok(
                off < 0.002 * text.size,
                JSON.stringify({ ...text, off, found })
            )
        }
    })
}
