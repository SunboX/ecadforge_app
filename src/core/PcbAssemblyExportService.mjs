import { EcadScene3dService } from './ecad/EcadScene3dService.mjs'
import { ExportModelMeshLoader } from './ExportModelMeshLoader.mjs'
import { PcbAssemblyBoardTextureRenderer } from './PcbAssemblyBoardTextureRenderer.mjs'
import { PcbBoardArtworkStyles } from './PcbBoardArtworkStyles.mjs'
import { EcadDocumentSummary } from './ecad/EcadDocumentSummary.mjs'
import {
    PcbAssemblyBoardArtwork,
    PcbAssemblyGeometryBuildProgress,
    PcbAssemblyGeometryBuilder,
    PcbAssemblyGltfWriter,
    PcbAssemblyStepWriter,
    PcbAssemblyWrlWriter
} from 'pcb-scene3d-viewer/scene3d'

/**
 * Builds whole-PCB assembly exports from prepared 3D scene data.
 */
export class PcbAssemblyExportService {
    /** @type {{ prepare?: (documentModel: object, options?: object) => Promise<object> }} */
    #sceneService

    /** @type {ExportModelMeshLoader} */
    #modelMeshLoader

    /** @type {{ isAvailable?: () => boolean, render?: (documentModel: object | object[], options?: object) => ({ top?: string, bottom?: string } | null) | Promise<{ top?: string, bottom?: string } | null> } | null} */
    #boardTextureRenderer

    /**
     * @param {{ sceneService?: { prepare?: (documentModel: object, options?: object) => Promise<object> }, modelMeshLoader?: ((placement: object) => Promise<object | object[]>) | import('pcb-scene3d-viewer/scene3d').PcbAssemblyModelMeshLoader, boardTextureRenderer?: { isAvailable?: () => boolean, render?: (documentModel: object | object[], options?: object) => ({ top?: string, bottom?: string } | null) | Promise<{ top?: string, bottom?: string } | null> } | null }} [options] Service options.
     */
    constructor(options = {}) {
        this.#sceneService = options.sceneService || EcadScene3dService
        this.#modelMeshLoader = new ExportModelMeshLoader(
            options.modelMeshLoader
        )
        this.#boardTextureRenderer =
            options.boardTextureRenderer === null
                ? null
                : options.boardTextureRenderer ||
                  PcbAssemblyBoardTextureRenderer
    }

    /**
     * Exports one PCB assembly.
     * @param {{ format?: string, documentModel?: object, sceneDescription?: object, sessionAssets?: object[], includeModels?: boolean, renderFallbackBodies?: boolean, boardDrillQuality?: string, drawFauxBoard?: boolean, boardTextureResolution?: number, boardTextureShowNotes?: boolean, projectBaseUrl?: string, modelUrlResolver?: (url: string, context: object) => string | object | null | undefined, allowNetworkModelFetch?: boolean, modelFetch?: (url: string, options: object) => Promise<any>, modelFetchTimeoutMs?: number, authHeaders?: Record<string, string>, modelCache?: Map<string, Promise<Uint8Array>>, includeSceneMetadata?: boolean, sceneCameraPreset?: string, sceneCameraAspectRatio?: number, sceneCameraFovDegrees?: number, onProgress?: (progress: { value: number, message: string, phase: 'scene' | 'geometry' | 'write' | 'encode' | 'ready', stage?: string, completed?: number, total?: number, format?: string }) => void }} options Export options. During the geometry phase `stage`, `completed` and `total` come from the 3D library.
     * @returns {Promise<{ fileName: string, bytes: Uint8Array, contentType: string, diagnostics: object[], meshCount: number }>}
     */
    async export(options = {}) {
        const format = PcbAssemblyExportService.#normalizeFormat(options.format)
        const onProgress =
            typeof options.onProgress === 'function' ? options.onProgress : null
        PcbAssemblyExportService.#reportProgress(
            onProgress,
            5,
            'Preparing 3D scene data',
            { phase: 'scene' }
        )
        const sceneDescription = await this.#resolveSceneDescription(options)
        const assemblyName =
            PcbAssemblyExportService.#assemblyBaseName(options.documentModel) +
            '-assembly'
        const buildProgress = PcbAssemblyGeometryBuildProgress.create(
            sceneDescription,
            PcbAssemblyExportService.#geometryProgress(onProgress),
            { startValue: 10, endValue: 72 }
        )
        const geometry = await this.#modelMeshLoader.use(
            (loadPlacement) =>
                PcbAssemblyGeometryBuilder.build(sceneDescription, {
                    modelMeshLoader: loadPlacement,
                    progress: buildProgress,
                    separateCopperSurfaces: format === 'glb',
                    ...this.#pictureColors(format, sceneDescription),
                    ...PcbAssemblyExportService.#geometryBuildOptions(options)
                }),
            PcbAssemblyExportService.#networkModelOptions(options)
        )
        PcbAssemblyExportService.#reportProgress(
            onProgress,
            75,
            'Writing ' + format.toUpperCase() + ' assembly',
            { phase: 'write', format }
        )
        const boardTextures = await this.#renderBoardTextures(
            format,
            sceneDescription,
            options
        )
        const payload = PcbAssemblyExportService.#writeAssembly(
            format,
            assemblyName,
            PcbAssemblyBoardArtwork.apply(
                geometry.meshes,
                sceneDescription,
                boardTextures?.pictures
            ),
            options
        )

        PcbAssemblyExportService.#reportProgress(
            onProgress,
            92,
            'Encoding ' + format.toUpperCase() + ' download',
            { phase: 'encode', format }
        )
        PcbAssemblyExportService.#reportProgress(
            onProgress,
            100,
            'Export ready',
            { phase: 'ready' }
        )

        return {
            fileName:
                assemblyName +
                '.' +
                PcbAssemblyExportService.#fileExtension(format),
            bytes: payload.bytes,
            contentType: PcbAssemblyExportService.#contentType(format),
            diagnostics: [
                ...geometry.diagnostics,
                ...(boardTextures?.diagnostics || [])
            ],
            meshCount: geometry.meshes.length
        }
    }

    /**
     * Releases the 3D models that exports have read. Later exports read theirs
     * again.
     * @returns {void}
     */
    dispose() {
        this.#modelMeshLoader.release()
    }

    /**
     * Resolves prepared scene data.
     * @param {{ documentModel?: object, sceneDescription?: object, sessionAssets?: object[], includeModels?: boolean, renderFallbackBodies?: boolean, boardDrillQuality?: string, drawFauxBoard?: boolean, projectBaseUrl?: string, modelUrlResolver?: (url: string, context: object) => string | object | null | undefined }} options Export options.
     * @returns {Promise<object>}
     */
    async #resolveSceneDescription(options) {
        if (options.sceneDescription) {
            return options.sceneDescription
        }

        if (typeof this.#sceneService?.prepare !== 'function') {
            throw new Error('3D scene preparation is unavailable.')
        }

        return await this.#sceneService.prepare(
            options.documentModel || {},
            PcbAssemblyExportService.#scenePrepareOptions(options)
        )
    }

    /**
     * Renders the pictures of the board faces for formats that hold pictures.
     * @param {'step' | 'wrl' | 'gltf' | 'glb'} format Export format.
     * @param {object} sceneDescription Prepared scene, which states where the board lies.
     * @param {{ documentModel?: object, boardTextureResolution?: number, boardTextureShowNotes?: boolean }} options Export options.
     * @returns {Promise<{ pictures: { top?: string, bottom?: string }, diagnostics: object[] } | null>}
     */
    async #renderBoardTextures(format, sceneDescription, options) {
        if (!this.#hasPictures(format)) return null

        const pictures =
            (await this.#boardTextureRenderer.render?.(
                options.documentModel || {},
                {
                    sceneDescription,
                    ...PcbAssemblyExportService.#boardTextureOptions(options)
                }
            )) || {}
        const missing = ['top', 'bottom'].filter((side) => !pictures[side])

        return {
            pictures,
            diagnostics: missing.length
                ? [
                      {
                          severity: 'warning',
                          code: 'board_artwork_unavailable',
                          message:
                              'The board is exported without the picture of its ' +
                              missing.join(' and ') +
                              ' side.'
                      }
                  ]
                : []
        }
    }

    /**
     * Tells whether the board faces of a format get pictures.
     * @param {'step' | 'wrl' | 'gltf' | 'glb'} format Export format.
     * @returns {boolean}
     */
    #hasPictures(format) {
        return (
            Boolean(this.#boardTextureRenderer) &&
            (format === 'gltf' || format === 'glb')
        )
    }

    /**
     * Gives copper under the solder mask the color that it has in the pictures
     * of the board. Without them the color follows from the plain board.
     * @param {'step' | 'wrl' | 'gltf' | 'glb'} format Export format.
     * @param {object} sceneDescription Prepared scene.
     * @returns {{ boardColors?: { coveredTrackColor: number, coveredFillColor: number } }}
     */
    #pictureColors(format, sceneDescription) {
        const copper =
            this.#hasPictures(format) &&
            this.#boardTextureRenderer.isAvailable?.() !== false
                ? PcbBoardArtworkStyles.coveredCopper(sceneDescription)
                : null
        return copper
            ? {
                  boardColors: {
                      coveredTrackColor: copper.color,
                      coveredFillColor: copper.color
                  }
              }
            : {}
    }

    /**
     * Builds the picture options of the board faces.
     * @param {{ boardTextureResolution?: number, boardTextureShowNotes?: boolean }} options Export options.
     * @returns {{ resolution?: number, showNotes?: boolean }}
     */
    static #boardTextureOptions(options) {
        const textureOptions = {}
        if (options.boardTextureResolution) {
            textureOptions.resolution = options.boardTextureResolution
        }
        if (typeof options.boardTextureShowNotes === 'boolean') {
            textureOptions.showNotes = options.boardTextureShowNotes
        }
        return textureOptions
    }

    /**
     * Builds 3D scene preparation options from assembly export settings.
     * @param {{ sessionAssets?: object[], includeModels?: boolean, renderFallbackBodies?: boolean, boardDrillQuality?: string, drawFauxBoard?: boolean, projectBaseUrl?: string, modelUrlResolver?: (url: string, context: object) => string | object | null | undefined }} options Export options.
     * @returns {{ sessionAssets: object[], includeModels?: boolean, renderFallbackBodies?: boolean, boardDrillQuality?: string, drawFauxBoard?: boolean, projectBaseUrl?: string, modelUrlResolver?: (url: string, context: object) => string | object | null | undefined }}
     */
    static #scenePrepareOptions(options) {
        const prepareOptions = {
            sessionAssets: options.sessionAssets || []
        }
        for (const key of [
            'includeModels',
            'renderFallbackBodies',
            'boardDrillQuality',
            'drawFauxBoard',
            'projectBaseUrl',
            'modelUrlResolver'
        ]) {
            if (Object.hasOwn(options, key)) {
                prepareOptions[key] = options[key]
            }
        }
        return prepareOptions
    }

    /**
     * Builds assembly geometry options from export settings.
     * @param {{ includeModels?: boolean, renderFallbackBodies?: boolean }} options Export options.
     * @returns {{ includeModels?: boolean, renderFallbackBodies?: boolean }}
     */
    static #geometryBuildOptions(options) {
        const geometryOptions = {}
        for (const key of ['includeModels', 'renderFallbackBodies']) {
            if (Object.hasOwn(options, key)) {
                geometryOptions[key] = options[key]
            }
        }
        return geometryOptions
    }

    /**
     * Normalizes the requested export format.
     * @param {string | undefined} format Requested format.
     * @returns {'step' | 'wrl' | 'gltf' | 'glb'}
     */
    static #normalizeFormat(format) {
        const normalized = String(format || 'step').toLowerCase()
        if (normalized === 'wrl' || normalized === 'vrml') {
            return 'wrl'
        }
        if (normalized === 'gltf' || normalized === 'glb') {
            return normalized
        }
        return 'step'
    }

    /**
     * Writes the requested assembly payload.
     * @param {'step' | 'wrl' | 'gltf' | 'glb'} format Export format.
     * @param {string} assemblyName Assembly name.
     * @param {object[]} meshes Assembly meshes.
     * @param {{ includeSceneMetadata?: boolean, sceneCameraPreset?: string, sceneCameraAspectRatio?: number, sceneCameraFovDegrees?: number }} options Export options.
     * @returns {{ bytes: Uint8Array }}
     */
    static #writeAssembly(format, assemblyName, meshes, options = {}) {
        const sceneMetadataOptions =
            PcbAssemblyExportService.#sceneMetadataOptions(options)
        if (format === 'glb') {
            return {
                bytes: PcbAssemblyGltfWriter.write({
                    name: assemblyName,
                    meshes,
                    format,
                    ...sceneMetadataOptions
                })
            }
        }

        if (format === 'gltf') {
            return {
                bytes: new TextEncoder().encode(
                    JSON.stringify(
                        PcbAssemblyGltfWriter.write({
                            name: assemblyName,
                            meshes,
                            format,
                            ...sceneMetadataOptions
                        })
                    )
                )
            }
        }

        const text =
            format === 'wrl'
                ? PcbAssemblyWrlWriter.write({
                      name: assemblyName,
                      meshes
                  })
                : PcbAssemblyStepWriter.write({
                      name: assemblyName,
                      meshes
                  })

        return {
            bytes: new TextEncoder().encode(text)
        }
    }

    /**
     * Builds GLTF scene metadata options from export settings.
     * @param {{ includeSceneMetadata?: boolean, sceneCameraPreset?: string, sceneCameraAspectRatio?: number, sceneCameraFovDegrees?: number }} options Export options.
     * @returns {{ includeSceneMetadata: boolean, sceneCameraPreset?: string, sceneCameraAspectRatio?: number, sceneCameraFovDegrees?: number }}
     */
    static #sceneMetadataOptions(options) {
        const sceneOptions = {
            includeSceneMetadata: options.includeSceneMetadata !== false
        }
        for (const key of [
            'sceneCameraPreset',
            'sceneCameraAspectRatio',
            'sceneCameraFovDegrees'
        ]) {
            if (Object.hasOwn(options, key)) {
                sceneOptions[key] = options[key]
            }
        }
        return sceneOptions
    }

    /**
     * Builds the loader options of an export with settings for downloads.
     * @param {object} options Export options.
     * @returns {object | null} Null without such settings.
     */
    static #networkModelOptions(options) {
        if (
            options?.allowNetworkModelFetch !== true &&
            typeof options?.modelFetch !== 'function' &&
            !options?.authHeaders &&
            !options?.modelFetchTimeoutMs &&
            !options?.modelCache
        ) {
            return null
        }

        return {
            allowNetworkModelFetch: options?.allowNetworkModelFetch === true,
            ...(typeof options?.modelFetch === 'function'
                ? { fetch: options.modelFetch }
                : {}),
            ...(options?.authHeaders
                ? { authHeaders: options.authHeaders }
                : {}),
            ...(options?.modelFetchTimeoutMs
                ? { fetchTimeoutMs: options.modelFetchTimeoutMs }
                : {}),
            ...(options?.modelCache ? { modelCache: options.modelCache } : {})
        }
    }

    /**
     * Resolves the export file extension.
     * @param {'step' | 'wrl' | 'gltf' | 'glb'} format Export format.
     * @returns {string}
     */
    static #fileExtension(format) {
        return format
    }

    /**
     * Resolves the download content type.
     * @param {'step' | 'wrl' | 'gltf' | 'glb'} format Export format.
     * @returns {string}
     */
    static #contentType(format) {
        if (format === 'wrl') {
            return 'model/vrml'
        }
        if (format === 'glb') {
            return 'model/gltf-binary'
        }
        if (format === 'gltf') {
            return 'model/gltf+json'
        }
        return 'model/step'
    }

    /**
     * Builds a safe base file name for the assembly.
     * @param {object | undefined} documentModel Active document model.
     * @returns {string}
     */
    static #assemblyBaseName(documentModel) {
        const summary = EcadDocumentSummary.resolve(documentModel)
        return (
            String(summary.fileName || summary.title || 'pcb')
                .replace(/\.[^.]+$/u, '')
                .replace(/[^A-Za-z0-9_.-]+/gu, '-')
                .replace(/^-+|-+$/gu, '')
                .slice(0, 80) || 'pcb'
        )
    }

    /**
     * Emits a coarse export progress update. Next to the English message it
     * names the phase of the export, so that the user interface can show the
     * step in its own language.
     * @param {((progress: { value: number, message: string, phase: string, format?: string }) => void) | null} onProgress Progress callback.
     * @param {number} value Progress value from 0 to 100.
     * @param {string} message Human-readable progress message.
     * @param {{ phase: string, format?: string }} detail Phase of the export and, while writing, the export format.
     * @returns {void}
     */
    static #reportProgress(onProgress, value, message, detail) {
        onProgress?.({
            value,
            message,
            ...detail
        })
    }

    /**
     * Marks the progress of the geometry build as the geometry phase. The 3D
     * library reports its own stage and counts within that phase.
     * @param {((progress: object) => void) | null} onProgress Progress callback.
     * @returns {((progress: { value: number, message: string, stage?: string, completed?: number, total?: number }) => void) | null}
     */
    static #geometryProgress(onProgress) {
        if (!onProgress) return null
        return (progress) => onProgress({ ...progress, phase: 'geometry' })
    }
}
