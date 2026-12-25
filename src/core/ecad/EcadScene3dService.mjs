import {
    AltiumExtensionResolver,
    PcbScene3dBuilder as AltiumScene3dBuilder,
    PcbScene3dModelRegistry as AltiumScene3dModelRegistry,
    PcbScene3dScenePreparator as AltiumScene3dScenePreparator
} from 'altium-toolkit/extensions'
import {
    PcbScene3dBuilder as KicadScene3dBuilder,
    KicadScene3dModelRegistryAdapter,
    KicadScene3dSilkscreenSmoothingAdapter,
    PcbScene3dScenePreparator as KicadScene3dScenePreparator
} from 'kicad-toolkit/extensions'
import {
    PcbScene3dBuilder as GerberScene3dBuilder,
    PcbScene3dScenePreparator as GerberScene3dScenePreparator
} from 'gerber-toolkit/extensions'
import {
    PcbScene3dCircuitJsonAdapter,
    PcbScene3dModelMaterialFiles
} from 'pcb-scene3d-viewer/scene3d'
import { EcadCircuitJsonContext } from './EcadCircuitJsonContext.mjs'
import { EcadDocumentComponents } from './EcadDocumentComponents.mjs'
import { EcadFormatRegistry } from './EcadFormatRegistry.mjs'
import { EcadGerberFabrication } from './EcadGerberFabrication.mjs'
import { EcadScene3dComponentKeys } from './EcadScene3dComponentKeys.mjs'

/**
 * Chooses format-specific 3D scene builders.
 */
export class EcadScene3dService {
    /**
     * What the reader of Altium boards notes about each layer of a pad or via.
     * It is the larger part of a scene, and no view looks at it.
     */
    static #LAYER_NOTES = Object.freeze([
        'cornerRadiusByLayer',
        'diameterByLayer',
        'innerLayerShapes',
        'innerLayerSizes',
        'layerShapes',
        'maskExpansion',
        'middleLayerPads',
        'padCache'
    ])

    /**
     * Builds a scene description.
     * @param {object} documentModel Document model.
     * @param {object} [options] Scene options.
     * @returns {object}
     */
    static build(documentModel, options = {}) {
        return PcbScene3dModelMaterialFiles.attach(
            EcadScene3dService.#build(documentModel, options),
            options?.sessionAssets
        )
    }

    /**
     * Builds a scene description with the builder of the format.
     * @param {object} documentModel Document model.
     * @param {object} options Scene options.
     * @returns {object}
     */
    static #build(documentModel, options) {
        const altiumDocument =
            AltiumExtensionResolver.nativeModel(documentModel)
        if (altiumDocument) {
            return EcadScene3dComponentKeys.apply(
                AltiumScene3dBuilder.build(altiumDocument, options),
                documentModel
            )
        }
        const gerberDocument =
            EcadGerberFabrication.nativeDocument(documentModel)
        if (gerberDocument) {
            return KicadScene3dSilkscreenSmoothingAdapter.applyScene(
                GerberScene3dBuilder.build(gerberDocument, options)
            )
        }
        if (EcadScene3dService.#isCircuitJson(documentModel)) {
            return EcadScene3dService.#buildCircuitJsonScene(
                documentModel,
                options
            )
        }

        if (EcadScene3dService.#isGerber(documentModel)) {
            return KicadScene3dSilkscreenSmoothingAdapter.applyScene(
                GerberScene3dBuilder.build(documentModel, options)
            )
        }

        if (EcadScene3dService.#isKiCad(documentModel)) {
            return KicadScene3dBuilder.build(
                documentModel,
                EcadScene3dService.#kicadSceneOptions(options)
            )
        }

        return EcadScene3dComponentKeys.apply(
            AltiumScene3dBuilder.build(documentModel, options),
            documentModel
        )
    }

    /**
     * Returns the part of a document that its scene is built from. Messages
     * to a worker are copied, and the data left out is the larger part.
     * @param {object} documentModel Document model.
     * @returns {object} Document for `prepare` in another thread.
     */
    static workerDocument(documentModel) {
        if (!EcadFormatRegistry.isCanonicalDocument(documentModel)) {
            return documentModel
        }
        if (AltiumExtensionResolver.nativeModel(documentModel)) {
            // The native model holds the drawing, the rows name the parts.
            return {
                ...documentModel,
                model: documentModel.model.filter((element) =>
                    EcadDocumentComponents.isComponentElement(element)
                )
            }
        }
        const gerberDocument =
            EcadGerberFabrication.nativeDocument(documentModel)
        if (gerberDocument) {
            const native =
                GerberScene3dScenePreparator.sceneDocument(gerberDocument)
            return {
                ...documentModel,
                model: [],
                extensions: { gerber: { native } }
            }
        }
        return {
            ...documentModel,
            model: PcbScene3dCircuitJsonAdapter.sceneRows(documentModel.model),
            extensions: {}
        }
    }

    /**
     * Leaves out the parts of a scene that no view looks at. Messages from a
     * worker are copied, and the page cannot do anything else meanwhile.
     * @param {object} sceneDescription Scene that belongs to the caller alone.
     * @returns {object} The same scene.
     */
    static viewScene(sceneDescription) {
        const { pads = [], vias = [] } = sceneDescription?.detail || {}
        for (const row of [...pads, ...vias]) {
            for (const name of EcadScene3dService.#LAYER_NOTES) {
                // Rows without a field are much slower than rows without a value.
                if (row[name]) row[name] = undefined
            }
        }
        return sceneDescription
    }

    /**
     * Prepares a scene description asynchronously.
     * @param {object} documentModel Document model.
     * @param {{ ownership?: 'exclusive' | 'received' }} [options] Scene options. A document that belongs to the caller alone is adopted instead of copied. One that was `received` is moreover the data of a message whose sender has validated it, so it is not checked again.
     * @returns {Promise<object>}
     */
    static async prepare(documentModel, options = {}) {
        if (EcadScene3dService.#isCircuitJson(documentModel)) {
            if (options?.ownership === 'received') {
                await EcadCircuitJsonContext.adoptReceivedElements(
                    documentModel
                )
            } else if (options?.ownership === 'exclusive') {
                EcadCircuitJsonContext.adoptElements(documentModel)
            }
        }
        return PcbScene3dModelMaterialFiles.attach(
            await EcadScene3dService.#prepare(documentModel, options),
            options?.sessionAssets
        )
    }

    /**
     * Prepares a scene description with the preparator of the format.
     * @param {object} documentModel Document model.
     * @param {object} options Scene options.
     * @returns {Promise<object>}
     */
    static async #prepare(documentModel, options) {
        const altiumDocument =
            AltiumExtensionResolver.nativeModel(documentModel)
        if (altiumDocument) {
            return EcadScene3dComponentKeys.apply(
                await AltiumScene3dScenePreparator.prepare(
                    altiumDocument,
                    options
                ),
                documentModel
            )
        }
        const gerberDocument =
            EcadGerberFabrication.nativeDocument(documentModel)
        if (gerberDocument) {
            return KicadScene3dSilkscreenSmoothingAdapter.applyScene(
                await GerberScene3dScenePreparator.prepare(
                    gerberDocument,
                    options
                )
            )
        }
        if (EcadScene3dService.#isCircuitJson(documentModel)) {
            return EcadScene3dService.#buildCircuitJsonScene(
                documentModel,
                options
            )
        }

        if (EcadScene3dService.#isGerber(documentModel)) {
            return KicadScene3dSilkscreenSmoothingAdapter.applyScene(
                await GerberScene3dScenePreparator.prepare(
                    documentModel,
                    options
                )
            )
        }

        if (EcadScene3dService.#isKiCad(documentModel)) {
            return KicadScene3dScenePreparator.prepare(
                documentModel,
                EcadScene3dService.#kicadSceneOptions(options)
            )
        }

        return EcadScene3dComponentKeys.apply(
            await AltiumScene3dScenePreparator.prepare(documentModel, options),
            documentModel
        )
    }

    /**
     * Creates the model registry expected by the chosen scene builder.
     * @param {object} documentModel Document model.
     * @param {object[]} sessionAssets Session assets.
     * @returns {object}
     */
    static createModelRegistry(documentModel, sessionAssets) {
        const altiumDocument =
            AltiumExtensionResolver.nativeModel(documentModel)
        if (altiumDocument) {
            return AltiumScene3dModelRegistry.create(
                sessionAssets || [],
                Array.isArray(altiumDocument?.pcb?.embeddedModels)
                    ? altiumDocument.pcb.embeddedModels
                    : []
            )
        }
        if (EcadScene3dService.#isCircuitJson(documentModel)) {
            return null
        }

        if (EcadScene3dService.#isGerber(documentModel)) {
            return null
        }

        if (EcadScene3dService.#isKiCad(documentModel)) {
            return new KicadScene3dModelRegistryAdapter(sessionAssets || [])
        }

        return AltiumScene3dModelRegistry.create(
            sessionAssets || [],
            Array.isArray(documentModel?.pcb?.embeddedModels)
                ? documentModel.pcb.embeddedModels
                : []
        )
    }

    /**
     * Returns true for KiCad document models.
     * @param {object} documentModel Document model.
     * @returns {boolean}
     */
    static #isKiCad(documentModel) {
        return (
            EcadFormatRegistry.sourceFormatForDocument(documentModel) ===
            'kicad'
        )
    }

    /**
     * Builds KiCad scene options with the app's stricter model registry.
     * @param {object} options Scene options.
     * @returns {object}
     */
    static #kicadSceneOptions(options) {
        return {
            ...options,
            modelRegistry:
                options?.modelRegistry ||
                new KicadScene3dModelRegistryAdapter(
                    options?.sessionAssets || []
                )
        }
    }

    /**
     * Builds a 3D scene for standards-native element arrays.
     * @param {object | object[]} documentModel Document model.
     * @param {object} options Scene options.
     * @returns {object}
     */
    static #buildCircuitJsonScene(documentModel, options) {
        const sourceContext = EcadCircuitJsonContext.prepare(documentModel, {
            indexes: ['elements']
        })
        if (!EcadScene3dService.#hasCircuitJsonSceneGeometry(sourceContext)) {
            return documentModel
        }

        return PcbScene3dCircuitJsonAdapter.build(sourceContext, options)
    }

    /**
     * Returns true when the element array contains 3D-relevant PCB rows.
     * @param {object | object[]} documentModel Document model.
     * @returns {boolean}
     */
    static #hasCircuitJsonSceneGeometry(documentModel) {
        return EcadScene3dService.#circuitJsonElements(documentModel).some(
            (element) =>
                [
                    'cad_component',
                    'pcb_board',
                    'pcb_component',
                    'pcb_cutout',
                    'pcb_hole',
                    'pcb_panel',
                    'pcb_plated_hole',
                    'pcb_smtpad',
                    'pcb_trace',
                    'pcb_via'
                ].includes(String(element?.type || ''))
        )
    }

    /**
     * Returns element rows from an array or wrapper object.
     * @param {object | object[]} documentModel Document model.
     * @returns {object[]}
     */
    static #circuitJsonElements(documentModel) {
        return EcadFormatRegistry.circuitJsonElementsForDocument(documentModel)
    }

    /**
     * Returns true for standards-native CircuitJSON document models.
     * @param {object | object[]} documentModel Document model.
     * @returns {boolean}
     */
    static #isCircuitJson(documentModel) {
        return EcadFormatRegistry.isCircuitJsonDocument(documentModel)
    }

    /**
     * Returns true for Gerber fabrication document models.
     * @param {object} documentModel Document model.
     * @returns {boolean}
     */
    static #isGerber(documentModel) {
        return (
            EcadFormatRegistry.sourceFormatForDocument(documentModel) ===
            'gerber'
        )
    }
}
