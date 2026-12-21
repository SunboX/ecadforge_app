import { EcadDocumentType } from './EcadDocumentType.mjs'
import { EcadProjectPath } from './EcadProjectPath.mjs'

// So many failures are named with their reason before the rest is counted.
const DESCRIBED_FAILURES = 3

/**
 * Names the files of a parsed batch that could not be opened. Such a file is a
 * parse diagnostic with `opened: false`, `severity: 'error'`, and the name of
 * the file in `fileName`; its message says why the file did not open. Every
 * format follows the same rule, so a batch never drops a file silently.
 */
export class EcadParseFailures {
    /**
     * Creates the failures of a source group whose loader opened no document.
     * A loader that names the files it could not open lists them in
     * `details.diagnostics` of its error; otherwise the group failed as a
     * whole, and the error itself may name the file in `source`. An archive
     * can belong to several groups, so its failure also names the group.
     * @param {string[]} fileNames Names of the group entries.
     * @param {string} label Name of the group.
     * @param {unknown} error Loader failure.
     * @returns {{ severity: 'error', fileName: string, opened: false, code?: string, message: string }[]} File failures.
     */
    static fromError(fileNames, label, error) {
        const rows = Array.isArray(error?.details?.diagnostics)
            ? error.details.diagnostics.filter(
                  (row) => row?.severity === 'error' && row.message
              )
            : []
        const fallbackName = EcadParseFailures.#holds(fileNames)(error?.source)
            ? String(error.source)
            : fileNames[0] || label
        if (rows.length) {
            return rows.map((row) =>
                EcadParseFailures.create(
                    String(row.source || fallbackName),
                    String(row.message),
                    row.code
                )
            )
        }

        return [
            EcadParseFailures.create(
                fallbackName,
                error instanceof Error && error.message
                    ? error.message
                    : 'Unknown parser error.',
                error?.code,
                EcadProjectPath.archiveFolder(fallbackName) ? label : ''
            )
        ]
    }

    /**
     * Marks the files a loader could not open among the diagnostics of a
     * loaded project. Such a file is an entry or lies in an archive among the
     * entries, is named by an error diagnostic, and gave no document of its
     * own; every other diagnostic stays as it is.
     * @param {string[]} fileNames Names of the group entries.
     * @param {{ diagnostics?: object[] }} result Loaded project.
     * @param {object[]} documents Documents of the project.
     * @returns {object[]} Project diagnostics with every failed file as a file failure.
     */
    static fromResult(fileNames, result, documents) {
        const holds = EcadParseFailures.#holds(fileNames)
        const opened = new Set(
            documents.map((document) =>
                EcadProjectPath.normalize(EcadDocumentType.fileName(document))
            )
        )
        const rows = Array.isArray(result?.diagnostics)
            ? result.diagnostics
            : []

        return rows.map((row) => {
            const failed =
                row?.severity === 'error' &&
                holds(row.source) &&
                !opened.has(EcadProjectPath.normalize(row.source))
            return failed
                ? EcadParseFailures.create(
                      String(row.source),
                      String(row.message || 'Unknown parser error.'),
                      row.code
                  )
                : row
        })
    }

    /**
     * Creates the failure of one file.
     * @param {string} fileName Name of the file.
     * @param {string} reason Why the file did not open.
     * @param {unknown} [code] Error code of the parser, when it gave one.
     * @param {string} [part] The part of the file that did not open, when others may have.
     * @returns {{ severity: 'error', fileName: string, opened: false, code?: string, message: string }} File failure.
     */
    static create(fileName, reason, code, part = '') {
        return {
            severity: 'error',
            fileName,
            opened: false,
            ...(code ? { code: String(code) } : {}),
            message:
                'Failed to parse ' +
                fileName +
                (part ? ' (' + part + ')' : '') +
                ': ' +
                reason
        }
    }

    /**
     * Returns the file failures among parse diagnostics. Several toolkits that
     * read the same archive can fail for the same reason; it is given once.
     * @param {unknown} diagnostics Parse diagnostics.
     * @returns {{ fileName: string, message: string }[]} File failures in batch order.
     */
    static of(diagnostics) {
        const failures = new Map()
        for (const diagnostic of Array.isArray(diagnostics)
            ? diagnostics
            : []) {
            if (
                diagnostic?.opened === false &&
                diagnostic.severity === 'error' &&
                typeof diagnostic.fileName === 'string' &&
                Boolean(diagnostic.fileName) &&
                !failures.has(diagnostic.message)
            ) {
                failures.set(diagnostic.message, diagnostic)
            }
        }
        return [...failures.values()]
    }

    /**
     * Describes file failures in one line: the first ones with their reason,
     * then the number of the others. A single remaining failure is described
     * as well, since naming it takes no more room than counting it.
     * @param {{ message: string }[]} failures File failures.
     * @param {(count: number) => string} [more] Text for the failures that are only counted.
     * @returns {string} Description of the failures.
     */
    static describe(failures, more = EcadParseFailures.#more) {
        const list = Array.isArray(failures) ? failures : []
        const described =
            list.length > DESCRIBED_FAILURES + 1
                ? list.slice(0, DESCRIBED_FAILURES)
                : list
        const counted = list.length - described.length

        return [
            ...described.map((failure) => failure.message),
            ...(counted ? [more(counted)] : [])
        ].join(' ')
    }

    /**
     * Counts the failures that are not described.
     * @param {number} count Number of failures.
     * @returns {string} English text.
     */
    static #more(count) {
        return count + ' more files could not be parsed.'
    }

    /**
     * Returns a check whether a name is an entry of a group or a file inside
     * an archive among its entries.
     * @param {string[]} fileNames Names of the group entries.
     * @returns {(name: unknown) => boolean} Check for one file name.
     */
    static #holds(fileNames) {
        const entries = new Set(fileNames.map(EcadProjectPath.normalize))
        const folders = fileNames
            .map(EcadProjectPath.archiveFolder)
            .filter(Boolean)
        return (name) => {
            const path = EcadProjectPath.normalize(name)
            return (
                Boolean(path) &&
                (entries.has(path) ||
                    folders.some((folder) => path.startsWith(folder + '/')))
            )
        }
    }
}
