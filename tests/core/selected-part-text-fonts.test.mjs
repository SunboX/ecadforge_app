import assert from 'node:assert/strict'
import test from 'node:test'
import { SExpressionTree } from 'kicad-toolkit/extensions'
import { AltiumLibraryProbe } from '../helpers/AltiumLibraryProbe.mjs'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'

const { child, children } = SExpressionTree

/** Fonts of KiCad texts, in the order in which KiCad writes their entries. */
const FONTS = Object.freeze({
    PLAIN: '(font (size 1 1) (thickness 0.15))',
    FACE: '(font (face "Arial") (size 1 1) (thickness 0.15))',
    BOLD: '(font (size 1 1) (thickness 0.2) (bold yes))',
    ITALIC: '(font (size 1 1) (thickness 0.15) (italic yes))',
    ALL: '(font (face "Arial") (size 1.2 1) (line_spacing 1.5) (thickness 0.2) (bold yes) (italic yes))',
    // KiCad derives the pen of this one.
    PENLESS: '(font (size 1 1))'
})

/**
 * Writes a font node in one line.
 * @param {Array} node Text or field with a font.
 * @returns {string}
 */
function fontText(node) {
    const write = (value) =>
        Array.isArray(value) ? `(${value.map(write).join(' ')})` : String(value)
    return write(child(child(node, 'effects'), 'font'))
}

/**
 * Brings a font of the made-up files into the notation of `fontText`.
 * @param {string} font Font node.
 * @returns {string}
 */
const bare = (font) => font.replaceAll('"', '')

/** Verifies that footprints get the fonts that the board shows. */
test('texts and fields of parts keep their font in KiCad footprints', async () => {
    for (const isBottom of [false, true]) {
        const side = isBottom ? 'B' : 'F'
        const look = (font) =>
            `(layer "${side}.SilkS") (effects ${font} ${isBottom ? '(justify mirror)' : ''})`
        const footprint = FakePartDocuments.footprint({
            isBottom,
            more: Object.entries(FONTS)
                .map(
                    ([name, font], index) =>
                        `(fp_text user "${name}" (at 4 ${index * 2} 0) ${look(font)})`
                )
                .join(' ')
        }).replace(
            /(\(property "Reference" "U1" \(at [^)]*\)).*/u,
            `$1 ${look(FONTS.ALL)})`
        )
        const documents = await FakePartDocuments.open({
            'made/part.kicad_pcb': FakePartDocuments.board([footprint])
        })
        const result = await FakePartDocuments.export('kicad', documents)
        const root = result.tree(
            result.paths.find((path) => path.endsWith('.kicad_mod'))
        )
        assert.deepEqual(
            Object.fromEntries(
                children(root, 'fp_text')
                    .filter((node) => node[2] in FONTS)
                    .map((node) => [node[2], fontText(node)])
            ),
            Object.fromEntries(
                Object.entries(FONTS).map(([name, font]) => [name, bare(font)])
            )
        )
        assert.equal(
            fontText(
                children(root, 'property').find(
                    (node) => node[1] === 'Reference'
                )
            ),
            bare(FONTS.ALL)
        )
    }
})

/** Verifies that symbols get the fonts that the sheet shows. */
test('texts of parts keep their font in KiCad symbols', async () => {
    const fonts = Object.entries(FONTS).map(([name, font]) => [
        name,
        // Symbols have one line distance, and their letters are square.
        font.replace('(line_spacing 1.5) ', '').replace('1.2 1', '1 1')
    ])
    const symbol = FakePartDocuments.symbol({
        units: [
            {
                body:
                    FakePartDocuments.BODY +
                    fonts
                        .map(
                            ([name, font], index) =>
                                `(text "${name}" (at 0 ${index} 0) (effects ${font}))`
                        )
                        .join(' '),
                pins: FakePartDocuments.PINS
            }
        ]
    })
    const documents = await FakePartDocuments.open({
        'made/part.kicad_sch': FakePartDocuments.sheet([{}], [symbol])
    })
    const result = await FakePartDocuments.export('kicad', documents)
    const [exported] = children(
        result.tree(result.paths.find((path) => path.endsWith('.kicad_sym'))),
        'symbol'
    )
    const texts = children(exported, 'text')
    assert.deepEqual(
        Object.fromEntries(texts.map((node) => [node[1], fontText(node)])),
        Object.fromEntries(fonts.map(([name, font]) => [name, bare(font)]))
    )
})

/** Verifies that Altium footprints get the fonts that Altium Designer knows. */
test('texts of parts keep their TrueType font in Altium footprints', async () => {
    const fonts = {
        ...FONTS,
        OTHER: '(font (face "Verdana") (size 1 1) (thickness 0.15) (italic yes))',
        NOPEN: '(font (face "Arial") (size 1 1))'
    }
    const documents = await FakePartDocuments.open({
        'made/part.kicad_pcb': FakePartDocuments.board([
            FakePartDocuments.footprint({
                more: Object.entries(fonts)
                    .map(
                        ([name, font], index) =>
                            `(fp_text user "${name}" (at 4 ${index * 2} 0)
                                (layer "F.SilkS") (effects ${font}))`
                    )
                    .join(' ')
            })
        ])
    })
    const result = await FakePartDocuments.export('altium', documents)
    const { texts } = AltiumLibraryProbe.footprint(
        result.bytes('altium/LAND.PcbLib')
    )
    const shown = (name) => texts.find(({ text }) => text === name)
    const font = (name, isBold, isItalic) => ({ name, isBold, isItalic })

    assert.deepEqual(
        Object.keys(fonts).map((name) => [name, shown(name).font]),
        [
            // Altium Designer has no styles for its stroke font.
            ['PLAIN', null],
            ['FACE', font('Arial', false, false)],
            ['BOLD', null],
            ['ITALIC', null],
            ['ALL', font('Arial', true, true)],
            ['PENLESS', null],
            ['OTHER', font('Verdana', false, true)],
            ['NOPEN', font('Arial', false, false)]
        ]
    )
    // Capital letters are as high as those of the stroke font.
    const height = 1 / 0.0254
    assert.ok(Math.abs(shown('PLAIN').height - height) < 0.01)
    for (const name of ['FACE', 'NOPEN']) {
        assert.ok(Math.abs(shown(name).height * 0.6412 - height) < 0.01, name)
    }
})
