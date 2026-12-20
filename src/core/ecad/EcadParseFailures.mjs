import { ArchiveEntryPath } from 'circuitjson-toolkit/project'
import { EcadDocumentType } from './EcadDocumentType.mjs'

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
     * A loader that names the entries it could not open lists them in
     * `details.diagnostics` of its error; otherwise the group failed as a
     * whole.
     * @param {string[]} fileNames Names of the group entries.
     * @param {string} label Name of the group when it has no entry.
     * @param {unknown} error Loader failure.
     * @returns {{ severity: 'error', fileName: string, opened: false, code?: string, message: string }[]} File failures.
     */
    static fromError(fileNames, label, error) {
        const rows = Array.isArray(error?.details?.diagnostics)
            ? error.details.diagnostics.filter(
                  (row) => row?.severity === 'error' && row.message
              )
            : []
        const fallbackName = fileNames[0] || label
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
                error?.code
            )
        ]
    }

    /**
     * Marks the entries a loader could not open among the diagnostics of a
     * loaded project. Such an entry is named by an error diagnostic and gave
     * no document of its own; every other diagnostic stays as it is.
     * @param {string[]} fileNames Names of the group entries.
     * @param {{ diagnostics?: object[] }} result Loaded project.
     * @param {object[]} documents Documents of the project.
     * @returns {object[]} Project diagnostics with every failed entry as a file failure.
     */
    static fromResult(fileNames, result, documents) {
        const entries = new Set(fileNames.map(EcadParseFailures.#path))
        const opened = new Set(
            documents.map((document) =>
                EcadParseFailures.#path(EcadDocumentType.fileName(document))
            )
        )
        const rows = Array.isArray(result?.diagnostics)
            ? result.diagnostics
            : []

        return rows.map((row) => {
            const path = EcadParseFailures.#path(row?.source)
            const failed =
                row?.severity === 'error' &&
                Boolean(path) &&
                entries.has(path) &&
                !opened.has(path)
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
     * @returns {{ severity: 'error', fileName: string, opened: false, code?: string, message: string }} File failure.
     */
    static create(fileName, reason, code) {
        return {
            severity: 'error',
            fileName,
            opened: false,
            ...(code ? { code: String(code) } : {}),
            message: 'Failed to parse ' + fileName + ': ' + reason
        }
    }

    /**
     * Returns the file failures among parse diagnostics.
     * @param {unknown} diagnostics Parse diagnostics.
     * @returns {{ fileName: string, message: string }[]} File failures in batch order.
     */
    static of(diagnostics) {
        return (Array.isArray(diagnostics) ? diagnostics : []).filter(
            (diagnostic) =>
                diagnostic?.opened === false &&
                diagnostic.severity === 'error' &&
                typeof diagnostic.fileName === 'string' &&
                Boolean(diagnostic.fileName)
        )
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
     * Normalizes an entry path the way the toolkit project loaders do.
     * @param {unknown} name Entry name.
     * @returns {string} Normalized path, or the name when it is no path.
     */
    static #path(name) {
        const text = String(name || '')
        try {
            return ArchiveEntryPath.normalize(text)
        } catch {
            return text
        }
    }
}
