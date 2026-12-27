import { KicadProjectDrawingSheet } from 'kicad-toolkit/extensions'
import { GitSourceError } from './GitSourceError.mjs'

/** Plans KiCad project files under the selected repository and revision. */
export class GitKicadProjectFiles {
    /**
     * Keeps the ref outside the path namespace seen by the project. Only a
     * worksheet above the project directory requires repository-relative names.
     * @param {string} rawUrl Normalized GitHub or GitLab manifest URL.
     * @param {ArrayBuffer} buffer Project metadata.
     * @param {string} [preferredDocument] Linked sheet or board.
     * @returns {object[]} File descriptors for the source loader.
     */
    static build(rawUrl, buffer, preferredDocument = '') {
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

        const project = path.at(-1)
        const repositoryPath = path.join('/')
        const local = KicadProjectDrawingSheet.relativePath(buffer, project)
        const worksheet =
            local ||
            KicadProjectDrawingSheet.relativePath(buffer, repositoryPath)
        const rebase = !local && Boolean(worksheet)
        const fileName = rebase ? repositoryPath : project
        const base = parts.slice(0, rebase ? start : -1).join('/')
        const roots = KicadProjectDrawingSheet.embeddedRoots(buffer, fileName)
        const stem = fileName.replace(/\.kicad_pro$/iu, '')
        const files = []
        const child = GitKicadProjectFiles.#preferredSheet(
            preferredDocument,
            path,
            rebase
        )
        const schematics = roots.length ? roots : [stem + '.kicad_sch']
        if (
            child &&
            !schematics.some(
                (sheet) => sheet.toLowerCase() === child.toLowerCase()
            )
        ) {
            files.push({ fileName: child, optional: true })
        }
        for (const sheet of schematics) {
            files.push({
                fileName: sheet,
                embeddedRoot: roots.length > 0,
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
                url.origin +
                '/' +
                base +
                '/' +
                segments.map(encodeURIComponent).join('/')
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
