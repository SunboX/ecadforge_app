import assert from 'node:assert/strict'
import test from 'node:test'
import { SExpressionTree } from 'kicad-toolkit/extensions'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'

const { child, children, hasChild } = SExpressionTree

/** Fields of the made-up parts: content behind the name, and a look. */
const REFERENCE =
    '(at 53.8 50.5 0) (effects (font (size 1.6 1.2)) (justify left bottom))'
const VALUE =
    '(at 48.8 78.5 0) (effects (font (face "Arial") (size 2 2) (bold yes) (color 200 0 0 1)) (justify right top) (hide yes))'

/**
 * Writes a sheet whose parts have fields with a look of their own.
 * @param {{ place?: string, unit?: number, reference?: string, value?: string, words?: string, more?: string }[]} parts Parts with the looks of their fields, the words of the value, and further fields.
 * @returns {string}
 */
function sheet(parts) {
    const looks = parts.map(
        ({
            reference = REFERENCE,
            value = VALUE,
            words = 'Made',
            more = ''
        }) => [
            `(property "Reference" "U1" ${reference})`,
            `(property "Value" "${words}" ${value})${more}`
        ]
    )
    const next = { Reference: 0, Value: 0 }
    // Every unit has pins of its own.
    const units = [0, 10].map((first) => ({
        body: FakePartDocuments.BODY,
        pins: FakePartDocuments.PINS.map(([number, ...pin]) => [
            String(first + Number(number)),
            ...pin
        ])
    }))
    return FakePartDocuments.sheet(
        parts.map(({ place, unit }) => ({ place, unit })),
        [
            FakePartDocuments.symbol({
                units: units.slice(0, parts.length)
            })
        ]
    ).replace(
        /\(property "(Reference|Value)" "[^"]*" \(at [^)]*\) \(effects \(font \(size 1\.27 1\.27\)\)\)\)/gu,
        (text, name) =>
            text.includes('(at 50.8 ')
                ? looks[next[name]++][name === 'Value' ? 1 : 0]
                : text
    )
}

/**
 * Exports the part of a sheet.
 * @param {object[]} parts Parts like those of `sheet`.
 * @param {string} ending Ending of the file to read.
 * @returns {Promise<Array>} Tree of the file.
 */
async function exported(parts, ending) {
    const documents = await FakePartDocuments.open({
        'made/part.kicad_sch': sheet(parts)
    })
    const result = await FakePartDocuments.export('kicad', documents)
    return result.tree(result.paths.find((path) => path.endsWith(ending)))
}

/**
 * Reads the look of a field.
 * @param {Array} symbol Symbol node.
 * @param {string} name Name of the field.
 * @returns {{ at: number[], size: number[], sides: string[], color: number[], face: string, isBold: boolean, isHidden: boolean }}
 */
function look(symbol, name) {
    const field = children(symbol, 'property').find((node) => node[1] === name)
    const effects = child(field, 'effects')
    const font = child(effects, 'font')
    const numbers = (node) =>
        (node || []).slice(1).map((value) => Number(Number(value).toFixed(3)))
    return {
        at: numbers(child(field, 'at')),
        size: numbers(child(font, 'size')),
        sides: (child(effects, 'justify') || []).slice(1),
        color: numbers(child(font, 'color')),
        face: child(font, 'face')?.[1] || '',
        isBold: hasChild(font, 'bold'),
        isHidden: hasChild(effects, 'hide')
    }
}

/** Verifies that the library symbol gets the fields that the sheet shows. */
test('reference and value keep place and font in KiCad symbols', async () => {
    const library = await exported([{}], '.kicad_sym')
    const symbol = child(library, 'symbol')

    assert.deepEqual(look(symbol, 'Reference'), {
        at: [3, 13, 0],
        size: [1.6, 1.2],
        sides: ['left', 'bottom'],
        color: [],
        face: '',
        isBold: false,
        isHidden: false
    })
    assert.deepEqual(look(symbol, 'Value'), {
        at: [-2, -15, 0],
        size: [2, 2],
        sides: ['right', 'top'],
        color: [200, 0, 0, 1],
        face: 'Arial',
        isBold: true,
        isHidden: true
    })
})

/** Verifies that hidden fields turn with their part like visible ones. */
test('hidden values of turned parts stand where shown ones do', async () => {
    for (const place of [
        '(at 50.8 63.5 90)',
        '(at 50.8 63.5 180)',
        '(at 50.8 63.5 270) (mirror x)',
        '(at 50.8 63.5 0) (mirror y)'
    ]) {
        const [hidden, shown] = await Promise.all(
            [VALUE, VALUE.replace(' (hide yes)', '')].map(async (value) =>
                look(
                    child(
                        await exported([{ place, value }], '.kicad_sym'),
                        'symbol'
                    ),
                    'Value'
                )
            )
        )
        assert.deepEqual(hidden, { ...shown, isHidden: true }, place)
        assert.equal(shown.isHidden, false)
    }
})

/** Verifies that fields are not told apart by their words alone. */
test('a value with the words of the reference keeps its place', async () => {
    const value = VALUE.replace(' (hide yes)', '')
    const symbol = child(
        await exported([{ value, words: 'U1' }], '.kicad_sym'),
        'symbol'
    )
    assert.deepEqual(look(symbol, 'Reference').at, [3, 13, 0])
    assert.deepEqual(look(symbol, 'Value').at, [-2, -15, 0])
})

/** Verifies that the units of a part do not share one place. */
test('every unit of a part keeps the places of its fields', async () => {
    const project = await exported(
        [
            {},
            {
                place: '(at 101.6 63.5 0)',
                unit: 2,
                reference: REFERENCE.replace('53.8 50.5', '105.6 49.5'),
                value: VALUE.replace('48.8 78.5', '100.6 80.5')
            }
        ],
        '.kicad_sch'
    )
    const places = children(project, 'symbol').map((symbol) => {
        const [, x, y] = child(symbol, 'at').map(Number)
        return ['Reference', 'Value'].map((name) => {
            const { at } = look(symbol, name)
            return [at[0] - x, at[1] - y].map((way) => Number(way.toFixed(3)))
        })
    })
    assert.deepEqual(places, [
        [
            [3, -13],
            [-2, 15]
        ],
        [
            [4, -14],
            [-1, 17]
        ]
    ])
})

/** Verifies that a unit does not take over the fields of another one. */
test('every unit of a part keeps its own fields', async () => {
    const field = (name, words, look = VALUE) =>
        `(property "${name}" "${words}" ${look})`
    const shown = VALUE.replace(' (hide yes)', '')
    const project = await exported(
        [
            { words: 'One', more: field('Tolerance', '13 %') },
            {
                place: '(at 101.6 63.5 0)',
                unit: 2,
                words: 'Two',
                more: field('Tolerance', '14 %') + field('Hint', 'Late', shown)
            }
        ],
        '.kicad_sch'
    )
    const names = ['Value', 'Tolerance', 'Hint']
    const units = children(project, 'symbol').map((symbol) =>
        names.map(
            (name) =>
                children(symbol, 'property').find(
                    (node) => node[1] === name
                )?.[2]
        )
    )
    assert.deepEqual(units, [
        ['One', '13 %', undefined],
        ['Two', '14 %', 'Late']
    ])
    assert.equal(look(children(project, 'symbol')[1], 'Hint').isHidden, false)
})

/** Verifies that the order of the sheet file does not number the units. */
test('units of a part keep their numbers in any order', async () => {
    const project = await exported(
        [
            { unit: 2, words: 'Two' },
            { place: '(at 101.6 63.5 0)', unit: 1, words: 'One' }
        ],
        '.kicad_sch'
    )
    const units = children(project, 'symbol').map((symbol) => [
        Number(child(symbol, 'unit')[1]),
        children(symbol, 'property').find((node) => node[1] === 'Value')[2]
    ])
    assert.deepEqual(
        units.toSorted(([left], [right]) => left - right),
        [
            [1, 'One'],
            [2, 'Two']
        ]
    )
})
