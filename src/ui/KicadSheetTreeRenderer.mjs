import { UiIcon } from '../UiIcon.mjs'
import { EcadDocumentType } from '../core/ecad/EcadDocumentType.mjs'
import { AppViewSupport } from './AppViewSupport.mjs'
import { UiText } from './UiText.mjs'

/** @typedef {{entry: {id: string, documentModel: object}, children: SheetNode[], path: string[], selected: boolean}} SheetNode */

/** Renders the project panel's linked drawings as a nested disclosure list. */
export class KicadSheetTreeRenderer {
    /**
     * @param {SheetNode[]} nodes Siblings in schematic order.
     * @param {(key: string) => string} translate Translation lookup.
     * @returns {string} A list with every branch open initially.
     */
    static render(nodes, translate) {
        const files = nodes.map(
            ({ entry }) =>
                EcadDocumentType.fileName(entry.documentModel) ||
                translate('summary.document')
        )
        const labels = this.#labels(files)
        const items = nodes.map((node, index) => {
            const path = AppViewSupport.escapeHtml(JSON.stringify(node.path))
            const label = labels[index]
            const branch = node.children.length > 0
            return (
                '<li>' +
                (branch ? this.#toggle(path, label, translate) : '') +
                this.#document(node, path, files[index], label) +
                (branch ? this.render(node.children, translate) : '') +
                '</li>'
            )
        })
        return (
            '<ul class="viewer-sheet-tree" role="list">' +
            items.join('') +
            '</ul>'
        )
    }

    /**
     * Hide archive prefixes but retain the distinguishing folders for siblings
     * with the same basename. The tooltip always contains the original path.
     * @param {string[]} files Full paths.
     * @returns {string[]} Visible file labels in input order.
     */
    static #labels(files) {
        const parts = files.map((name) => name.split(/[\\/]/u))
        const groups = new Map()
        for (const path of parts) {
            const name = path.at(-1)
            if (!groups.has(name)) groups.set(name, [])
            groups.get(name).push(path)
        }
        for (const siblings of groups.values()) {
            let start = 0
            while (
                siblings.every(
                    (path) =>
                        start < path.length - 1 &&
                        path[start] === siblings[0][start]
                )
            ) {
                start++
            }
            for (const path of siblings) path.splice(0, start)
        }
        return parts.map((path) => path.join('/'))
    }

    /**
     * @param {string} path HTML-escaped path of document ids.
     * @param {string} file Visible file label.
     * @param {(key: string) => string} translate Translation lookup.
     * @returns {string} An independent disclosure control for this branch.
     */
    static #toggle(path, file, translate) {
        const title = AppViewSupport.escapeHtml(
            UiText.format(translate, 'sidebar.toggleSheets', { file })
        )
        return (
            '<button type="button" class="viewer-sheet-tree__toggle" data-sheet-toggle="' +
            path +
            '" aria-expanded="true" aria-label="' +
            title +
            '" title="' +
            title +
            '">' +
            UiIcon.render('chevron-right', 'icon', 16) +
            '</button>'
        )
    }

    /**
     * @param {SheetNode} node Document at this position in the tree.
     * @param {string} path HTML-escaped path of document ids.
     * @param {string} file Full file path.
     * @param {string} label Visible file label.
     * @returns {string} Document button selecting this particular branch.
     */
    static #document(node, path, file, label) {
        return (
            '<button class="viewer-sidebar__row viewer-sidebar__row--button viewer-sheet-tree__document' +
            (node.selected ? ' is-active' : '') +
            '" type="button" data-document-id="' +
            AppViewSupport.escapeHtml(node.entry.id) +
            '" aria-pressed="' +
            node.selected +
            '" data-sheet-path="' +
            path +
            '" title="' +
            AppViewSupport.escapeHtml(file) +
            '">' +
            UiIcon.render('circuit-capacitor', 'icon', 17) +
            '<strong>' +
            AppViewSupport.escapeHtml(label) +
            '</strong></button>'
        )
    }
}
