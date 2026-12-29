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
 * connect in both documents. The pins also tell nets with the same name apart,
 * since every sheet of a design may use a name for a net of its own.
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
     * Tells whether nets of both documents connect the same pin.
     * @param {string} key Net key in the first document.
     * @param {string} otherKey Net key in the other document.
     * @returns {boolean}
     */
    hasSharedPin(key, otherKey) {
        return this.#sharedPins(key, this.#from, this.#to).has(otherKey)
    }

    /**
     * Finds the counterpart of a net by its names, then by its pins.
     * @param {string} key Net key.
     * @param {NamedNets} from Document of the net.
     * @param {NamedNets} to Other document.
     * @returns {string} Net key in the other document, or an empty text.
     */
    #find(key, from, to) {
        const namesake = this.#namesake(key, from, to)
        if (namesake || !this.#designs) return namesake

        // A net whose name leads back to another one is taken already.
        const [best, second] = [...this.#sharedPins(key, from, to)]
            .filter(([other]) => !this.#namesake(other, to, from))
            .sort(([, left], [, right]) => right - left)
        return best && best[1] !== second?.[1] ? best[0] : ''
    }

    /**
     * Finds the net with the same name, unless the pins tell that it is another
     * one.
     * @param {string} key Net key.
     * @param {NamedNets} from Document of the net.
     * @param {NamedNets} to Other document.
     * @returns {string} Net key in the other document, or an empty text.
     */
    #namesake(key, from, to) {
        const other = from.names.counterpart(key, to.names)
        const isOther =
            other &&
            this.#designs &&
            (this.#leadsElsewhere(key, other, from, to) ||
                this.#leadsElsewhere(other, key, to, from))
        return isOther ? '' : other
    }

    /**
     * Tells whether all pins of a net belong to one single other net than its
     * namesake. A pin alone may have moved since the board was made, so that it
     * only counts against a name that is not quite the same.
     * @param {string} key Net key.
     * @param {string} namesake Net key in the other document.
     * @param {NamedNets} from Document of the net.
     * @param {NamedNets} to Other document.
     * @returns {boolean}
     */
    #leadsElsewhere(key, namesake, from, to) {
        const shared = this.#sharedPins(key, from, to)
        if (shared.size !== 1 || shared.has(namesake)) return false

        const [count] = shared.values()
        return (
            count > 1 || from.names.rawName(key) !== to.names.rawName(namesake)
        )
    }

    /**
     * Counts the pins that a net shares with the nets of the other document. A
     * sheet that a design shows several times names the parts of its first use.
     * Those of the others only count for nets that the first use does not have.
     * @param {string} key Net key.
     * @param {NamedNets} from Document of the net.
     * @param {NamedNets} to Other document.
     * @returns {Map<string, number>} Numbers of pins by the key of the other net.
     */
    #sharedPins(key, from, to) {
        if (!this.#designs) return new Map()

        const pins = EcadNetPins.of(from.documentModel).pinsOf(key)
        const nets = EcadNetPins.of(to.documentModel)
        const shared = this.#countPins(pins, (pin) => nets.keysAt(pin))
        return shared.size
            ? shared
            : this.#countPins(pins, (pin) => nets.keysOfFurtherUsesAt(pin))
    }

    /**
     * Counts pins by the nets that they belong to.
     * @param {import('./EcadNetPins.mjs').NetPin[]} pins Pins.
     * @param {(pin: import('./EcadNetPins.mjs').NetPin) => Iterable<string>} keysAt Returns the nets of a pin.
     * @returns {Map<string, number>} Numbers of pins by net key.
     */
    #countPins(pins, keysAt) {
        const counts = new Map()
        for (const pin of pins) {
            const keys = [...keysAt(pin)]
            if (!keys.length || this.#designs.isOtherPart(pin.reference))
                continue
            for (const key of keys) counts.set(key, (counts.get(key) || 0) + 1)
        }
        return counts
    }
}
