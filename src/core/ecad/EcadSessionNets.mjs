import { EcadDocumentType } from './EcadDocumentType.mjs'
import { EcadNetMatch } from './EcadNetMatch.mjs'
import { EcadProjectPath } from './EcadProjectPath.mjs'
import { EcadSheetFiles } from './EcadSheetFiles.mjs'
import { EcadSheetLinks } from './EcadSheetLinks.mjs'
import { EcadSheetUses } from './EcadSheetUses.mjs'

/**
 * An open document and the names of its nets.
 * @typedef {object} SessionDocument
 * @property {string} id Document id.
 * @property {object} documentModel Document.
 * @property {import('../NetNameIndex.mjs').NetNameIndex} names Nets by name.
 * @property {number} [opening] Number of the opening that brought the document.
 */

/** @typedef {import('./EcadSheetLinks.mjs').LinkedNets} LinkedNets */

/**
 * Finds a net in all open documents.
 *
 * Two drawings of a design may use one name for different nets, or two names
 * for one net. Therefore the connections decide: the sheet symbols, and the
 * pins that a board connects. Names only help where neither of them tells
 * anything, and never against them.
 */
export class EcadSessionNets {
    /** @type {SessionDocument[]} */
    #documents

    /** @type {EcadSheetFiles} */
    #files

    /** @type {EcadSheetUses} */
    #uses

    /** @type {EcadSheetLinks | null} */
    #links = null

    /** @type {Map<SessionDocument, Map<SessionDocument, EcadNetMatch>>} */
    #matches = new Map()

    /**
     * @param {SessionDocument[]} documents Open documents.
     */
    constructor(documents) {
        this.#documents = documents
        this.#files = new EcadSheetFiles(documents)
        this.#uses = new EcadSheetUses(documents, this.#files)
    }

    /**
     * Finds the counterparts of a net.
     * @param {SessionDocument} target Document of the net, one of the open ones.
     * @param {string} key Net key there.
     * @returns {Map<SessionDocument, string>} Net keys of the other documents that have the net.
     */
    counterparts(target, key) {
        const net = this.#linksOfSheets().follow(target, key)
        const boardNets = this.#boardNets(target, key, net)
        this.#addDrawnPins(net, boardNets)

        const found = new Map()
        for (const document of this.#documents) {
            if (document === target) continue
            const other = EcadSessionNets.#isBoard(document)
                ? boardNets.get(document) ||
                  this.#match(target, document).counterpart(key)
                : this.#onSheet(document, target, key, net, boardNets)
            if (other) found.set(document, other)
        }
        return found
    }

    /**
     * Finds the net on the boards that may show the design. Pins on any drawing
     * of the net prove more than its names.
     * @param {SessionDocument} target Document of the net.
     * @param {string} key Net key there.
     * @param {LinkedNets} net Net on the drawings.
     * @returns {Map<SessionDocument, string>} Net keys by board.
     */
    #boardNets(target, key, net) {
        if (EcadSessionNets.#isBoard(target)) return new Map([[target, key]])

        const found = new Map()
        for (const board of this.#boardsOf(target)) {
            const other =
                this.#provenBoardNet(board, net) ||
                this.#boardNamesake(board, net)
            if (other) found.set(board, other)
        }
        return found
    }

    /**
     * Finds the net on a board that connects a pin of the net on a drawing.
     * @param {SessionDocument} board Board.
     * @param {LinkedNets} net Net on the drawings.
     * @returns {string} Net key, or an empty text.
     */
    #provenBoardNet(board, net) {
        return this.#findOnBoard(board, net, (match, key, other) =>
            match.hasSharedPin(key, other)
        )
    }

    /**
     * Finds the net on a board that has a name of the net on a drawing.
     * @param {SessionDocument} board Board.
     * @param {LinkedNets} net Net on the drawings.
     * @returns {string} Net key, or an empty text.
     */
    #boardNamesake(board, net) {
        return this.#findOnBoard(board, net, () => true)
    }

    /**
     * Finds the first counterpart of a net on a board that passes a test.
     * @param {SessionDocument} board Board.
     * @param {LinkedNets} net Net on the drawings.
     * @param {(match: EcadNetMatch, key: string, other: string) => boolean} test Test.
     * @returns {string} Net key, or an empty text.
     */
    #findOnBoard(board, net, test) {
        for (const [sheet, keys] of net.own) {
            const match = this.#match(sheet, board)
            for (const key of keys) {
                const other = match.counterpart(key)
                if (other && test(match, key, other)) return other
            }
        }
        return ''
    }

    /**
     * Adds the drawings that show pins of the net on a board, and those that
     * the sheet symbols join with them.
     * @param {LinkedNets} net Net on the drawings, which this method completes.
     * @param {Map<SessionDocument, string>} boardNets Net keys by board.
     * @returns {void}
     */
    #addDrawnPins(net, boardNets) {
        const added = []
        for (const [board, key] of boardNets) {
            for (const sheet of this.#documents) {
                if (EcadSessionNets.#isBoard(sheet) || net.nets.has(sheet))
                    continue
                const match = this.#match(board, sheet)
                const other = match.counterpart(key)
                if (!other || !match.hasSharedPin(key, other)) continue

                net.nets.set(sheet, new Set([other]))
                net.own.set(sheet, new Set([other]))
                added.push([sheet, other])
            }
        }
        for (const [sheet, key] of added) {
            const linked = this.#linksOfSheets().follow(sheet, key)
            for (const part of ['nets', 'own']) {
                for (const [document, keys] of linked[part]) {
                    if (!net[part].has(document)) net[part].set(document, keys)
                }
            }
        }
    }

    /**
     * Finds the net on a drawing.
     * @param {SessionDocument} sheet Drawing.
     * @param {SessionDocument} target Document of the net.
     * @param {string} key Net key there.
     * @param {LinkedNets} net Net on the drawings that are known to show it.
     * @param {Map<SessionDocument, string>} boardNets Net keys by board.
     * @returns {string} Net key, or an empty text.
     */
    #onSheet(sheet, target, key, net, boardNets) {
        const namesakes = [[target, key], ...boardNets].map(
            ([document, name]) => this.#match(document, sheet).counterpart(name)
        )
        const known = net.nets.get(sheet)
        if (known) {
            return namesakes.find((name) => known.has(name)) || [...known][0]
        }
        return (
            namesakes.find(
                (name) => name && !this.#isOtherNet(sheet, name, net, boardNets)
            ) || ''
        )
    }

    /**
     * Tells whether the connections prove that a net on a drawing is another
     * one than the net looked for, although the names are the same.
     * @param {SessionDocument} sheet Drawing.
     * @param {string} key Net key there.
     * @param {LinkedNets} net Net looked for on the drawings.
     * @param {Map<SessionDocument, string>} boardNets Net looked for on the boards.
     * @returns {boolean}
     */
    #isOtherNet(sheet, key, net, boardNets) {
        const other = this.#linksOfSheets().follow(sheet, key)
        return (
            [...other.own].some(([document, keys]) => {
                const known = net.own.get(document)
                return known && ![...keys].some((name) => known.has(name))
            }) ||
            [...boardNets].some(([board, name]) => {
                const onBoard = this.#provenBoardNet(board, other)
                return onBoard && onBoard !== name
            })
        )
    }

    /**
     * Returns the boards that lie nearest to a drawing. Other ones belong to
     * other designs, which use the same names again.
     * @param {SessionDocument} sheet Drawing.
     * @returns {SessionDocument[]}
     */
    #boardsOf(sheet) {
        const place = EcadDocumentType.fileName(sheet.documentModel)
        const boards = this.#documents
            .filter(
                (document) =>
                    EcadSessionNets.#isBoard(document) &&
                    !EcadDocumentType.isLibrary(document.documentModel)
            )
            .map((document) => ({
                document,
                distance: EcadProjectPath.distance(
                    EcadDocumentType.fileName(document.documentModel),
                    place
                )
            }))
            .sort((left, right) =>
                EcadProjectPath.compareDistances(left.distance, right.distance)
            )
        return boards
            .filter(
                ({ distance }) =>
                    !EcadProjectPath.compareDistances(
                        distance,
                        boards[0].distance
                    )
            )
            .map(({ document }) => document)
    }

    /**
     * Returns the comparison of two documents.
     * @param {SessionDocument} from First document.
     * @param {SessionDocument} to Second document.
     * @returns {EcadNetMatch}
     */
    #match(from, to) {
        if (!this.#matches.has(from)) this.#matches.set(from, new Map())
        const matches = this.#matches.get(from)
        if (!matches.has(to)) {
            matches.set(
                to,
                new EcadNetMatch(from, to, this.#documents, this.#uses)
            )
        }
        return matches.get(to)
    }

    /**
     * Returns the sheet symbols that join the drawings.
     * @returns {EcadSheetLinks}
     */
    #linksOfSheets() {
        this.#links ||= new EcadSheetLinks(
            this.#documents,
            this.#files,
            this.#uses
        )
        return this.#links
    }

    /**
     * Tells whether a document is a board.
     * @param {SessionDocument} document Document.
     * @returns {boolean}
     */
    static #isBoard({ documentModel }) {
        return EcadDocumentType.isPcb(documentModel)
    }
}
