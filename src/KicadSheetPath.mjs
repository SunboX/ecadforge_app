import { ArchiveEntryPath } from 'circuitjson-toolkit/project'
import {
    KicadProjectMetadataParser,
    SExpressionParser,
    SExpressionTree
} from 'kicad-toolkit/extensions'

const decoder = new TextDecoder()

/** Maps links to file names within one repository, folder or archive. */
export class KicadSheetPath {
    /**
     * @param {string} parentName File containing the reference.
     * @param {string} sheetFile KiCad sheet file property.
     * @param {string} [projectName] Project file for KIPRJMOD.
     * @returns {string} Normalized input name or an empty string for unsafe links.
     */
    static resolve(parentName, sheetFile, projectName = '') {
        if (typeof sheetFile !== 'string') return ''
        const path = sheetFile.trim().replaceAll('\\', '/')
        const projectPrefix = '${KIPRJMOD}/'
        const anchored = path.startsWith(projectPrefix)
        const relative = anchored ? path.slice(projectPrefix.length) : path
        if (
            !/\.kicad_sch$/iu.test(relative) ||
            /^[~/]|[\p{Cc}:?#$%]/u.test(relative)
        )
            return ''
        const source = anchored ? projectName : parentName
        const base = String(source || '').replaceAll('\\', '/')
        try {
            return ArchiveEntryPath.normalize(
                base.slice(0, base.lastIndexOf('/') + 1) + relative
            )
        } catch {
            return ''
        }
    }

    /**
     * Reads declared top-level sheets even when no worksheet is embedded.
     * @param {ArrayBuffer} buffer Project metadata.
     * @param {string} projectName Project file in the input.
     * @returns {string[]} Root paths in project order.
     */
    static roots(buffer, projectName) {
        try {
            const metadata = KicadProjectMetadataParser.parse(
                decoder.decode(buffer)
            )
            if (metadata.topLevelSheets.length) {
                const roots = metadata.topLevelSheets.map((row) =>
                    this.resolve(projectName, row?.filename, projectName)
                )
                return [...new Set(roots.filter(Boolean))]
            }
        } catch {
            // The project parser reports malformed metadata separately.
        }
        return [projectName.replace(/\.kicad_pro$/iu, '.kicad_sch')]
    }

    /**
     * Only direct sheet nodes can initiate a read. Names in notes, library
     * symbols and instance tables are not file references.
     * @param {ArrayBuffer} buffer Schematic bytes.
     * @param {string} parentName Path of the sheet being read.
     * @param {string} [projectName] Project file for KIPRJMOD.
     * @returns {string[]} Unique direct children in source order.
     */
    static children(buffer, parentName, projectName = '') {
        const paths = new Set()
        try {
            const source = decoder.decode(buffer)
            // Leaf sheets need no second syntax tree during discovery.
            if (!/sheet ?file/iu.test(source)) return []
            const root = SExpressionParser.parse(source)
            if (SExpressionTree.nodeName(root) !== 'kicad_sch') return []
            for (const sheet of SExpressionTree.children(root, 'sheet')) {
                const properties =
                    SExpressionTree.caseInsensitiveProperties(sheet)
                const file =
                    properties.get('sheetfile') || properties.get('sheet file')
                const path = this.resolve(parentName, file?.value, projectName)
                if (path) paths.add(path)
            }
        } catch {
            // Discovery must not prevent the regular parser reporting a bad file.
        }
        return [...paths]
    }
}
