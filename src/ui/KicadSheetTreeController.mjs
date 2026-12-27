import { DocumentRailRenderer } from './DocumentRailRenderer.mjs'
import { KicadSheetNavigation } from './KicadSheetNavigation.mjs'
import { ParentSheetButton } from './ParentSheetButton.mjs'
import { ViewerSidebarEventBinder } from './ViewerSidebarEventBinder.mjs'

/** Keeps the active sheet occurrence and disclosures across sidebar redraws. */
export class KicadSheetTreeController {
    #back
    #path = []
    #requested = null
    #collapsed = new Set()
    #select = null

    /**
     * @param {Document} documentRef Browser document.
     * @param {(key: string) => string} translate Current locale lookup.
     */
    constructor(documentRef, translate) {
        this.#back = new ParentSheetButton(documentRef, translate, () => {
            if (this.#path.length > 1) this.#open(this.#path.slice(0, -1))
        })
    }

    /**
     * @param {HTMLElement | null} rail Sidebar containing project rows.
     * @param {(id: string) => void} callback Select a session document.
     */
    bind(rail, callback) {
        this.#select = callback
        ViewerSidebarEventBinder.bindDocumentSelection(rail, (id, path) => {
            if (path?.at(-1) === id) this.#open(path)
            else callback(id)
        })
        ViewerSidebarEventBinder.bindSheetToggle(rail, (button) => {
            const key = button.getAttribute('data-sheet-toggle')
            const expand = this.#collapsed.delete(key)
            if (!expand) this.#collapsed.add(key)
            button.setAttribute('aria-expanded', String(expand))
        })
    }

    /**
     * Follow a symbol from the current branch, truncating a loop at its target.
     * @param {object} snapshot Current session.
     * @param {string} file File named by the symbol.
     * @returns {boolean} Whether the target was available.
     */
    follow(snapshot, file) {
        const id = KicadSheetNavigation.documentId(snapshot, file)
        if (!id) return false
        const index = this.#path.indexOf(id)
        this.#open(
            index < 0 ? [...this.#path, id] : this.#path.slice(0, index + 1)
        )
        return true
    }

    /**
     * @param {string[]} path Requested branch, validated against the next snapshot.
     */
    #open(path) {
        this.#requested = path
        this.#select?.(path.at(-1))
    }

    /**
     * Update the parent control even when another sidebar panel is open.
     * Only retain ids between renders, never snapshot proxies or document data.
     * @param {object} snapshot Current session.
     * @returns {object[]} The very same tree to show in the project panel.
     */
    render(snapshot) {
        if (!snapshot.documentModel) {
            this.#path = []
            this.#requested = null
            this.#collapsed.clear()
        }
        if (!snapshot.documentModel || snapshot.activeView !== 'schematic') {
            this.#back.render(null)
            return []
        }
        const documents = DocumentRailRenderer.filterDocumentsForView(
            snapshot.documents || [],
            'schematic'
        )
        const roots = KicadSheetNavigation.tree(
            snapshot,
            documents,
            this.#requested || this.#path
        )
        const path = this.#selectedPath(roots) || []
        if (
            path.length !== this.#path.length ||
            path.some((id, i) => this.#path[i] !== id)
        ) {
            for (let i = 1; i < path.length; i++) {
                this.#collapsed.delete(JSON.stringify(path.slice(0, i)))
            }
        }
        this.#requested = null
        this.#path = path
        this.#back.render(
            documents.find(({ id }) => id === path.at(-2)) || null
        )
        return roots
    }

    /**
     * @param {object[]} nodes Project tree.
     * @returns {string[] | null} Session ids along the selected branch.
     */
    #selectedPath(nodes) {
        for (const node of nodes) {
            if (node.selected) return node.path
            const path = this.#selectedPath(node.children)
            if (path) return path
        }
        return null
    }

    /**
     * Apply the user's choices after the project panel was mounted again.
     * @param {HTMLElement} rail Mounted sidebar.
     */
    restore(rail) {
        if (!this.#collapsed.size) return
        for (const button of rail.querySelectorAll('[data-sheet-toggle]')) {
            if (this.#collapsed.has(button.getAttribute('data-sheet-toggle'))) {
                button.setAttribute('aria-expanded', 'false')
            }
        }
    }
}
