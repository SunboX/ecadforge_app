import { EcadPcbNetIdentity } from '../core/ecad/EcadPcbNetIdentity.mjs'
import { EcadPcbPartIdentity } from '../core/ecad/EcadPcbPartIdentity.mjs'
import { EcadRendererService } from '../core/ecad/EcadRendererService.mjs'
import { PcbComponentSelectionModel } from '../core/PcbComponentSelectionModel.mjs'
import { EcadDocumentComponents } from '../core/ecad/EcadDocumentComponents.mjs'
import { PcbLayerVisibilityCssRenderer } from '../core/PcbLayerVisibilityCssRenderer.mjs'
import { PcbLayerVisibilityModel } from '../core/PcbLayerVisibilityModel.mjs'
import { PcbObjectOpacityCssRenderer } from '../core/PcbObjectOpacityCssRenderer.mjs'
import { SvgFadeCss } from '../core/SvgFadeCss.mjs'
import { PcbComponentSideAttributeRenderer } from './PcbComponentSideAttributeRenderer.mjs'
import { PcbComponentSelectionMarkerRenderer } from './PcbComponentSelectionMarkerRenderer.mjs'
import { PcbBaseDrawing } from './PcbBaseDrawing.mjs'
import { PcbBaseSvgCacheKey } from './PcbBaseSvgCacheKey.mjs'
import { PcbDiagnosticFocusRenderer } from './PcbDiagnosticFocusRenderer.mjs'
import { PcbGerberFileSection } from './PcbGerberFileSection.mjs'
import { PcbMechanicalDrawingsToggleRenderer } from './PcbMechanicalDrawingsToggleRenderer.mjs'
import { PcbKeepoutLayerSelectors } from './PcbKeepoutLayerSelectors.mjs'
import { PcbMeasurementRenderer } from './PcbMeasurementRenderer.mjs'
import { PcbNetHighlightCssRenderer } from './PcbNetHighlightCssRenderer.mjs'
import { PcbViewGerberLayerSelection } from './PcbViewGerberLayerSelection.mjs'
import { PcbViewInteractionPreparation } from './PcbViewInteractionPreparation.mjs'
import { PcbViewMarkup } from './PcbViewMarkup.mjs'
import { PcbViewportToolbarRenderer } from './PcbViewportToolbarRenderer.mjs'
import { SvgElementEditor } from './SvgElementEditor.mjs'
import { SvgPanelChromeStripper } from './SvgPanelChromeStripper.mjs'
import { UiText } from './UiText.mjs'
import { ViewportInteractionGateRenderer } from './ViewportInteractionGateRenderer.mjs'

// Hides the controls beside the measuring tool, which is always there.
const PCB_VIEWPORT_TOOLBAR_CONTROLS_VISIBLE = false

/**
 * Renders the 2D PCB viewer chrome around the format-specific SVG.
 */
export class PcbViewRenderer {
    /** @type {WeakMap<object, Map<string, PcbBaseDrawing>>} */
    static #sideDrawings = new WeakMap()

    /**
     * Renders the PCB side toolbar and active board-side SVG.
     * @param {Parameters<typeof PcbViewRenderer.prepare>} options Document and view state as for `prepare`.
     * @returns {string}
     */
    static render(...options) {
        return PcbViewRenderer.prepare(...options).toString()
    }

    /**
     * Renders the parts of the PCB view. Views of one document that show the
     * same drawing share it, so that a mounted view can keep it.
     * @param {object} documentModel Document model.
     * @param {'top' | 'bottom'} [side] Active board side.
     * @param {((key: string) => string) | null} [translate] Translation lookup.
     * @param {string[]} [hiddenLayers] Hidden layer keys.
     * @param {string[]} [hiddenObjects] Hidden object category keys.
     * @param {string} [selectedComponentKey] Selected component key.
     * @param {{ [objectKey: string]: number }} [objectOpacities] Object opacity map.
     * @param {string} [selectedNetName] Selected net name.
     * @param {{ documentId?: string, gerberRenderMode?: string, gerberLayerId?: string, gerberLayerIds?: string[], measurement?: object, hoveredNetName?: string, showTraceLengths?: boolean, hoverFocusEnabled?: boolean, focusedDiagnosticId?: string }} [viewerOptions] Format-specific PCB view options.
     * @returns {PcbViewMarkup}
     */
    static prepare(
        documentModel,
        side = 'top',
        translate = null,
        hiddenLayers = [],
        hiddenObjects = [],
        selectedComponentKey = '',
        objectOpacities = {},
        selectedNetName = '',
        viewerOptions = {}
    ) {
        const t = UiText.createTranslator(translate)
        const normalizedSide = PcbViewRenderer.#normalizeSide(side)
        const measurement = PcbMeasurementRenderer.normalize(
            viewerOptions.measurement
        )
        const hoveredNetName = String(viewerOptions.hoveredNetName || '').trim()
        const showTraceLengths = Boolean(viewerOptions.showTraceLengths)
        const hoverFocusEnabled = Boolean(viewerOptions.hoverFocusEnabled)
        const focusedDiagnosticId = String(
            viewerOptions.focusedDiagnosticId || ''
        ).trim()
        const toolbarControlsHidden = !PCB_VIEWPORT_TOOLBAR_CONTROLS_VISIBLE
        const interaction = PcbViewInteractionPreparation.prepare(
            documentModel,
            {
                toolbarVisible: !toolbarControlsHidden,
                measurementMode: measurement.mode,
                focusedDiagnosticId
            }
        )
        const gerberOptions = PcbViewGerberLayerSelection.resolve(
            documentModel,
            viewerOptions,
            hiddenLayers,
            (layerId) =>
                PcbViewRenderer.#resolveWholeGerberBoard(
                    documentModel,
                    normalizedSide,
                    interaction?.model
                ).includes(
                    ' data-layer-id="' +
                        PcbViewRenderer.#escapeHtml(layerId) +
                        '"'
                )
        )

        return new PcbViewMarkup({
            attributes: {
                'data-pcb-view-active-side': normalizedSide,
                'data-pcb-view-gerber-render-mode': gerberOptions.renderMode,
                'data-pcb-hover-net-name': hoveredNetName,
                'data-pcb-trace-length-visible': String(showTraceLengths),
                'data-pcb-hover-focus-visible': String(hoverFocusEnabled),
                'data-pcb-focused-diagnostic-id': focusedDiagnosticId
            },
            toolbar:
                '<div class="scene-3d__toolbar pcb-view__toolbar" aria-label="' +
                PcbViewRenderer.#escapeHtml(t('pcbView.boardSideAria')) +
                '">' +
                PcbViewRenderer.#renderSideButton('top', normalizedSide, t) +
                PcbViewRenderer.#renderSideButton('bottom', normalizedSide, t) +
                PcbMechanicalDrawingsToggleRenderer.render(
                    documentModel,
                    hiddenLayers,
                    viewerOptions.documentId,
                    t
                ) +
                PcbViewportToolbarRenderer.renderControls({
                    documentModel,
                    interactionModel: interaction?.model,
                    hiddenObjects,
                    measurementMode: measurement.mode,
                    showTraceLengths,
                    hoverFocusEnabled,
                    focusedDiagnosticId,
                    hidden: toolbarControlsHidden,
                    translate: t
                }) +
                '</div>',
            ...PcbViewRenderer.#renderDrawingParts(
                documentModel,
                normalizedSide,
                // A drawing of single Gerber files leaves out all others, and
                // a chosen file is shown even if its layer is hidden.
                gerberOptions.renderMode === 'separated' ? [] : hiddenLayers,
                hiddenObjects,
                selectedComponentKey,
                objectOpacities,
                gerberOptions,
                measurement,
                showTraceLengths,
                focusedDiagnosticId,
                t,
                interaction
            ),
            gate: ViewportInteractionGateRenderer.render(
                t('viewport.interactWithView')
            )
        })
    }

    /**
     * Takes over a drawing of a document, for example one that was made before
     * the document was complete. Views that show another side or other layers
     * than this drawing get their own one as always.
     * @param {object} documentModel Document model.
     * @param {PcbBaseDrawing} drawing Drawing that a view of this document has.
     * @returns {void}
     */
    static adopt(documentModel, drawing) {
        PcbViewRenderer.#drawingsOf(documentModel).set(drawing.key, drawing)
    }

    /**
     * Renders SVG-local CSS rules for object opacity categories.
     * @param {string[]} hiddenObjectKeys Hidden object category keys.
     * @param {{ [objectKey: string]: number }} objectOpacities Object opacity map.
     * @returns {string}
     */
    static renderObjectOpacityCss(hiddenObjectKeys = [], objectOpacities = {}) {
        return PcbObjectOpacityCssRenderer.render(
            hiddenObjectKeys,
            objectOpacities
        )
    }

    /**
     * Renders the drawing and the styles and marks that follow the state.
     * @param {object} documentModel Document model.
     * @param {'top' | 'bottom'} side Active board side.
     * @param {string[]} hiddenLayers Hidden layer keys.
     * @param {string[]} hiddenObjects Hidden object category keys.
     * @param {string} selectedComponentKey Selected component key.
     * @param {{ [objectKey: string]: number }} objectOpacities Object opacity map.
     * @param {import('./PcbViewGerberLayerSelection.mjs').PcbGerberDrawingSelection} gerberOptions Gerber render options.
     * @param {{ tool: string, mode: string, start: object | null, end: object | null }} measurement Measurement state.
     * @param {boolean} showTraceLengths Whether trace labels are visible.
     * @param {string} focusedDiagnosticId Focused diagnostic id.
     * @param {(key: string) => string} translate Translation lookup.
     * @param {{ context: object | null, model: object } | null} interaction Prepared interaction data.
     * @returns {{ drawing: PcbBaseDrawing, styles: { name: string, rules: string, attributes?: { [name: string]: string } }[], marks: string, tools: string }}
     */
    static #renderDrawingParts(
        documentModel,
        side,
        hiddenLayers,
        hiddenObjects,
        selectedComponentKey,
        objectOpacities,
        gerberOptions,
        measurement,
        showTraceLengths,
        focusedDiagnosticId,
        translate,
        interaction
    ) {
        const layerTargets = PcbViewRenderer.#resolveLayerVisibilityTargets(
            documentModel,
            hiddenLayers,
            side
        )
        const drawing = PcbViewRenderer.#resolveDrawing(
            documentModel,
            side,
            gerberOptions,
            interaction?.model ?? null,
            // Gerber files are drawn in full, whichever layers are hidden.
            gerberOptions.renderMode ? [] : layerTargets.viewportAliases
        )
        layerTargets.selectors.push(
            ...PcbKeepoutLayerSelectors.resolve(
                drawing,
                documentModel,
                hiddenLayers
            )
        )
        const measurementParts = PcbMeasurementRenderer.renderParts(
            drawing.markup,
            measurement,
            documentModel,
            translate,
            interaction?.model ?? null
        )

        return {
            drawing,
            // Later styles win over earlier ones of the same weight.
            styles: [
                PcbDiagnosticFocusRenderer.style(
                    documentModel,
                    focusedDiagnosticId,
                    interaction
                ),
                PcbViewRenderer.#traceLengthVisibilityStyle(
                    drawing,
                    showTraceLengths
                ),
                {
                    name: 'pcb-net-highlight-style',
                    rules: PcbNetHighlightCssRenderer.render()
                },
                PcbViewRenderer.#componentHighlightStyle(
                    documentModel,
                    selectedComponentKey
                ),
                {
                    name: 'pcb-object-opacity-style',
                    rules: PcbViewRenderer.renderObjectOpacityCss(
                        hiddenObjects,
                        objectOpacities
                    )
                },
                PcbViewRenderer.#internalLayerEmphasisStyle(
                    PcbViewRenderer.#resolveInternalLayerEmphasis(
                        documentModel,
                        hiddenLayers,
                        side
                    )
                ),
                {
                    name: 'pcb-layer-visibility-style',
                    rules: PcbLayerVisibilityCssRenderer.render(layerTargets)
                }
            ].filter((style) => style?.rules),
            marks:
                PcbComponentSelectionMarkerRenderer.render(
                    drawing,
                    documentModel,
                    selectedComponentKey,
                    side
                ) + measurementParts.marks,
            tools: measurementParts.tools
        }
    }

    /**
     * Renders or reuses the state-independent drawing of one document side.
     * @param {object} documentModel Document model.
     * @param {'top' | 'bottom'} side Active board side.
     * @param {import('./PcbViewGerberLayerSelection.mjs').PcbGerberDrawingSelection} gerberOptions Gerber render options.
     * @param {object | null} [interactionModel] Prepared interaction model.
     * @param {string[]} [hiddenLayerAliases] Renderer layer aliases excluded from viewport bounds.
     * @returns {PcbBaseDrawing}
     */
    static #resolveDrawing(
        documentModel,
        side,
        gerberOptions,
        interactionModel = null,
        hiddenLayerAliases = []
    ) {
        const cacheKey = PcbBaseSvgCacheKey.resolve(
            side,
            gerberOptions,
            hiddenLayerAliases
        )
        const create = () =>
            new PcbBaseDrawing(
                PcbViewRenderer.#createBasePcbSvg(
                    documentModel,
                    side,
                    gerberOptions,
                    interactionModel,
                    hiddenLayerAliases
                ),
                cacheKey
            )
        if (!PcbViewRenderer.#canCacheDocument(documentModel)) return create()

        const drawings = PcbViewRenderer.#drawingsOf(documentModel)
        if (!drawings.has(cacheKey)) drawings.set(cacheKey, create())
        return drawings.get(cacheKey)
    }

    /**
     * Returns the kept drawings of a document.
     * @param {object} documentModel Document model.
     * @returns {Map<string, PcbBaseDrawing>}
     */
    static #drawingsOf(documentModel) {
        let drawings = PcbViewRenderer.#sideDrawings.get(documentModel)
        if (!drawings) {
            drawings = new Map()
            PcbViewRenderer.#sideDrawings.set(documentModel, drawings)
        }
        return drawings
    }

    /**
     * Renders or reuses the drawing of a whole Gerber board, which the drawings
     * of its single files are measured by.
     * @param {object} documentModel Document model.
     * @param {'top' | 'bottom'} side Active board side.
     * @param {object | null} [interactionModel] Prepared interaction model.
     * @returns {PcbBaseDrawing}
     */
    static #resolveWholeGerberBoard(
        documentModel,
        side,
        interactionModel = null
    ) {
        return PcbViewRenderer.#resolveDrawing(
            documentModel,
            side,
            PcbViewGerberLayerSelection.wholeBoard(documentModel),
            interactionModel
        )
    }

    /**
     * Creates the state-independent PCB SVG for one document side.
     * @param {object} documentModel Document model.
     * @param {'top' | 'bottom'} side Active board side.
     * @param {import('./PcbViewGerberLayerSelection.mjs').PcbGerberDrawingSelection} gerberOptions Gerber render options.
     * @param {object | null} [interactionModel] Prepared interaction model.
     * @param {string[]} [hiddenLayerAliases] Renderer layer aliases excluded from viewport bounds.
     * @returns {string}
     */
    static #createBasePcbSvg(
        documentModel,
        side,
        gerberOptions,
        interactionModel = null,
        hiddenLayerAliases = []
    ) {
        const wholeBoard =
            gerberOptions.renderMode === 'separated'
                ? PcbViewRenderer.#resolveWholeGerberBoard(
                      documentModel,
                      side,
                      interactionModel
                  )
                : null
        const markup = EcadRendererService.renderPcb(documentModel, {
            side,
            renderMode: gerberOptions.renderMode,
            layerId: gerberOptions.layerId,
            layerIds: gerberOptions.layerIds,
            hiddenLayers: hiddenLayerAliases
        })
        const netMarkup = PcbViewRenderer.#tagNetElements(
            wholeBoard
                ? PcbGerberFileSection.widen(markup, wholeBoard.markup)
                : markup,
            documentModel
        )
        const components = EcadDocumentComponents.resolve(documentModel)
        const sideComponents = PcbViewRenderer.#resolveSideComponents(
            components,
            side
        )
        const componentMarkup = PcbViewRenderer.#tagComponentGroups(
            netMarkup,
            sideComponents
        )

        return SvgPanelChromeStripper.stripMetadataHeader(
            PcbComponentSideAttributeRenderer.render(
                componentMarkup,
                documentModel,
                components,
                interactionModel
            )
        )
    }

    /**
     * Returns true when a document can be used as a weak cache key.
     * @param {unknown} documentModel Document model candidate.
     * @returns {boolean}
     */
    static #canCacheDocument(documentModel) {
        return (
            documentModel !== null &&
            (typeof documentModel === 'object' ||
                typeof documentModel === 'function')
        )
    }

    /**
     * Resolves layer aliases and class selectors used by supported PCB SVGs.
     * @param {object} documentModel Document model.
     * @param {string[]} hiddenLayers Hidden layer keys.
     * @param {'top' | 'bottom'} side Active board side.
     * @returns {{ aliases: string[], drillCarrierAliases: string[], selectors: string[], viewportAliases: string[] }}
     */
    static #resolveLayerVisibilityTargets(documentModel, hiddenLayers, side) {
        if (!Array.isArray(hiddenLayers) || !hiddenLayers.length) {
            return {
                aliases: [],
                drillCarrierAliases: [],
                selectors: [],
                viewportAliases: []
            }
        }

        const aliases = PcbLayerVisibilityModel.resolveHiddenLayerAliases(
            documentModel,
            hiddenLayers
        )
        const hidden = new Set((hiddenLayers || []).map(String))
        const keepDrillHolesVisible = PcbViewRenderer.#hasVisibleCopperLayer(
            documentModel,
            hidden
        )
        const drillCarrierAliases = new Set()
        const viewportAliases = new Set()
        const selectors = []
        PcbLayerVisibilityModel.resolveLayers(documentModel).forEach(
            (layer, index) => {
                const key = PcbLayerVisibilityModel.resolveLayerKey(
                    layer,
                    index
                )
                if (
                    !PcbViewRenderer.#layerAliases(layer, key).some((alias) =>
                        hidden.has(alias)
                    )
                ) {
                    return
                }
                if (
                    keepDrillHolesVisible &&
                    PcbViewRenderer.#isDrillCarrierLayer(layer, key)
                ) {
                    PcbViewRenderer.#layerAliases(layer, key).forEach((alias) =>
                        drillCarrierAliases.add(alias)
                    )
                }
                if (
                    PcbLayerVisibilityModel.isMechanicalDrawingLayer(layer, key)
                ) {
                    PcbViewRenderer.#layerAliases(layer, key).forEach((alias) =>
                        viewportAliases.add(alias)
                    )
                }
                selectors.push(
                    ...PcbViewRenderer.#resolveRenderedLayerSelectors(
                        layer,
                        key,
                        side
                    )
                )
            }
        )

        return {
            aliases,
            drillCarrierAliases: [...drillCarrierAliases],
            selectors,
            viewportAliases: [...viewportAliases]
        }
    }

    /**
     * Creates SVG-local contrast overrides for isolated internal copper views.
     * @param {{ visibleCount: number, opacity: string, trackAlpha: string, fillAlpha: string } | null} emphasis Internal layer emphasis.
     * @returns {{ name: string, rules: string, attributes: { [name: string]: string } } | null}
     */
    static #internalLayerEmphasisStyle(emphasis) {
        if (!emphasis) return null

        return {
            name: 'pcb-internal-layer-emphasis-style',
            attributes: {
                'data-visible-internal-layers': String(emphasis.visibleCount)
            },
            rules:
                '.pcb-svg { --pcb-subsurface-track-color: rgba(112, 84, 62, ' +
                emphasis.trackAlpha +
                '); --pcb-subsurface-fill: rgba(114, 84, 62, ' +
                emphasis.fillAlpha +
                '); --pcb-subsurface-copper-fill: rgba(114, 84, 62, ' +
                emphasis.fillAlpha +
                '); }' +
                '.pcb-svg .pcb-copper--subsurface { opacity: ' +
                emphasis.opacity +
                '; }'
        }
    }

    /**
     * Resolves contrast settings for partially isolated internal copper views.
     * @param {object} documentModel Document model.
     * @param {string[]} hiddenLayers Hidden layer keys.
     * @param {'top' | 'bottom'} side Active board side.
     * @returns {{ visibleCount: number, opacity: string, trackAlpha: string, fillAlpha: string } | null}
     */
    static #resolveInternalLayerEmphasis(documentModel, hiddenLayers, side) {
        if (!Array.isArray(hiddenLayers) || !hiddenLayers.length) {
            return null
        }

        const hidden = new Set(hiddenLayers.map(String))
        const copperLayers = PcbLayerVisibilityModel.resolveLayers(
            documentModel
        )
            .map((layer, index) => ({
                layer,
                key: PcbLayerVisibilityModel.resolveLayerKey(layer, index)
            }))
            .filter(({ layer, key }) => {
                const text = PcbViewRenderer.#layerSearchText(layer, key)
                return (
                    PcbViewRenderer.#isCopperLayer(text) &&
                    !PcbViewRenderer.#isDrillCarrierLayer(layer, key)
                )
            })
        let hiddenCopperCount = 0
        let visibleInternalCount = 0
        let hasVisibleSurfaceCopper = false
        for (const { layer, key } of copperLayers) {
            const hiddenLayer = PcbViewRenderer.#layerAliases(layer, key).some(
                (alias) => hidden.has(alias)
            )
            if (hiddenLayer) {
                hiddenCopperCount += 1
                continue
            }
            const text = PcbViewRenderer.#layerSearchText(layer, key)
            if (PcbViewRenderer.#isSurfaceLayer(layer, text, side)) {
                hasVisibleSurfaceCopper = true
            } else {
                visibleInternalCount += 1
            }
        }
        if (
            !hiddenCopperCount ||
            hasVisibleSurfaceCopper ||
            !visibleInternalCount
        ) {
            return null
        }

        if (visibleInternalCount === 1) {
            return {
                visibleCount: 1,
                opacity: '0.95',
                trackAlpha: '0.78',
                fillAlpha: '0.16'
            }
        }

        return {
            visibleCount: visibleInternalCount,
            opacity: '0.72',
            trackAlpha: '0.48',
            fillAlpha: '0.1'
        }
    }

    /**
     * Resolves renderer class selectors for one layer.
     * @param {any} layer Layer metadata.
     * @param {string} layerKey Stable layer key.
     * @param {'top' | 'bottom'} side Active board side.
     * @returns {string[]}
     */
    static #resolveRenderedLayerSelectors(layer, layerKey, side) {
        const text = PcbViewRenderer.#layerSearchText(layer, layerKey)
        if (layer?.sourceFormat === 'gerber') {
            return [
                "[data-layer-id='" +
                    PcbViewRenderer.#escapeCssString(layer?.id || layerKey) +
                    "']"
            ]
        }

        if (!PcbViewRenderer.#isCopperLayer(text)) {
            return []
        }
        if (PcbViewRenderer.#isStackLayer(layer)) {
            return []
        }
        if (PcbViewRenderer.#isSurfaceLayer(layer, text, side)) {
            return ['.pcb-copper--surface']
        }
        return ['.pcb-copper--subsurface']
    }

    /**
     * Returns true when at least one visible layer is copper.
     * @param {object} documentModel Document model.
     * @param {Set<string>} hidden Hidden layer keys.
     * @returns {boolean}
     */
    static #hasVisibleCopperLayer(documentModel, hidden) {
        return PcbLayerVisibilityModel.resolveLayers(documentModel).some(
            (layer, index) => {
                const key = PcbLayerVisibilityModel.resolveLayerKey(
                    layer,
                    index
                )
                const text = PcbViewRenderer.#layerSearchText(layer, key)
                return (
                    !PcbViewRenderer.#layerAliases(layer, key).some((alias) =>
                        hidden.has(alias)
                    ) &&
                    PcbViewRenderer.#isCopperLayer(text) &&
                    !PcbViewRenderer.#isDrillCarrierLayer(layer, key)
                )
            }
        )
    }

    /**
     * Returns common layer aliases.
     * @param {any} layer Layer metadata.
     * @param {string} layerKey Stable layer key.
     * @returns {string[]}
     */
    static #layerAliases(layer, layerKey) {
        return [
            layerKey,
            layer?.name,
            layer?.layer,
            layer?.id,
            layer?.layerId,
            layer?.legacyLayerId,
            layer?.number
        ]
            .filter((value) => value !== undefined && value !== null)
            .map(String)
    }

    /**
     * Builds normalized text for layer classification.
     * @param {any} layer Layer metadata.
     * @param {string} layerKey Stable layer key.
     * @returns {string}
     */
    static #layerSearchText(layer, layerKey) {
        return PcbViewRenderer.#layerAliases(layer, layerKey)
            .concat([layer?.type, layer?.kind, layer?.side, layer?.role])
            .filter((value) => value !== undefined && value !== null)
            .join(' ')
            .toLowerCase()
    }

    /**
     * Returns true for layers that carry shared drill holes and copper rings.
     * @param {any} layer Layer metadata.
     * @param {string} layerKey Stable layer key.
     * @returns {boolean}
     */
    static #isDrillCarrierLayer(layer, layerKey) {
        const text = PcbViewRenderer.#layerSearchText(layer, layerKey)
        return (
            /\bmulti[-_\s]?layer\b|\bmultilayer\b|\ball[-_\s]?layers\b/.test(
                text
            ) || /\b(via|pad)\s+holes?\b/.test(text)
        )
    }

    /**
     * Returns true when a copper layer renders as the active surface group.
     * @param {any} layer Layer metadata.
     * @param {string} text Normalized layer text.
     * @param {'top' | 'bottom'} side Active board side.
     * @returns {boolean}
     */
    static #isSurfaceLayer(layer, text, side) {
        const layerId = Number(layer?.layerId ?? layer?.id ?? layer?.number)
        const isTop = layerId === 1 || /\b(front|top)\b|\bf[._-]/.test(text)
        const isBottom =
            layerId === 32 || /\b(back|bottom)\b|\bb[._-]/.test(text)
        return side === 'bottom' ? isBottom : isTop
    }

    /**
     * Returns true for explicit Altium layer-stack rows.
     * @param {any} layer Layer metadata.
     * @returns {boolean}
     */
    static #isStackLayer(layer) {
        const layerId = Number(layer?.layerId ?? layer?.id ?? layer?.number)
        return Number.isFinite(layerId) && layerId >= 0x01000000
    }

    /**
     * Returns true for copper/routing layers.
     * @param {string} text Normalized layer text.
     * @returns {boolean}
     */
    static #isCopperLayer(text) {
        return (
            /\b(cu|copper)\b/.test(text) ||
            /\b(top|bottom)\s+layer\b/.test(text) ||
            /\bmid[-\s]?layer\b/.test(text) ||
            /\binternal\s+plane\b/.test(text) ||
            /\binternal[-_\s]*\d+\b/.test(text) ||
            /\binternal[-_\s]+layer\b/.test(text) ||
            /\binner[-_\s]*\d+\b/.test(text)
        )
    }

    /**
     * Creates SVG-local CSS for the optional trace length overlay.
     * @param {PcbBaseDrawing} drawing Drawing of the board side.
     * @param {boolean} visible Whether trace length labels should be visible.
     * @returns {{ name: string, rules: string } | null}
     */
    static #traceLengthVisibilityStyle(drawing, visible) {
        if (visible || !drawing.includes('pcb-trace-lengths')) return null

        return {
            name: 'pcb-trace-length-visibility-style',
            rules: '.pcb-svg .pcb-trace-lengths { display: none; }'
        }
    }

    /**
     * Adds stable component keys to grouped PCB component markup.
     * @param {string} markup Renderer-owned SVG markup.
     * @param {object[]} components Components rendered on the active side.
     * @returns {string}
     */
    static #tagComponentGroups(markup, components) {
        if (!components.length) return String(markup)

        let componentIndex = 0
        return String(markup).replace(
            /<g class="[^"]*\bpcb-component\b[^"]*"[^>]*>/g,
            (match) => {
                if (match.includes('data-component-key=')) return match
                const key = PcbComponentSelectionModel.resolveComponentKey(
                    components[componentIndex],
                    componentIndex
                )
                componentIndex += 1
                if (!key) return match
                return match.replace(
                    '<g ',
                    '<g data-component-key="' +
                        PcbViewRenderer.#escapeHtml(key) +
                        '" '
                )
            }
        )
    }

    /**
     * Adds the keys of the nets, as list and selection use them, to rendered
     * PCB primitives.
     * @param {string} markup Renderer-owned SVG markup.
     * @param {object} documentModel Document model.
     * @returns {string}
     */
    static #tagNetElements(markup, documentModel) {
        const keyOf = EcadPcbNetIdentity.keysOfDrawing(documentModel)
        const keys = new Map()
        return SvgElementEditor.addAttribute(
            markup,
            'data-net',
            'data-pcb-net-name',
            (netName) => {
                let key = keys.get(netName)
                if (key === undefined) {
                    key = PcbViewRenderer.#escapeHtml(
                        keyOf(SvgElementEditor.unescape(netName))
                    )
                    keys.set(netName, key)
                }
                return key
            }
        )
    }

    /**
     * Creates SVG-local CSS rules for selected component highlighting.
     * @param {object} documentModel Document model.
     * @param {string} selectedComponentKey Selected component key.
     * @returns {{ name: string, rules: string } | null}
     */
    static #componentHighlightStyle(documentModel, selectedComponentKey) {
        const key = String(selectedComponentKey || '').trim()
        if (!key) return null

        const componentKey = PcbViewRenderer.#escapeCssString(key)
        const footprint = PcbViewRenderer.#footprintIdCondition(
            EcadPcbPartIdentity.renderedPart(documentModel, key)
        )
        const rules =
            SvgFadeCss.render(
                [
                    '.pcb-svg [data-footprint-id]:not(' + footprint + ')',
                    ".pcb-svg [data-component-key]:not([data-component-key='" +
                        componentKey +
                        "'])"
                ],
                0.28
            ) +
            '.pcb-svg ' +
            footprint +
            ", .pcb-svg [data-component-key='" +
            componentKey +
            "'] { " +
            SvgFadeCss.OPAQUE +
            ' filter: drop-shadow(0 0 1.4px rgba(27, 191, 227, 0.68)) drop-shadow(0 0 3px rgba(27, 191, 227, 0.32)); }' +
            '.pcb-svg .pcb-component-selection-marker { pointer-events: none; }' +
            '.pcb-svg .pcb-component-selection-marker__outline { fill: none; stroke: transparent; stroke-width: 0; }' +
            '.pcb-svg .pcb-component-selection-marker__fill { fill: rgba(27, 191, 227, 0.52); stroke: transparent; stroke-width: 0; vector-effect: non-scaling-stroke; filter: drop-shadow(0 0 1.4px rgba(27, 191, 227, 0.62)); }'

        return { name: 'pcb-component-highlight-style', rules }
    }

    /**
     * Builds the CSS condition for the footprint of a part. Its id starts with
     * the key, except for native parts that share their reference.
     * @param {{ key: string, isShared: boolean, footprintId: string }} part Rendered part.
     * @returns {string}
     */
    static #footprintIdCondition(part) {
        const isExact = part.isShared && Boolean(part.footprintId)
        return (
            '[data-footprint-id' +
            (isExact ? '' : '^') +
            "='" +
            PcbViewRenderer.#escapeCssString(
                isExact ? part.footprintId : 'footprint:' + part.key + ':'
            ) +
            "']"
        )
    }

    /**
     * Returns the component subset rendered for the active board side.
     * @param {object[]} components All document component rows.
     * @param {'top' | 'bottom'} side Active board side.
     * @returns {object[]}
     */
    static #resolveSideComponents(components, side) {
        const classified = components.map((component) => ({
            component,
            side: PcbComponentSelectionModel.resolveComponentSide(component)
        }))
        const hasClassifiedSide = classified.some((entry) => entry.side)
        const filtered = classified
            .filter((entry) => {
                return entry.side ? entry.side === side : side === 'top'
            })
            .map((entry) => entry.component)

        return filtered.length || hasClassifiedSide ? filtered : components
    }

    /**
     * Renders one side selector button.
     * @param {'top' | 'bottom'} side Button side.
     * @param {'top' | 'bottom'} activeSide Active side.
     * @param {(key: string) => string} translate Translation lookup.
     * @returns {string}
     */
    static #renderSideButton(side, activeSide, translate) {
        const isActive = side === activeSide
        const label =
            side === 'bottom'
                ? translate('scene3d.bottom')
                : translate('scene3d.top')

        return (
            '<button class="scene-3d__preset pcb-view__side' +
            (isActive ? ' is-active' : '') +
            '" type="button" data-pcb-view-side="' +
            side +
            '" aria-pressed="' +
            (isActive ? 'true' : 'false') +
            '">' +
            PcbViewRenderer.#escapeHtml(label) +
            '</button>'
        )
    }

    /** @returns {'top' | 'bottom'} Normalized supported board-side name. */
    static #normalizeSide(side) {
        return side === 'bottom' ? 'bottom' : 'top'
    }

    /** @returns {string} Escaped CSS single-quoted string value. */
    static #escapeCssString(value) {
        return String(value).replaceAll('\\', '\\\\').replaceAll("'", "\\'")
    }

    /** @returns {string} Escaped markup text. */
    static #escapeHtml(value) {
        return String(value)
            .replaceAll('&', '&amp;')
            .replaceAll('<', '&lt;')
            .replaceAll('>', '&gt;')
            .replaceAll('"', '&quot;')
    }
}
