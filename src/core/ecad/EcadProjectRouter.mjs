import { EcadArchiveFiles } from './EcadArchiveFiles.mjs'
import { EcadFormatRegistry } from './EcadFormatRegistry.mjs'
import { EcadParseFailures } from './EcadParseFailures.mjs'
import { EcadProjectPath } from './EcadProjectPath.mjs'

// An element array names the type of its first elements within these bytes.
const ELEMENT_ARRAY_SAMPLE_BYTES = 4096

/**
 * Sorts the entries of a batch into one project per toolkit. A file goes to the
 * toolkit of its format. A ZIP archive goes to every toolkit that finds a
 * document among the files inside, so an archive with files of several formats
 * opens all of them. 3D models and their materials accompany every project.
 */
export class EcadProjectRouter {
    /**
     * Sorts a batch. The toolkits receive archives as they are. Only the
     * CircuitJSON files of an archive are unpacked here, because the
     * CircuitJSON toolkit expects its host to do that.
     * @param {{ name: string, buffer: ArrayBuffer, role: { sourceFormat: string } }[]} entries Batch entries with their file roles.
     * @param {Record<string, { supports?: (entries: { name: string, data: ArrayBuffer }[]) => boolean }>} archiveLoaders Project loaders that read archives, by source format.
     * @returns {{ projects: Record<string, { name: string, buffer: ArrayBuffer }[]>, diagnostics: object[] }} Entries of each project and the files that belong to none.
     */
    static route(entries, archiveLoaders) {
        const projects = { altium: [], circuitjson: [], gerber: [], kicad: [] }
        const models = []
        const diagnostics = []
        const withoutDocument = []
        const names = new Set(
            entries.map((entry) => EcadProjectPath.normalize(entry.name))
        )

        for (const entry of entries) {
            const format = entry.role.sourceFormat
            if (format === 'companion') models.push(entry)
            if (format !== 'archive') {
                projects[format]?.push(entry)
                continue
            }

            const owners = EcadProjectRouter.#owners(entry, archiveLoaders)
            for (const owner of owners) projects[owner].push(entry)
            try {
                const files = EcadArchiveFiles.list(entry)
                const elementArrays = files.filter(
                    EcadProjectRouter.#isElementArray
                )
                if (elementArrays.length) {
                    projects.circuitjson.push(
                        ...EcadProjectRouter.#unpack(
                            elementArrays,
                            names,
                            diagnostics,
                            'error'
                        ),
                        ...EcadProjectRouter.#unpackModels(
                            files,
                            names,
                            diagnostics
                        )
                    )
                } else if (!owners.length) {
                    withoutDocument.push({ archive: entry, files })
                }
            } catch (error) {
                // A toolkit that takes the archive reports the reason itself.
                if (!owners.length) {
                    diagnostics.push(
                        EcadParseFailures.create(
                            entry.name,
                            error.message,
                            error.code
                        )
                    )
                }
            }
        }

        const holdsDocument = Object.values(projects).some(
            (project) => project.length
        )
        for (const { archive, files } of withoutDocument) {
            const archiveModels = holdsDocument
                ? EcadProjectRouter.#unpackModels(files, names, diagnostics)
                : []
            models.push(...archiveModels)
            if (!archiveModels.length) {
                diagnostics.push(EcadProjectRouter.#noDocument(archive, files))
            }
        }
        for (const project of Object.values(projects)) {
            if (project.length) project.push(...models)
        }

        return { projects, diagnostics }
    }

    /**
     * Returns the formats whose toolkits find a document in an archive.
     * @param {{ name: string, buffer: ArrayBuffer }} archive Archive entry.
     * @param {Record<string, { supports?: (entries: { name: string, data: ArrayBuffer }[]) => boolean }>} loaders Project loaders by source format.
     * @returns {string[]} Source formats.
     */
    static #owners(archive, loaders) {
        const candidates = [{ name: archive.name, data: archive.buffer }]
        return Object.keys(loaders).filter((format) => {
            const loader = loaders[format]
            return (
                typeof loader?.supports === 'function' &&
                loader.supports(candidates)
            )
        })
    }

    /**
     * Returns whether a packed file is a CircuitJSON document.
     * @param {{ name: string }} file Packed file.
     * @returns {boolean} Whether the file holds an element array.
     */
    static #isElementArray(file) {
        return (
            EcadFormatRegistry.resolveNativeRole(file.name)?.sourceFormat ===
                'circuitjson' &&
            EcadFormatRegistry.startsElementArray(
                EcadArchiveFiles.start(file, ELEMENT_ARRAY_SAMPLE_BYTES)
            )
        )
    }

    /**
     * Unpacks the 3D models of an archive and their materials. A design opens
     * without a damaged one, so that is only noted.
     * @param {{ name: string }[]} files Packed files.
     * @param {Set<string>} names Names of the files that are already there.
     * @param {object[]} diagnostics Collected diagnostics.
     * @returns {{ name: string, buffer: ArrayBuffer }[]} Unpacked models.
     */
    static #unpackModels(files, names, diagnostics) {
        return EcadProjectRouter.#unpack(
            files.filter((file) => EcadFormatRegistry.isModelFile(file.name)),
            names,
            diagnostics,
            'warning'
        )
    }

    /**
     * Unpacks files of an archive. An unpacked copy beside the archive is the
     * same file, and a damaged file does not cost the others.
     * @param {{ name: string }[]} files Packed files.
     * @param {Set<string>} names Names of the files that are already there.
     * @param {object[]} diagnostics Collected diagnostics.
     * @param {'error' | 'warning'} severity Weight of a damaged file.
     * @returns {{ name: string, buffer: ArrayBuffer }[]} Unpacked files.
     */
    static #unpack(files, names, diagnostics, severity) {
        const unpacked = []
        for (const file of files) {
            if (names.has(file.name)) continue
            names.add(file.name)
            try {
                unpacked.push(EcadArchiveFiles.read(file))
            } catch (error) {
                diagnostics.push(
                    severity === 'error'
                        ? EcadParseFailures.create(
                              file.name,
                              error.message,
                              error.code
                          )
                        : {
                              code: error.code,
                              severity,
                              message: error.message,
                              source: file.name
                          }
                )
            }
        }
        return unpacked
    }

    /**
     * Describes an archive without a document of any supported format.
     * @param {{ name: string }} archive Archive entry.
     * @param {{ name: string }[]} files Packed files.
     * @returns {object} File failure.
     */
    static #noDocument(archive, files) {
        const nested = files.find((file) =>
            EcadProjectPath.archiveFolder(file.name)
        )
        return EcadParseFailures.create(
            archive.name,
            'This archive holds no Altium, KiCad, Gerber, or CircuitJSON document.' +
                (nested
                    ? ' An archive inside it has to be unpacked first: ' +
                      nested.name.split('/').at(-1) +
                      '.'
                    : ''),
            'ERR_PROJECT_UNSUPPORTED'
        )
    }
}
