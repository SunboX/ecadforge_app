import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import test from 'node:test'
import { PcbMeasurementRenderer } from '../../src/ui/PcbMeasurementRenderer.mjs'
import { ViewerSidebarRenderer } from '../../src/ui/ViewerSidebarRenderer.mjs'
import { createRichCircuitJsonDocument } from '../helpers/FakePcbInteractionDocuments.mjs'

const catalogRoot = new URL('../../src/i18n/', import.meta.url)
const SIDEBAR_TABS = [
    'project',
    'layers',
    'objects',
    'components',
    'nets',
    'properties',
    'info',
    'model3d',
    'preferences',
    'help'
]

/**
 * Loads every locale catalog shipped with the app.
 * @returns {Promise<Map<string, Record<string, string>>>}
 */
async function loadCatalogs() {
    const catalogs = new Map()
    for (const fileName of (await readdir(catalogRoot)).sort()) {
        if (!fileName.endsWith('.json')) continue
        const raw = await readFile(new URL(fileName, catalogRoot), 'utf8')
        catalogs.set(fileName.replace(/\.json$/, ''), JSON.parse(raw))
    }
    return catalogs
}

/**
 * Builds a pseudo locale that marks every English message, so English text
 * without the marks did not pass through the translator.
 * @returns {Promise<{ translate: (key: string) => string, findLeaks: (markup: string) => string[] }>}
 */
async function createPseudoLocale() {
    const catalogs = await loadCatalogs()
    const english = catalogs.get('en')
    // Messages that every locale keeps in English (BOM, PCB, 3D) are no leak.
    const translatable = Object.entries(english).filter(([key, value]) =>
        [...catalogs.values()].some((messages) => messages[key] !== value)
    )
    const patterns = translatable.map(([key, value]) => ({
        key,
        pattern: new RegExp(
            '^' +
                value
                    .split(/\{\w+\}/)
                    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
                    .join('.+') +
                '$'
        )
    }))

    return {
        translate: (key) =>
            Object.hasOwn(english, key) ? '⟦' + english[key] + '⟧' : key,
        findLeaks: (markup) =>
            visibleTexts(markup)
                .map((text) => text.replace(/⟦[^⟧]*⟧/g, '').trim())
                .filter(Boolean)
                .flatMap((text) =>
                    patterns
                        .filter(({ pattern }) => pattern.test(text))
                        .map(({ key }) => key + ' => ' + text)
                )
    }
}

/**
 * Returns text nodes and readable attribute values of rendered markup.
 * @param {string} markup Rendered HTML or SVG.
 * @returns {string[]}
 */
function visibleTexts(markup) {
    const decode = (text) =>
        text
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&quot;/g, '"')
            .replace(/&#39;/g, "'")
            .replace(/&amp;/g, '&')
    const texts = [...String(markup).matchAll(/>([^<]+)</g)].map((match) =>
        decode(match[1])
    )
    const attributes = [
        ...String(markup).matchAll(
            /\s(?:aria-label|title|placeholder|alt)="([^"]*)"/g
        )
    ].map((match) => decode(match[1]))
    return [...texts, ...attributes]
}

/**
 * Builds a fake board with the data every sidebar tab can show.
 * @returns {object}
 */
function createBoardDocument() {
    return {
        fileName: 'pseudo-board.kicad_pcb',
        kind: 'pcb',
        diagnostics: [{ severity: 'warning', message: 'Fake warning' }],
        summary: {
            title: 'Pseudo board',
            componentCount: 2,
            layerCount: 4,
            outlineSegmentCount: 4,
            lineSegmentCount: 12,
            textCount: 3,
            pinCount: 6,
            trackCount: 2,
            viaCount: 1,
            boardWidthMil: 900,
            boardHeightMil: 600
        },
        pcb: {
            boardOutline: { widthMil: 900, heightMil: 600 },
            layers: [
                { name: 'F.Cu' },
                { name: 'B.Cu' },
                { name: 'F.SilkS' },
                { name: 'F.Mask' },
                { name: 'F.Paste' },
                { name: 'F.Adhes' },
                { name: 'Edge.Cuts' },
                { name: 'Dwgs.User' },
                { name: 'User.1' }
            ],
            components: [
                {
                    designator: 'Q7',
                    pattern: 'SOT-23',
                    value: 'Q-77',
                    layer: 'TOP'
                },
                {
                    designator: 'K3',
                    pattern: 'P-0402',
                    value: 'K-33',
                    layer: 'BOTTOM'
                }
            ],
            tracks: [{}, {}],
            vias: [{}],
            pads: [{}, {}],
            nets: [{ name: 'LINE_A' }, { name: 'LINE_B' }]
        },
        manufacturing: {
            pickAndPlaceRows: [{ designator: 'Q7' }],
            routingDsn: '(pcb pseudo)',
            fabricationNotes: [{ text: 'Fake note' }]
        },
        bom: [
            {
                designators: ['Q7'],
                quantity: 1,
                pattern: 'SOT-23',
                value: 'Q-77'
            }
        ]
    }
}

/**
 * Builds a sidebar snapshot for one document and tab.
 * @param {object} documentModel Active document model.
 * @param {string} activeSidebarTab Active sidebar tab.
 * @returns {object}
 */
function createSnapshot(documentModel, activeSidebarTab) {
    return {
        activeSidebarTab,
        activeDocumentId: 'doc-1',
        documents: [{ id: 'doc-1', documentModel }],
        sessionAssets: [{ name: 'pseudo-model.step' }],
        selectedPcbComponents: {},
        selectedNets: {},
        documentModel,
        pcbInteractionPreview: {
            documentId: 'doc-1',
            source: 'hover',
            point: { x: 1, y: 2 },
            selectedCandidate: {
                kind: 'pad',
                role: 'pad',
                componentKey: 'Q7',
                netName: 'LINE_A',
                layer: 'top',
                groups: [{ id: 'group-1', componentCount: 1, memberCount: 2 }]
            },
            candidates: [
                {
                    kind: 'pad',
                    role: 'pad',
                    componentKey: 'Q7',
                    netName: 'LINE_A',
                    layer: 'top',
                    groups: [
                        { id: 'group-1', componentCount: 3, memberCount: 1 }
                    ]
                }
            ]
        }
    }
}

test('every sidebar tab passes its labels through the translator', async () => {
    const locale = await createPseudoLocale()
    const documentModel = createBoardDocument()

    for (const tab of SIDEBAR_TABS) {
        const markup = ViewerSidebarRenderer.render(
            createSnapshot(documentModel, tab),
            locale.translate
        )
        assert.deepEqual(locale.findLeaks(markup), [], tab)
    }
    assert.deepEqual(
        locale.findLeaks(
            ViewerSidebarRenderer.renderCollapsedToggle(locale.translate)
        ),
        []
    )
})

test('sidebar shows translated board labels, counts and exports', async () => {
    const locale = await createPseudoLocale()
    const documentModel = createBoardDocument()
    const render = (tab) =>
        ViewerSidebarRenderer.render(
            createSnapshot(documentModel, tab),
            locale.translate
        )

    assert.match(render('project'), /⟦Open documents⟧/)
    assert.match(render('layers'), /⟦Copper⟧/)
    assert.match(render('objects'), /⟦Rats nest⟧/)
    assert.match(render('components'), /⟦Bottom⟧|⟦Back⟧/)
    assert.match(render('info'), /⟦Pick-and-place CSV⟧/)
    assert.match(render('info'), /⟦Routing DSN⟧/)
    assert.match(render('info'), /⟦Fabrication notes JSON⟧/)
    assert.match(render('nets'), /⟦PCB interaction⟧/)
    assert.match(render('nets'), /⟦3 components⟧/)
    assert.match(render('nets'), /⟦1 member⟧/)
})

test('CircuitJSON format coverage passes through the translator', async () => {
    const locale = await createPseudoLocale()
    const documentModel = createRichCircuitJsonDocument()

    for (const tab of SIDEBAR_TABS) {
        const markup = ViewerSidebarRenderer.render(
            createSnapshot(documentModel, tab),
            locale.translate
        )
        assert.deepEqual(locale.findLeaks(markup), [], tab)
    }
    assert.match(
        ViewerSidebarRenderer.render(
            createSnapshot(documentModel, 'info'),
            locale.translate
        ),
        /⟦Format coverage⟧[\s\S]*⟦\d+ present⟧[\s\S]*⟦\d+ rendered⟧/
    )
})

test('Gerber file rows pass through the translator', async () => {
    const locale = await createPseudoLocale()
    const documentModel = {
        sourceFormat: 'gerber',
        fileName: 'pseudo-fabrication.zip',
        kind: 'pcb',
        diagnostics: [],
        summary: { title: 'Pseudo fabrication', layerCount: 2 },
        pcb: {
            fabrication: {
                layers: [
                    {
                        id: 'layer-a',
                        fileName: 'set/a.gtl',
                        role: 'top-copper'
                    },
                    { id: 'layer-b', fileName: 'set/b.gbr', role: '' }
                ]
            }
        }
    }
    const markup = ViewerSidebarRenderer.render(
        { ...createSnapshot(documentModel, 'project'), activeView: 'pcb' },
        locale.translate
    )

    assert.deepEqual(locale.findLeaks(markup), [])
    assert.match(markup, /aria-label="⟦Gerber files⟧"/)
    assert.match(markup, /⟦Composite⟧/)
    assert.match(markup, /⟦Gerber stack⟧/)
    assert.match(markup, /⟦Gerber file⟧/)
})

test('PCB measurement tools pass through the translator', async () => {
    const locale = await createPseudoLocale()
    const toolbar = PcbMeasurementRenderer.renderToolbarButtons(
        'bounds',
        locale.translate
    )
    const overlay = PcbMeasurementRenderer.injectOverlay(
        '<svg viewBox="0 0 10 10"></svg>',
        {
            tool: 'bounds',
            mode: 'bounds',
            start: { x: 1, y: 1 },
            end: { x: 6, y: 4 }
        },
        null,
        locale.translate
    )

    assert.deepEqual(locale.findLeaks(toolbar + overlay), [])
    assert.match(toolbar, /⟦Measure bounds⟧/)
    assert.match(overlay, /⟦Copy measurement bounds⟧/)
    assert.match(overlay, /⟦Zoom to bounds⟧/)
    assert.match(overlay, /⟦Export bounds PNG⟧/)
})
