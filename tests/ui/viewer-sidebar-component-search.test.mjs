import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { ViewerSidebarComponentRenderer } from '../../src/ui/ViewerSidebarComponentRenderer.mjs'
import { ViewerSidebarEventBinder } from '../../src/ui/ViewerSidebarEventBinder.mjs'

/**
 * Builds one made-up footprint with custom properties.
 * @param {string} reference Part reference.
 * @param {Record<string, string>} properties Custom properties.
 * @param {string} [modelPath] Path of the 3D model.
 * @returns {string}
 */
function footprint(reference, properties, modelPath = '') {
    const fields = Object.entries({
        Reference: reference,
        Value: '1k',
        ...properties
    })
        .map(
            ([name, value]) =>
                `(property "${name}" "${value}" (at 0 0 0) (layer "F.Fab") (hide yes))`
        )
        .join(' ')
    const model = modelPath
        ? `(model "${modelPath}" (offset (xyz 0 0 0)) (scale (xyz 1 1 1)) (rotate (xyz 0 0 0)))`
        : ''
    return `(footprint "Fake:PKG_0603" (layer "F.Cu") (at 10 10) ${fields} (pad "1" smd rect (at 0 0) (size 1 1) (layers "F.Cu")) ${model})`
}

/**
 * Loads one text document the way the app loads local files.
 * @param {string} fileName File name.
 * @param {string} text File content.
 * @returns {Promise<any>}
 */
async function load(fileName, text) {
    return EcadParserService.parseArrayBuffer(
        fileName,
        new TextEncoder().encode(text).buffer
    )
}

/**
 * Lists the parts that stay visible for one search query.
 * @param {any} documentModel Loaded document.
 * @param {string} query Search query.
 * @returns {string[]}
 */
function visibleParts(documentModel, query) {
    const html = ViewerSidebarComponentRenderer.render(
        {
            activeDocumentId: 'doc-1',
            documentModel,
            documents: [{ id: 'doc-1', documentModel }]
        },
        (key) => key
    )
    const rows = [
        ...html.matchAll(
            /data-component-search="([^"]*)"><button[^>]*data-pcb-component-key="([^"]*)"/gu
        )
    ].map(([, search, key]) => ({
        key,
        hidden: false,
        getAttribute: () => search,
        toggleAttribute(_name, hidden) {
            this.hidden = hidden
        }
    }))
    const group = { querySelectorAll: () => rows, toggleAttribute() {} }
    ViewerSidebarEventBinder.applyComponentFilter(
        { querySelectorAll: () => [group] },
        query
    )
    return rows.filter((row) => !row.hidden).map((row) => row.key)
}

test('footprint search finds board parts by any property', async () => {
    const board = await load(
        'fake-board.kicad_pcb',
        `(kicad_pcb (version 20240108) (generator "test") ${[
            footprint('R1', { Shop: 'SKU900001', Maker: 'Fake Parts Ltd' }),
            footprint('R2', { Shop: 'SKU900002', Maker: 'Fake Parts Ltd' }),
            footprint('R10', { Shop: 'SKU900001', Maker: 'Other Maker' })
        ].join(' ')})`
    )

    assert.deepEqual(visibleParts(board, ''), ['R1', 'R2', 'R10'])
    assert.deepEqual(visibleParts(board, 'SKU900001'), ['R1', 'R10'])
    assert.deepEqual(visibleParts(board, 'sku9000'), ['R1', 'R2', 'R10'])
    assert.deepEqual(visibleParts(board, 'fake parts'), ['R1', 'R2'])
    assert.deepEqual(visibleParts(board, 'pkg_0603 sku900002'), ['R2'])
    assert.deepEqual(visibleParts(board, 'SKU900003'), [])
    assert.deepEqual(visibleParts(board, 'R10'), ['R10'])
})

test('footprint search is not defeated by text that every part shares', async () => {
    const page = (number) => `https://shop.example/product/${number}.html`
    const folder = '${KIPRJMOD}/models/Parts_SMD.3dshapes/'
    const board = await load(
        'fake-board.kicad_pcb',
        `(kicad_pcb (version 20240108) (generator "test") ${[
            footprint(
                'C1',
                { Value: '1n', Page: page('SKU1') },
                folder + 'CAP_0603.step'
            ),
            footprint(
                'D1',
                { Value: 'PES5V', Page: page('SKU2') },
                folder + 'DIODE_323.step'
            ),
            footprint(
                'J1',
                { Value: 'SIM-HOLDER', Page: page('SKU3') },
                folder + 'CON_SIM.step'
            )
        ].join(' ')})`
    )

    // Every step while typing narrows the list, not only the last one.
    assert.deepEqual(visibleParts(board, 'pe'), ['D1'])
    assert.deepEqual(visibleParts(board, 'pes'), ['D1'])
    assert.deepEqual(visibleParts(board, 'sim'), ['J1'])
    for (const shared of ['shapes', 'step', 'models', 'http', 'product']) {
        assert.deepEqual(visibleParts(board, shared), [], shared)
    }
    // The names at the end of model paths and links still lead to the part.
    assert.deepEqual(visibleParts(board, 'diode_323'), ['D1'])
    assert.deepEqual(visibleParts(board, 'DIODE_323.step'), ['D1'])
    assert.deepEqual(visibleParts(board, page('SKU1')), ['C1'])
})

test('footprint search looks short numbers up in the values', async () => {
    const board = await load(
        'fake-board.kicad_pcb',
        `(kicad_pcb (version 20240108) (generator "test") ${[
            footprint('C1', { Value: '10uF', Maker: 'FK77X' }),
            footprint('C2', { Value: '1nF', Maker: 'FK10B102KB' }),
            footprint('C3', { Value: '100nF', Maker: 'FK10B104KB' }),
            footprint('R1', { Value: '1k', Maker: 'FK1001', Shop: 'SKU108301' })
        ].join(' ')})`
    )

    // Part numbers contain the same digits and must not bring back their parts.
    assert.deepEqual(visibleParts(board, '1'), ['C1', 'C2', 'C3', 'R1'])
    assert.deepEqual(visibleParts(board, '10'), ['C1', 'C3'])
    assert.deepEqual(visibleParts(board, '10u'), ['C1'])
    // They still lead to the part when the digits are no value.
    assert.deepEqual(visibleParts(board, '104'), ['C3'])
    assert.deepEqual(visibleParts(board, '108301'), ['R1'])
    assert.deepEqual(visibleParts(board, 'FK10B'), ['C2', 'C3'])
})

test('footprint search treats both board sides as one list', () => {
    const row = (search) => ({
        hidden: false,
        getAttribute: () => search,
        toggleAttribute(_name, hidden) {
            this.hidden = hidden
        }
    })
    const side = (rows) => ({ ...row(''), querySelectorAll: () => rows })
    const front = side([row('c1 10uf \n fk77x')])
    const back = side([row('c2 1nf \n fk10b102kb')])
    const mount = { querySelectorAll: () => [front, back] }

    ViewerSidebarEventBinder.applyComponentFilter(mount, '10')
    assert.deepEqual([front.hidden, back.hidden], [false, true])
    ViewerSidebarEventBinder.applyComponentFilter(mount, 'fk10b')
    assert.deepEqual([front.hidden, back.hidden], [true, false])
    ViewerSidebarEventBinder.applyComponentFilter(mount, '')
    assert.deepEqual([front.hidden, back.hidden], [false, false])
})

test('symbol search finds schematic parts by the properties they carry', () => {
    const sheet = {
        kind: 'schematic',
        schematic: {
            components: [
                {
                    designator: 'U1',
                    unit: 1,
                    properties: { Shop: 'SKU900001' }
                },
                {
                    designator: 'U1',
                    unit: 2,
                    properties: { Shop: 'SKU900001' }
                },
                { designator: 'U2', unit: 1, properties: { Shop: 'SKU900002' } }
            ]
        }
    }

    assert.deepEqual(visibleParts(sheet, 'sku900001'), ['U1'])
    assert.deepEqual(visibleParts(sheet, 'SKU900002'), ['U2'])
    assert.deepEqual(visibleParts(sheet, ''), ['U1', 'U2'])
})
