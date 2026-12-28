import { EcadDesignMatch } from './EcadDesignMatch.mjs'
import { EcadDocumentType } from './EcadDocumentType.mjs'
import { EcadNetPins } from './EcadNetPins.mjs'

/**
 * An open document and the names of its nets.
 * @typedef {object} NamedNets
 * @property {object} documentModel Document.
 * @property {import('../NetNameIndex.mjs').NetNameIndex} names Nets by name.
 */

/**
 * Finds the nets of one document in another one.
 *
 * Names go first. A net that nobody named has a number on the sheet and a name
 * made from one of its pins on the board, and a net with several names may show
 * another one of them there. Such nets are recognized by the pins that they
 * connect in both documents.
 */
export class EcadNetMatch {
    /** @type {NamedNets} */
    #from

    /** @type {NamedNets} */
    #to

    /** @type {EcadDesignMatch | null} Comparison of the parts. Null where the documents do not show the same pins. */
    #designs

    /**
     * @param {NamedNets} from Document whose nets are known.
     * @param {NamedNets} to Document in which they are looked for.
     * @param {object[]} [documentModels] All open documents.
     */
    constructor(from, to, documentModels = []) {
        this.#from = from
        this.#to = to
        const models = [from.documentModel, to.documentModel]
        const board = models.find((model) => EcadDocumentType.isPcb(model))
        const sheet = models.find((model) =>
            EcadDocumentType.isSchematic(model)
        )
        this.#designs =
            board && sheet
                ? new EcadDesignMatch(board, sheet, documentModels)
                : null
    }

    /**
     * Finds the counterpart of a net.
     * @param {string} key Net key in the first document.
     * @returns {string} Net key in the other document, or an empty text.
     */
    counterpart(key) {
        return this.#find(key, this.#from, this.#to)
    }

    /**
     * Tells whether nets of both documents are the same. Several nets may have
     * one counterpart, so that both directions count.
     * @param {string | undefined} key Net key in the first document.
     * @param {string | undefined} otherKey Net key in the other document.
     * @returns {boolean}
     */
    isSameNet(key, otherKey) {
        if (!key || !otherKey) return false

        return (
            this.#find(key, this.#from, this.#to) === otherKey ||
            this.#find(otherKey, this.#to, this.#from) === key
        )
    }

    /**
     * Finds the counterpart of a net by its names, then by its pins.
     * @param {string} key Net key.
     * @param {NamedNets} from Document of the net.
     * @param {NamedNets} to Other document.
     * @returns {string} Net key in the other document, or an empty text.
     */
    #find(key, from, to) {
        const namesake = from.names.counterpart(key, to.names)
        if (namesake || !this.#designs) return namesake

        const sharedPins = new Map()
        const nets = EcadNetPins.of(to.documentModel)
        for (const pin of EcadNetPins.of(from.documentModel).pinsOf(key)) {
            const candidates = [...nets.keysAt(pin)]
            if (!candidates.length || this.#designs.isOtherPart(pin.reference))
                continue
            for (const candidate of candidates) {
                sharedPins.set(candidate, (sharedPins.get(candidate) || 0) + 1)
            }
        }
        // A net whose name leads back to another one is taken already.
        const [best, second] = [...sharedPins]
            .filter(([other]) => !to.names.counterpart(other, from.names))
            .sort(([, left], [, right]) => right - left)
        return best && best[1] !== second?.[1] ? best[0] : ''
    }
}
