import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EcadRendererService } from '../../src/core/ecad/EcadRendererService.mjs'
import {
    createNativeSchematicBuffer,
    createNativeSheetRecords,
    spellFieldNamesInUpperCase
} from '../helpers/FakeNativeSchematicBuffers.mjs'

/**
 * Creates one harness connector record.
 * @param {number} x Left edge.
 * @returns {string}
 */
function createHarnessConnectorRecord(x) {
    return (
        '|RECORD=215|Location.X=' +
        x +
        '|Location.Y=200|XSize=60|YSize=40|Color=15254943|AreaColor=15911604'
    )
}

/**
 * Creates the owner fields of a record that is owned within its own stream.
 * A native stream stores no owner number for the first object of the stream.
 * @param {number} ownerObjectNumber Object number of the owner in the stream.
 * @returns {string}
 */
function createOwnStreamOwnerFields(ownerObjectNumber) {
    return (
        (ownerObjectNumber === 0 ? '' : '|OwnerIndex=' + ownerObjectNumber) +
        '|OwnerIndexAdditionalList=T'
    )
}

/**
 * Creates one harness entry record.
 * @param {number} ownerObjectNumber Object number of the owning connector.
 * @param {string} name Neutral entry name.
 * @param {number} distance Distance from the top of the connector in tens.
 * @returns {string}
 */
function createHarnessEntryRecord(ownerObjectNumber, name, distance) {
    return (
        '|RECORD=216' +
        createOwnStreamOwnerFields(ownerObjectNumber) +
        '|Name=' +
        name +
        '|DistanceFromTop=' +
        distance +
        '|Color=8388608|AreaColor=15911604|TextColor=8388608|TextFontID=1' +
        '|TextStyle=Full'
    )
}

/**
 * Creates one harness type label record.
 * @param {number} ownerObjectNumber Object number of the owning connector.
 * @param {string} text Neutral harness type.
 * @param {number} x Text position.
 * @returns {string}
 */
function createHarnessTypeRecord(ownerObjectNumber, text, x) {
    return (
        '|RECORD=217' +
        createOwnStreamOwnerFields(ownerObjectNumber) +
        '|Location.X=' +
        x +
        '|Location.Y=210|Color=8388608|FontID=1|Text=' +
        text
    )
}

/**
 * Lists the auxiliary records of a generated native schematic with two
 * harness connectors. The connectors are objects zero and one of their
 * stream, and the records they own follow in mixed order, so a record
 * reaches its connector through the object number only.
 * @returns {string[]}
 */
function createHarnessRecords() {
    return [
        createHarnessConnectorRecord(100),
        createHarnessConnectorRecord(240),
        createHarnessEntryRecord(0, 'LANE_A', 1),
        createHarnessEntryRecord(1, 'LANE_B', 2),
        createHarnessEntryRecord(0, 'LANE_C', 3),
        createHarnessTypeRecord(0, 'BUS_A', 110),
        createHarnessTypeRecord(1, 'BUS_B', 250)
    ]
}

/**
 * Reads the texts drawn inside every harness connector from schematic markup.
 * @param {string} markup Rendered schematic markup.
 * @returns {string[][]} Drawn texts per connector in drawing order.
 */
function readHarnessConnectorTexts(markup) {
    return markup
        .split('<g class="schematic-harness-connector">')
        .slice(1)
        .map((connectorMarkup) =>
            [
                ...connectorMarkup.matchAll(
                    /<text class="schematic-harness-(?:entry-label|type)"[^>]*>([^<]*)</g
                )
            ].map((match) => match[1])
        )
}

/**
 * Loads a generated harness sheet through the project loader and renders it.
 * @param {(records: string[]) => string[]} spell Spelling of the field names.
 * @returns {Promise<string>} Rendered schematic markup.
 */
async function renderHarnessSheet(spell) {
    const result = await EcadParserService.parseEntries([
        {
            name: 'Neutral_Bundle.PrjPcb',
            buffer: new TextEncoder().encode(`[Design]
Version=1.0

[Document1]
DocumentPath=Sheets/01_Bundle.SchDoc
`).buffer
        },
        {
            name: 'Sheets/01_Bundle.SchDoc',
            buffer: createNativeSchematicBuffer(
                spell(createNativeSheetRecords(600, 400)),
                spell(createHarnessRecords())
            )
        }
    ])
    const sheet = result.documents.find((documentModel) =>
        /\.SchDoc$/i.test(String(documentModel?.source?.fileName || ''))
    )

    assert.deepEqual(result.diagnostics, [])
    assert.ok(sheet)

    return EcadRendererService.renderSchematic(sheet)
}

/**
 * Checks that a generated harness sheet draws every harness entry and type
 * label on the connector that owns it.
 * @param {(records: string[]) => string[]} spell Spelling of the field names.
 * @returns {Promise<void>}
 */
async function assertHarnessRecordsOnTheirConnectors(spell) {
    assert.deepEqual(
        readHarnessConnectorTexts(await renderHarnessSheet(spell)),
        [
            ['LANE_A', 'LANE_C', 'BUS_A'],
            ['LANE_B', 'BUS_B']
        ]
    )
}

/**
 * Reads the schematic paints one viewer stylesheet declares: the custom
 * properties of its palette and the fills it gives single drawing classes.
 * @param {string} fileName Stylesheet file name.
 * @returns {Promise<{ palette: [string, string][], fills: [string, string][] }>}
 */
async function readSchematicPaints(fileName) {
    const css = await readFile(
        new URL('../../src/styles/' + fileName, import.meta.url),
        'utf8'
    )

    return {
        palette: [...css.matchAll(/(--schematic-[\w-]+):\s*([^;]+);/g)].map(
            (match) => [match[1], match[2].trim()]
        ),
        fills: [
            ...css.matchAll(
                /\.(schematic-[\w-]+)\s*\{[^}]*?(?<![\w-])fill:\s*([^;]+);/g
            )
        ].map((match) => [match[1], match[2].trim()])
    }
}

/**
 * Lists the viewer themes with the schematic paints they show. The dark theme
 * restyles the light one, so it starts from the paints of the light theme.
 * @returns {Promise<{ name: string, palette: Map<string, string>, fills: Map<string, string> }[]>}
 */
async function readViewerThemes() {
    const light = await readSchematicPaints('20-viewer.css')
    const dark = await readSchematicPaints('41-theme-viewer.css')

    return [
        {
            name: 'light',
            palette: new Map(light.palette),
            fills: new Map(light.fills)
        },
        {
            name: 'dark',
            palette: new Map([...light.palette, ...dark.palette]),
            fills: new Map([...light.fills, ...dark.fills])
        }
    ]
}

/**
 * Resolves the color one theme shows for the first drawn element of a class.
 * A fill the theme gives the class wins over the paint the markup carries,
 * and a custom property reference resolves through the palette of the theme.
 * @param {string} markup Rendered schematic markup.
 * @param {string} className Drawing class.
 * @param {{ palette: Map<string, string>, fills: Map<string, string> }} theme Viewer theme.
 * @returns {string} Color as the theme declares it.
 */
function resolveShownFill(markup, className, theme) {
    const element = new RegExp(
        '<\\w+[^>]*\\bclass="' + className + '"[^>]*>'
    ).exec(markup)
    let paint =
        theme.fills.get(className) ??
        /\sfill="([^"]*)"/.exec(element?.[0] ?? '')?.[1] ??
        ''

    for (
        let reference = /^var\((--[\w-]+)\)$/.exec(paint);
        reference;
        reference = /^var\((--[\w-]+)\)$/.exec(paint)
    ) {
        paint = theme.palette.get(reference[1]) ?? ''
    }

    return paint
}

/**
 * Computes the relative luminance of one six-digit hex color.
 * @param {string} color Hex color.
 * @returns {number}
 */
function relativeLuminance(color) {
    const [red, green, blue] = [1, 3, 5].map((offset) => {
        const channel =
            Number.parseInt(color.slice(offset, offset + 2), 16) / 255

        return channel <= 0.03928
            ? channel / 12.92
            : ((channel + 0.055) / 1.055) ** 2.4
    })

    return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}

/**
 * Computes the contrast ratio of two six-digit hex colors.
 * @param {string} first Hex color.
 * @param {string} second Hex color.
 * @returns {number}
 */
function contrastRatio(first, second) {
    const [lighter, darker] = [first, second]
        .map(relativeLuminance)
        .sort((left, right) => right - left)

    return (lighter + 0.05) / (darker + 0.05)
}

/**
 * Verifies a sheet with harness connectors loads through the project loader
 * and draws every harness entry and type label on its own connector.
 */
test('EcadParserService draws native Altium harness entries on their connectors', async () => {
    await assertHarnessRecordsOnTheirConnectors((records) => records)
})

/**
 * Verifies the same sheet draws the same way when its streams spell every
 * field name in upper case, as some native files do.
 */
test('EcadParserService draws native Altium harness entries of upper-case streams on their connectors', async () => {
    await assertHarnessRecordsOnTheirConnectors(spellFieldNamesInUpperCase)
})

/**
 * Verifies both viewer themes keep harness entry labels readable. A label is
 * drawn on the body of its connector, so the two paints need contrast there.
 */
test('viewer themes keep native Altium harness entry labels readable on their connector', async () => {
    const markup = await renderHarnessSheet((records) => records)

    for (const theme of await readViewerThemes()) {
        const body = resolveShownFill(
            markup,
            'schematic-harness-connector__body',
            theme
        )
        const label = resolveShownFill(
            markup,
            'schematic-harness-entry-label',
            theme
        )

        assert.match(body, /^#[0-9a-f]{6}$/i, theme.name + ' connector body')
        assert.match(label, /^#[0-9a-f]{6}$/i, theme.name + ' entry label')
        assert.ok(
            contrastRatio(body, label) >= 3,
            theme.name +
                ' theme shows harness entry labels at ' +
                contrastRatio(body, label).toFixed(2) +
                ':1'
        )
    }
})
