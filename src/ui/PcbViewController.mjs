import { EcadRendererService } from '../core/ecad/EcadRendererService.mjs'
import { EcadFormatRegistry } from '../core/ecad/EcadFormatRegistry.mjs'
import {
    PcbCandidateSelectionModel,
    PcbDiagnosticFocusModel
} from 'circuitjson-toolkit/extensions'
import { PcbBoardClickGuard } from './PcbBoardClickGuard.mjs'
import { PcbDiagnosticNavigationController } from './PcbDiagnosticNavigationController.mjs'
import { PcbEmbeddedFonts } from './PcbEmbeddedFonts.mjs'
import { PcbGerberRenderSelectionModel } from './PcbGerberRenderSelectionModel.mjs'
import { PcbBoardFrame } from '../core/PcbBoardFrame.mjs'
import { PcbDrawingFrame } from '../core/PcbDrawingFrame.mjs'
import { PcbHoveredNetHighlighter } from './PcbHoveredNetHighlighter.mjs'
import { PcbInteractionCandidatePolicy } from './PcbInteractionCandidatePolicy.mjs'
import { PcbMeasurementActionHandler } from './PcbMeasurementActionHandler.mjs'
import { PcbMeasurementInteractionController } from './PcbMeasurementInteractionController.mjs'
import { PcbMeasurementLayout } from './PcbMeasurementLayout.mjs'
import { PcbSelectionMarkerBoundsResolver } from './PcbSelectionMarkerBoundsResolver.mjs'
import { PcbTraceLengthToggleController } from './PcbTraceLengthToggleController.mjs'
import { PcbViewMount } from './PcbViewMount.mjs'
import { PcbViewRenderer } from './PcbViewRenderer.mjs'
import { PcbViewSideModel } from './PcbViewSideModel.mjs'
import { PcbViewportToolbarController } from './PcbViewportToolbarController.mjs'
import { PcbViewportPreservation } from './PcbViewportPreservation.mjs'
import { PcbLayerShortcutController } from './PcbLayerShortcutController.mjs'
import { SchematicViewportController } from './SchematicViewportController.mjs'
import { SvgClientBoundsGuard } from './SvgClientBoundsGuard.mjs'
import { SvgElementCursor } from './SvgElementCursor.mjs'
import { PcbSvgPointResolver } from './PcbSvgPointResolver.mjs'
import { TouchTapSelectionGuard } from './TouchTapSelectionGuard.mjs'
import { ViewportInteractionGateController } from './ViewportInteractionGateController.mjs'
/**
 * Handles board-side selection and pan/zoom wiring for the 2D PCB view.
 */
export class PcbViewController {
    #contentNode
    #mount
    #elementCursor = new SvgElementCursor()
    #documentModel
    #documentId
    #side
    #translate
    #hiddenLayers
    #viewportBoundsKey
    #hiddenObjects
    #objectOpacities
    #selectedComponentKey
    #selectedNetName
    #hoveredNetName
    #focusedDiagnosticId
    #traceLengthToggle
    #viewportToolbar
    #gerberRenderMode
    #gerberLayerId
    #gerberLayerIds
    #measurement
    #measurementLayout
    #diagnosticNavigation
    #layerShortcuts
    #interactionGate
    #onComponentSelectionChange
    #onNetSelectionChange
    #onInteractionCandidatesChange
    #downloadBytes
    #showStatus
    #svgViewportController
    #boardClickGuard
    #touchTapGuard
    #renderGeneration
    #fontRefreshCompleted
    #handleClick
    #handleChange
    #handlePointerMove
    #handlePointerLeave
    #handleTouchStart
    #handleTouchMove
    #handleTouchEnd
    /**
     * @param {HTMLElement} contentNode PCB panel mount node.
     * @param {object} documentModel Document model.
     * @param {{ documentId?: string, side?: 'top' | 'bottom', hiddenLayers?: string[], hiddenObjects?: string[], objectOpacities?: { [objectKey: string]: number }, selectedComponentKey?: string, selectedNetName?: string, showTraceLengths?: boolean, gerberRenderMode?: string, gerberLayerId?: string, gerberLayerIds?: string[], onComponentSelectionChange?: ((change: { documentId: string, componentKey: string, source?: string }) => void) | null, onNetSelectionChange?: ((change: { documentId: string, netName: string, source?: string }) => void) | null, onInteractionCandidatesChange?: ((change: { documentId: string, point: { x: number, y: number }, candidates: object[], selectedCandidate: object | null, source?: string }) => void) | null, downloadBytes?: ((fileName: string, bytes: Uint8Array, contentType: string) => void) | null, showStatus?: ((message: string, status?: string) => void) | null, translate?: ((key: string) => string) | null }} [options] Initial options.
     */
    constructor(contentNode, documentModel, options = {}) {
        this.#contentNode = contentNode
        this.#mount = new PcbViewMount(contentNode)
        this.#documentModel = documentModel
        this.#documentId = String(options.documentId || '')
        this.#hoveredNetName = ''
        this.#focusedDiagnosticId = ''
        this.#traceLengthToggle = new PcbTraceLengthToggleController({
            visible: options.showTraceLengths,
            render: () =>
                this.#renderSide(this.#side, {
                    refreshFonts: false,
                    preserveViewport: true
                })
        })
        this.#viewportToolbar = new PcbViewportToolbarController({
            contentNode: this.#contentNode,
            documentId: this.#documentId,
            resetView: () => this.#svgViewportController?.resetViewBox?.(),
            render: () =>
                this.#renderSide(this.#side, {
                    refreshFonts: false,
                    preserveViewport: true
                })
        })
        this.#applyState(options)
        this.#side = PcbViewSideModel.initialSide(
            documentModel,
            options.side,
            this.#selectedComponentKey
        )
        this.#onComponentSelectionChange =
            typeof options.onComponentSelectionChange === 'function'
                ? options.onComponentSelectionChange
                : null
        this.#onNetSelectionChange =
            typeof options.onNetSelectionChange === 'function'
                ? options.onNetSelectionChange
                : null
        this.#onInteractionCandidatesChange =
            typeof options.onInteractionCandidatesChange === 'function'
                ? options.onInteractionCandidatesChange
                : null
        this.#downloadBytes =
            typeof options.downloadBytes === 'function'
                ? options.downloadBytes
                : null
        this.#showStatus = options.showStatus || null
        this.#translate = options.translate || null
        this.#svgViewportController = null
        this.#boardClickGuard = new PcbBoardClickGuard((target) =>
            this.#resolvePcbSvgNode(target)
        )
        this.#touchTapGuard = new TouchTapSelectionGuard({
            readState: () => PcbViewportPreservation.read(this.#contentNode)
        })
        this.#measurementLayout = new PcbMeasurementLayout(this.#contentNode)
        this.#measurement = new PcbMeasurementInteractionController({
            documentModel: this.#documentModel,
            render: () =>
                this.#renderSide(this.#side, { preserveViewport: true }),
            resolvePcbSvgNode: (target) => this.#resolvePcbSvgNode(target),
            resolveSvgPoint: (svgNode, event) =>
                this.#resolveSvgPoint(svgNode, event),
            onAction: (change) => this.#handleMeasurementAction(change)
        })
        this.#diagnosticNavigation = new PcbDiagnosticNavigationController(
            this.#contentNode,
            {
                onFocus: (diagnosticId) => this.#focusDiagnostic(diagnosticId)
            }
        )
        this.#layerShortcuts = new PcbLayerShortcutController(
            this.#contentNode,
            {
                documentId: this.#documentId,
                documentModel: this.#documentModel,
                hiddenLayers: this.#hiddenLayers
            }
        )
        this.#interactionGate = new ViewportInteractionGateController(
            this.#contentNode
        )
        this.#renderGeneration = 0
        this.#fontRefreshCompleted = false
        this.#handleClick = (event) => this.#handleClickEvent(event)
        this.#handleChange = (event) => this.#handleChangeEvent(event)
        this.#handlePointerMove = (event) => this.#handlePointerMoveEvent(event)
        this.#handlePointerLeave = () => this.#handlePointerLeaveEvent()
        this.#handleTouchStart = (event) => this.#handleTouchStartEvent(event)
        this.#handleTouchMove = (event) => this.#touchTapGuard.move(event)
        this.#handleTouchEnd = (event) => this.#handleTouchEndEvent(event)
        this.#contentNode.addEventListener('click', this.#handleClick)
        this.#contentNode.addEventListener('change', this.#handleChange)
        this.#contentNode.addEventListener(
            'mousedown',
            this.#boardClickGuard.handleMouseDown
        )
        this.#contentNode.addEventListener('mousemove', this.#handlePointerMove)
        this.#contentNode.addEventListener(
            'mouseleave',
            this.#handlePointerLeave
        )
        this.#contentNode.addEventListener('touchstart', this.#handleTouchStart)
        this.#contentNode.addEventListener('touchmove', this.#handleTouchMove)
        this.#contentNode.addEventListener('touchend', this.#handleTouchEnd)
        this.#contentNode.addEventListener('touchcancel', this.#handleTouchEnd)
        this.#renderSide(this.#side)
    }
    /**
     * Returns the currently rendered PCB side.
     * @returns {'top' | 'bottom'}
     */
    get side() {
        return this.#side
    }
    /**
     * Shows another state of the same document. The drawing stays in the page
     * as long as only its styles and marks differ.
     * @param {{ hiddenLayers?: string[], hiddenObjects?: string[], objectOpacities?: { [objectKey: string]: number }, selectedComponentKey?: string, selectedNetName?: string, gerberRenderMode?: string, gerberLayerId?: string, gerberLayerIds?: string[] }} state View state.
     * @returns {void}
     */
    update(state) {
        const previousComponentKey = this.#selectedComponentKey
        const previousBoundsKey = this.#viewportBoundsKey
        this.#applyState(state)
        this.#layerShortcuts.hiddenLayers = this.#hiddenLayers
        const side = PcbViewSideModel.initialSide(
            this.#documentModel,
            this.#side,
            this.#selectedComponentKey
        )
        const keepsViewport =
            side === this.#side && this.#viewportBoundsKey === previousBoundsKey
        this.#renderSide(side, {
            preserveViewport: keepsViewport,
            centeredComponentKey: keepsViewport ? previousComponentKey : ''
        })
    }
    /**
     * Takes over the state that the view shows.
     * @param {{ hiddenLayers?: string[], hiddenObjects?: string[], objectOpacities?: { [objectKey: string]: number }, selectedComponentKey?: string, selectedNetName?: string, gerberRenderMode?: string, gerberLayerId?: string, gerberLayerIds?: string[] }} state View state.
     * @returns {void}
     */
    #applyState(state) {
        this.#selectedComponentKey = String(state.selectedComponentKey || '')
        this.#selectedNetName = String(state.selectedNetName || '')
        this.#gerberLayerIds = PcbGerberRenderSelectionModel.resolveLayerIds(
            this.#documentModel,
            state.gerberLayerIds,
            state.gerberLayerId
        )
        this.#gerberLayerId = this.#gerberLayerIds[0] || ''
        this.#gerberRenderMode =
            PcbGerberRenderSelectionModel.resolveRenderMode(
                state.gerberRenderMode,
                this.#gerberLayerIds
            )
        this.#hiddenLayers = Array.isArray(state.hiddenLayers)
            ? state.hiddenLayers.map(String)
            : []
        this.#viewportBoundsKey = PcbViewportPreservation.boundsKey(
            this.#documentModel,
            this.#hiddenLayers
        )
        this.#hiddenObjects = Array.isArray(state.hiddenObjects)
            ? state.hiddenObjects.map(String)
            : []
        this.#objectOpacities =
            state.objectOpacities &&
            typeof state.objectOpacities === 'object' &&
            !Array.isArray(state.objectOpacities)
                ? { ...state.objectOpacities }
                : {}
    }
    /**
     * Applies Gerber stack/file selection from external viewer chrome.
     * @param {{ renderMode?: string, layerId?: string, layerIds?: string[] }} selection Selection details.
     * @returns {void}
     */
    setGerberRenderSelection(selection = {}) {
        if (
            !PcbGerberRenderSelectionModel.isGerberDocument(this.#documentModel)
        ) {
            return
        }
        const requestedLayerIds =
            selection.layerIds === undefined && selection.layerId === undefined
                ? this.#gerberLayerIds
                : selection.layerIds
        const nextLayerIds = PcbGerberRenderSelectionModel.resolveLayerIds(
            this.#documentModel,
            requestedLayerIds,
            selection.layerId
        )
        const nextLayerId = nextLayerIds[0] || ''
        const nextRenderMode = PcbGerberRenderSelectionModel.resolveRenderMode(
            selection.renderMode,
            nextLayerIds
        )
        if (
            nextRenderMode === this.#gerberRenderMode &&
            PcbGerberRenderSelectionModel.sameStringList(
                nextLayerIds,
                this.#gerberLayerIds
            )
        ) {
            return
        }
        this.#gerberLayerId = nextLayerId
        this.#gerberLayerIds = nextLayerIds
        this.#gerberRenderMode = nextRenderMode
        this.#renderSide(this.#side, { preserveViewport: true })
    }
    /**
     * Disposes current event and SVG viewport bindings.
     * @returns {void}
     */
    dispose() {
        this.#disposeSvgViewportController()
        PcbViewportPreservation.capture(this.#contentNode, {
            documentModel: this.#documentModel,
            side: this.#side,
            selectedComponentKey: this.#selectedComponentKey,
            boundsKey: this.#viewportBoundsKey
        })
        this.#contentNode.removeEventListener('click', this.#handleClick)
        this.#contentNode.removeEventListener('change', this.#handleChange)
        this.#contentNode.removeEventListener(
            'mousedown',
            this.#boardClickGuard.handleMouseDown
        )
        this.#contentNode.removeEventListener(
            'mousemove',
            this.#handlePointerMove
        )
        this.#contentNode.removeEventListener(
            'mouseleave',
            this.#handlePointerLeave
        )
        this.#contentNode.removeEventListener(
            'touchstart',
            this.#handleTouchStart
        )
        this.#contentNode.removeEventListener(
            'touchmove',
            this.#handleTouchMove
        )
        this.#contentNode.removeEventListener('touchend', this.#handleTouchEnd)
        this.#contentNode.removeEventListener(
            'touchcancel',
            this.#handleTouchEnd
        )
        this.#clearCursor()
        this.#boardClickGuard.reset()
        this.#touchTapGuard.reset()
        this.#diagnosticNavigation.dispose()
        this.#layerShortcuts.dispose()
        this.#interactionGate.dispose()
        this.#renderGeneration += 1
    }
    /**
     * Handles PCB panel clicks.
     * @param {Event} event Click event.
     * @returns {void}
     */
    #handleClickEvent(event) {
        if (this.#handleSideSelection(event)) {
            return
        }
        if (this.#handleGerberCompositeSelection(event)) {
            return
        }
        if (this.#traceLengthToggle.handleClick(event)) {
            return
        }
        if (this.#viewportToolbar.handleClick(event)) return
        if (this.#measurement.handleAction(event)) {
            return
        }
        if (this.#measurement.handleCopy(event)) {
            return
        }
        if (this.#measurement.handleToolSelection(event)) {
            return
        }
        this.#handleBoardClick(event)
    }
    /**
     * Handles PCB panel change events.
     * @param {Event} event Change event.
     * @returns {void}
     */
    #handleChangeEvent(event) {
        this.#handleGerberLayerSelection(event)
    }
    /**
     * Handles Top/Bottom toolbar clicks.
     * @param {Event} event Click event.
     * @returns {boolean}
     */
    #handleSideSelection(event) {
        const target = event.target
        const button =
            target &&
            typeof target === 'object' &&
            typeof target.closest === 'function'
                ? target.closest('[data-pcb-view-side]')
                : null
        if (!button || typeof button.getAttribute !== 'function') {
            return false
        }

        event.preventDefault?.()
        const nextSide = PcbViewSideModel.normalize(
            button.getAttribute('data-pcb-view-side')
        )
        if (nextSide === this.#side) {
            return true
        }

        this.#renderSide(nextSide)
        return true
    }
    /**
     * Handles Gerber composite toggle clicks.
     * @param {Event} event Click event.
     * @returns {boolean}
     */
    #handleGerberCompositeSelection(event) {
        const target = event.target
        const button =
            target &&
            typeof target === 'object' &&
            typeof target.closest === 'function'
                ? target.closest('[data-pcb-view-gerber-composite]')
                : null

        if (!button || typeof button.getAttribute !== 'function') {
            return false
        }

        event.preventDefault?.()
        this.setGerberRenderSelection({
            renderMode:
                this.#gerberRenderMode === 'separated'
                    ? 'composite'
                    : 'separated'
        })
        return true
    }
    /**
     * Handles Gerber source-layer select changes.
     * @param {Event} event Change event.
     * @returns {boolean}
     */
    #handleGerberLayerSelection(event) {
        const target = event.target
        const select =
            target &&
            typeof target === 'object' &&
            typeof target.closest === 'function'
                ? target.closest('[data-pcb-view-gerber-layer-select]')
                : null

        if (!select || typeof select.value !== 'string') {
            return false
        }

        event.preventDefault?.()
        this.setGerberRenderSelection({
            renderMode: 'separated',
            layerId: select.value
        })
        return true
    }
    /**
     * Handles clicks inside the active PCB SVG.
     * @param {Event} event Click event.
     * @returns {void}
     */
    #handleBoardClick(event) {
        if (this.#boardClickGuard.shouldSuppressClick(event)) {
            return
        }

        if (this.#measurement.handleBoardClick(event)) {
            return
        }

        this.#selectBoardHit(event)
    }
    /**
     * Handles a completed bounds measurement workflow action.
     * @param {{ action?: string, bounds?: object }} change Action change.
     * @returns {void}
     */
    #handleMeasurementAction(change) {
        const mount = this.#mount
        PcbMeasurementActionHandler.handle(change, {
            documentModel: this.#documentModel,
            // Only files need it, and it takes long for large drawings.
            get markup() {
                return mount.svgMarkup
            },
            documentRef: this.#contentNode.ownerDocument || null,
            drawing: this.#contentNode.querySelector?.('.pcb-svg') || null,
            side: this.#side,
            hiddenLayers: this.#hiddenLayers,
            hiddenObjects: this.#hiddenObjects,
            downloadBytes: this.#downloadBytes,
            showStatus: this.#showStatus,
            translate: this.#translate,
            focusBounds: (bounds, options) =>
                this.#svgViewportController?.focusBounds(bounds, options),
            emitCandidates: (point, candidates, selectedCandidate, source) =>
                this.#emitInteractionCandidates(
                    point,
                    candidates,
                    selectedCandidate,
                    source
                ),
            emitComponent: (candidate) =>
                this.#emitComponentSelection(candidate),
            emitNet: (candidate) => this.#emitNetSelection(candidate)
        })
    }
    /**
     * Starts tracking a possible mobile board tap.
     * @param {Event} event Touch event.
     * @returns {void}
     */
    #handleTouchStartEvent(event) {
        if (!this.#resolvePcbSvgNode(event.target)) {
            this.#touchTapGuard.reset()
            return
        }

        this.#touchTapGuard.start(event)
    }
    /**
     * Selects board content from a completed stationary mobile tap.
     * @param {Event} event Touch event.
     * @returns {void}
     */
    #handleTouchEndEvent(event) {
        if (event.type === 'touchcancel') {
            this.#touchTapGuard.reset()
            return
        }

        const tap = this.#touchTapGuard.end(event)
        if (!tap) {
            return
        }

        if (this.#measurement.handleBoardClick(tap)) {
            return
        }

        this.#selectBoardHit(tap)
    }
    /**
     * Selects the highest-priority PCB hit candidate for one event point.
     * @param {Event | { target?: unknown, clientX?: number, clientY?: number }} event Selection event.
     * @returns {void}
     */
    #selectBoardHit(event) {
        const hit = this.#resolveBoardHit(event)
        if (!hit) {
            if (SvgClientBoundsGuard.isInteractiveSvg(event.target)) {
                this.#emitComponentSelection(null, true)
                this.#emitNetSelection(null)
            }
            return
        }

        const componentCandidate =
            PcbCandidateSelectionModel.componentCandidate(hit.candidates)
        const netCandidate = PcbCandidateSelectionModel.netCandidate(
            hit.candidates
        )
        const selectedCandidate = PcbCandidateSelectionModel.selectedCandidate(
            hit.candidates
        )
        this.#emitInteractionCandidates(
            hit.point,
            hit.candidates,
            selectedCandidate,
            'click'
        )
        this.#emitComponentSelection(componentCandidate, true)
        this.#emitNetSelection(componentCandidate ? null : netCandidate)
    }
    /**
     * Handles pointer movement over the PCB view.
     * @param {Event} event Pointer event.
     * @returns {void}
     */
    #handlePointerMoveEvent(event) {
        if (Number(event?.buttons || 0) !== 0) return
        if (this.#svgViewportController?.isMoving) return
        if (this.#measurement.isActive()) {
            this.#setHoveredNetName('')
            this.#setCursor('crosshair', event.target)
            return
        }
        const svgNode = this.#resolvePcbSvgNode(event.target)
        if (SvgClientBoundsGuard.isOutside(svgNode, event)) {
            this.#clearCursor()
            this.#setHoveredNetName('')
            this.#emitInteractionCandidates({ x: 0, y: 0 }, [], null, 'hover')
            return
        }
        const hit = this.#resolveBoardHit(event)
        const componentCandidate = hit
            ? PcbCandidateSelectionModel.componentCandidate(hit.candidates)
            : null
        const netCandidate = hit
            ? PcbCandidateSelectionModel.netCandidate(hit.candidates)
            : null
        const clickable = Boolean(componentCandidate || netCandidate)

        if (EcadFormatRegistry.isCircuitJsonDocument(this.#documentModel)) {
            this.#setHoveredNetName(
                PcbCandidateSelectionModel.netName(netCandidate)
            )
        }
        if (hit) {
            const selectedCandidate =
                PcbCandidateSelectionModel.selectedCandidate(hit.candidates)
            this.#emitInteractionCandidates(
                hit.point,
                hit.candidates,
                selectedCandidate,
                'hover'
            )
            this.#viewportToolbar.focusHoverCandidate(
                {
                    focusBounds: (bounds, options) =>
                        this.#focusBoardBounds(bounds, options)
                },
                selectedCandidate
            )
        }
        this.#setCursor(clickable ? 'pointer' : '', event.target)
    }
    /** Handles pointer exit from the PCB view. @returns {void} */
    #handlePointerLeaveEvent() {
        this.#clearCursor()
        this.#setHoveredNetName('')
        this.#emitInteractionCandidates({ x: 0, y: 0 }, [], null, 'hover')
    }
    /**
     * Resolves one board-space hit test from a pointer event.
     * @param {Event} event Pointer event.
     * @returns {{ svgNode: SVGSVGElement | HTMLElement, point: { x: number, y: number }, candidates: object[] } | null}
     */
    #resolveBoardHit(event) {
        const svgNode = this.#resolvePcbSvgNode(event.target)
        if (!svgNode) return null

        const point = this.#resolveSvgPoint(svgNode, event)
        if (!point) return null
        const hitPoint = PcbBoardFrame.resolve(
            svgNode,
            this.#documentModel
        ).toBoardUnits(point)
        const candidates = PcbInteractionCandidatePolicy.filter(
            EcadRendererService.hitTestPcb(this.#documentModel, hitPoint, {
                side: this.#side,
                hiddenLayers: this.#hiddenLayers,
                hiddenObjects: this.#hiddenObjects,
                renderMode: this.#gerberRenderMode,
                layerId: this.#gerberLayerId,
                layerIds: this.#gerberLayerIds
            })
        )
        return {
            svgNode,
            point: hitPoint,
            candidates
        }
    }
    /**
     * Sets the look of the pointer over the active PCB SVG.
     * @param {string} cursor CSS cursor, or an empty text for the usual one.
     * @param {unknown} target Element below the pointer.
     * @returns {void}
     */
    #setCursor(cursor, target) {
        const svgNode = this.#contentNode.querySelector('.pcb-svg')
        if (!svgNode?.style) {
            return
        }

        if (svgNode.style.cursor !== cursor) svgNode.style.cursor = cursor
        this.#elementCursor.show(target, cursor)
    }
    /**
     * Gives the active PCB SVG its usual cursor back.
     * @returns {void}
     */
    #clearCursor() {
        this.#setCursor('', null)
    }
    /**
     * Stores the hovered net name and re-renders the view when it changes.
     * @param {string} netName Hovered net name.
     * @returns {void}
     */
    #setHoveredNetName(netName) {
        const nextNetName = String(netName || '').trim()
        if (nextNetName === this.#hoveredNetName) return

        this.#hoveredNetName = nextNetName
        if (
            PcbHoveredNetHighlighter.update(
                this.#contentNode,
                this.#selectedNetName,
                this.#hoveredNetName
            )
        ) {
            return
        }
        this.#renderSide(this.#side, {
            refreshFonts: false,
            preserveViewport: true
        })
    }
    /**
     * Emits overlap candidate data when a listener is configured.
     * @param {{ x: number, y: number }} point Board-space point.
     * @param {object[]} candidates Hit-test candidates.
     * @param {object | null} selectedCandidate Highest-priority candidate.
     * @param {string} [source] Candidate source.
     * @returns {void}
     */
    #emitInteractionCandidates(
        point,
        candidates,
        selectedCandidate,
        source = ''
    ) {
        if (!this.#onInteractionCandidatesChange) {
            return
        }

        this.#onInteractionCandidatesChange({
            documentId: this.#documentId,
            point,
            candidates,
            selectedCandidate,
            source
        })
    }
    /**
     * Emits component selection or an empty key when no component is available.
     * @param {object | null} selectedCandidate Component-backed candidate.
     * @param {boolean} [isFollowed] Whether the net selection of the same click follows at once.
     * @returns {void}
     */
    #emitComponentSelection(selectedCandidate, isFollowed = false) {
        const componentKey = String(
            selectedCandidate?.componentKey || ''
        ).trim()
        this.#selectedComponentKey = componentKey
        this.#onComponentSelectionChange?.(
            {
                documentId: this.#documentId,
                componentKey,
                source: 'pcb-board'
            },
            { isFollowed }
        )
    }
    /**
     * Emits net selection or an empty name when no net is available.
     * @param {object | null} selectedCandidate Net-backed candidate.
     * @returns {void}
     */
    #emitNetSelection(selectedCandidate) {
        const netName = PcbCandidateSelectionModel.netName(selectedCandidate)
        this.#onNetSelectionChange?.({
            documentId: this.#documentId,
            netName,
            source: 'pcb-board'
        })
    }
    /**
     * Resolves the SVG node associated with a click target.
     * @param {unknown} target Event target.
     * @returns {SVGSVGElement | HTMLElement | null}
     */
    #resolvePcbSvgNode(target) {
        const svgNode = this.#contentNode.querySelector('.pcb-svg')
        if (!SvgClientBoundsGuard.isInteractiveSvg(svgNode)) {
            return null
        }

        if (target === svgNode) {
            return svgNode
        }

        if (
            target &&
            typeof target === 'object' &&
            typeof target.closest === 'function' &&
            target.closest('svg.pcb-svg') === svgNode
        ) {
            return svgNode
        }

        if (
            target &&
            typeof target === 'object' &&
            target.ownerSVGElement === svgNode
        ) {
            return svgNode
        }

        return null
    }
    /**
     * Resolves a click event into SVG viewBox coordinates.
     * @param {SVGSVGElement | HTMLElement} svgNode SVG node.
     * @param {Event} event Click event.
     * @returns {{ x: number, y: number } | null}
     */
    #resolveSvgPoint(svgNode, event) {
        return PcbSvgPointResolver.resolve(svgNode, event)
    }
    /**
     * Shows the selected board side in the current state.
     * @param {'top' | 'bottom'} side Requested side.
     * @param {{ refreshFonts?: boolean, preserveViewport?: boolean, centeredComponentKey?: string }} [options] Render options.
     * @returns {void}
     */
    #renderSide(side, options = {}) {
        this.#side = PcbViewSideModel.normalize(side)
        const centeredComponentKey =
            options.centeredComponentKey ??
            (options.preserveViewport ? this.#selectedComponentKey : '')
        const view = PcbViewRenderer.prepare(
            this.#documentModel,
            this.#side,
            this.#translate,
            this.#hiddenLayers,
            this.#hiddenObjects,
            this.#selectedComponentKey,
            this.#objectOpacities,
            this.#selectedNetName,
            {
                documentId: this.#documentId,
                gerberRenderMode: this.#gerberRenderMode,
                gerberLayerId: this.#gerberLayerId,
                gerberLayerIds: this.#gerberLayerIds,
                measurement: this.#measurement.snapshot(),
                hoveredNetName: this.#hoveredNetName,
                showTraceLengths: this.#traceLengthToggle.visible,
                hoverFocusEnabled: this.#viewportToolbar.hoverFocusEnabled,
                focusedDiagnosticId: this.#focusedDiagnosticId
            }
        )
        if (options.preserveViewport && this.#mount.update(view)) {
            PcbHoveredNetHighlighter.update(
                this.#contentNode,
                this.#selectedNetName,
                this.#hoveredNetName
            )
            this.#measurementLayout.update()
            this.#centerSelectedComponent(view.marks, centeredComponentKey)
            return
        }

        this.#disposeSvgViewportController()
        const preservedViewBox = options.preserveViewport
            ? PcbViewportPreservation.read(this.#contentNode)
            : ''
        const generation = this.#renderGeneration + 1
        this.#renderGeneration = generation
        this.#mount.replace(view)
        PcbHoveredNetHighlighter.update(
            this.#contentNode,
            this.#selectedNetName,
            this.#hoveredNetName
        )
        const renderedDefaultViewBox = PcbViewportPreservation.read(
            this.#contentNode
        )
        const restoredViewport = PcbViewportPreservation.restore(
            this.#contentNode,
            {
                documentModel: this.#documentModel,
                side: this.#side,
                boundsKey: this.#viewportBoundsKey
            }
        )
        if (!restoredViewport.restored) {
            PcbViewportPreservation.apply(this.#contentNode, preservedViewBox)
        }
        this.#attachSvgViewportController(renderedDefaultViewBox)
        this.#interactionGate.sync()
        this.#centerSelectedComponent(
            view.marks,
            restoredViewport.selectedComponentKey || centeredComponentKey
        )

        if (options.refreshFonts !== false && !this.#fontRefreshCompleted) {
            this.#refreshAfterFontsReady(generation)
        }
    }
    /**
     * Refreshes the current side once embedded SVG fonts are measurable.
     * @param {number} generation Render generation that scheduled the refresh.
     * @returns {void}
     */
    #refreshAfterFontsReady(generation) {
        if (!PcbEmbeddedFonts.isPresent(this.#documentModel)) {
            return
        }

        PcbEmbeddedFonts.whenReady()
            .then(() => {
                if (generation !== this.#renderGeneration) {
                    return
                }

                this.#fontRefreshCompleted = true
                this.#renderSide(this.#side, {
                    refreshFonts: false,
                    preserveViewport: true
                })
            })
            .catch(() => {})
    }
    /**
     * Attaches pan and zoom to the active PCB SVG.
     * @returns {void}
     */
    #attachSvgViewportController(defaultViewBox = '') {
        const svgNode = this.#contentNode.querySelector('.pcb-svg')
        if (!SvgClientBoundsGuard.isInteractiveSvg(svgNode)) {
            return
        }

        this.#svgViewportController = new SchematicViewportController(svgNode, {
            defaultViewBox,
            onViewBoxChange: () => this.#measurementLayout.update(),
            // Marks of the measuring tool keep their size at every step.
            canMovePicture: () => !this.#measurement.isVisible()
        })
        this.#measurementLayout.observe(svgNode)
    }
    /**
     * Centers the active PCB viewport on a newly selected component marker.
     * @param {string} marks Markup of the marks over the drawing.
     * @param {string} previousSelectedComponentKey Component key from the preserved viewport.
     * @returns {void}
     */
    #centerSelectedComponent(marks, previousSelectedComponentKey) {
        const selectedKey = String(this.#selectedComponentKey || '').trim()
        if (
            !selectedKey ||
            selectedKey === String(previousSelectedComponentKey || '').trim()
        ) {
            return
        }

        this.#svgViewportController?.centerBounds(
            PcbSelectionMarkerBoundsResolver.resolve(marks, selectedKey)
        )
    }
    /**
     * Focuses the active PCB viewport around one diagnostic target.
     * @param {string} diagnosticId Diagnostic id.
     * @returns {void}
     */
    #focusDiagnostic(diagnosticId) {
        const focusedId = String(diagnosticId || '').trim()
        const focus = PcbDiagnosticFocusModel.build(this.#documentModel).get(
            focusedId
        )
        if (!focus) return

        this.#focusedDiagnosticId = focusedId
        this.#renderSide(this.#side, {
            refreshFonts: false,
            preserveViewport: true
        })
        this.#focusBoardBounds(PcbDiagnosticFocusModel.viewportBounds(focus), {
            animate: true,
            paddingFactor: 4
        })
    }
    /**
     * Focuses the active PCB viewport around bounds in board coordinates.
     * @param {{ x: number, y: number, width: number, height: number } | null} bounds Board bounds.
     * @param {{ animate?: boolean, paddingFactor?: number }} [options] Focus options.
     * @returns {void}
     */
    #focusBoardBounds(bounds, options) {
        const svgNode = this.#contentNode.querySelector('.pcb-svg')
        this.#svgViewportController?.focusBounds(
            PcbDrawingFrame.bounds(bounds, PcbDrawingFrame.ySum(svgNode)),
            options
        )
    }
    /** Disposes the active SVG viewport controller. @returns {void} */
    #disposeSvgViewportController() {
        this.#measurementLayout.dispose()
        this.#svgViewportController?.dispose()
        this.#svgViewportController = null
    }
}
