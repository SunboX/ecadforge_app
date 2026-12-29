import { EcadSheetNets } from './EcadSheetNets.mjs'

/** @typedef {import('./EcadSessionNets.mjs').SessionDocument} SessionDocument */
/** @typedef {import('./EcadSheetFiles.mjs').EcadSheetFiles} EcadSheetFiles */
/** @typedef {import('./EcadSheetUses.mjs').EcadSheetUses} EcadSheetUses */

/**
 * A sheet symbol that shows another open drawing.
 * @typedef {object} SheetLink
 * @property {SessionDocument} parent Drawing with the symbol.
 * @property {SessionDocument} child Drawing that the symbol stands for.
 * @property {boolean} isRepeated Whether the symbol stands for several copies.
 * @property {{ above: Set<string>, below: Set<string> }[]} crossings Net keys on both sides of each sheet entry.
 */

/**
 * The parts of a net on the drawings of a design.
 * @typedef {object} LinkedNets
 * @property {Map<SessionDocument, Set<string>>} nets Net keys to show on each drawing.
 * @property {Map<SessionDocument, Set<string>>} own Those among them that belong to this net alone. A drawing used several times shows the nets of all its copies in one, so that its pins may be those of another copy.
 */

/**
 * Follows nets from drawing to drawing through the sheet symbols. Both sides
 * may call the net as they like, only the entry and the port have one name.
 */
export class EcadSheetLinks {
    /** @type {SheetLink[]} */
    #links = []

    /** @type {Map<SessionDocument, boolean>} Whether a design uses a drawing several times. */
    #reused = new Map()

    /**
     * @param {SessionDocument[]} documents Open documents.
     * @param {EcadSheetFiles} files Files of these documents.
     * @param {EcadSheetUses} uses Drawings that the designs show.
     */
    constructor(documents, files, uses) {
        for (const parent of documents) {
            const symbols = EcadSheetNets.of(parent.documentModel).symbols
            for (const { fileName, isRepeated, nets } of symbols) {
                const child = files.resolve(parent, fileName)
                // A dropped drawing leads into the design no more.
                if (
                    !child ||
                    (uses.isDropped(parent) && !uses.isDropped(child))
                )
                    continue

                const { ports } = EcadSheetNets.of(child.documentModel)
                const crossings = [...nets]
                    .filter(([name]) => ports.has(name))
                    .map(([name, names]) => ({
                        above: EcadSheetLinks.#keys(parent, names),
                        below: EcadSheetLinks.#keys(child, ports.get(name))
                    }))
                this.#links.push({ parent, child, isRepeated, crossings })
            }
        }
    }

    /**
     * Collects the parts of a net on all drawings that the sheet symbols join.
     * @param {SessionDocument} document Drawing.
     * @param {string} key Net key there.
     * @returns {LinkedNets} At least the net itself.
     */
    follow(document, key) {
        const nets = new Map()
        const own = new Map()
        const waiting = []
        const reach = (reached, isCopy) => {
            for (const [entry, reachedKey] of reached) {
                if (nets.get(entry)?.has(reachedKey)) continue
                for (const found of isCopy ? [nets] : [nets, own]) {
                    if (!found.has(entry)) found.set(entry, new Set())
                    found.get(entry).add(reachedKey)
                }
                waiting.push([entry, reachedKey, isCopy])
            }
        }
        reach([[document, key]], false)
        while (waiting.length) {
            const [entry, reachedKey, isCopy] = waiting.shift()
            const below = this.#below(entry, reachedKey)
            const isReused = ([child]) => isCopy || this.#isReused(child)
            reach(
                below.filter((step) => !isReused(step)),
                false
            )
            reach(below.filter(isReused), true)
            // Which of its symbols a copy belongs to is known no more.
            if (!isCopy) reach(this.#above(entry, reachedKey), false)
        }
        return { nets, own }
    }

    /**
     * Finds the nets that a net reaches in the drawings below it.
     * @param {SessionDocument} document Drawing.
     * @param {string} key Net key there.
     * @returns {[SessionDocument, string][]}
     */
    #below(document, key) {
        return this.#links
            .filter(({ parent }) => parent === document)
            .flatMap(({ child, crossings }) =>
                crossings
                    .filter(({ above }) => above.has(key))
                    .flatMap(({ below }) =>
                        [...below].map((reached) => [child, reached])
                    )
            )
    }

    /**
     * Finds the nets that a net reaches in the drawing above it. The symbols of
     * a drawing used several times have to agree on one.
     * @param {SessionDocument} document Drawing.
     * @param {string} key Net key there.
     * @returns {[SessionDocument, string][]}
     */
    #above(document, key) {
        const reached = this.#links
            .filter(({ child }) => child === document)
            .flatMap(({ parent, crossings }) =>
                crossings
                    .filter(({ below }) => below.has(key))
                    .flatMap(({ above }) =>
                        [...above].map((found) => [parent, found])
                    )
            )
        const [first] = reached
        return !this.#isReused(document) ||
            reached.every(
                ([parent, found]) => parent === first[0] && found === first[1]
            )
            ? reached
            : []
    }

    /**
     * Tells whether a design uses a drawing several times, also through the
     * drawings above it.
     * @param {SessionDocument} document Drawing.
     * @returns {boolean}
     */
    #isReused(document) {
        if (!this.#reused.has(document)) {
            // Drawings that contain each other have no end otherwise.
            this.#reused.set(document, false)
            const uses = this.#links.filter(({ child }) => child === document)
            this.#reused.set(
                document,
                uses.length > 1 ||
                    uses.some(
                        ({ parent, isRepeated }) =>
                            isRepeated || this.#isReused(parent)
                    )
            )
        }
        return this.#reused.get(document)
    }

    /**
     * Translates names of nets in the file into the keys of the document.
     * @param {SessionDocument} document Drawing.
     * @param {Set<string>} names Names in the file.
     * @returns {Set<string>}
     */
    static #keys({ names: index }, names) {
        return new Set(
            [...names]
                .map((name) => index.keyOfRawName(name) || index.find(name))
                .filter(Boolean)
        )
    }
}
