import { KicadProjectDrawingSheet } from 'kicad-toolkit/extensions'
import { KicadSheetPath } from './KicadSheetPath.mjs'
import { GitSourceError } from './GitSourceError.mjs'

/** Plans KiCad project files under the selected repository and revision. */
export class GitKicadProjectFiles {
    /** Upper bound on declared and recursively discovered hosted sheets together. */
    static MAX_SHEETS = 512

    /**
     * @param {string} rawUrl Normalized raw file URL.
     * @returns {{ base: string, path: string[] }} Fixed revision URL and decoded file path.
     */
    static location(rawUrl) {
        const url = new URL(rawUrl)
        const parts = url.pathname.slice(1).split('/')
        const start =
            url.hostname === 'gitlab.com'
                ? parts.indexOf('-') + 3
                : parts[2] === 'refs' && ['heads', 'tags'].includes(parts[3])
                  ? 5
                  : 3
        const path = parts.slice(start).map(decodeURIComponent)
        if (
            !path.length ||
            path.some((part) => !part || /[/\\\p{Cc}]/u.test(part))
        ) {
            throw new GitSourceError('sourceFormat')
        }

        return {
            base: url.origin + '/' + parts.slice(0, start).join('/') + '/',
            path
        }
    }

    /**
     * Keep the ref outside the project namespace. A worksheet or root sheet
     * above the project directory requires repository-relative names.
     * @param {string} rawUrl Normalized GitHub or GitLab manifest URL.
     * @param {ArrayBuffer} buffer Project metadata.
     * @param {string} [preferredDocument] Linked sheet or board.
     * @returns {object[]} File descriptors for the source loader.
     */
    static build(rawUrl, buffer, preferredDocument = '') {
        const { base, path } = this.location(rawUrl)
        const project = path.at(-1)
        const repositoryPath = path.join('/')
        const directory = repositoryPath.slice(0, -project.length)
        const layout = KicadProjectDrawingSheet.relativePath(
            buffer,
            repositoryPath
        )
        const roots = KicadSheetPath.roots(buffer, repositoryPath).slice(
            0,
            this.MAX_SHEETS
        )
        const rebase =
            Boolean(layout && !layout.startsWith(directory)) ||
            roots.some((name) => !name.startsWith(directory))
        const prefix = rebase ? '' : directory
        const fileName = repositoryPath.slice(prefix.length)
        const stem = fileName.replace(/\.kicad_pro$/iu, '')
        const worksheet = layout.slice(prefix.length)
        const files = []
        const child = GitKicadProjectFiles.#preferredSheet(
            preferredDocument,
            path,
            rebase
        )
        const schematics = roots.map((name) => name.slice(prefix.length))
        if (
            child &&
            !schematics.some(
                (sheet) => sheet.toLowerCase() === child.toLowerCase()
            )
        ) {
            files.push({ fileName: child, optional: true })
        }
        for (const sheet of schematics) {
            if (files.length >= this.MAX_SHEETS) break
            files.push({
                fileName: sheet,
                optional: Boolean(child && child !== sheet) || roots.length > 1
            })
        }
        files.push({ fileName: stem + '.kicad_pcb', optional: true })
        if (worksheet) files.push({ fileName: worksheet, worksheet: true })

        for (const file of files) {
            const segments = file.fileName.split('/')
            if (
                segments.some((part) => !part || part === '.' || part === '..')
            ) {
                throw new GitSourceError('sourceFormat')
            }
            file.rawUrl =
                base +
                (prefix + file.fileName)
                    .split('/')
                    .map(encodeURIComponent)
                    .join('/')
            file.projectName = fileName
            file.restrictRedirects = true
        }
        return [{ rawUrl, fileName, buffer }, ...files]
    }

    /**
     * A deep link may name a child instead of the root. Resolve it only inside
     * the selected project, accepting either the project or repository prefix.
     * @param {string} preferredDocument Requested document.
     * @param {string[]} path Repository path of the project.
     * @param {boolean} rebase Whether entry names start at repository root.
     * @returns {string} Relative schematic path, if safe.
     */
    static #preferredSheet(preferredDocument, path, rebase) {
        const name = String(preferredDocument).replaceAll('\\', '/')
        if (
            !/\.kicad_sch$/iu.test(name) ||
            /^~|[\p{Cc}:?#$%]/u.test(name) ||
            name
                .split('/')
                .some((part) => !part || part === '.' || part === '..')
        )
            return ''
        const folder = path.slice(0, -1).join('/') + '/'
        const relative = name.startsWith(folder)
            ? name.slice(folder.length)
            : name
        return rebase ? folder + relative : relative
    }
}
