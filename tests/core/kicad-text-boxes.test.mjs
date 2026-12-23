import assert from 'node:assert/strict'
import test from 'node:test'
import { SExpressionTree } from 'kicad-toolkit/extensions'
import { EcadScene3dService } from '../../src/core/ecad/EcadScene3dService.mjs'
import { AltiumLibraryProbe } from '../helpers/AltiumLibraryProbe.mjs'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'

const { child, children } = SExpressionTree
const MILLIMETERS = 0.0254

/** Line distances of KiCad 10 in parts of the text size by the font. */
const PITCHES = { '': 1.61, Arial: 1.68 }

/**
 * Feet of the last line below those of the first one and the share of this way
 * by which the first line rises, by the vertical alignment.
 */
const RISES = { top: 0, '': 0.5, bottom: 1 }

/**
 * Writes the effects of a text.
 * @param {string} justify Alignment.
 * @param {string} [face] Font face.
 * @param {number} [spacing] Factor of the line distance.
 * @returns {string}
 */
function effects(justify, face = '', spacing = 1) {
    return `(effects (font ${face ? `(face "${face}")` : ''} (size 1 1)
        (thickness 0.15) (line_spacing ${spacing})) (justify ${justify}))`
}

/**
 * Opens an invented board, directly and once more from its CircuitJSON file.
 * @param {string[]} nodes Nodes of the board.
 * @returns {Promise<object[]>} Both lists of documents.
 */
async function open(nodes) {
    const direct = await FakePartDocuments.open({
        'made/boxes.kicad_pcb': FakePartDocuments.board(nodes)
    })
    const again = await FakePartDocuments.open({
        'made/boxes.circuit.json': JSON.stringify(direct[0].documentModel.model)
    })
    return [direct, again]
}

test('texts of KiCad boxes lie within their margins in 3D', async () => {
    // KiCad counts the frame with half of its line, which is 0.1 mm wide.
    const places = [
        ['left top', 60.45, 60.35],
        ['top', 66, 60.35],
        ['right bottom', 71.25, 67.45]
    ]
    for (const [justify, x, y] of places) {
        const documents = await open([
            `(gr_text_box "BOX one two three four" (start 60 60) (end 72 68)
                (margins 0.5 0.4 0.8 0.6) (angle 0) (layer "F.SilkS")
                ${effects(justify)} (border yes)
                (stroke (width 0.1) (type solid)))`
        ])
        for (const [{ documentModel }] of documents) {
            const { detail } = EcadScene3dService.build(documentModel)
            const text = detail.silkscreen.top.texts.find(({ value }) =>
                value.startsWith('BOX')
            )
            assert.equal(text.value, 'BOX one two\nthree four')
            assert.ok(Math.abs(text.x * MILLIMETERS - x) < 0.001, justify)
            assert.ok(Math.abs(text.y * MILLIMETERS - y) < 0.001, justify)
            assert.equal(
                text.vAlign,
                justify.split(' ').at(-1),
                `${justify} in height`
            )
        }
    }
})

test('texts of boxes in exported KiCad parts keep their turn and lines', async () => {
    const [documents] = await open([
        FakePartDocuments.footprint({
            angle: 180,
            more: `(fp_text_box "BOX one two three four" (start 0 0) (end 12 8)
                (margins 0.5 0.4 0.8 0.6) (angle 0) (layer "F.SilkS")
                ${effects('left top')} (border yes)
                (stroke (width 0.1) (type solid)))`
        })
    ])
    const result = await FakePartDocuments.export('kicad', documents)
    const root = result.tree(
        result.paths.find((path) => /^kicad\/[^/]+\.kicad_mod$/u.test(path))
    )
    const text = children(root, 'fp_text').find((node) =>
        String(node[2]).startsWith('BOX')
    )

    assert.equal(text[2], 'BOX one two\nthree four')
    assert.equal(child(text, 'unlocked')?.[1], 'yes')
    const [, x, y, angle = 0] = child(text, 'at').map(Number)
    assert.ok(Math.abs(x - 0.45) < 0.001 && Math.abs(y - 0.35) < 0.001)
    assert.equal(angle % 360, 0)
})

test('lines of KiCad texts are texts of their own in Altium', async () => {
    const looks = Object.keys(PITCHES).flatMap((face) =>
        Object.keys(RISES).flatMap((align) =>
            [0, 30, 90].flatMap((angle) =>
                [1, 1.5].map((spacing) => ({ face, align, angle, spacing }))
            )
        )
    )
    const more = looks.map(({ face, align, angle, spacing }, index) => {
        const rest = `(at ${index} 0 ${angle}) (unlocked yes) (layer "F.SilkS")
            ${effects(`left ${align}`, face, spacing)}`
        return `(fp_text user "R${index}" ${rest})
            (fp_text user "R${index}A\\n\\nR${index}B" ${rest})`
    })
    const [documents] = await open([
        FakePartDocuments.footprint({ more: more.join(' ') })
    ])
    const result = await FakePartDocuments.export('altium', documents)
    const { texts } = AltiumLibraryProbe.footprint(
        result.bytes('altium/LAND.PcbLib')
    )

    assert.ok(texts.every(({ text }) => !text.includes('\n')))
    for (const [index, look] of looks.entries()) {
        const radians = (look.angle * Math.PI) / 180
        const [one, first, last] = ['', 'A', 'B'].map((end) =>
            texts.find(({ text }) => text === `R${index}${end}`)
        )
        const down = (text) =>
            ((text.x - one.x) * Math.sin(radians) -
                (text.y - one.y) * Math.cos(radians)) *
            MILLIMETERS
        const block = 2 * PITCHES[look.face] * look.spacing
        const rise = block * RISES[look.align]
        assert.ok(
            Math.abs(down(first) + rise) < 0.002 &&
                Math.abs(down(last) - block + rise) < 0.002,
            JSON.stringify({ look, first: down(first), last: down(last) })
        )
    }
})
