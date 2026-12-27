import path from 'node:path'

// Smaller modules finish quickly enough to keep the parallel browser requests.
const LARGE_MODULE_BYTES = 256 * 1024

/**
 * Plans the large requests of a built release. On slow connections the shared
 * host can drop all transfers on one HTTP/2 connection together.
 */
export class StaticModuleDownloads {
    #outputs

    /**
     * @param {import('esbuild').Metafile} graph Final release after code splitting.
     */
    constructor(graph) {
        this.#outputs = graph.outputs
    }

    /**
     * Visits static dependencies before their importers. A lazy dependency
     * only participates when it is itself the requested entry.
     * @param {string} entry Output path.
     * @param {Set<string>} [seen] Includes modules still being visited in a cycle.
     * @returns {string[]} Modules in dependency order, including the entry.
     */
    staticModules(entry, seen = new Set()) {
        const output = this.#outputs[entry]
        if (!output || seen.has(entry)) return []
        seen.add(entry)
        const files = []
        for (const dependency of output.imports) {
            if (
                dependency.kind === 'import-statement' &&
                !dependency.external
            ) {
                files.push(...this.staticModules(dependency.path, seen))
            }
        }
        files.push(entry)
        return files
    }

    /**
     * @param {string} entry Output path.
     * @param {Set<string>} [seen] Previously visited files.
     * @returns {string[]} Large modules in dependency order.
     */
    largeModules(entry, seen = new Set()) {
        return this.staticModules(entry, seen).filter(
            (file) => this.#outputs[file].bytes >= LARGE_MODULE_BYTES
        )
    }

    /**
     * Finds the large parts of a lazy entry without importing it on the page.
     * @param {string} input Entry source relative to the release root.
     * @returns {string[]} Output paths in dependency order.
     */
    largeEntryModules(input) {
        const entry = Object.keys(this.#outputs).find(
            (file) => this.#outputs[file].entryPoint === input
        )
        return entry ? this.largeModules(entry) : []
    }

    /**
     * Load large shared chunks one at a time when a lazy reader is requested.
     * Native imports share the worker's module map and keep the original
     * entry's namespace and error handling. No request runs at build or boot.
     * @param {string} file Path of the output that asks for a lazy module.
     * @param {string} source Minified esbuild output.
     * @returns {string}
     */
    orderImports(file, source) {
        const output = this.#outputs[file]
        if (!output?.imports.some((item) => item.kind === 'dynamic-import')) {
            return source
        }
        const loaded = new Set()
        this.largeModules(file, loaded)
        const replacements = new Map()
        for (const item of output.imports) {
            if (item.kind !== 'dynamic-import' || item.external) continue
            const modules = this.largeModules(item.path, new Set(loaded))
            if (modules.length < 2) continue
            const requests = modules.filter((name) => name !== item.path)
            requests.push(item.path)
            const calls = requests.map((name) => {
                const relative = path.posix.relative(
                    path.posix.dirname(file),
                    name
                )
                const url = relative.startsWith('../')
                    ? relative
                    : './' + relative
                return 'import(' + JSON.stringify(url) + ')'
            })
            replacements.set(
                calls.at(-1),
                calls.reduce((start, next) => start + '.then(()=>' + next + ')')
            )
        }
        if (!replacements.size) return source
        // A shared dependency may itself have a lazy entry. Only change
        // original calls, never an import just inserted into another chain.
        const missing = new Set(replacements.keys())
        source = source.replace(/\bimport\("[^"\n]+"\)/g, (call) => {
            missing.delete(call)
            return replacements.get(call) || call
        })
        if (missing.size) {
            throw new Error(
                file + ' has no generated import for ' + [...missing].join(', ')
            )
        }
        return source
    }
}
