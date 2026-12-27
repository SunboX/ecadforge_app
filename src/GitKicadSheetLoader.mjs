import { GitKicadProjectFiles } from './GitKicadProjectFiles.mjs'
import { KicadSheetPath } from './KicadSheetPath.mjs'

// A single untrusted project cannot start an unbounded number of requests.
const PARALLEL = 6

/** Follows schematic references at a fixed Git host, repository and revision. */
export class GitKicadSheetLoader {
    /**
     * All sheets of a project travel together, even when the board is deferred.
     * @param {(file: object) => Promise<object|null>} read Read one descriptor.
     * @param {object[]} files Descriptors of the current batch, including missing files.
     * @param {import('./GitFileFetcher.mjs').GitFileFetcher} fetcher Git file reader.
     * @returns {Promise<object[]>} Entries with each reachable sheet included once.
     */
    static async load(read, files, fetcher) {
        const sheets = files.filter((file) =>
            /\.kicad_sch$/iu.test(file.fileName)
        )
        if (!sheets.length)
            return (await Promise.all(files.map(read))).filter(Boolean)
        const entries = []
        for (let at = 0; at < files.length; at += PARALLEL) {
            const group = files.slice(at, at + PARALLEL)
            const batch = await Promise.all(group.map(read))
            entries.push(...batch.filter(Boolean))
        }
        const budget = GitKicadProjectFiles.MAX_SHEETS - sheets.length
        const first = sheets[0]
        const { base, path } = GitKicadProjectFiles.location(first.rawUrl)
        const prefix = path.join('/').slice(0, -first.fileName.length)
        const projectName = prefix + (first.projectName || first.fileName)
        const seen = new Set(sheets.map((file) => prefix + file.fileName))
        const queue = []
        const children = []
        let rebase = false

        /** @param {string} name Repository path. @param {ArrayBuffer} buffer Contents. */
        const discover = (name, buffer) => {
            if (queue.length >= budget) return
            for (const child of KicadSheetPath.children(
                buffer,
                name,
                projectName
            )) {
                if (seen.has(child)) continue
                seen.add(child)
                queue.push(child)
                if (queue.length >= budget) break
            }
        }
        for (const entry of entries) {
            if (seen.has(prefix + entry.name))
                discover(prefix + entry.name, entry.buffer)
        }
        for (let start = 0; start < queue.length; ) {
            const group = queue.slice(start, start + PARALLEL)
            start += group.length
            const batch = await Promise.all(
                group.map(async (name) => {
                    try {
                        const url =
                            base +
                            name.split('/').map(encodeURIComponent).join('/')
                        const buffer = await fetcher.fetchArrayBuffer(url, true)
                        return { name, buffer }
                    } catch {
                        // A missing child leaves the parent and its other links usable.
                        return null
                    }
                })
            )
            for (const child of batch) {
                if (!child) continue
                if (!child.name.startsWith(prefix)) rebase = true
                children.push(child)
                discover(child.name, child.buffer)
            }
        }
        if (!children.length) return entries

        // Preserve existing share links unless a sheet lives beside the project
        // directory. Then all names need a common repository-relative base.
        if (rebase) {
            for (const entry of entries) entry.name = prefix + entry.name
        } else {
            for (const child of children)
                child.name = child.name.slice(prefix.length)
        }
        const after =
            entries.findLastIndex((entry) =>
                /\.kicad_sch$/iu.test(entry.name)
            ) + 1
        entries.splice(after, 0, ...children)
        return entries
    }
}
