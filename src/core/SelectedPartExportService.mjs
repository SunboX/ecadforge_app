import { zipSync } from 'fflate'
import { SelectedPartAltiumExportAdapter } from 'altium-toolkit/extensions'
import { SelectedPartCircuitJsonExportAdapter } from 'circuitjson-toolkit/extensions'
import {
    CircuitJsonKicadProjectExporter,
    KicadSelectedPartExporter
} from 'kicad-toolkit/extensions'
import { SelectedPartAltiumRowsExporter } from './SelectedPartAltiumRowsExporter.mjs'
import { SelectedPartCircuitJson } from './SelectedPartCircuitJson.mjs'
import { SelectedPartDiagnostics } from './SelectedPartDiagnostics.mjs'
import { SelectedPartKicadExportAdapter } from './SelectedPartKicadExportAdapter.mjs'
import { SelectedPartKicadRowsExporter } from './SelectedPartKicadRowsExporter.mjs'
import { SelectedPartLeftoverModels } from './SelectedPartLeftoverModels.mjs'
import { SelectedPartModelAssets } from './SelectedPartModelAssets.mjs'
import { SelectedPartModelMaterials } from './SelectedPartModelMaterials.mjs'
import { SelectedPartResolver } from './SelectedPartResolver.mjs'
import { SelectedPartStitchedModelExporter } from './SelectedPartStitchedModelExporter.mjs'
import { SelectedPartUnits } from './SelectedPartUnits.mjs'
import { EcadDocumentType } from './ecad/EcadDocumentType.mjs'
import { EcadEmbeddedModelAssets } from './ecad/EcadEmbeddedModelAssets.mjs'
import { EcadFormatRegistry } from './ecad/EcadFormatRegistry.mjs'

/**
 * Builds downloadable ZIP archives for the currently selected component.
 */
export class SelectedPartExportService {
    /** @type {SelectedPartStitchedModelExporter} */
    #stitchedModelExporter

    /**
     * @param {{ sceneService?: { prepare?: (documentModel: object, options?: object) => Promise<object> }, modelMeshLoader?: object | ((placement: object) => Promise<object | object[]> | object | object[]) }} [options] Service options.
     */
    constructor(options = {}) {
        this.#stitchedModelExporter = new SelectedPartStitchedModelExporter(
            options
        )
    }

    /**
     * Exports one selected component into a target-format ZIP.
     * @param {{ format?: string, documentId?: string, selectedComponentKey?: string, documentModel?: object, documents?: { documentModel?: object }[], sessionAssets?: object[], sceneDescription?: object }} options Export options.
     * @returns {Promise<{ archiveName: string, archiveBytes: Uint8Array, entries: object[], manifest: object }>}
     */
    async export(options = {}) {
        const format = SelectedPartExportService.#normalizeFormat(
            options.format
        )
        const embeddedAssets = EcadEmbeddedModelAssets.forDocument(
            options.documentModel
        )
        const selectedPart = SelectedPartLeftoverModels.omit(
            SelectedPartResolver.resolve(options),
            embeddedAssets,
            SelectedPartExportService.#array(options.sessionAssets)
        )
        const partName = SelectedPartExportService.#partExportName(selectedPart)
        const modelBundle = await this.#buildModelBundle(
            selectedPart,
            embeddedAssets,
            options,
            partName
        )
        const target = SelectedPartExportService.#buildTarget(
            format,
            selectedPart,
            options.documentModel || {},
            modelBundle.models,
            partName
        )
        const modelEntries = modelBundle.entries.filter(
            (modelEntry) =>
                !target.entries.some((entry) => entry.path === modelEntry.path)
        )
        const exportEntries = [...target.entries, ...modelEntries]
        exportEntries.push(
            ...SelectedPartModelMaterials.entries(
                exportEntries,
                modelBundle.models
            )
        )
        const manifest = SelectedPartExportService.#buildManifest({
            format,
            documentId: options.documentId || '',
            documentModel: options.documentModel || {},
            selectedPart,
            partName,
            entries: exportEntries,
            models: modelBundle.models,
            symbolStatus: target.symbolStatus,
            exportDiagnostics: [
                ...target.diagnostics,
                ...modelBundle.diagnostics
            ]
        })
        const entries = [
            ...exportEntries,
            SelectedPartExportService.#jsonEntry('manifest.json', manifest)
        ].sort((left, right) => left.path.localeCompare(right.path))

        return {
            archiveName: partName + '-' + format + '-part.zip',
            archiveBytes: zipSync(
                Object.fromEntries(
                    entries.map((entry) => [entry.path, entry.bytes])
                )
            ),
            entries,
            manifest
        }
    }

    /**
     * Releases the 3D models that exports have read. Later exports read theirs
     * again.
     * @returns {void}
     */
    dispose() {
        this.#stitchedModelExporter.dispose()
    }

    /**
     * Builds the files of the target format.
     * @param {string} format Target format.
     * @param {{ designator: string, symbol: object, footprint: object, rows?: object }} selectedPart Selected part data.
     * @param {object} documentModel Active document model.
     * @param {object[]} models Matched 3D model assets.
     * @param {string} partName Export artifact name.
     * @returns {{ entries: { path: string, bytes: Uint8Array, contentType: string }[], diagnostics: object[], symbolStatus: string }}
     */
    static #buildTarget(format, selectedPart, documentModel, models, partName) {
        if (selectedPart.rows) {
            return SelectedPartExportService.#buildRowsTarget(
                format,
                selectedPart,
                models,
                partName
            )
        }

        const builders = {
            kicad: () =>
                SelectedPartExportService.#buildKicadEntries(
                    selectedPart,
                    documentModel,
                    models,
                    partName
                ),
            altium: () =>
                SelectedPartExportService.#buildAltiumEntries(
                    selectedPart,
                    models,
                    partName
                ),
            circuitjson: () =>
                SelectedPartExportService.#buildCircuitJsonEntries(
                    selectedPart,
                    documentModel,
                    partName
                )
        }
        return {
            entries: builders[format](),
            diagnostics: [],
            symbolStatus: selectedPart.symbol?.name ? 'exported' : 'missing'
        }
    }

    /**
     * Builds the files of a part from the rows of the open CircuitJSON
     * documents, and tells what the rows do not hold.
     * @param {string} format Target format.
     * @param {{ designator: string, rows: object }} selectedPart Selected part data.
     * @param {object[]} models Matched 3D model assets.
     * @param {string} partName Export artifact name.
     * @returns {{ entries: { path: string, bytes: Uint8Array, contentType: string }[], diagnostics: object[], symbolStatus: string }}
     */
    static #buildRowsTarget(format, selectedPart, models, partName) {
        // An Altium library holds the part as one symbol. KiCad and CircuitJSON
        // keep other symbols with its reference apart.
        const rows =
            format === 'altium'
                ? {
                      ...selectedPart.rows,
                      drawings: SelectedPartUnits.ofOneSymbol(
                          selectedPart.rows.drawings
                      )
                  }
                : selectedPart.rows
        const model = SelectedPartCircuitJson.build(rows, partName)
        const exporter = {
            kicad: SelectedPartKicadRowsExporter,
            altium: SelectedPartAltiumRowsExporter
        }[format]
        const target = exporter?.export(rows, model, models, partName) || {
            entries: [
                SelectedPartExportService.#jsonEntry(
                    'circuitjson/' + partName + '.circuit.json',
                    model
                )
            ],
            diagnostics: []
        }
        return {
            entries: target.entries,
            diagnostics: [
                ...target.diagnostics,
                ...SelectedPartDiagnostics.list(rows, model, Boolean(exporter))
            ],
            symbolStatus: SelectedPartCircuitJson.hasSymbol(model)
                ? 'exported'
                : exporter
                  ? 'generated'
                  : 'missing'
        }
    }

    /**
     * Builds KiCad export entries.
     * @param {object} selectedPart Selected part data.
     * @param {object} documentModel Active document model.
     * @param {object[]} models Matched 3D model assets.
     * @param {string} partName Export artifact name.
     * @returns {{ path: string, bytes: Uint8Array, contentType: string }[]}
     */
    static #buildKicadEntries(selectedPart, documentModel, models, partName) {
        const kicadPart = SelectedPartKicadExportAdapter.adapt(
            selectedPart,
            partName,
            models
        )
        const circuitJson = SelectedPartCircuitJsonExportAdapter.build(
            selectedPart,
            documentModel,
            partName
        )
        const projectResult = CircuitJsonKicadProjectExporter.export(
            circuitJson,
            {
                projectName: partName,
                libraryName: partName,
                basePath: 'kicad/project',
                modelFiles: models
            }
        )

        const libraryResult = KicadSelectedPartExporter.export(kicadPart, {
            partName
        })

        return [...libraryResult.entries, ...projectResult.entries]
    }

    /**
     * Builds Altium export entries.
     * @param {{ designator: string, symbol: object, footprint: object }} selectedPart Selected part data.
     * @param {object[]} models Matched 3D model assets.
     * @param {string} partName Export artifact name.
     * @returns {{ path: string, bytes: Uint8Array, contentType: string }[]}
     */
    static #buildAltiumEntries(selectedPart, models, partName) {
        return SelectedPartAltiumExportAdapter.export(selectedPart, {
            models,
            partName,
            libraryBasePath: 'altium',
            sourceBasePath: 'source'
        }).entries
    }

    /**
     * Builds CircuitJSON export entries.
     * @param {{ designator: string, symbol: object, footprint: object }} selectedPart Selected part data.
     * @param {object} documentModel Active document model.
     * @param {string} partName Export artifact name.
     * @returns {{ path: string, bytes: Uint8Array, contentType: string }[]}
     */
    static #buildCircuitJsonEntries(selectedPart, documentModel, partName) {
        const circuitJson = SelectedPartCircuitJsonExportAdapter.build(
            selectedPart,
            documentModel,
            partName
        )

        return [
            SelectedPartExportService.#jsonEntry(
                'circuitjson/' + partName + '.circuit.json',
                circuitJson
            )
        ]
    }

    /**
     * Builds matched and generated 3D model assets for the selected part.
     * @param {object} selectedPart Selected part data.
     * @param {object[]} embeddedAssets Model files that the document carries.
     * @param {{ documentModel?: object, sceneDescription?: object, sessionAssets?: object[] }} options Export options.
     * @param {string} partName Export artifact name.
     * @returns {Promise<{ models: object[], entries: { path: string, bytes: Uint8Array, contentType: string }[], diagnostics: object[] }>}
     */
    async #buildModelBundle(selectedPart, embeddedAssets, options, partName) {
        const modelBundle =
            await SelectedPartExportService.#buildReferencedModelBundle(
                selectedPart,
                embeddedAssets,
                SelectedPartExportService.#array(options.sessionAssets),
                partName
            )

        await this.#stitchedModelExporter.append(
            modelBundle,
            selectedPart,
            options,
            partName
        )

        return modelBundle
    }

    /**
     * Builds matched 3D model assets and archive entries.
     * @param {object} selectedPart Selected part data.
     * @param {object[]} embeddedAssets Model files that the document carries. They come first.
     * @param {object[]} sessionAssets Companion assets of the session.
     * @param {string} partName Export artifact name.
     * @returns {Promise<{ models: object[], entries: { path: string, bytes: Uint8Array, contentType: string }[], diagnostics: object[] }>}
     */
    static async #buildReferencedModelBundle(
        selectedPart,
        embeddedAssets,
        sessionAssets,
        partName
    ) {
        const references =
            SelectedPartExportService.#modelReferences(selectedPart)
        const diagnostics = []
        const models = []
        const entries = []
        const usedPaths = new Set()
        const materialFiles = new SelectedPartModelMaterials(sessionAssets)

        for (const reference of references) {
            const asset =
                SelectedPartModelAssets.find(reference, embeddedAssets) ||
                SelectedPartModelAssets.find(reference, sessionAssets)
            if (!asset) {
                diagnostics.push(
                    SelectedPartExportService.#diagnostic(
                        'warning',
                        'selected_part_model_asset_missing',
                        'No session asset was found for 3D model ' +
                            SelectedPartExportService.#modelDisplayName(
                                reference
                            ) +
                            '.'
                    )
                )
                continue
            }

            const bytes = await SelectedPartModelAssets.bytes(asset)
            if (!bytes.byteLength) {
                diagnostics.push(
                    SelectedPartExportService.#diagnostic(
                        'warning',
                        'selected_part_model_asset_empty',
                        'The matched 3D model asset ' +
                            SelectedPartExportService.#modelDisplayName(
                                reference
                            ) +
                            ' had no exportable bytes.'
                    )
                )
                continue
            }

            const name = SelectedPartExportService.#uniqueArchiveName(
                SelectedPartExportService.#modelArchiveName(
                    reference,
                    asset,
                    partName
                ),
                usedPaths
            )
            const packed = name.endsWith('.obj')
                ? await materialFiles.pack(asset, bytes)
                : { bytes, materials: [], missing: [] }
            for (const material of packed.missing) {
                diagnostics.push(
                    SelectedPartExportService.#diagnostic(
                        'warning',
                        'selected_part_model_material_missing',
                        'No session asset was found for material file ' +
                            material +
                            ' of 3D model ' +
                            SelectedPartExportService.#modelDisplayName(
                                reference
                            ) +
                            '.'
                    )
                )
            }

            const model = {
                id: 'selected-part-model-' + models.length,
                name,
                format:
                    reference.format ||
                    asset.format ||
                    SelectedPartExportService.#fileExtension(name) ||
                    'step',
                bytes: packed.bytes,
                materials: packed.materials,
                path: reference.path || reference.relativePath || '',
                sourcePath: asset.relativePath || asset.name || '',
                transform: reference.transform || null
            }

            models.push(model)
            entries.push({
                path: 'models/' + name,
                bytes: packed.bytes,
                contentType: SelectedPartExportService.#modelContentType(model)
            })
        }

        return { models, entries, diagnostics }
    }

    /**
     * Resolves model references from selected footprint data.
     * @param {object} selectedPart Selected part data.
     * @returns {object[]}
     */
    static #modelReferences(selectedPart) {
        const raw = selectedPart?.footprint?.raw || {}
        const references = [
            ...SelectedPartExportService.#array(
                selectedPart?.footprint?.models
            ),
            ...SelectedPartExportService.#array(raw.models),
            ...SelectedPartExportService.#array(raw.modelReferences)
        ]

        if (raw.modelName || raw.modelPath) {
            references.push({
                name: raw.modelName || '',
                path: raw.modelPath || '',
                transform: raw.modelTransform || null
            })
        }

        const seen = new Set()
        return references
            .map((reference) =>
                SelectedPartExportService.#normalizeModelReference(reference)
            )
            .filter((reference) => {
                const key =
                    SelectedPartExportService.#modelReferenceKey(reference)
                if (!key || seen.has(key)) return false
                seen.add(key)
                return true
            })
    }

    /**
     * Normalizes one model reference.
     * @param {object} reference Raw model reference.
     * @returns {object}
     */
    static #normalizeModelReference(reference) {
        return {
            name: String(
                reference?.name ||
                    reference?.modelName ||
                    reference?.fileName ||
                    ''
            ),
            path: String(
                reference?.path ||
                    reference?.modelPath ||
                    reference?.sourceUrl ||
                    ''
            ),
            relativePath: String(reference?.relativePath || ''),
            format: String(reference?.format || ''),
            transform:
                reference?.transform || reference?.modelTransform || null,
            raw: reference
        }
    }

    /**
     * Builds a stable reference key.
     * @param {object} reference Normalized model reference.
     * @returns {string}
     */
    static #modelReferenceKey(reference) {
        return (
            SelectedPartModelAssets.normalize(reference.relativePath) ||
            SelectedPartModelAssets.normalize(reference.path) ||
            SelectedPartModelAssets.normalize(reference.name)
        )
    }

    /**
     * Ensures a model file name is unique within the ZIP.
     * @param {string} name Candidate file name.
     * @param {Set<string>} usedPaths Used file names.
     * @returns {string}
     */
    static #uniqueArchiveName(name, usedPaths) {
        const safeName = name || 'model.step'
        if (!usedPaths.has(safeName)) {
            usedPaths.add(safeName)
            return safeName
        }

        const extension = safeName.includes('.')
            ? '.' + safeName.split('.').at(-1)
            : ''
        const stem = extension ? safeName.slice(0, -extension.length) : safeName
        let index = 2
        let candidate = stem + '-' + index + extension

        while (usedPaths.has(candidate)) {
            index += 1
            candidate = stem + '-' + index + extension
        }

        usedPaths.add(candidate)
        return candidate
    }

    /**
     * Builds the archive file name for one 3D model.
     * @param {object} reference Normalized model reference.
     * @param {object} asset Matched session asset.
     * @param {string} partName Export artifact name.
     * @returns {string}
     */
    static #modelArchiveName(reference, asset, partName) {
        const extension =
            SelectedPartExportService.#fileExtension(
                reference.name ||
                    reference.path ||
                    reference.relativePath ||
                    asset.name ||
                    asset.relativePath
            ) ||
            reference.format ||
            asset.format ||
            'step'

        return (
            SelectedPartExportService.#safeFileName(
                partName || 'selected-part'
            ) +
            '.' +
            String(extension).replace(/^\./u, '').toLowerCase()
        )
    }

    /**
     * Returns a display name for diagnostics.
     * @param {object} reference Model reference.
     * @returns {string}
     */
    static #modelDisplayName(reference) {
        return (
            reference.name ||
            reference.path ||
            reference.relativePath ||
            'model'
        )
    }

    /**
     * Returns a model content type.
     * @param {{ name?: string, format?: string }} model Model asset.
     * @returns {string}
     */
    static #modelContentType(model) {
        const format = String(
            model?.format ||
                SelectedPartExportService.#fileExtension(model?.name) ||
                ''
        ).toLowerCase()

        if (format === 'step' || format === 'stp') return 'model/step'
        if (format === 'wrl' || format === 'vrml') return 'model/vrml'
        return 'application/octet-stream'
    }

    /**
     * Returns a lower-case file extension without the leading dot.
     * @param {unknown} name File name.
     * @returns {string}
     */
    static #fileExtension(name) {
        const extension = String(name || '')
            .split('.')
            .at(-1)
        return extension && extension !== name ? extension.toLowerCase() : ''
    }

    /**
     * Builds the archive manifest.
     * @param {{ format: string, documentId: string, documentModel: object, selectedPart: object, partName: string, entries: object[], models: object[], symbolStatus: string, exportDiagnostics: object[] }} options Manifest options.
     * @returns {object}
     */
    static #buildManifest(options) {
        const modelReferences = SelectedPartExportService.#modelReferences(
            options.selectedPart
        )
        const { rows, footprint } = options.selectedPart

        return {
            schema: 'ecad-forge-selected-part-export-v1',
            document: {
                id: options.documentId,
                fileName: EcadDocumentType.fileName(options.documentModel),
                sourceFormat: EcadFormatRegistry.sourceFormatForDocument(
                    options.documentModel
                )
            },
            selectedPart: {
                designator: options.selectedPart.designator || '',
                name: options.partName || ''
            },
            targetFormat: options.format,
            status: {
                symbol: options.symbolStatus,
                footprint: (rows ? rows.board : footprint?.name)
                    ? 'exported'
                    : 'missing',
                model3d: options.models.length
                    ? 'exported'
                    : modelReferences.length
                      ? 'missing'
                      : 'unavailable'
            },
            files: options.entries.map((entry) => entry.path),
            diagnostics: [
                ...(options.selectedPart.diagnostics || []),
                ...options.exportDiagnostics
            ]
        }
    }

    /**
     * Creates one structured diagnostic.
     * @param {string} severity Diagnostic severity.
     * @param {string} code Stable diagnostic code.
     * @param {string} message Diagnostic message.
     * @returns {{ severity: string, code: string, message: string }}
     */
    static #diagnostic(severity, code, message) {
        return { severity, code, message }
    }

    /**
     * Creates one deterministic JSON entry.
     * @param {string} path Archive path.
     * @param {unknown} value JSON value.
     * @returns {{ path: string, bytes: Uint8Array, contentType: string }}
     */
    static #jsonEntry(path, value) {
        return {
            path,
            bytes: new TextEncoder().encode(
                JSON.stringify(value, null, 2) + '\n'
            ),
            contentType: 'application/json'
        }
    }

    /**
     * Normalizes an export format.
     * @param {unknown} value Candidate format.
     * @returns {string}
     */
    static #normalizeFormat(value) {
        const format = String(value || 'circuitjson').toLowerCase()
        if (format === 'kicad' || format === 'altium') return format
        return 'circuitjson'
    }

    /**
     * Resolves the user-facing export artifact name for a selected part.
     * @param {{ designator?: string, symbol?: object, footprint?: object }} selectedPart Selected part data.
     * @returns {string}
     */
    static #partExportName(selectedPart) {
        return SelectedPartExportService.#safeFileName(
            SelectedPartExportService.#localLibraryName(
                selectedPart?.footprint?.name ||
                    selectedPart?.symbol?.name ||
                    selectedPart?.designator ||
                    'selected-part'
            )
        )
    }

    /**
     * Strips an ECAD library prefix from a library-qualified name.
     * @param {unknown} value Candidate library-qualified name.
     * @returns {string}
     */
    static #localLibraryName(value) {
        const name = String(value || '').trim()
        return name.includes(':')
            ? name.split(':').filter(Boolean).at(-1)
            : name
    }

    /**
     * Creates a file name that every system accepts. Windows refuses some
     * characters of open references such as `U?`.
     * @param {unknown} value Raw value.
     * @returns {string}
     */
    static #safeFileName(value) {
        return String(value || 'selected-part').replace(
            /[\\/:*?"<>|\u0000-\u001f]/gu,
            '_'
        )
    }

    /**
     * Normalizes a possible array.
     * @param {unknown} value Candidate array.
     * @returns {object[]}
     */
    static #array(value) {
        return Array.isArray(value) ? value : []
    }
}
