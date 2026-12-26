import assert from 'node:assert/strict'
import test from 'node:test'
import { ViewerSidebarRenderer } from '../../src/ui/ViewerSidebarRenderer.mjs'

/**
 * Builds a compact PCB model for sidebar rendering tests.
 * @returns {object}
 */
function createBoardDocument() {
    return {
        fileName: 'demo-board.PcbDoc',
        kind: 'pcb',
        diagnostics: [{ severity: 'warning', message: 'Neutral warning' }],
        summary: {
            title: 'Demo board',
            componentCount: 2,
            layerCount: 3,
            outlineSegmentCount: 6,
            lineSegmentCount: 449,
            trackCount: 4,
            viaCount: 5,
            boardWidthMil: 1000,
            boardHeightMil: 500
        },
        pcb: {
            boardOutline: { widthMil: 1000, heightMil: 500 },
            layers: [
                { name: 'Top Layer', layerId: 1, color: '#d14d2a' },
                { name: 'Bottom Layer', layerId: 32 },
                { name: 'Top Overlay', layerId: 33 },
                { name: 'F.Cu' },
                { name: 'B.Cu' },
                { name: 'F.SilkS' }
            ],
            components: [
                {
                    designator: 'U1',
                    pattern: 'QFN',
                    value: 'MCU',
                    layer: 'TOP'
                },
                {
                    designator: 'R1',
                    pattern: '0603',
                    value: '10k',
                    layer: 'BOTTOM'
                }
            ],
            tracks: [{}, {}, {}, {}],
            vias: [{}, {}, {}, {}, {}],
            pads: [{}, {}, {}],
            fills: [{}],
            nets: [{ name: 'VBUS' }, { name: 'GND' }]
        },
        bom: [
            {
                designators: ['U1'],
                quantity: 1,
                pattern: 'QFN',
                source: 'QFN',
                value: 'MCU'
            },
            {
                designators: ['R1'],
                quantity: 1,
                pattern: '0603',
                source: '0603',
                value: '10k'
            }
        ]
    }
}

/**
 * Builds a compact fabrication document with source files.
 * @returns {object}
 */
function createFabricationDocument() {
    return {
        sourceFormat: 'gerber',
        fileName: 'fabrication.zip',
        kind: 'pcb',
        diagnostics: [],
        summary: {
            title: 'Fabrication package',
            layerCount: 2
        },
        pcb: {
            fabrication: {
                layers: [
                    {
                        id: 'layer-top',
                        fileName: 'fabrication/top-copper.gtl',
                        role: 'top-copper'
                    },
                    {
                        id: 'layer-bottom',
                        fileName: 'fabrication/bottom-copper.gbl',
                        role: 'bottom-copper'
                    },
                    {
                        id: 'layer-top-mask',
                        fileName: 'fabrication/top-mask.gts',
                        role: 'top-soldermask'
                    },
                    {
                        id: 'layer-top-silk',
                        fileName: 'fabrication/top-silk.gto',
                        role: 'top-silkscreen'
                    },
                    {
                        id: 'layer-drill',
                        fileName: 'fabrication/round-holes.txt',
                        role: 'plated-drill'
                    },
                    {
                        id: 'layer-slot',
                        fileName: 'fabrication/slot-holes.txt',
                        role: 'plated-drill'
                    }
                ]
            }
        },
        bom: []
    }
}

/**
 * Builds a compact schematic model for sidebar rendering tests.
 * @returns {object}
 */
function createSchematicDocument() {
    return {
        fileName: 'demo-sheet.SchDoc',
        kind: 'schematic',
        diagnostics: [],
        summary: {
            title: 'Demo sheet',
            componentCount: 1,
            lineSegmentCount: 7,
            textCount: 2
        },
        schematic: {
            sheet: { size: 'A4', width: 297, height: 210 },
            components: [
                {
                    designator: 'U2',
                    value: 'Logic',
                    libReference: 'Device:Logic'
                }
            ],
            pins: [{}, {}],
            ports: [{}],
            nets: [{ name: 'RESET' }]
        },
        bom: []
    }
}

/**
 * Builds a compact project manifest model for sidebar rendering tests.
 * @returns {object}
 */
function createProjectDocument() {
    const documentModel = [
        {
            type: 'source_file',
            source_file_id: 'project-source'
        }
    ]

    return Object.assign(documentModel, {
        fileName: 'demo-project.PrjPcb',
        kind: 'project',
        fileType: 'PrjPcb',
        diagnostics: [],
        summary: { title: 'Demo project', documentCount: 2 },
        project: {},
        bom: []
    })
}

/**
 * Builds a render snapshot for the sidebar renderer.
 * @param {object} documentModel
 * @param {string} activeSidebarTab
 * @returns {object}
 */
function createSnapshot(documentModel, activeSidebarTab) {
    return {
        activeSidebarTab,
        activeDocumentId: 'doc-1',
        documents: [{ id: 'doc-1', documentModel }],
        sessionAssets: [],
        documentModel
    }
}

/**
 * Verifies every app-owned sidebar tab is rendered.
 */
test('ViewerSidebarRenderer renders the complete sidebar tab set', () => {
    const html = ViewerSidebarRenderer.render(
        createSnapshot(createBoardDocument(), 'project')
    )

    ;[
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
    ].forEach((tabName) => {
        assert.match(html, new RegExp('data-sidebar-tab="' + tabName + '"'))
    })
    assert.match(html, /data-sidebar-tab="project"[^>]*aria-selected="true"/)
})

/**
 * Verifies the sidebar renders collapse and restore controls.
 */
test('ViewerSidebarRenderer renders sidebar collapse controls', () => {
    const html = ViewerSidebarRenderer.render(
        createSnapshot(createBoardDocument(), 'layers')
    )
    const collapsedHtml = ViewerSidebarRenderer.renderCollapsedToggle()
    const tabs = [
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

    assert.match(html, /data-sidebar-collapse/)
    assert.match(html, /aria-label="Hide sidebar"/)
    assert.match(html, /viewer-sidebar__hide-icon/)
    assert.match(html, /data-icon="layout-sidebar-left-collapse"/)
    assert.match(collapsedHtml, /data-sidebar-expand/)
    assert.match(collapsedHtml, /aria-label="Show sidebar"/)
    assert.match(collapsedHtml, /viewer-sidebar__hide-icon/)
    assert.match(collapsedHtml, /data-icon="layout-sidebar-left-expand"/)

    for (const tab of tabs) {
        const tabHtml = ViewerSidebarRenderer.render(
            createSnapshot(createBoardDocument(), tab)
        )

        assert.match(
            tabHtml,
            /<header class="viewer-sidebar__panel-header">[\s\S]*<button class="viewer-sidebar__collapse"/
        )
    }
})

/**
 * Verifies the 3D model transform panel is available in the activity sidebar.
 */
test('ViewerSidebarRenderer renders the 3D model parameter tab and host', () => {
    const html = ViewerSidebarRenderer.render({
        ...createSnapshot(createBoardDocument(), 'model3d'),
        activeView: '3d',
        selectedPcbComponents: {
            'doc-1': 'U1'
        }
    })

    assert.match(html, /data-sidebar-tab="model3d"[^>]*aria-selected="true"/)
    assert.match(html, /<h3>3D model<\/h3>/)
    assert.match(html, /data-scene-3d-adjustment-host/)
    assert.match(html, /Selected component/)
    assert.match(html, /U1/)
    assert.match(html, /Export selected part/)
    assert.equal(
        (html.match(/viewer-sidebar__model-export-icon/g) || []).length,
        3
    )
    assert.match(html, /data-selected-part-export-format="kicad"/)
    assert.match(html, /data-selected-part-export-format="altium"/)
    assert.match(html, /data-selected-part-export-format="circuitjson"/)
})

/**
 * Verifies the info panel renders the active document overview.
 */
test('ViewerSidebarRenderer renders the board overview in the info panel', () => {
    const html = ViewerSidebarRenderer.render({
        ...createSnapshot(createBoardDocument(), 'info'),
        activeView: '3d'
    })

    assert.match(html, /viewer-sidebar__overview/)
    assert.match(html, /<h3>Board overview<\/h3>/)
    assert.doesNotMatch(html, /⌃/)
    assert.match(html, /viewer-sidebar__preview-card/)
    assert.match(html, /viewer-sidebar__preview-viewport/)
    assert.match(html, /viewer-sidebar__overview-grid/)
    assert.match(html, /data-overview-key="title"/)
    assert.match(html, /data-overview-key="active-file"/)
    assert.match(html, /data-overview-key="diagnostics"/)
    assert.match(html, /data-overview-key="placements"/)
    assert.match(html, /data-overview-key="layers"/)
    assert.match(html, /data-overview-key="outline"/)
    assert.match(html, /data-overview-key="line-segments"/)
    assert.match(html, /data-overview-key="footprint"/)
    assert.match(html, /data-overview-key="bom-groups"/)
    assert.match(html, /viewer-sidebar__overview-action/)
    assert.match(html, /data-pcb-assembly-export-format="step"/)
    assert.match(html, /data-pcb-assembly-export-format="wrl"/)
    assert.match(html, /data-pcb-assembly-export-format="glb"/)
    assert.match(html, /Export STEP assembly/)
    assert.match(html, /Export WRL assembly/)
    assert.match(html, /Export GLB assembly/)
    assert.match(html, /data-scene-3d-export="models-zip"/)
    assert.match(html, /Download Models ZIP/)
    assert.match(html, /Demo board/)
    assert.match(html, /demo-board\.PcbDoc/)
    assert.match(html, />1 record</)
    assert.match(html, /2 components/)
    assert.match(html, /3/)
    assert.match(html, /6/)
    assert.match(html, /449/)
    assert.match(html, /Footprint/)
    assert.match(html, /BOM groups/)
    assert.match(html, /1000 x 500 mil/)
    assert.match(html, /25\.4 x 12\.7 mm/)
    assert.match(
        html,
        /data-overview-key="bom-groups"[\s\S]*<strong>2<\/strong>/
    )
})

/**
 * Verifies schematic line-segment metadata is preserved in the info overview.
 */
test('ViewerSidebarRenderer renders schematic line segments in the info overview', () => {
    const html = ViewerSidebarRenderer.render(
        createSnapshot(createSchematicDocument(), 'info')
    )

    assert.match(html, /<h3>Sheet overview<\/h3>/)
    assert.doesNotMatch(html, /⌃/)
    assert.match(html, /data-overview-key="line-segments"/)
    assert.match(html, /Line segments/)
    assert.match(html, /7/)
})

/**
 * Verifies board layer metadata is rendered as inspectable rows.
 */
test('ViewerSidebarRenderer renders board layers with swatches', () => {
    const html = ViewerSidebarRenderer.render(
        createSnapshot(createBoardDocument(), 'layers')
    )

    assert.match(html, /<h3>Layers<\/h3>/)
    assert.match(html, /Top Layer/)
    assert.match(html, /Bottom Layer/)
    assert.match(html, /Top Overlay/)
    assert.match(
        html,
        /data-pcb-layer-key="Top Layer"(?:(?!<\/button>)[\s\S])*style="--sidebar-swatch: rgba\(199, 82, 45, 0\.92\)"/
    )
    assert.match(
        html,
        /data-pcb-layer-key="Bottom Layer"(?:(?!<\/button>)[\s\S])*style="--sidebar-swatch: rgba\(15, 116, 108, 0\.56\)"/
    )
    assert.match(
        html,
        /data-pcb-layer-key="Top Overlay"(?:(?!<\/button>)[\s\S])*style="--sidebar-swatch: rgba\(66, 93, 112, 0\.72\)"/
    )
    assert.match(
        html,
        /data-pcb-layer-key="F\.Cu"(?:(?!<\/button>)[\s\S])*style="--sidebar-swatch: rgba\(199, 82, 45, 0\.92\)"/
    )
    assert.match(
        html,
        /data-pcb-layer-key="B\.Cu"(?:(?!<\/button>)[\s\S])*style="--sidebar-swatch: rgba\(15, 116, 108, 0\.56\)"/
    )
    assert.match(
        html,
        /data-pcb-layer-key="F\.SilkS"(?:(?!<\/button>)[\s\S])*style="--sidebar-swatch: rgba\(66, 93, 112, 0\.72\)"/
    )
    assert.doesNotMatch(html, />ID \d+</)
})

/**
 * Verifies Gerber source layer rows show fabrication-role names instead of
 * raw archive paths in the layer panel.
 */
test('ViewerSidebarRenderer renders friendly Gerber layer names', () => {
    const html = ViewerSidebarRenderer.render(
        createSnapshot(createFabricationDocument(), 'layers')
    )

    assert.match(html, /<strong>Top Layer<\/strong>/)
    assert.match(html, /<strong>Bot Layer<\/strong>/)
    assert.match(html, /<strong>Top Solder<\/strong>/)
    assert.match(html, /<strong>Top Silk<\/strong>/)
    assert.match(html, /<strong>Drl<\/strong>/)
    assert.match(html, /<strong>Slot<\/strong>/)
    assert.doesNotMatch(html, />fabrication\/top-copper\.gtl</)
    assert.doesNotMatch(html, />fabrication\/bottom-copper\.gbl</)
})

/**
 * Verifies Gerber layer naming is scoped to Gerber source layers.
 */
test('ViewerSidebarRenderer keeps non-Gerber role layer names', () => {
    const documentModel = createBoardDocument()
    documentModel.pcb.layers = [
        { name: 'Signal Export', layerId: 1, role: 'top-copper' }
    ]

    const html = ViewerSidebarRenderer.render(
        createSnapshot(documentModel, 'layers')
    )

    assert.match(html, /<strong>Signal Export<\/strong>/)
    assert.doesNotMatch(html, /<strong>Top Layer<\/strong>/)
})

/**
 * Verifies empty formal layer stacks fall back to decoded primitive layers.
 */
test('ViewerSidebarRenderer renders primitive layers when stack layers are absent', () => {
    const documentModel = createBoardDocument()
    documentModel.pcb.layers = []
    documentModel.pcb.primitiveLayers = [
        { name: 'Top Layer', layerId: 1 },
        { name: 'Mid-Layer 1', layerId: 2 },
        { name: 'Top Overlay', layerId: 33 }
    ]

    const html = ViewerSidebarRenderer.render(
        createSnapshot(documentModel, 'layers')
    )

    assert.match(html, /data-pcb-layer-key="Top Layer"/)
    assert.match(html, /data-pcb-layer-key="Mid-Layer 1"/)
    assert.match(html, /data-pcb-layer-key="Top Overlay"/)
    assert.doesNotMatch(html, /No PCB layer metadata was recovered/)
})

/**
 * Verifies board layer rows render as visibility controls with preset actions.
 */
test('ViewerSidebarRenderer renders layer visibility controls', () => {
    const html = ViewerSidebarRenderer.render({
        ...createSnapshot(createBoardDocument(), 'layers'),
        hiddenPcbLayers: {
            'doc-1': ['Bottom Layer']
        }
    })

    assert.match(html, /data-pcb-layer-key="Top Layer"/)
    assert.match(html, /data-pcb-layer-key="Bottom Layer"/)
    assert.match(
        html,
        /data-pcb-layer-key="Top Layer"[^>]*data-pcb-layer-visible="true"/
    )
    assert.match(
        html,
        /data-pcb-layer-key="Bottom Layer"[^>]*data-pcb-layer-visible="false"/
    )
    assert.match(html, /aria-pressed="false"/)
    assert.match(html, /viewer-sidebar__visibility-icon/)
    assert.doesNotMatch(html, /layer-check|data-icon="check"|type="checkbox"/u)
    const eyes = html.match(
        /<button class="viewer-sidebar__layer-visibility [^>]+>.*?<\/button>/gu
    )
    for (const eye of eyes) {
        const shown = eye.includes('data-pcb-layer-visible="true"')
        assert.match(eye, /aria-label="[^"]+"/u)
        assert.ok(eye.includes('aria-pressed="' + shown + '"'))
        assert.match(eye, shown ? /data-icon="eye"/u : /data-icon="eye-off"/u)
    }
    assert.match(html, /data-pcb-layer-preset="all"/)
    assert.match(html, /data-pcb-layer-preset="front"/)
    assert.match(html, /data-pcb-layer-preset="copper"/)
})

/**
 * Verifies layer rows use the footprint-style action column with visibility
 * controls aligned on the right edge.
 */
test('ViewerSidebarRenderer renders layer visibility actions on the row end', () => {
    const html = ViewerSidebarRenderer.render(
        createSnapshot(createBoardDocument(), 'layers')
    )

    assert.match(html, /data-layer-filter/)
    assert.match(html, /aria-label="Search layers"/)
    assert.match(
        html,
        /viewer-sidebar__component-list viewer-sidebar__layer-list/
    )
    assert.match(
        html,
        /<details class="viewer-sidebar__component-group viewer-sidebar__layer-group" data-layer-group="copper" open><summary class="viewer-sidebar__layer-group-summary">[\s\S]+<h4>Copper<\/h4>[\s\S]+data-pcb-layer-key="Top Layer"/
    )
    assert.match(
        html,
        /<details class="viewer-sidebar__component-group viewer-sidebar__layer-group" data-layer-group="copper" open>[\s\S]+data-pcb-layer-key="Bottom Layer"/
    )
    assert.match(
        html,
        /<div class="viewer-sidebar__layer-row-shell"[^>]*data-layer-search="[^"]*top layer[^"]*"[^>]*><button class="viewer-sidebar__row viewer-sidebar__row--layer"[^>]*data-pcb-layer-action="toggle"[^>]*data-pcb-layer-key="Top Layer"[\s\S]*?<span class="viewer-sidebar__swatch"[\s\S]*?<strong>Top Layer<\/strong><\/button><button class="viewer-sidebar__layer-only"[^>]*data-pcb-layer-action="only"[^>]*data-pcb-layer-key="Top Layer"[\s\S]*?Only<\/button><button class="viewer-sidebar__layer-visibility viewer-sidebar__component-copy"[^>]*data-pcb-layer-action="toggle"[^>]*data-pcb-layer-key="Top Layer"[\s\S]*?<span class="viewer-sidebar__visibility-icon"/
    )
})

/**
 * Verifies board object rows render as opacity slider controls.
 */
test('ViewerSidebarRenderer renders PCB object opacity controls', () => {
    const html = ViewerSidebarRenderer.render({
        ...createSnapshot(createBoardDocument(), 'objects'),
        pcbObjectOpacities: {
            'doc-1': {
                tracks: 35,
                page: 0
            }
        }
    })

    assert.match(html, /<h3>Objects<\/h3>/)
    ;['tracks', 'vias', 'pads', 'holes', 'zones', 'grid', 'page'].forEach(
        (objectKey) => {
            assert.match(
                html,
                new RegExp('data-pcb-object-opacity-key="' + objectKey + '"')
            )
        }
    )
    assert.match(html, /data-pcb-object-opacity-key="tracks"[^>]*value="35"/)
    assert.match(html, /data-pcb-object-opacity-key="vias"[^>]*value="100"/)
    assert.match(html, /data-pcb-object-opacity-key="page"[^>]*value="0"/)
    assert.match(html, /type="range"/)
    assert.match(html, /Through holes/)
    assert.doesNotMatch(html, /viewer-sidebar__object-toggle/)
    assert.doesNotMatch(html, /data-pcb-object-visible/)
})

/**
 * Verifies the shared components tab adapts its panel label to each document.
 */
test('ViewerSidebarRenderer renders grouped footprint selection rows', () => {
    const boardHtml = ViewerSidebarRenderer.render({
        ...createSnapshot(createBoardDocument(), 'components'),
        selectedPcbComponents: {
            'doc-1': 'R1'
        }
    })

    assert.match(boardHtml, /<h3>Footprints<\/h3>/)
    assert.match(boardHtml, /data-component-filter/)
    assert.match(boardHtml, /<h4>Front<\/h4>[\s\S]+data-pcb-component-key="U1"/)
    assert.match(boardHtml, /<h4>Back<\/h4>[\s\S]+data-pcb-component-key="R1"/)
    assert.match(
        boardHtml,
        /data-pcb-component-key="R1"[^>]*aria-pressed="true"/
    )
    assert.match(boardHtml, /viewer-sidebar__component-ref">U1/)
    assert.match(boardHtml, /viewer-sidebar__component-detail">QFN/)
    assert.match(boardHtml, /viewer-sidebar__component-detail">0603/)
    assert.match(boardHtml, /viewer-sidebar__component-value">MCU/)
    assert.match(boardHtml, /viewer-sidebar__component-value">10k/)
})

/**
 * Verifies PCB footprint rows can read electrical values from matching BOM
 * groups when the placement metadata only carries package/source text.
 */
test('ViewerSidebarRenderer renders PCB BOM values beside footprint rows', () => {
    const documentModel = createBoardDocument()
    delete documentModel.pcb.components[1].value
    documentModel.bom[1] = {
        designators: ['R1', 'R2'],
        quantity: 2,
        pattern: '0603',
        source: '0603',
        value: '10k'
    }

    const html = ViewerSidebarRenderer.render(
        createSnapshot(documentModel, 'components')
    )

    assert.match(
        html,
        /data-pcb-component-key="R1"[\s\S]*viewer-sidebar__component-detail">0603[\s\S]*viewer-sidebar__component-value">10k/
    )
    assert.match(html, /data-component-search="[^"]*\b10k\b[^"]*"/)
})

/**
 * Verifies PCB BOM values are still shown when a placement description carries
 * the same electrical value text.
 */
test('ViewerSidebarRenderer keeps PCB BOM values mirrored in placement descriptions', () => {
    const documentModel = createBoardDocument()
    documentModel.pcb.components[0] = {
        designator: 'C3',
        source: 'PKG_A_0402',
        pattern: 'PKGA0402',
        description: '100pF, 50V',
        layer: 'TOP'
    }
    documentModel.bom = [
        {
            designators: ['C3'],
            quantity: 1,
            pattern: 'PKGA0402',
            source: 'PKG_A_0402',
            value: '100pF, 50V'
        }
    ]

    const html = ViewerSidebarRenderer.render(
        createSnapshot(documentModel, 'components')
    )

    assert.match(
        html,
        /data-pcb-component-key="C3"[\s\S]*viewer-sidebar__component-detail">PKG_A_0402[\s\S]*viewer-sidebar__component-value">100pF, 50V/
    )
})

/**
 * Verifies PCB rows prefer session schematic BOM values over PCB-derived
 * footprint descriptions.
 */
test('ViewerSidebarRenderer prefers schematic BOM values for PCB footprint rows', () => {
    const boardDocument = createBoardDocument()
    const schematicDocument = createSchematicDocument()
    boardDocument.pcb.components[0] = {
        designator: 'C7',
        source: 'SMT_C_0402',
        pattern: 'SMT_C_0402',
        layer: 'TOP'
    }
    boardDocument.bom = [
        {
            designators: ['C7'],
            quantity: 1,
            pattern: 'SMT_C_0402',
            source: 'SMT_C_0402',
            value: 'Surface mount ceramic capacitor'
        }
    ]
    schematicDocument.bom = [
        {
            designators: ['C7', 'C11'],
            quantity: 2,
            pattern: 'SMT_C_0402',
            source: 'SMT_C_0402',
            value: '10uF'
        }
    ]

    const html = ViewerSidebarRenderer.render({
        ...createSnapshot(boardDocument, 'components'),
        activeDocumentId: 'doc-pcb',
        documents: [
            { id: 'doc-sch', documentModel: schematicDocument },
            { id: 'doc-pcb', documentModel: boardDocument }
        ],
        documentModel: boardDocument
    })

    assert.match(
        html,
        /data-pcb-component-key="C7"[\s\S]*viewer-sidebar__component-detail">SMT_C_0402[\s\S]*viewer-sidebar__component-value">10uF/
    )
    assert.doesNotMatch(html, /viewer-sidebar__component-value">Surface mount/)
})

/**
 * Verifies PCB-derived package descriptions are not rendered as electrical
 * values when no matching schematic/project BOM row is available.
 */
test('ViewerSidebarRenderer suppresses descriptive PCB values', () => {
    const documentModel = createBoardDocument()
    documentModel.pcb.components[0] = {
        designator: 'C7',
        source: 'SMT_C_0402',
        pattern: 'SMT_C_0402',
        layer: 'TOP'
    }
    documentModel.bom = [
        {
            designators: ['C7'],
            quantity: 1,
            pattern: 'SMT_C_0402',
            source: 'SMT_C_0402',
            value: 'Surface mount ceramic capacitor'
        }
    ]

    const html = ViewerSidebarRenderer.render(
        createSnapshot(documentModel, 'components')
    )

    assert.match(
        html,
        /data-pcb-component-key="C7"[\s\S]*viewer-sidebar__component-detail">SMT_C_0402/
    )
    assert.doesNotMatch(html, /viewer-sidebar__component-value">Surface mount/)
})

/**
 * Verifies PCB net rows use the shared selectable styling without reserving
 * row text for pin counts.
 */
test('ViewerSidebarRenderer renders styled selectable net rows', () => {
    const html = ViewerSidebarRenderer.render({
        ...createSnapshot(createBoardDocument(), 'nets'),
        selectedNets: {
            'doc-1': 'VBUS'
        }
    })

    assert.match(html, /<h3>Nets<\/h3>/)
    assert.match(html, /data-net-filter/)
    assert.match(html, /viewer-sidebar__component-group/)
    assert.match(html, /viewer-sidebar__component-row-shell is-active/)
    assert.match(html, /viewer-sidebar__component-row viewer-sidebar__net-row/)
    assert.match(html, /viewer-sidebar__net-row--label-only/)
    assert.match(html, /viewer-sidebar__component-ref">VBUS/)
    assert.doesNotMatch(html, /viewer-sidebar__net-detail/)
    assert.doesNotMatch(html, /0 pins/)
    assert.match(html, /data-pcb-net-key="VBUS"[^>]*aria-pressed="true"/)
    assert.match(html, /data-pcb-net-key="GND"[^>]*aria-pressed="false"/)
})

/**
 * Verifies schematic net rows still include recovered pin counts.
 */
test('ViewerSidebarRenderer keeps schematic net pin counts', () => {
    const documentModel = createSchematicDocument()
    documentModel.schematic.nets = [
        {
            name: 'RESET',
            pins: [{}, {}]
        }
    ]

    const html = ViewerSidebarRenderer.render({
        ...createSnapshot(documentModel, 'nets'),
        selectedNets: {
            'doc-1': 'RESET'
        }
    })

    assert.match(
        html,
        /viewer-sidebar__component-detail viewer-sidebar__net-detail">2 pins/
    )
    assert.doesNotMatch(html, /viewer-sidebar__net-row--label-only/)
})

/**
 * Verifies component rows expose an icon action that copies only the visible
 * package/detail text instead of the designator or electrical value.
 */
test('ViewerSidebarRenderer renders component detail copy buttons', () => {
    const documentModel = createBoardDocument()
    documentModel.pcb.components[0].value =
        'RP2040_minimal:USB_Micro-B_A & full detail'

    const html = ViewerSidebarRenderer.render(
        createSnapshot(documentModel, 'components')
    )

    assert.match(html, /viewer-sidebar__component-copy/)
    assert.match(html, /aria-label="Copy component name"/)
    assert.match(html, /data-component-copy-text="QFN"/)
    assert.doesNotMatch(html, /data-component-copy-text="U1 /)
    assert.doesNotMatch(
        html,
        /data-component-copy-text="RP2040_minimal:USB_Micro-B_A &amp; full detail"/
    )
    assert.match(html, /data-icon="copy"/)
})

/**
 * Verifies the shared components tab adapts its panel label to schematics.
 */
test('ViewerSidebarRenderer adapts the components panel label', () => {
    const schematicHtml = ViewerSidebarRenderer.render(
        createSnapshot(createSchematicDocument(), 'components')
    )

    assert.match(schematicHtml, /<h3>Symbols<\/h3>/)
    assert.match(schematicHtml, /U2/)
    assert.match(schematicHtml, /Device:Logic/)
})

/**
 * Verifies schematic symbol rows can read electrical values from matching
 * BOM groups while keeping the symbol/library text as the row detail.
 */
test('ViewerSidebarRenderer renders schematic BOM values beside symbol rows', () => {
    const documentModel = createSchematicDocument()
    documentModel.schematic.components = [
        {
            designator: 'C7',
            libReference: 'Device:Capacitor',
            footprint: 'SMT_C_0402'
        }
    ]
    documentModel.bom = [
        {
            designators: ['C7', 'C11'],
            quantity: 2,
            pattern: 'SMT_C_0402',
            source: 'SMT_C_0402',
            value: '10uF'
        }
    ]

    const schematicHtml = ViewerSidebarRenderer.render(
        createSnapshot(documentModel, 'components')
    )

    assert.match(
        schematicHtml,
        /data-pcb-component-key="C7"[\s\S]*viewer-sidebar__component-detail">Device:Capacitor[\s\S]*viewer-sidebar__component-value">10uF/
    )
    assert.match(schematicHtml, /data-component-search="[^"]*\b10uf\b[^"]*"/)
})

/**
 * Verifies schematic multi-part components render one shared symbol row.
 */
test('ViewerSidebarRenderer de-duplicates schematic symbol rows by component key', () => {
    const documentModel = createSchematicDocument()
    documentModel.schematic.components = [
        {
            designator: 'IC1',
            value: 'Logic',
            libReference: 'Device:Logic',
            uniqueId: 'part-a'
        },
        {
            designator: 'IC1',
            value: 'Logic',
            libReference: 'Device:Logic',
            uniqueId: 'part-b'
        }
    ]

    const schematicHtml = ViewerSidebarRenderer.render({
        ...createSnapshot(documentModel, 'components'),
        selectedPcbComponents: { 'doc-1': 'IC1' }
    })

    assert.equal(
        (schematicHtml.match(/data-pcb-component-key="IC1"/g) || []).length,
        1
    )
    assert.match(
        schematicHtml,
        /data-pcb-component-key="IC1"[^>]*aria-pressed="true"/
    )
})

/**
 * Verifies open documents are filtered to files compatible with the active
 * top-level view.
 */
test('ViewerSidebarRenderer filters project documents by active view', () => {
    const boardDocument = createBoardDocument()
    const schematicDocument = createSchematicDocument()
    const projectDocument = createProjectDocument()
    const documents = [
        { id: 'doc-0', documentModel: projectDocument },
        { id: 'doc-1', documentModel: schematicDocument },
        { id: 'doc-2', documentModel: boardDocument }
    ]
    const schematicHtml = ViewerSidebarRenderer.render({
        activeSidebarTab: 'project',
        activeView: 'schematic',
        activeDocumentId: 'doc-1',
        documents,
        documentModel: schematicDocument
    })
    const pcbHtml = ViewerSidebarRenderer.render({
        activeSidebarTab: 'project',
        activeView: 'pcb',
        activeDocumentId: 'doc-2',
        documents,
        documentModel: boardDocument
    })
    const sceneHtml = ViewerSidebarRenderer.render({
        activeSidebarTab: 'project',
        activeView: '3d',
        activeDocumentId: 'doc-2',
        documents,
        documentModel: boardDocument
    })

    assert.match(schematicHtml, /demo-sheet\.SchDoc/)
    assert.doesNotMatch(schematicHtml, /demo-board\.PcbDoc/)
    assert.doesNotMatch(schematicHtml, /demo-project\.PrjPcb/)
    assert.match(pcbHtml, /demo-board\.PcbDoc/)
    assert.doesNotMatch(pcbHtml, /demo-sheet\.SchDoc/)
    assert.doesNotMatch(pcbHtml, /demo-project\.PrjPcb/)
    assert.match(sceneHtml, /demo-board\.PcbDoc/)
    assert.doesNotMatch(sceneHtml, /demo-sheet\.SchDoc/)
    assert.doesNotMatch(sceneHtml, /demo-project\.PrjPcb/)
})

/**
 * Verifies Gerber source files are rendered as selectable rows under the
 * active package document.
 */
test('ViewerSidebarRenderer renders Gerber file rows in the project panel', () => {
    const documentModel = createFabricationDocument()
    const html = ViewerSidebarRenderer.render({
        activeSidebarTab: 'project',
        activeView: 'pcb',
        activeDocumentId: 'doc-1',
        documents: [{ id: 'doc-1', documentModel }],
        documentModel,
        gerberRenderSelections: {
            'doc-1': {
                renderMode: 'separated',
                layerId: 'layer-top',
                layerIds: ['layer-top', 'layer-bottom']
            }
        }
    })

    assert.match(html, /fabrication\.zip/)
    assert.match(html, /data-gerber-render-mode="composite"/)
    assert.match(html, /data-gerber-layer-id="layer-top"/)
    assert.match(html, /data-gerber-layer-id="layer-bottom"/)
    assert.match(html, /fabrication\/top-copper\.gtl/)
    assert.match(html, /fabrication\/bottom-copper\.gbl/)
    assert.match(
        html,
        /data-gerber-layer-id="layer-top"[\s\S]*?aria-pressed="true"/
    )
    assert.match(
        html,
        /data-gerber-layer-id="layer-bottom"[\s\S]*?aria-pressed="true"/
    )
})

/**
 * Verifies project and info panels separate documents from overview metadata.
 */
test('ViewerSidebarRenderer renders project and info panels', () => {
    const boardDocument = createBoardDocument()
    const schematicDocument = createSchematicDocument()
    const projectHtml = ViewerSidebarRenderer.render({
        activeSidebarTab: 'project',
        activeDocumentId: 'doc-2',
        documents: [
            { id: 'doc-1', documentModel: schematicDocument },
            { id: 'doc-2', documentModel: boardDocument }
        ],
        sessionAssets: [{ name: 'fake-model.step' }],
        documentModel: boardDocument
    })
    const infoHtml = ViewerSidebarRenderer.render(
        createSnapshot(boardDocument, 'info')
    )
    const documentsIndex = projectHtml.indexOf('Open documents')
    const firstDocumentIndex = projectHtml.indexOf('data-document-id="doc-1"')
    const assetIndex = projectHtml.indexOf('fake-model.step')

    assert.ok(documentsIndex >= 0)
    assert.ok(firstDocumentIndex > documentsIndex)
    assert.ok(assetIndex > firstDocumentIndex)
    assert.match(projectHtml, /viewer-sidebar__list--documents/)
    assert.match(projectHtml, /data-document-id="doc-1"/)
    assert.match(projectHtml, /data-document-id="doc-2"/)
    assert.match(projectHtml, /fake-model\.step/)
    assert.doesNotMatch(projectHtml, /viewer-sidebar__overview/)
    assert.match(infoHtml, /Board overview/)
    assert.match(infoHtml, /viewer-sidebar__overview-grid/)
    assert.match(infoHtml, /Footprint/)
    assert.match(infoHtml, /2 components/)
    assert.match(infoHtml, /BOM groups/)
    assert.match(infoHtml, /1000 x 500 mil/)
})
