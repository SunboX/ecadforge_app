import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import test from 'node:test'
import { FakeAltiumParts } from '../helpers/FakeAltiumParts.mjs'
import { FakeDesign } from '../helpers/FakeDesign.mjs'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'

const FORMATS = ['kicad', 'altium', 'circuitjson']
const { numbers } = FakeDesign

/** A small design. Its parts have common footprints apart from `U1`. */
const DESIGN = [
    {
        reference: 'U1',
        symbol: 'OWN',
        value: 'QX4711',
        footprint: 'SO8',
        pins: numbers(8)
    },
    { reference: 'R1', value: '10k', footprint: 'R0402' },
    { reference: 'R2', value: '4k7', footprint: 'R0402' },
    { reference: 'C1', value: '100n', footprint: 'C0402' }
]

/** Another design with parts of the same references. */
const OTHER = [
    {
        reference: 'U1',
        symbol: 'FOREIGN',
        value: 'ZV99-MODULE',
        footprint: 'MODULE16',
        pins: numbers(16)
    },
    { reference: 'R1', value: '330', footprint: 'R0805' },
    { reference: 'R2', value: '1M', footprint: 'R0805' },
    { reference: 'R3', value: '220', footprint: 'R0805' },
    { reference: 'C1', value: '22p', footprint: 'C0805' },
    { reference: 'C2', value: '22p', footprint: 'C0805' }
]

/**
 * Changes single parts of a design.
 * @param {object[]} parts Parts of the design.
 * @param {{ [reference: string]: object }} changes New fields by reference.
 * @returns {object[]}
 */
const change = (parts, changes) =>
    parts.map((part) => ({ ...part, ...changes[part.reference] }))

/**
 * Exports a part of opened files in every format.
 * @param {{ [path: string]: string | Uint8Array }} files Contents by their path.
 * @param {{ active?: string, part?: string }} [options] Path of the shown document, and reference of the part.
 * @returns {Promise<{ [format: string]: { manifest: object, files: { [path: string]: string } } }>} Manifests, and checksums of all files.
 */
async function exportsOf(files, options) {
    // The archive names the shown document, which has to stay the same.
    const documents = (await FakePartDocuments.open(files)).map(
        ({ documentModel }) => ({
            id: documentModel.source.fileName,
            documentModel
        })
    )
    const archives = {}
    for (const format of FORMATS) {
        const { manifest, paths, bytes } = await FakePartDocuments.export(
            format,
            documents,
            options
        )
        archives[format] = {
            manifest,
            files: Object.fromEntries(
                paths.map((path) => [
                    path,
                    createHash('sha256').update(bytes(path)).digest('hex')
                ])
            )
        }
    }
    return archives
}

/**
 * Tells what the KiCad export of a part takes its symbol and footprint from.
 * @param {{ [path: string]: string | Uint8Array }} files Contents by their path.
 * @param {{ active?: string, part?: string }} [options] Path of the shown document, and reference of the part.
 * @returns {Promise<{ symbol: string, footprint: string, name: string }>} Status of both, and the name of the symbol.
 */
async function sourcesOf(files, options) {
    const { manifest, paths, text } = await FakePartDocuments.export(
        'kicad',
        await FakePartDocuments.open(files),
        options
    )
    const library = paths.find((path) => path.endsWith('.kicad_sym'))
    return {
        symbol: manifest.status.symbol,
        footprint: manifest.status.footprint,
        name: /\(symbol "([^"]+)"/u.exec(text(library))[1]
    }
}

test('the sheet of another design lends a part nothing in any format', async () => {
    const outline = { pads: numbers(5, 'P') }
    const designs = [
        {
            'own.kicad_pcb': FakeDesign.board([
                { reference: 'U1', footprint: 'BOX', ...outline }
            ]),
            'other.kicad_sch': FakeDesign.sheet(OTHER)
        },
        {
            'own.PcbDoc': FakeAltiumParts.board([outline]),
            'other.SchDoc': FakeAltiumParts.sheet([
                {
                    symbol: 'FOREIGN',
                    value: 'ZV99',
                    id: 'MADE0001'
                }
            ])
        },
        {
            'own.PcbDoc': FakeAltiumParts.board([outline]),
            'other.kicad_sch': FakeDesign.sheet(OTHER)
        }
    ]
    for (const files of designs) {
        const [[path, board]] = Object.entries(files)
        const alone = await exportsOf({ [path]: board })
        assert.deepEqual(
            await exportsOf(files, { active: path }),
            alone,
            Object.keys(files).join(' ')
        )
    }
})

test('pins that fit do not make a part of another design the same', async () => {
    const board = FakeDesign.board(DESIGN)
    for (const reference of ['R1', 'C1']) {
        const files = {
            'own.kicad_pcb': board,
            'other.kicad_sch': FakeDesign.sheet(OTHER)
        }
        assert.deepEqual(
            await exportsOf(files, { part: reference }),
            await exportsOf({ 'own.kicad_pcb': board }, { part: reference })
        )
    }
})

test('a sheet and a board that were opened one by one belong together', async () => {
    const boards = {
        'the same value': {},
        'a value with its case': { U1: { value: 'QX4711-SO8' } },
        'another value': { U1: { value: 'ZV99' } },
        'no value of the part': { U1: { value: '' } },
        'no values at all': {
            U1: { value: '' },
            R1: { value: '~' },
            R2: { value: '~' },
            C1: { value: '' }
        },
        'other names of the footprints': {
            U1: { footprint: 'SOIC-8' },
            R1: { footprint: 'RES_1005' },
            R2: { footprint: 'RES_1005' },
            C1: { footprint: 'CAP_1005' }
        }
    }
    for (const [name, changes] of Object.entries(boards)) {
        assert.deepEqual(
            await sourcesOf({
                'sheet.kicad_sch': FakeDesign.sheet(DESIGN),
                'board.kicad_pcb': FakeDesign.board(change(DESIGN, changes))
            }),
            { symbol: 'exported', footprint: 'exported', name: 'OWN' },
            name
        )
    }

    // A single part leaves little to compare.
    for (const value of ['100n', '0.1uF', 'CAP_100N', '', '~', '47u']) {
        const part = { reference: 'U1', symbol: 'OWN', value: '100n' }
        assert.deepEqual(
            await sourcesOf({
                'sheet.kicad_sch': FakeDesign.sheet([part]),
                'board.kicad_pcb': FakeDesign.board([{ ...part, value }])
            }),
            { symbol: 'exported', footprint: 'exported', name: 'OWN' },
            value
        )
    }
})

test('a changed part keeps its symbol unless nothing of it fits', async () => {
    const changed = { value: 'ZV99', footprint: 'QFN16' }
    const symbolOf = async (part) =>
        (
            await sourcesOf({
                'sheet.kicad_sch': FakeDesign.sheet(DESIGN),
                'board.kicad_pcb': FakeDesign.board(
                    change(DESIGN, { U1: part })
                )
            })
        ).symbol

    assert.equal(
        await symbolOf({ ...changed, pads: numbers(16) }),
        'exported',
        'all pins'
    )
    assert.equal(
        await symbolOf({ ...changed, pads: numbers(6) }),
        'exported',
        'most pins'
    )
    // Its name still tells that it is the same part.
    assert.equal(
        await symbolOf({ footprint: 'QFN16', pads: numbers(8, 'A') }),
        'exported',
        'same value'
    )
    assert.equal(
        await symbolOf({ ...changed, pads: numbers(8, 'A') }),
        'generated',
        'no pin'
    )
})

test('units on further single sheets belong to the part', async () => {
    const units = [['1', '2'], ['3', '4'], ['5']].map((pins) => ({
        pins: pins.map((number, index) => [
            number,
            'N' + number,
            -7.62,
            -2.54 * index,
            0,
            2.54
        ])
    }))
    const symbol = FakePartDocuments.symbol({ name: 'OWN', units })
    const sheet = (unit) =>
        FakePartDocuments.sheet(
            [{ symbol: 'OWN', value: 'QX4711', unit }],
            [symbol]
        )
    const documents = await FakePartDocuments.open({
        'first.kicad_sch': sheet(1),
        'other.kicad_sch': FakeDesign.sheet(OTHER),
        'second.kicad_sch': sheet(2),
        'third.kicad_sch': sheet(3),
        'board.kicad_pcb': FakeDesign.board([
            { reference: 'U1', value: 'QX-4711', pins: numbers(5) }
        ])
    })
    const { tree } = await FakePartDocuments.export('kicad', documents)

    assert.deepEqual(
        FakePartDocuments.pinsOf(tree('kicad/LAND.kicad_sym')).map((pins) =>
            pins.map(([number]) => number)
        ),
        [['1', '2'], ['3', '4'], ['5']]
    )
})

test('a part selected on a sheet gets no footprint of another design', async () => {
    const sheet = FakeDesign.sheet(DESIGN)
    const other = { 'other.kicad_pcb': FakeDesign.board(OTHER) }
    const active = 'own.kicad_sch'

    assert.deepEqual(
        await exportsOf({ ...other, [active]: sheet }, { active }),
        await exportsOf({ [active]: sheet }, { active })
    )
    // The search goes on until it finds the board of the sheet.
    assert.deepEqual(
        await sourcesOf(
            {
                ...other,
                [active]: sheet,
                'own.kicad_pcb': FakeDesign.board(DESIGN)
            },
            { active }
        ),
        { symbol: 'exported', footprint: 'exported', name: 'OWN' }
    )
})

test('a sheet beside another board belongs to that one', async () => {
    // Nothing but its place tells whose parts the sheet draws.
    const sheet = FakeDesign.sheet(
        DESIGN.map(({ footprint: _footprint, ...part }) => part)
    )
    const boards = {}
    for (const [folder, value] of [
        ['one', 'ZV99'],
        ['two', 'ZV88']
    ]) {
        boards[`made/${folder}/board.kicad_pcb`] = FakeDesign.board(
            DESIGN.map((part) => ({ ...part, value }))
        )
    }

    for (const folder of ['one', 'two']) {
        const files = { ...boards, [`made/${folder}/sheet.kicad_sch`]: sheet }
        for (const active of Object.keys(boards)) {
            const { symbol } = await sourcesOf(files, { active })
            assert.equal(
                symbol,
                active.includes(folder) ? 'exported' : 'generated',
                folder + ' ' + active
            )
        }
    }
})

test('an Altium board knows its symbols by their unique ids', async () => {
    const symbolOf = async (part) =>
        (
            await sourcesOf(
                {
                    'sheet.SchDoc': FakeAltiumParts.sheet([
                        {
                            symbol: 'OWN',
                            value: 'QX4711',
                            id: 'MADE0001'
                        }
                    ]),
                    'board.PcbDoc': FakeAltiumParts.board([part])
                },
                { active: 'board.PcbDoc' }
            )
        ).symbol
    const changed = { value: 'ZV99', pads: ['1', '2'] }

    assert.equal(await symbolOf({ ...changed, id: 'MADE0001' }), 'exported')
    assert.equal(await symbolOf({ ...changed, id: 'MADE0002' }), 'generated')
    // One of the two may well have changed.
    assert.equal(await symbolOf(changed), 'exported')
    assert.equal(
        await symbolOf({ ...changed, value: 'QX4711', id: 'MADE0002' }),
        'exported'
    )
    // Even pads with other names are those of the part.
    assert.equal(
        await symbolOf({ value: 'ZV99', id: 'MADE0001', pads: ['A', 'K'] }),
        'exported'
    )
})
