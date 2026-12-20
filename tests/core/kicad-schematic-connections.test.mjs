import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadDocumentBom } from '../../src/core/ecad/EcadDocumentBom.mjs'
import { EcadDocumentComponents } from '../../src/core/ecad/EcadDocumentComponents.mjs'
import { EcadDocumentConnectivity } from '../../src/core/ecad/EcadDocumentConnectivity.mjs'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { ViewerSidebarNetRenderer } from '../../src/ui/ViewerSidebarNetRenderer.mjs'

/**
 * Verifies that every pin of a part counts for its net, also where several
 * pins of the part share a name, and that a power symbol names its net.
 */
test('KiCad nets connect all pins of their parts', async () => {
    const sheet = await loadSheet([
        symbol('U1', 'BOX', 100, 100, ['1', '2', '3']),
        symbol('R1', 'BAR', 140, 100, ['1']),
        symbol('#PWR01', 'RAIL', 90, 100, ['1']),
        symbol('#PWR02', 'RAIL', 130, 100, ['1']),
        wire(90, 100, 100, 100),
        wire(90, 110, 100, 110),
        wire(90, 100, 90, 110),
        wire(130, 100, 140, 100),
        wire(80, 120, 100, 120),
        '(label "LANE" (at 80 120 0))'
    ])

    assert.deepEqual(listPinsByNet(sheet), {
        LANE: ['U1.3'],
        RAIL: ['R1.1', 'U1.1', 'U1.2']
    })
    assert.deepEqual(listNetDetails(sheet), { LANE: '1 pin', RAIL: '3 pins' })

    const german = {
        'sidebar.pinCountOne': '{count} Pin',
        'sidebar.pinCountOther': '{count} Pins'
    }
    assert.deepEqual(
        listNetDetails(sheet, (key) => german[key] || key),
        { LANE: '1 Pin', RAIL: '3 Pins' }
    )
})

/**
 * Verifies that power symbols, which stand for a net, are neither entries of
 * the BOM nor components.
 */
test('KiCad power symbols are no parts', async () => {
    const sheet = await loadSheet([
        symbol('R1', 'BAR', 140, 100, ['1']),
        symbol('#PWR01', 'RAIL', 140, 100, ['1'])
    ])

    assert.deepEqual(
        EcadDocumentBom.resolve(sheet).map((row) => row.designators),
        [['R1']]
    )
    assert.deepEqual(
        EcadDocumentComponents.resolve(sheet).map((row) => row.designator),
        ['R1']
    )
    assert.deepEqual(listPinsByNet(sheet), { RAIL: ['R1.1'] })
})

/**
 * Loads one generated sheet through the project loader.
 * @param {string[]} items Items of the sheet.
 * @returns {Promise<object>}
 */
async function loadSheet(items) {
    const text = [
        '(kicad_sch (version 20231120) (generator "eeschema") (paper "A4")',
        '(lib_symbols',
        librarySymbol('BOX', '', ['1', '2', '3']),
        librarySymbol('BAR', '', ['1']),
        librarySymbol('RAIL', '(power)', ['1']),
        ')',
        ...items,
        ')'
    ].join('\n')
    const result = await EcadParserService.parseEntries([
        {
            name: 'neutral_sheet.kicad_sch',
            buffer: new TextEncoder().encode(text).buffer
        }
    ])

    assert.equal(result.documents.length, 1)

    return result.documents[0]
}

/**
 * Builds a library symbol whose pins share one name and stand ten units apart.
 * @param {string} name Symbol name.
 * @param {string} kind Marker of a power symbol or nothing.
 * @param {string[]} pinNumbers Pin numbers from top to bottom.
 * @returns {string}
 */
function librarySymbol(name, kind, pinNumbers) {
    const type = kind ? 'power_in' : 'passive'
    return (
        `(symbol "Demo:${name}" ${kind} (symbol "${name}_1_1" ` +
        pinNumbers
            .map(
                (number, index) =>
                    `(pin ${type} line (at 0 ${-10 * index} 0) (length 2)` +
                    ` (name "SUPPLY") (number "${number}"))`
            )
            .join(' ') +
        '))'
    )
}

/**
 * Builds a placed symbol.
 * @param {string} reference Reference designator.
 * @param {string} name Symbol name, which is also its value.
 * @param {number} x Position of the pins.
 * @param {number} y Position of the first pin.
 * @param {string[]} pinNumbers Pin numbers.
 * @returns {string}
 */
function symbol(reference, name, x, y, pinNumbers) {
    return (
        `(symbol (lib_id "Demo:${name}") (at ${x} ${y} 0) (unit 1)` +
        ` (uuid "${reference}")` +
        ` (property "Reference" "${reference}" (at ${x} ${y - 5} 0))` +
        ` (property "Value" "${name}" (at ${x} ${y + 5} 0)) ` +
        pinNumbers
            .map(
                (number) => `(pin "${number}" (uuid "${reference}-${number}"))`
            )
            .join(' ') +
        ')'
    )
}

/**
 * Builds a wire.
 * @param {number} x1 Start x.
 * @param {number} y1 Start y.
 * @param {number} x2 End x.
 * @param {number} y2 End y.
 * @returns {string}
 */
function wire(x1, y1, x2, y2) {
    return `(wire (pts (xy ${x1} ${y1}) (xy ${x2} ${y2})))`
}

/**
 * Lists the pins of every net by the name of the net.
 * @param {object} sheet Loaded sheet.
 * @returns {Record<string, string[]>}
 */
function listPinsByNet(sheet) {
    return Object.fromEntries(
        EcadDocumentConnectivity.resolve(sheet).nets.map((net) => [
            net.name,
            net.pins.map((pin) => pin.refdes + '.' + pin.pinNumber).sort()
        ])
    )
}

/**
 * Reads the pin counts that the net list of the sidebar shows.
 * @param {object} sheet Loaded sheet.
 * @param {(key: string) => string} [translate] Translation lookup.
 * @returns {Record<string, string>}
 */
function listNetDetails(sheet, translate = (key) => key) {
    const html = ViewerSidebarNetRenderer.render(
        { activeDocumentId: 'doc-1', documentModel: sheet, selectedNets: {} },
        translate
    )

    return Object.fromEntries(
        html
            .split('data-pcb-net-key="')
            .slice(1)
            .map((row) => [
                row.slice(0, row.indexOf('"')),
                row.match(/viewer-sidebar__net-detail">([^<]*)</u)?.[1] || ''
            ])
    )
}
