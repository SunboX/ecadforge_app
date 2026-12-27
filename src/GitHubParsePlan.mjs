import { EcadFormatRegistry } from './core/ecad/EcadFormatRegistry.mjs'
import { EcadDocumentType } from './core/ecad/EcadDocumentType.mjs'
import { KicadProjectDrawingSheet } from 'kicad-toolkit/extensions'

/**
 * Builds prioritized parser batches for GitHub project deep links.
 */
export class GitHubParsePlan {
    /**
     * Builds initial and deferred parser entry batches.
     * @param {{ name?: string, buffer?: ArrayBuffer }[]} entries Source entries.
     * @param {string} preferredDocumentPath Requested document path.
     * @returns {{ initialEntries: object[], deferredEntries: object[], prioritized: boolean }}
     */
    static build(entries, preferredDocumentPath) {
        const sourceEntries = Array.isArray(entries) ? entries : []
        const preferredEntry = GitHubParsePlan.#findPreferredEntry(
            sourceEntries,
            preferredDocumentPath
        )
        if (
            !preferredEntry ||
            EcadFormatRegistry.isProjectContext(preferredEntry.name)
        ) {
            return {
                initialEntries: sourceEntries,
                deferredEntries: [],
                prioritized: false
            }
        }

        const projectEntries = sourceEntries.filter((entry) =>
            EcadFormatRegistry.isProjectContext(entry.name)
        )
        const roots = new Set(
            projectEntries
                .filter((entry) => /\.kicad_pro$/iu.test(entry.name))
                .flatMap((entry) =>
                    KicadProjectDrawingSheet.embeddedRoots(
                        entry.buffer,
                        entry.name
                    )
                )
        )
        const rootEntries = sourceEntries.filter((entry) =>
            roots.has(entry.name)
        )
        const initialEntries = GitHubParsePlan.#dedupeEntries([
            ...projectEntries,
            preferredEntry,
            ...(/\.kicad_sch$/iu.test(preferredEntry.name) ? rootEntries : [])
        ])
        const initialKeys = new Set(
            initialEntries.map((entry) =>
                GitHubParsePlan.#normalizePath(entry?.name)
            )
        )
        const remaining = sourceEntries.filter(
            (entry) =>
                !initialKeys.has(GitHubParsePlan.#normalizePath(entry?.name))
        )
        const deferredEntries = remaining.length
            ? GitHubParsePlan.#dedupeEntries([
                  ...projectEntries,
                  ...remaining,
                  ...(remaining.some((entry) =>
                      /\.kicad_sch$/iu.test(entry.name)
                  )
                      ? rootEntries
                      : [])
              ])
            : []

        return {
            initialEntries,
            deferredEntries,
            prioritized: deferredEntries.length > 0
        }
    }

    /**
     * Removes documents that are already present in app state.
     * @param {{ documents?: object[], assets?: object[], diagnostics?: object[], project?: object | null }} parseResult Parser result.
     * @param {{ documentModel?: object }[]} existingDocuments Existing state documents.
     * @returns {{ documents: object[], assets: object[], diagnostics: object[], project: object | null }}
     */
    static filterNewDocuments(parseResult, existingDocuments) {
        const existingPaths = new Set(
            (existingDocuments || [])
                .map((entry) =>
                    GitHubParsePlan.#normalizePath(
                        EcadDocumentType.fileName(entry?.documentModel)
                    )
                )
                .filter(Boolean)
        )

        return {
            documents: (parseResult?.documents || []).filter((document) => {
                const path = GitHubParsePlan.#normalizePath(
                    EcadDocumentType.fileName(document)
                )
                return !path || !existingPaths.has(path)
            }),
            assets: Array.isArray(parseResult?.assets)
                ? parseResult.assets
                : [],
            diagnostics: Array.isArray(parseResult?.diagnostics)
                ? parseResult.diagnostics
                : [],
            project: parseResult?.project || null
        }
    }

    /**
     * Finds the requested document entry by normalized path.
     * @param {object[]} entries Source entries.
     * @param {string} preferredDocumentPath Requested document path.
     * @returns {object | null}
     */
    static #findPreferredEntry(entries, preferredDocumentPath) {
        const preferredPath = GitHubParsePlan.#normalizePath(
            preferredDocumentPath
        )
        if (!preferredPath) return null

        return (
            entries.find(
                (entry) =>
                    GitHubParsePlan.#normalizePath(entry?.name) ===
                    preferredPath
            ) ||
            entries.find((entry) =>
                GitHubParsePlan.#pathsMatch(
                    GitHubParsePlan.#normalizePath(entry?.name),
                    preferredPath
                )
            ) ||
            null
        )
    }

    /**
     * Returns true when two normalized paths describe the same entry.
     * @param {string} entryPath Source entry path.
     * @param {string} preferredPath Requested path.
     * @returns {boolean}
     */
    static #pathsMatch(entryPath, preferredPath) {
        return (
            entryPath === preferredPath ||
            entryPath.endsWith('/' + preferredPath) ||
            preferredPath.endsWith('/' + entryPath)
        )
    }

    /**
     * Deduplicates entries by normalized path while preserving order.
     * @param {object[]} entries Source entries.
     * @returns {object[]}
     */
    static #dedupeEntries(entries) {
        const seen = new Set()
        const deduped = []

        for (const entry of entries || []) {
            const path = GitHubParsePlan.#normalizePath(entry?.name)
            if (!path || seen.has(path)) continue
            seen.add(path)
            deduped.push(entry)
        }

        return deduped
    }

    /**
     * Normalizes a project-relative path for comparisons.
     * @param {unknown} value Path-like value.
     * @returns {string}
     */
    static #normalizePath(value) {
        return String(value || '')
            .trim()
            .replaceAll('\\', '/')
            .replace(/\/+/gu, '/')
            .toLowerCase()
    }
}
