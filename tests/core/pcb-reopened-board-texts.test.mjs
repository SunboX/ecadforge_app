import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EcadRendererService } from '../../src/core/ecad/EcadRendererService.mjs'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'

const SIDES = ['top', 'bottom']

/** Invented texts that belong to no part: text, place, layer, height, width, and alignment. */
const TEXTS = [
    ['TITLE', '20 20 0', 'F.SilkS', 2, 2, ''],
    ['TILT', '40 20 30', 'F.SilkS', 1, 1, '(justify left)'],
    ['WIDE', '60 20 90', 'F.Cu', 1, 1.8, '(justify right top)'],
    ['LILE', '20 40 0', 'B.SilkS', 1.5, 1.5, '(justify mirror)'],
    ['ILL', '40 40 315', 'B.Cu', 1, 1, '(justify left bottom mirror)'],
    ['INLET', '60 40 0', 'In1.Cu', 1, 1, '']
]

/**
 * Opens a file the way the app does.
 * @param {string} name Name of the file.
 * @param {string} content Content.
 * @returns {object}
 */
function open(name, content) {
    return EcadParserService.parseArrayBuffer(
        name,
        new TextEncoder().encode(content).buffer
    )
}

/**
 * Opens an invented KiCad board and the CircuitJSON file that was saved from it.
 * @param {string[]} items Items of the board.
 * @returns {{ direct: object, reopened: object }}
 */
function openBoth(items) {
    const direct = open('made/texts.kicad_pcb', FakePartDocuments.board(items))
    return {
        direct,
        reopened: open('made.circuit.json', JSON.stringify(direct.model))
    }
}

/**
 * Writes a text that belongs to no part.
 * @param {Array} text Entry of the invented texts.
 * @param {string} [more] Further items of the text.
 * @returns {string}
 */
function boardText([text, place, layer, height, width, justify], more = '') {
    return `(gr_text "${text}" (at ${place}) (layer "${layer}") (effects
        (font (size ${height} ${width}) (thickness 0.15)) ${justify} ${more}))`
}

/**
 * Reads the texts that the board view draws with the strokes of KiCad.
 * @param {object} documentModel Opened KiCad board.
 * @param {string} side Shown side.
 * @returns {Map<string, number[]>} Place, angle, and upper and lower end of the letters by text.
 */
function strokedTexts(documentModel, side) {
    const drawing = EcadRendererService.renderPcb(documentModel, { side })
    const groups = String(drawing).split('<g class="pcb-label"').slice(1)
    return new Map(
        groups.map((group) => {
            // Mirrored texts are moved first and turned then.
            const place = /rotate\(([-\d.]+) ([-\d.]+) ([-\d.]+)\)/u.exec(group)
            const mirrored =
                /translate\(([-\d.]+) ([-\d.]+)\) rotate\(([-\d.]+)\)/u.exec(
                    group
                )
            const [x, y, angle] = (
                place
                    ? [place[2], place[3], place[1]]
                    : [mirrored[1], mirrored[2], mirrored[3]]
            ).map(Number)
            const heights = [...group.matchAll(/ d="([^"]*)"/gu)].flatMap(
                ([, path]) =>
                    [...path.matchAll(/[ML] \S+ (\S+)/gu)].map((point) =>
                        Number(point[1])
                    )
            )
            return [
                /aria-label="([^"]*)"/u.exec(group)[1],
                [x, y, angle, Math.min(...heights), Math.max(...heights)]
            ]
        })
    )
}

/**
 * Reads the texts that the board view draws for a CircuitJSON file.
 * @param {object} documentModel Opened board.
 * @param {string} side Shown side.
 * @returns {Map<string, number[]>} Place, angle, and upper and lower end of the letters by text.
 */
function drawnTexts(documentModel, side) {
    const drawing = EcadRendererService.renderPcb(documentModel, { side })
    return new Map(
        [...String(drawing).matchAll(/<text ([^>]*)>([^<]*)/gu)].map(
            ([, tag, text]) => {
                const read = (name) =>
                    Number(
                        new RegExp(`(?:^| )${name}="([^"]*)"`, 'u').exec(
                            tag
                        )?.[1] || 0
                    )
                const base = read('y') + read('dy')
                return [
                    text,
                    [
                        read('x'),
                        read('y'),
                        Number(/rotate\((\S+)/u.exec(tag)?.[1] || 0),
                        // Capital letters take up 0.7 of a font.
                        base - read('font-size') * 0.7,
                        base
                    ]
                ]
            }
        )
    )
}

test('texts of the board stay at their place in a reopened KiCad board', () => {
    const { direct, reopened } = openBoth(TEXTS.map((text) => boardText(text)))

    for (const side of SIDES) {
        const wanted = strokedTexts(direct, side)
        const drawn = drawnTexts(reopened, side)
        assert.ok(wanted.size >= 3, side)
        for (const [text, place] of wanted) {
            const found = drawn.get(text)
            assert.ok(found, `${side}: ${text}`)
            place.forEach((value, index) => {
                // Angles can differ by full turns.
                const gap = Math.abs(found[index] - value) % 360
                assert.ok(
                    Math.min(gap, 360 - gap) < 0.03,
                    `${side}: ${text}: ${found} instead of ${place}`
                )
            })
        }
        assert.equal(drawn.size, TEXTS.length, side)
    }
})

test('hidden texts of the board stay hidden in a reopened KiCad board', () => {
    const { reopened } = openBoth([
        boardText(TEXTS[0]),
        boardText(TEXTS[1], '(hide yes)')
    ])

    assert.deepEqual([...drawnTexts(reopened, 'top').keys()], ['TITLE'])
})

test('notes on the board are readable', async () => {
    const css = await readFile(
        new URL('../../src/styles/25-kicad-pcb.css', import.meta.url),
        'utf8'
    )
    const rulesOf = (selector) =>
        [
            ...css
                .replace(/\/\*.*?\*\//gsu, '')
                .matchAll(/([^{}]+)\{([^{}]+)\}/gu)
        ]
            .filter(([, list]) =>
                list.split(',').some((one) => one.trim() === selector)
            )
            .map(([, , rules]) => rules)
            .join('')

    // Areas of notes are faint on purpose, letters are not.
    const fill = /fill:\s*rgba\([^)]*,\s*([\d.]+)\)/u.exec(
        rulesOf('.pcb-svg--circuitjson text.pcb-note')
    )
    assert.ok(Number(fill?.[1]) > 0.5)
    // All lines of a text have the same edges.
    assert.match(
        rulesOf('.pcb-svg--circuitjson text tspan'),
        /vector-effect:\s*inherit/u
    )
})

test('texts of reopened boards are light on a dark board', async () => {
    const css = await readFile(
        new URL('../../src/styles/41-theme-viewer.css', import.meta.url),
        'utf8'
    )
    const [, selector, rules] = [
        ...css.matchAll(/([^{}]+)\{([^{}]+)\}/gu)
    ].find(([, list]) => list.includes('.pcb-svg--circuitjson'))

    for (const part of [
        "[data-theme='dark']",
        '.pcb-silkscreen',
        '.pcb-note'
    ]) {
        assert.ok(selector.includes(part), part)
    }
    assert.match(rules, /fill:\s*var\(--pcb-footprint-track-color\)/u)
})
