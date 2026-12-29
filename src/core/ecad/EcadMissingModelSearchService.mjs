import { EcadModelAssetIndex } from './EcadModelAssetIndex.mjs'
import { EcadDocumentComponents } from './EcadDocumentComponents.mjs'
import { EcadEmbeddedModelAssets } from './EcadEmbeddedModelAssets.mjs'
import { EcadFormatRegistry } from './EcadFormatRegistry.mjs'

/**
 * Searches for missing PCB 3D model assets through an injected source client.
 */
export class EcadMissingModelSearchService {
    #documentCaches

    #documentScopes

    #client

    #concurrencyLimit

    /**
     * @param {{ client?: { searchComponents?: Function, fetchComponentBundle?: Function, fetchBinaryAsset?: Function, fetchComponentModel?: Function } | null, concurrencyLimit?: number }} [options] Service options.
     */
    constructor(options = {}) {
        this.#client = options.client || null
        this.#documentCaches = new WeakMap()
        this.#documentScopes = new WeakMap()
        this.#concurrencyLimit = Math.max(
            1,
            Math.min(12, Number(options.concurrencyLimit) || 6)
        )
    }

    /**
     * Resolves session assets, optionally adding downloaded model assets.
     * @param {object} documentModel PCB document model.
     * @param {{ enabled?: boolean, sessionAssets?: object[], onProgress?: ((row: { stage: string, completed: number, total: number }) => void) | null }} [options] Lookup options.
     * @returns {Promise<object[]>}
     */
    async resolveSessionAssets(documentModel, options = {}) {
        const sessionAssets = Array.isArray(options.sessionAssets)
            ? options.sessionAssets
            : []
        const documentScope = this.#scopeForDocument(documentModel)
        const scoped = EcadMissingModelSearchService.#sessionAssetsForDocument(
            sessionAssets,
            documentScope
        )
        const search = options.enabled && this.#client
        if (!search && !scoped.some(EcadModelAssetIndex.isDownload))
            return scoped

        const { availableSessionAssets, missing } =
            EcadMissingModelSearchService.#selectAssets(documentModel, scoped)
        if (!search) return availableSessionAssets

        const downloadedAssets = await this.#resolveComponentAssets(
            missing,
            this.#cacheForDocument(documentModel),
            documentScope,
            options.onProgress
        )

        return downloadedAssets.length
            ? [...availableSessionAssets, ...downloadedAssets]
            : availableSessionAssets
    }

    /**
     * Resolves missing assets with bounded parallelism.
     * @param {object[]} components Components to resolve.
     * @param {Map<string, Promise<object | null>>} cache Document-scoped model cache.
     * @param {object | null} documentScope Opaque parsed-document identity.
     * @param {((row: { stage: string, completed: number, total: number }) => void) | null} [onProgress] Receives how many parts are looked up.
     * @returns {Promise<object[]>}
     */
    async #resolveComponentAssets(
        components,
        cache,
        documentScope,
        onProgress = null
    ) {
        const uniqueComponents =
            EcadMissingModelSearchService.#uniqueComponentsByLookupKey(
                components
            )
        const assets = []
        const total = uniqueComponents.length
        let completed = 0
        const report = () =>
            onProgress?.({ stage: 'modelSearch', completed, total })
        if (total) report()

        for (
            let index = 0;
            index < uniqueComponents.length;
            index += this.#concurrencyLimit
        ) {
            const batch = uniqueComponents.slice(
                index,
                index + this.#concurrencyLimit
            )
            const batchAssets = await Promise.all(
                batch.map(async (component) => {
                    const asset =
                        await this.#resolveComponentAssetWithoutThrowing(
                            component,
                            cache,
                            documentScope
                        )
                    completed += 1
                    report()
                    return asset
                })
            )
            assets.push(...batchAssets.filter(Boolean))
        }

        return assets
    }

    /**
     * Returns one stable opaque identity for a parsed document object.
     * @param {object} documentModel PCB document model.
     * @returns {object | null}
     */
    #scopeForDocument(documentModel) {
        if (!documentModel || typeof documentModel !== 'object') {
            return null
        }

        let scope = this.#documentScopes.get(documentModel)
        if (!scope) {
            scope = Object.freeze({})
            this.#documentScopes.set(documentModel, scope)
        }
        return scope
    }

    /**
     * Returns the cache owned by one parsed document identity.
     * @param {object} documentModel PCB document model.
     * @returns {Map<string, Promise<object | null>>}
     */
    #cacheForDocument(documentModel) {
        if (!documentModel || typeof documentModel !== 'object') {
            return new Map()
        }

        let cache = this.#documentCaches.get(documentModel)
        if (!cache) {
            cache = new Map()
            this.#documentCaches.set(documentModel, cache)
        }
        return cache
    }

    /**
     * Reserves supplied files before considering cached or fresh search
     * results. The same choice applies to the scene and both export paths.
     * @param {object} documentModel PCB document model.
     * @param {object[]} sessionAssets Assets scoped to this document.
     * @returns {{availableSessionAssets: object[], missing: object[]}}
     */
    static #selectAssets(documentModel, sessionAssets) {
        const components = EcadFormatRegistry.isCircuitJsonDocument(
            documentModel
        )
            ? EcadMissingModelSearchService.#canonicalComponents(documentModel)
            : Array.isArray(documentModel?.pcb?.components)
              ? documentModel.pcb.components
              : []
        const paths = new Set(
            components
                .map((component) =>
                    EcadModelAssetIndex.path(component?.modelPath)
                )
                .filter(Boolean)
        )
        const originals = sessionAssets.filter(
            (asset) => !EcadModelAssetIndex.isDownload(asset)
        )
        const supplied = new EcadModelAssetIndex(originals).suppliedPaths(paths)
        const documentAssets =
            documentModel?.document?.assets ?? documentModel?.assets
        const embedded = [
            ...EcadEmbeddedModelAssets.forDocument(documentModel),
            ...(Array.isArray(documentAssets)
                ? documentAssets.filter(
                      (asset) =>
                          EcadModelAssetIndex.ownData(asset, 'data') != null
                  )
                : [])
        ]
        if (embedded.length) {
            const embeddedIndex = new EcadModelAssetIndex(embedded)
            for (const path of embeddedIndex.suppliedPaths(paths)) {
                supplied.add(path)
            }
        }

        // A single download can represent many placements of the same model.
        const replaced = new Set()
        const unresolved = components.filter((component) => {
            const path = EcadModelAssetIndex.path(component?.modelPath)
            const present = path
                ? supplied.has(path)
                : EcadMissingModelSearchService.#hasLegacyMatchingAsset(
                      component,
                      originals
                  )
            if (present) replaced.add(component?.designator)
            return (
                !present &&
                !EcadMissingModelSearchService.#isExcludedFromModelSearch(
                    component
                ) &&
                EcadMissingModelSearchService.#searchTermForComponent(component)
            )
        })
        const available = sessionAssets.filter((asset) => {
            if (!EcadModelAssetIndex.isDownload(asset)) return true
            const aliases = EcadModelAssetIndex.aliases(asset)
            return aliases.length
                ? !aliases.some((alias) =>
                      supplied.has(EcadModelAssetIndex.path(alias))
                  )
                : !replaced.has(
                      EcadModelAssetIndex.ownData(asset, 'componentKey')
                  )
        })
        const downloaded = new EcadModelAssetIndex(
            available.filter(EcadModelAssetIndex.isDownload)
        )
        return {
            availableSessionAssets:
                available.length === sessionAssets.length
                    ? sessionAssets
                    : available,
            missing: unresolved.filter((component) => {
                const path = EcadModelAssetIndex.path(component.modelPath)
                return path
                    ? !downloaded.has(path)
                    : !EcadMissingModelSearchService.#hasLegacyMatchingAsset(
                          component,
                          available
                      )
            })
        }
    }

    /**
     * Projects canonical source, placement, and CAD elements into the existing
     * model-source client contract.
     * @param {object} documentModel Canonical CircuitJSON document.
     * @returns {object[]}
     */
    static #canonicalComponents(documentModel) {
        const elements =
            EcadFormatRegistry.circuitJsonElementsForDocument(documentModel)
        const sourceById = new Map(
            elements
                .filter((element) => element?.type === 'source_component')
                .map((source) => [source.source_component_id, source])
        )
        const pcbBySourceId = new Map(
            elements
                .filter((element) => element?.type === 'pcb_component')
                .map((pcb) => [pcb.source_component_id, pcb])
        )
        const models = new Map()
        const holes = new Set()
        const contacts = new Set()
        for (const element of elements) {
            const id = element?.pcb_component_id
            if (!id) continue
            if (element.type === 'pcb_hole') holes.add(id)
            if (
                element.type === 'pcb_smtpad' ||
                element.type === 'pcb_plated_hole'
            ) {
                contacts.add(id)
            }
            if (element.type !== 'cad_component') continue
            const path =
                EcadMissingModelSearchService.#canonicalModelPath(element)
            if (!path) continue
            if (!models.has(id)) models.set(id, new Set())
            models.get(id).add(path)
        }

        return EcadDocumentComponents.resolve(documentModel).flatMap((row) => {
            const id = row.pcbComponentId
            const paths = models.get(id)
            // An unplated drill without contacts has no component to guess.
            // Keep any model explicitly assigned to the mechanical footprint.
            if (!paths && holes.has(id) && !contacts.has(id)) return []

            const source = sourceById.get(row.sourceComponentId) || {}
            const pcb = pcbBySourceId.get(row.sourceComponentId) || {}
            const excludeFromBom = Boolean(
                pcb?.metadata?.kicad_footprint?.attributes?.exclude_from_bom
            )
            return Array.from(paths || [''], (modelPath) => ({
                ...row,
                modelName: modelPath.split('/').at(-1) || '',
                modelPath,
                doNotPopulate: pcb.do_not_place === true,
                includeInBom: !excludeFromBom,
                componentKind: source.ftype || '',
                description: source.description || row.description || ''
            }))
        })
    }

    /**
     * Resolves the first authored model location from a CAD component.
     * @param {object} cad CAD component element.
     * @returns {string}
     */
    static #canonicalModelPath(cad) {
        const asset = cad?.model_asset || {}
        return String(
            asset.project_relative_path ||
                asset.url ||
                cad?.model_step_url ||
                cad?.model_wrl_url ||
                cad?.model_glb_url ||
                cad?.model_gltf_url ||
                cad?.model_stl_url ||
                cad?.model_obj_url ||
                cad?.model_3mf_url ||
                ''
        ).trim()
    }

    /**
     * Resolves one component asset and skips transient source failures.
     * @param {object} component PCB component.
     * @param {Map<string, Promise<object | null>>} cache Document-scoped model cache.
     * @param {object | null} documentScope Opaque parsed-document identity.
     * @returns {Promise<object | null>}
     */
    async #resolveComponentAssetWithoutThrowing(
        component,
        cache,
        documentScope
    ) {
        try {
            return await this.#resolveComponentAsset(
                component,
                cache,
                documentScope
            )
        } catch (_error) {
            return null
        }
    }

    /**
     * Resolves one component asset, using the in-memory cache when possible.
     * @param {object} component PCB component.
     * @param {Map<string, Promise<object | null>>} cache Document-scoped model cache.
     * @param {object | null} documentScope Opaque parsed-document identity.
     * @returns {Promise<object | null>}
     */
    async #resolveComponentAsset(component, cache, documentScope) {
        const term =
            EcadMissingModelSearchService.#searchTermForComponent(component)
        if (!term) {
            return null
        }
        const lookupKey =
            EcadMissingModelSearchService.#lookupKeyForComponent(component)

        if (cache.has(lookupKey)) {
            return cache.get(lookupKey)
        }

        const lookup = this.#downloadComponentAsset(component, term).then(
            (asset) =>
                asset
                    ? {
                          ...asset,
                          documentScope
                      }
                    : null
        )
        cache.set(lookupKey, lookup)
        try {
            const asset = await lookup
            if (!asset && cache.get(lookupKey) === lookup) {
                cache.delete(lookupKey)
            }
            return asset
        } catch (error) {
            if (cache.get(lookupKey) === lookup) {
                cache.delete(lookupKey)
            }
            throw error
        }
    }

    /**
     * Downloads the first usable model for one component search term.
     * @param {object} component PCB component.
     * @param {string} term Search term.
     * @returns {Promise<object | null>}
     */
    async #downloadComponentAsset(component, term) {
        const directModel = await this.#fetchDirectComponentModel(
            component,
            term
        )
        if (directModel) {
            return EcadMissingModelSearchService.#assetForModel(
                component,
                directModel
            )
        }

        if (
            typeof this.#client.searchComponents !== 'function' ||
            typeof this.#client.fetchComponentBundle !== 'function'
        ) {
            return null
        }

        const rows = await this.#client.searchComponents(term, { limit: 1 })
        const firstId = String(rows?.[0]?.id || '')
        if (!firstId) {
            return null
        }

        const bundle = await this.#client.fetchComponentBundle(firstId)
        const model = Array.isArray(bundle?.models) ? bundle.models[0] : null
        if (!model) {
            return null
        }

        const bytes = await this.#resolveModelBytes(model)
        if (!bytes.byteLength) {
            return null
        }

        return EcadMissingModelSearchService.#assetForModel(component, {
            ...model,
            bytes
        })
    }

    /**
     * Fetches a model directly from component metadata when the client supports
     * it.
     * @param {object} component PCB component.
     * @param {string} term Search term.
     * @returns {Promise<object | null>}
     */
    async #fetchDirectComponentModel(component, term) {
        if (typeof this.#client.fetchComponentModel !== 'function') {
            return null
        }

        const model = await this.#client.fetchComponentModel(component, {
            term
        })
        return model && model.bytes instanceof Uint8Array ? model : null
    }

    /**
     * Builds a session asset descriptor for a downloaded model.
     * @param {object} component PCB component.
     * @param {object} model Downloaded model.
     * @returns {object}
     */
    static #assetForModel(component, model) {
        const fileName = EcadMissingModelSearchService.#assetNameForComponent(
            component,
            model
        )
        const authoredPath = String(component?.modelPath || '').trim()
        const resolvedPath = String(model?.relativePath || '').trim()
        const sourceUrl = String(model?.sourceUrl || '').trim()

        return {
            name: fileName,
            relativePath: resolvedPath || authoredPath || fileName,
            ...(sourceUrl ? { sourceUrl } : {}),
            aliases: authoredPath ? [authoredPath] : [],
            file: EcadMissingModelSearchService.#createBlob(
                model.bytes,
                model.format
            ),
            format:
                EcadMissingModelSearchService.#normalizeFormat(model?.format) ||
                EcadMissingModelSearchService.#formatForName(fileName),
            source: 'model-search',
            componentKey: String(component?.designator || '')
        }
    }

    /**
     * Resolves model bytes, including deferred client asset downloads.
     * @param {object} model Model descriptor.
     * @returns {Promise<Uint8Array>}
     */
    async #resolveModelBytes(model) {
        if (model.bytes instanceof Uint8Array) {
            return model.bytes
        }

        if (
            model.sourceUrl &&
            typeof this.#client.fetchBinaryAsset === 'function'
        ) {
            return this.#client.fetchBinaryAsset(model.sourceUrl)
        }

        if (typeof model.text === 'string') {
            return new TextEncoder().encode(model.text)
        }

        return new Uint8Array(0)
    }

    /**
     * Resolves the model search term for one component.
     * @param {object} component PCB component.
     * @returns {string}
     */
    static #searchTermForComponent(component) {
        const modelBaseName = String(component?.modelPath || '')
            .replaceAll('\\', '/')
            .split('/')
            .filter(Boolean)
            .at(-1)
            ?.replace(/\.[^.]+$/u, '')

        return String(
            modelBaseName || component?.pattern || component?.source || ''
        ).trim()
    }

    /**
     * Resolves a collision-safe component identity for deduplication and
     * caching, falling back to the legacy search term when no path is authored.
     * @param {object} component PCB component.
     * @returns {string}
     */
    static #lookupKeyForComponent(component) {
        const authoredPath = EcadModelAssetIndex.path(component?.modelPath)
        if (authoredPath) {
            return 'path:' + authoredPath
        }

        const term =
            EcadMissingModelSearchService.#searchTermForComponent(component)
        return term ? 'term:' + term : ''
    }

    /**
     * Returns true when a component is marked as not fitted in assembly.
     * @param {object} component PCB component.
     * @returns {boolean}
     */
    static #isDoNotPopulateComponent(component) {
        return (
            component?.doNotPopulate === true ||
            component?.dnp === true ||
            component?.dns === true
        )
    }

    /**
     * Returns true when a component should not trigger automatic model lookup.
     * @param {object} component PCB component.
     * @returns {boolean}
     */
    static #isExcludedFromModelSearch(component) {
        return (
            EcadMissingModelSearchService.#isDoNotPopulateComponent(
                component
            ) ||
            EcadMissingModelSearchService.#isNoBomComponent(component) ||
            EcadMissingModelSearchService.#isTestPointComponent(component) ||
            EcadMissingModelSearchService.#isBoardMarkerComponent(component)
        )
    }

    /**
     * Returns true when component metadata marks the row as excluded from BOM.
     * @param {object} component PCB component.
     * @returns {boolean}
     */
    static #isNoBomComponent(component) {
        if (
            component?.includeInBom === false ||
            component?.componentKind?.includeInBom === false
        ) {
            return true
        }

        return [
            component?.componentKind?.name,
            component?.componentKind?.displayName,
            component?.componentKind
        ].some((value) =>
            /\bno[\s_-]*bom\b|standard[\s_-]*no[\s_-]*bom/iu.test(
                String(value || '')
            )
        )
    }

    /**
     * Returns true for PCB test points that would resolve to unrelated parts.
     * @param {object} component PCB component.
     * @returns {boolean}
     */
    static #isTestPointComponent(component) {
        const designator = String(component?.designator || '').trim()
        if (!/^TP[0-9A-Z]*$/iu.test(designator)) {
            return false
        }

        const searchableText = [
            component?.pattern,
            component?.source,
            component?.description,
            component?.value,
            component?.comment
        ].join(' ')

        return /test[\s_-]*point|testpoint|\btp[\s_-]*pad\b/iu.test(
            searchableText
        )
    }

    /**
     * Returns true for board markers that are not physical assembled parts.
     * @param {object} component PCB component.
     * @returns {boolean}
     */
    static #isBoardMarkerComponent(component) {
        const searchableText = [
            component?.pattern,
            component?.source,
            component?.description,
            component?.value,
            component?.comment
        ].join(' ')

        return /(^|[^a-z0-9])fiducial([^a-z0-9]|$)/iu.test(searchableText)
    }

    /**
     * Removes assets owned by other parsed documents while keeping unscoped
     * project and local assets available to every document.
     * @param {object[]} sessionAssets Existing session assets.
     * @param {object | null} documentScope Current parsed-document identity.
     * @returns {object[]}
     */
    static #sessionAssetsForDocument(sessionAssets, documentScope) {
        const availableAssets = sessionAssets.filter((asset) => {
            const assetScope = EcadModelAssetIndex.ownData(
                asset,
                'documentScope'
            )
            return !assetScope || assetScope === documentScope
        })

        return availableAssets.length === sessionAssets.length
            ? sessionAssets
            : availableAssets
    }

    /**
     * Preserves basename/stem matching for components without an authored
     * model path.
     * @param {object} component PCB component.
     * @param {object[]} sessionAssets Existing assets.
     * @returns {boolean}
     */
    static #hasLegacyMatchingAsset(component, sessionAssets) {
        const expected = EcadMissingModelSearchService.#normalizeToken(
            EcadMissingModelSearchService.#searchTermForComponent(component)
        )
        if (!expected) {
            return false
        }

        return (Array.isArray(sessionAssets) ? sessionAssets : []).some(
            (asset) => {
                const path = String(
                    EcadModelAssetIndex.ownData(asset, 'relativePath') ||
                        EcadModelAssetIndex.ownData(asset, 'name') ||
                        ''
                )
                // Materials and libraries share names with models, but show
                // no body.
                if (
                    EcadFormatRegistry.isCompanionAsset(path) &&
                    !EcadFormatRegistry.isModelAsset(path)
                ) {
                    return false
                }
                const name = path
                    .replaceAll('\\', '/')
                    .split('/')
                    .pop()
                    ?.replace(/\.[^.]+$/u, '')

                return (
                    EcadMissingModelSearchService.#normalizeToken(name) ===
                    expected
                )
            }
        )
    }

    /**
     * Keeps one representative component for each lookup identity.
     * @param {object[]} components Components.
     * @returns {object[]}
     */
    static #uniqueComponentsByLookupKey(components) {
        const seenKeys = new Set()
        const uniqueComponents = []
        for (const component of components) {
            const key =
                EcadMissingModelSearchService.#lookupKeyForComponent(component)
            if (!key || seenKeys.has(key)) {
                continue
            }
            seenKeys.add(key)
            uniqueComponents.push(component)
        }
        return uniqueComponents
    }

    /**
     * Resolves the downloaded file name used by the model registry.
     * @param {object} component PCB component.
     * @param {object} model Downloaded model.
     * @returns {string}
     */
    static #assetNameForComponent(component, model) {
        const explicitName = String(component?.modelPath || '')
            .replaceAll('\\', '/')
            .split('/')
            .filter(Boolean)
            .at(-1)
        if (explicitName) {
            return explicitName
        }

        const extension = EcadMissingModelSearchService.#extensionForFormat(
            model?.format
        )
        const baseName = String(component?.pattern || model?.name || 'model')
            .replace(/\.[^.]+$/u, '')
            .replace(/[\\/:\u0000-\u001f]/gu, '_')

        return baseName + extension
    }

    /**
     * Creates a browser Blob when available.
     * @param {Uint8Array} bytes Model bytes.
     * @param {string} format Model format.
     * @returns {Blob | Uint8Array}
     */
    static #createBlob(bytes, format) {
        if (typeof Blob === 'function') {
            return new Blob([bytes], {
                type: format === 'wrl' ? 'model/vrml' : 'model/step'
            })
        }

        return bytes
    }

    /**
     * Resolves a supported format from one file name.
     * @param {string} fileName File name.
     * @returns {string}
     */
    static #formatForName(fileName) {
        return String(fileName || '')
            .toLowerCase()
            .endsWith('.wrl')
            ? 'wrl'
            : 'step'
    }

    /**
     * Resolves an extension from one format id.
     * @param {string} format Format id.
     * @returns {string}
     */
    static #extensionForFormat(format) {
        return String(format || '').toLowerCase() === 'wrl' ? '.wrl' : '.step'
    }

    /**
     * Normalizes a supported model format id.
     * @param {string | undefined} format Format id.
     * @returns {string}
     */
    static #normalizeFormat(format) {
        const normalized = String(format || '').toLowerCase()
        if (normalized === 'wrl' || normalized === 'vrml') {
            return 'wrl'
        }
        if (normalized === 'step' || normalized === 'stp') {
            return 'step'
        }
        return ''
    }

    /**
     * Normalizes a lookup token.
     * @param {string | undefined} value Raw value.
     * @returns {string}
     */
    static #normalizeToken(value) {
        return String(value || '')
            .toLowerCase()
            .replace(/[^a-z0-9]+/gu, '')
    }
}
