import { SceneRenderProgress } from './SceneRenderProgress.mjs'

/**
 * Defers loading the heavy 3D runtime until a 3D viewport is actually mounted.
 */
export class LazyScene3dController {
    /** @type {HTMLElement | null} */
    #viewportNode

    /** @type {any} */
    #documentModel

    /** @type {object} */
    #options
    #progress

    /** @type {() => Promise<(viewportNode: HTMLElement, documentModel: any, options?: object) => any>} */
    #loadControllerFactory

    /** @type {any | null} */
    #controller

    /** @type {boolean} */
    #isDisposed

    /** @type {boolean} */
    #hasSelectedComponent

    /** @type {string} */
    #selectedComponentKey

    /** @type {string | undefined} */
    #selectedNetName

    /** @type {boolean} */
    #hasAdjustmentHost

    /** @type {HTMLElement | null} */
    #adjustmentHostNode

    /** @type {boolean} */
    #hasAutoSearchMissingModels

    /** @type {boolean} */
    #autoSearchMissingModels

    /** @type {boolean} */
    #hasStaleTexts

    /**
     * @param {HTMLElement} viewportNode 3D viewport mount.
     * @param {any} documentModel Active document model.
     * @param {object} options Controller options.
     * @param {() => Promise<(viewportNode: HTMLElement, documentModel: any, options?: object) => any>} loadControllerFactory Lazy runtime factory loader.
     */
    constructor(viewportNode, documentModel, options, loadControllerFactory) {
        this.#viewportNode = viewportNode
        this.#documentModel = documentModel
        this.#options = options || {}
        this.#progress = options?.activity?.start('progress.scene', 'scene')
        if (this.#progress) {
            const aggregate = new SceneRenderProgress()
            let runtimeStarted = false
            let foreground = { stage: 'scene' }
            let modelCount = ''
            this.#options = {
                ...options,
                onProgress: (row) => {
                    if (row.stage === 'error') {
                        this.#progress.finish()
                        return
                    }
                    if (row.stage === 'board') runtimeStarted = true
                    const fraction = aggregate.update(row)
                    if (row.stage === 'complete') {
                        this.#progress.update(
                            'progress.sceneDone',
                            undefined,
                            undefined,
                            '',
                            1
                        )
                        this.#progress.finish()
                        return
                    }
                    if (row.stage === 'models') {
                        modelCount =
                            row.completed +
                            ' / ' +
                            row.total +
                            ' ' +
                            (options.translate?.('progress.modelCount') ||
                                '3D models')
                    }
                    if (!row.background) foreground = row
                    this.#progress.update(
                        'progress.' + foreground.stage,
                        foreground.completed,
                        foreground.total,
                        // The model that is being read, if it takes longer.
                        foreground.stage === 'models'
                            ? foreground.model
                            : modelCount,
                        fraction
                    )
                },
                setLoadingVisible: (visible) => {
                    options.setLoadingVisible?.(visible)
                    options.activity.place()
                    if (!visible && !runtimeStarted) this.#progress.finish()
                }
            }
        }
        this.#loadControllerFactory = loadControllerFactory
        this.#controller = null
        this.#isDisposed = false
        this.#hasSelectedComponent = false
        this.#selectedComponentKey = ''
        this.#hasAdjustmentHost = false
        this.#adjustmentHostNode = null
        this.#hasAutoSearchMissingModels = false
        this.#autoSearchMissingModels = false
        this.#hasStaleTexts = false

        this.#mountController()
    }

    /**
     * Returns the mounted document model even while the real runtime loads.
     * @returns {any}
     */
    getDocumentModel() {
        return this.#documentModel
    }

    /**
     * Queues or forwards one selected component update. A queued selection
     * starts with the whole board in view.
     * @param {string} componentKey Selected component designator.
     * @param {{ center?: boolean }} [options] Whether a new selection moves to the middle of the view.
     * @returns {void}
     */
    setSelectedComponent(componentKey, options = {}) {
        this.#hasSelectedComponent = true
        this.#selectedComponentKey = String(componentKey || '')
        this.#controller?.setSelectedComponent?.(
            this.#selectedComponentKey,
            options
        )
    }

    /**
     * Keeps the latest net while the viewer loads, including a cleared selection.
     * @param {string} netName Name from the board file or an empty string.
     * @returns {void}
     */
    setSelectedNet(netName) {
        this.#selectedNetName = String(netName || '')
        this.#controller?.setSelectedNet?.(this.#selectedNetName)
    }

    /**
     * Queues or forwards the app-owned transform control host.
     * @param {HTMLElement | null} hostNode 3D adjustment controls host.
     * @returns {void}
     */
    setAdjustmentHost(hostNode) {
        this.#hasAdjustmentHost = true
        this.#adjustmentHostNode =
            hostNode && typeof hostNode === 'object' ? hostNode : null
        this.#controller?.setAdjustmentHost?.(this.#adjustmentHostNode)
    }

    /**
     * Queues or forwards app-discovered model visibility changes.
     * @param {boolean} enabled Whether app-discovered models should be shown.
     * @returns {void}
     */
    setAutoSearchMissingModels(enabled) {
        this.#hasAutoSearchMissingModels = true
        this.#autoSearchMissingModels = enabled === true
        this.#controller?.setAutoSearchMissingModels?.(
            this.#autoSearchMissingModels
        )
    }

    /**
     * Queues or forwards a change of the interface language.
     * @returns {void}
     */
    refreshTexts() {
        this.#hasStaleTexts = !this.#controller
        this.#controller?.refreshTexts?.()
    }

    /**
     * Disposes the loaded runtime, or prevents mounting if loading is pending.
     * @returns {void}
     */
    dispose() {
        this.#progress?.finish()
        this.#isDisposed = true
        this.#controller?.dispose?.()
        this.#controller = null
        this.#viewportNode = null
        this.#documentModel = null
        this.#adjustmentHostNode = null
        this.#hasAutoSearchMissingModels = false
    }

    /**
     * Loads and mounts the real 3D controller.
     * @returns {Promise<void>}
     */
    async #mountController() {
        try {
            const createController = await this.#loadControllerFactory()
            if (this.#isDisposed || !this.#viewportNode) {
                return
            }

            this.#controller = createController(
                this.#viewportNode,
                this.#documentModel,
                this.#options
            )
            if (this.#hasSelectedComponent) {
                this.#controller?.setSelectedComponent?.(
                    this.#selectedComponentKey
                )
            }
            if (this.#selectedNetName !== undefined) {
                this.#controller?.setSelectedNet?.(this.#selectedNetName)
            }
            if (this.#hasAdjustmentHost) {
                this.#controller?.setAdjustmentHost?.(this.#adjustmentHostNode)
            }
            if (this.#hasAutoSearchMissingModels) {
                this.#controller?.setAutoSearchMissingModels?.(
                    this.#autoSearchMissingModels
                )
            }
            if (this.#hasStaleTexts) this.refreshTexts()
        } catch (error) {
            if (!this.#isDisposed) {
                this.#reportLoadFailure(error)
            }
        }
    }

    /**
     * Shows a startup failure in the existing 3D diagnostics area.
     * @param {unknown} error Runtime loading error.
     * @returns {void}
     */
    #reportLoadFailure(error) {
        this.#progress?.finish()
        this.#options?.setLoadingVisible?.(false)
        const diagnosticsNode = this.#viewportNode
            ?.closest?.('.scene-3d')
            ?.querySelector?.('.scene-3d__diagnostics')
        if (!diagnosticsNode) {
            return
        }

        diagnosticsNode.textContent =
            '3D preview could not start: ' +
            String(error?.message || error || 'Unknown error.')
    }
}
