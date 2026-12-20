import { EcadProjectProgress } from './EcadProjectProgress.mjs'
import { Parser as AltiumParser } from 'altium-toolkit/parser'
import { ProjectLoader as AltiumProjectLoader } from 'altium-toolkit/project'
import { Parser as CircuitJsonParser } from 'circuitjson-toolkit/parser'
import { ProjectLoader as CircuitJsonProjectLoader } from 'circuitjson-toolkit/project'
import { Parser as GerberParser } from 'gerber-toolkit/parser'
import { ProjectLoader as GerberProjectLoader } from 'gerber-toolkit/project'
import { Parser as KicadParser } from 'kicad-toolkit/parser'
import { ProjectLoader as KicadProjectLoader } from 'kicad-toolkit/project'
import { EcadFormatRegistry } from './EcadFormatRegistry.mjs'
import { EcadParseFailures } from './EcadParseFailures.mjs'

const MODEL_COMPANION_FORMATS = new Set([
    'wrl',
    'vrml',
    'step',
    'glb',
    'gltf',
    'stl',
    'obj',
    '3mf'
])

/**
 * Dispatches ECAD source entries to the owned format toolkits.
 */
export class EcadParserService {
    /** @type {{ parse: (input: { fileName: string, data: ArrayBuffer }) => object }} */
    #altiumParser

    /** @type {{ loadAsync: (entries: { name: string, data: ArrayBuffer }[], options?: object) => Promise<object> }} */
    #altiumProjectLoader

    /** @type {{ parse: (input: { fileName: string, data: ArrayBuffer }) => object }} */
    #kicadParser

    /** @type {{ loadAsync: (entries: { name: string, data: ArrayBuffer }[], options?: object) => Promise<object> }} */
    #kicadProjectLoader

    /** @type {{ parse: (input: { fileName: string, data: ArrayBuffer }) => object }} */
    #circuitJsonParser

    /** @type {{ loadAsync: (entries: { name: string, data: ArrayBuffer }[], options?: object) => Promise<object> }} */
    #circuitJsonProjectLoader

    /** @type {{ parse: (input: { fileName: string, data: ArrayBuffer }) => object }} */
    #gerberParser

    /** @type {{ supports?: (entries: { name: string, data: ArrayBuffer }[]) => boolean, loadAsync: (entries: { name: string, data: ArrayBuffer }[], options?: object) => Promise<object> }} */
    #gerberProjectLoader

    /**
     * @param {{ altiumParser?: any, altiumProjectLoader?: any, kicadParser?: any, kicadProjectLoader?: any, circuitJsonParser?: any, circuitJsonProjectLoader?: any, gerberParser?: any, gerberProjectLoader?: any }} [dependencies]
     */
    constructor(dependencies = {}) {
        this.#altiumParser = dependencies.altiumParser || AltiumParser
        this.#altiumProjectLoader =
            dependencies.altiumProjectLoader || AltiumProjectLoader
        this.#kicadParser = dependencies.kicadParser || KicadParser
        this.#kicadProjectLoader =
            dependencies.kicadProjectLoader || KicadProjectLoader
        this.#circuitJsonParser =
            dependencies.circuitJsonParser || CircuitJsonParser
        this.#circuitJsonProjectLoader =
            dependencies.circuitJsonProjectLoader || CircuitJsonProjectLoader
        this.#gerberParser = dependencies.gerberParser || GerberParser
        this.#gerberProjectLoader =
            dependencies.gerberProjectLoader || GerberProjectLoader
    }

    /**
     * Parses one file buffer.
     * @param {string} fileName Source file name.
     * @param {ArrayBuffer} buffer Source bytes.
     * @returns {object}
     */
    parseArrayBuffer(fileName, buffer) {
        const role = EcadFormatRegistry.resolveNativeRole(fileName)
        if (!role) {
            throw new Error('Unsupported ECAD file type: ' + fileName)
        }

        if (role.sourceFormat === 'kicad') {
            return this.#parse(this.#kicadParser, fileName, buffer, {
                extensions: ['kicad.native-model'],
                decodeAssets: 'full'
            })
        }

        if (role.sourceFormat === 'circuitjson') {
            return this.#parseCircuitJsonArrayBuffer(fileName, buffer)
        }

        if (role.sourceFormat === 'gerber') {
            return this.#parse(this.#gerberParser, fileName, buffer)
        }

        return this.#parse(this.#altiumParser, fileName, buffer, {
            extensions: ['altium.native-model'],
            decodeAssets: 'full'
        })
    }

    /**
     * Parses a selected batch of source entries.
     * @param {{ name: string, buffer: ArrayBuffer }[]} entries Source entries.
     * @param {{ worker?: boolean | 'auto', onProgress?: (row: { key: string, completed: number, total: number }) => void }} [options] Toolkit execution options.
     * @returns {Promise<{ documents: object[], diagnostics: object[], assets: object[], project: object | null }>}
     */
    async parseEntries(entries, options = {}) {
        const normalizedEntries = EcadParserService.#normalizeEntries(entries)
        const workerMode = EcadParserService.#resolveWorkerMode(options.worker)
        const altiumEntries = normalizedEntries.filter((entry) => {
            return entry.role?.sourceFormat === 'altium'
        })
        const kicadEntries = normalizedEntries.filter((entry) => {
            return entry.role?.sourceFormat === 'kicad'
        })
        const circuitJsonEntries = normalizedEntries.filter((entry) => {
            return entry.role?.sourceFormat === 'circuitjson'
        })
        const gerberEntries = EcadParserService.#resolveGerberEntries(
            normalizedEntries,
            this.#gerberProjectLoader
        )
        const modelCompanions = normalizedEntries.filter(
            (entry) => entry.role?.sourceFormat === 'companion'
        )
        const gerberEntryNames = new Set(
            gerberEntries.map((entry) => entry.name)
        )
        const kicadParseEntries = EcadParserService.#withModelCompanions(
            kicadEntries.filter((entry) => !gerberEntryNames.has(entry.name)),
            modelCompanions
        )
        const documents = []
        const diagnostics = []
        const assets = []
        let project = null

        const groups = [
            [
                this.#altiumProjectLoader,
                EcadParserService.#withModelCompanions(
                    altiumEntries,
                    modelCompanions
                ),
                'Altium project',
                {
                    extensions: ['altium.native-model'],
                    decodeAssets: 'full',
                    worker: workerMode
                }
            ],
            [
                this.#circuitJsonProjectLoader,
                EcadParserService.#withModelCompanions(
                    circuitJsonEntries,
                    modelCompanions
                ),
                'CircuitJSON project',
                { decodeAssets: 'full', worker: workerMode }
            ],
            [
                this.#gerberProjectLoader,
                EcadParserService.#withModelCompanions(
                    gerberEntries,
                    modelCompanions
                ),
                'Gerber fabrication package',
                {
                    extensions: ['gerber.native-model'],
                    worker: workerMode
                }
            ],
            [
                this.#kicadProjectLoader,
                kicadParseEntries,
                'KiCad project',
                {
                    extensions: ['kicad.native-model'],
                    decodeAssets: 'full',
                    worker: workerMode
                }
            ]
        ]
        const activeGroups = groups.filter(
            ([_loader, groupEntries]) => groupEntries.length
        )
        let finishedGroups = 0
        const report = options.onProgress
        const aggregate =
            report &&
            new EcadProjectProgress(activeGroups.map((group) => group[1]))
        if (activeGroups.length > 1)
            report?.({
                key: 'progress.formats',
                completed: 0,
                total: activeGroups.length
            })
        const loadedGroups = await Promise.all(
            activeGroups.map(
                async (
                    [loader, groupEntries, label, loaderOptions],
                    groupIndex
                ) => {
                    if (report) {
                        if (loader === this.#altiumProjectLoader)
                            loaderOptions.documentProgress = true
                        loaderOptions.onProgress = (row) => {
                            if (row.stage !== 'project') return
                            const fraction = aggregate.update(groupIndex, row)
                            const name = row.detail?.split(/[\\/]/).at(-1) || ''
                            if (row.document) {
                                const { phase, completed, total } = row.document
                                report({
                                    key: 'progress.' + phase,
                                    fraction,
                                    completed,
                                    total,
                                    detail:
                                        name +
                                        ' · ' +
                                        (row.completed + 1) +
                                        ' / ' +
                                        row.total
                                })
                            } else if (activeGroups.length === 1) {
                                report({
                                    key: 'progress.parsing',
                                    fraction,
                                    completed: row.completed,
                                    total: row.total,
                                    detail: name
                                })
                            }
                        }
                    }
                    const group = await this.#loadProjectEntries(
                        loader,
                        groupEntries,
                        label,
                        loaderOptions
                    )
                    if (activeGroups.length > 1)
                        report?.({
                            key: 'progress.formats',
                            fraction: aggregate.finish(groupIndex),
                            completed: ++finishedGroups,
                            total: activeGroups.length
                        })
                    return group
                }
            )
        )
        for (const loaded of loadedGroups) {
            if (loaded.failures) {
                diagnostics.push(...loaded.failures)
                continue
            }
            const result = loaded.result
            const groupDocuments =
                EcadParserService.#documentsFromResult(result)
            documents.push(...groupDocuments)
            diagnostics.push(
                ...EcadParseFailures.fromResult(
                    loaded.fileNames,
                    result,
                    groupDocuments
                )
            )
            assets.push(...(result.assets || []))
            project = result.project || project
        }

        if (!documents.length && diagnostics.length) {
            // Every file that did not open is named, not only the first.
            const failures = EcadParseFailures.of(diagnostics)
            throw new Error(
                failures.length
                    ? EcadParseFailures.describe(failures)
                    : diagnostics[0].message
            )
        }

        return {
            documents,
            diagnostics,
            assets: EcadParserService.#uniqueAssets(assets),
            project
        }
    }

    /**
     * Loads one normalized source group through the shared project contract.
     * @param {{ loadAsync: (entries: { name: string, data: ArrayBuffer }[]) => Promise<object> }} loader Common project loader.
     * @param {{ name: string, buffer: ArrayBuffer }[]} entries App entries.
     * @param {string} label Fallback diagnostic source.
     * @param {object} options Common project-loader options.
     * @returns {Promise<{ result: object | null, failures: object[] | null, fileNames: string[] }>} Load attempt with the files that did not open when nothing did.
     */
    async #loadProjectEntries(loader, entries, label, options) {
        const fileNames = entries.map((entry) => entry.name)
        try {
            return {
                result: await loader.loadAsync(
                    EcadParserService.#projectEntries(entries),
                    options
                ),
                failures: null,
                fileNames
            }
        } catch (error) {
            return {
                result: null,
                failures: EcadParseFailures.fromError(fileNames, label, error),
                fileNames
            }
        }
    }

    /**
     * Parses one standalone CircuitJSON source buffer.
     * @param {string} fileName Source file name.
     * @param {ArrayBuffer | Uint8Array} buffer Source bytes.
     * @returns {object[]}
     */
    #parseCircuitJsonArrayBuffer(fileName, buffer) {
        return this.#parse(this.#circuitJsonParser, fileName, buffer)
    }

    /**
     * Parses one file through the shared toolkit parser contract.
     * @param {{ parse: (input: { fileName: string, data: ArrayBuffer }, options?: object) => object }} parser Common parser.
     * @param {string} fileName Source file name.
     * @param {ArrayBuffer} buffer Source bytes.
     * @param {object} [options] Common parser options.
     * @returns {object} Canonical document envelope.
     */
    #parse(parser, fileName, buffer, options = {}) {
        return parser.parse({ fileName, data: buffer }, options)
    }

    /**
     * Parses a selected batch through the default parser service.
     * @param {{ name: string, buffer: ArrayBuffer }[]} entries Source entries.
     * @param {{ worker?: boolean | 'auto', onProgress?: (row: { key: string, completed: number, total: number }) => void }} [options] Toolkit execution options.
     * @returns {Promise<{ documents: object[], diagnostics: object[], assets: object[], project: object | null }>}
     */
    static parseEntries(entries, options = {}) {
        return EcadParserService.#defaultService().parseEntries(
            entries,
            options
        )
    }

    /**
     * Parses one file through the default parser service.
     * @param {string} fileName Source file name.
     * @param {ArrayBuffer} buffer Source bytes.
     * @returns {object}
     */
    static parseArrayBuffer(fileName, buffer) {
        return EcadParserService.#defaultService().parseArrayBuffer(
            fileName,
            buffer
        )
    }

    /**
     * Normalizes one source path for cross-platform comparisons.
     * @param {string | undefined} fileName Source path.
     * @returns {string}
     */
    static #normalizePath(fileName) {
        return String(fileName || '')
            .replace(/\\+/gu, '/')
            .replace(/\/+/gu, '/')
    }

    /**
     * Normalizes the common toolkit worker option. Direct callers retain auto
     * mode while an existing outer worker can explicitly disable nesting.
     * @param {unknown} worker Worker option candidate.
     * @returns {boolean | 'auto'}
     * @throws {TypeError} When the option is not part of the common toolkit contract.
     */
    static #resolveWorkerMode(worker) {
        if (worker === undefined) return 'auto'
        if (worker === true || worker === false || worker === 'auto') {
            return worker
        }
        throw new TypeError("worker must be true, false, or 'auto'.")
    }

    /**
     * Returns a lazily-created default service.
     * @returns {EcadParserService}
     */
    static #defaultService() {
        if (!globalThis.__ecadForgeParserService) {
            globalThis.__ecadForgeParserService = new EcadParserService()
        }

        return globalThis.__ecadForgeParserService
    }

    /**
     * Normalizes raw parser entries and attaches file-role metadata.
     * @param {{ name: string, buffer: ArrayBuffer }[]} entries Source entries.
     * @returns {{ name: string, buffer: ArrayBuffer, role: { sourceFormat: string, fileType: string } }[]}
     */
    static #normalizeEntries(entries) {
        return (entries || [])
            .map((entry) => {
                const buffer = entry?.buffer
                return {
                    name: String(entry?.name || ''),
                    buffer,
                    role: EcadParserService.#resolveParserRole(
                        entry?.name,
                        buffer
                    )
                }
            })
            .filter(
                (entry) =>
                    entry.name &&
                    entry.buffer &&
                    entry.role &&
                    EcadParserService.#isVisibleProjectPath(entry.name)
            )
    }

    /**
     * Converts app intake entries to the shared project-loader input shape.
     * @param {{ name: string, buffer: ArrayBuffer }[]} entries App entries.
     * @returns {{ name: string, data: ArrayBuffer }[]} Common project entries.
     */
    static #projectEntries(entries) {
        return entries.map((entry) => ({
            name: entry.name,
            data: entry.buffer
        }))
    }

    /**
     * Resolves parser roles, including companion assets that provide project
     * context during batch parsing.
     * @param {string} fileName Source file name.
     * @param {ArrayBuffer} [buffer] Source bytes for content sniffing.
     * @returns {{ sourceFormat: string, fileType: string } | null}
     */
    static #resolveParserRole(fileName, buffer = null) {
        const nativeRole = EcadFormatRegistry.resolveNativeRole(fileName)
        if (nativeRole) {
            return nativeRole
        }

        const companionFormat =
            EcadFormatRegistry.resolveCompanionFormat(fileName)
        if (companionFormat === 'altium-project') {
            return { sourceFormat: 'altium', fileType: 'prjpcb' }
        }

        if (companionFormat === 'kicad-library') {
            return { sourceFormat: 'kicad', fileType: 'kicad-library' }
        }

        if (MODEL_COMPANION_FORMATS.has(companionFormat)) {
            return { sourceFormat: 'companion', fileType: companionFormat }
        }

        if (EcadParserService.#looksLikeGerberFabricationText(buffer)) {
            return { sourceFormat: 'gerber', fileType: 'fabrication-text' }
        }

        return null
    }

    /**
     * Returns true when unknown-name bytes look like Gerber or Excellon input.
     * @param {ArrayBuffer | null | undefined} buffer Source bytes.
     * @returns {boolean}
     */
    static #looksLikeGerberFabricationText(buffer) {
        if (!(buffer instanceof ArrayBuffer)) {
            return false
        }

        const sample = new TextDecoder('utf-8').decode(
            new Uint8Array(buffer).slice(0, 4096)
        )
        return /%FS|%MO|%AD|G04|M48|T\d+C[0-9.]+/iu.test(sample)
    }

    /**
     * Returns true when a project path is visible user source, not metadata.
     * @param {string} fileName Source path.
     * @returns {boolean}
     */
    static #isVisibleProjectPath(fileName) {
        const parts = EcadParserService.#normalizePath(fileName)
            .split('/')
            .filter(Boolean)

        if (!parts.length) {
            return false
        }

        return !parts.some((part) => {
            return (
                part === '__MACOSX' ||
                part.startsWith('.') ||
                part.startsWith('._')
            )
        })
    }

    /**
     * Resolves parsed documents from a toolkit result.
     * @param {object} result Parser result.
     * @returns {object[]}
     */
    static #documentsFromResult(result) {
        return Array.isArray(result?.documents) ? result.documents : []
    }

    /**
     * Resolves entries that should be handled by the Gerber package loader.
     * @param {{ name: string, buffer: ArrayBuffer, role: { sourceFormat: string, fileType: string } }[]} entries Normalized entries.
     * @param {{ supports?: (entries: { name: string, data: ArrayBuffer }[]) => boolean }} gerberProjectLoader Gerber project loader.
     * @returns {{ name: string, buffer: ArrayBuffer, role: { sourceFormat: string, fileType: string } }[]}
     */
    static #resolveGerberEntries(entries, gerberProjectLoader) {
        const directEntries = entries.filter(
            (entry) => entry.role?.sourceFormat === 'gerber'
        )
        const zipEntries = entries.filter(
            (entry) => entry.role?.fileType === 'zip'
        )
        const gerberZipEntries = zipEntries.filter((entry) =>
            EcadParserService.#canLoadGerberEntries(gerberProjectLoader, [
                entry
            ])
        )

        return [...directEntries, ...gerberZipEntries]
    }

    /**
     * Checks whether the Gerber loader accepts a set of entries.
     * @param {{ supports?: (entries: { name: string, data: ArrayBuffer }[]) => boolean }} gerberProjectLoader Gerber project loader.
     * @param {{ name: string, buffer: ArrayBuffer }[]} entries Candidate entries.
     * @returns {boolean}
     */
    static #canLoadGerberEntries(gerberProjectLoader, entries) {
        if (typeof gerberProjectLoader?.supports !== 'function') {
            return false
        }

        return Boolean(
            gerberProjectLoader.supports(
                EcadParserService.#projectEntries(entries)
            )
        )
    }

    /**
     * Routes model companions through every active project owner.
     * @param {object[]} projectEntries Native project entries.
     * @param {object[]} companions Generic model companion entries.
     * @returns {object[]} Project entries with model companions.
     */
    static #withModelCompanions(projectEntries, companions) {
        return projectEntries.length
            ? [...projectEntries, ...companions]
            : projectEntries
    }

    /**
     * Deduplicates canonical assets retained by overlapping project groups.
     * @param {object[]} assets Canonical project assets.
     * @returns {object[]} Stable unique assets.
     */
    static #uniqueAssets(assets) {
        const unique = new Map()
        for (const asset of assets) {
            const key = [
                String(asset?.kind || ''),
                String(asset?.name || ''),
                String(asset?.source?.entryName || '')
            ].join('\u0000')
            const previous = unique.get(key)
            const previousHasPayload =
                previous?.data !== null && previous?.data !== undefined
            const nextHasPayload =
                asset?.data !== null && asset?.data !== undefined
            if (!previous || (!previousHasPayload && nextHasPayload)) {
                unique.set(key, asset)
            }
        }
        return [...unique.values()]
    }
}
