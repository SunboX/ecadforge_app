/**
 * Finds the nets of one document by their names. The key of a net is its name
 * in the document, which is unique there. The file that the document comes from
 * may name the net in another way, for example with characters that the names of
 * the document replace. This raw name is unique as well, while the keys of two
 * nets may differ only by a number that the document has put to one of them.
 */
export class NetNameIndex {
    /**
     * Ways to spell a name, from the exact one to the loosest one. A board
     * states the path of the sheet before the names of its nets, which is a
     * slash for the first sheet, while the sheet itself does not.
     */
    static #SPELLINGS = Object.freeze([
        (name) => name,
        (name) => name.replace(/^\/+/u, ''),
        (name) => name.replace(/^\/+/u, '').toLowerCase()
    ])

    /** @type {Map<string, string>} Raw names by key. */
    #rawNames

    /** @type {{ spell: (name: string) => string, byKey: Map<string, string>, byRawName: Map<string, string> }[]} Keys by spelled keys and raw names, for each spelling. */
    #lookups

    /**
     * @param {{ key: string, rawName?: string }[]} nets Nets of a document. Several rows may describe one net, and those without a raw name leave it to the others.
     */
    constructor(nets) {
        this.#rawNames = NetNameIndex.#collectRawNames(nets)
        this.#lookups = NetNameIndex.#SPELLINGS.map((spell) => ({
            spell,
            byKey: NetNameIndex.#lookup(this.#rawNames, ([key]) => spell(key)),
            byRawName: NetNameIndex.#lookup(this.#rawNames, ([, rawName]) =>
                spell(rawName)
            )
        }))
    }

    /**
     * Returns the keys of all nets in the order of the document.
     * @returns {string[]}
     */
    get keys() {
        return [...this.#rawNames.keys()]
    }

    /**
     * Returns the name that the file gives to a net.
     * @param {string} key Net key.
     * @returns {string} The key itself where the file has no other name.
     */
    rawName(key) {
        return this.#rawNames.get(key) || key
    }

    /**
     * Returns the key of the net with a raw name, spelled exactly like it.
     * @param {string} rawName Name in the file.
     * @returns {string} Net key, or an empty text.
     */
    keyOfRawName(rawName) {
        return this.#lookups[0].byRawName.get(rawName) || ''
    }

    /**
     * Finds the net that somebody asks for, by its key or its raw name. Keys go
     * first, since links hold them.
     * @param {string} name Requested name.
     * @returns {string} Net key, or an empty text.
     */
    find(name) {
        for (const { spell, byKey, byRawName } of this.#lookups) {
            const text = spell(name)
            const key = byKey.get(text) || byRawName.get(text)
            if (key) return key
        }
        return ''
    }

    /**
     * Finds the same net in another document by its raw name. A net that has
     * the same key instead counts only where neither of both raw names belongs
     * to a net of the other document.
     * @param {string} key Net key in this document.
     * @param {NetNameIndex} other Nets of the other document.
     * @returns {string} Net key in the other document, or an empty text.
     */
    counterpart(key, other) {
        const partner = other.#findBy('byRawName', this.rawName(key))
        if (partner) return partner

        const alike = other.#findBy('byKey', key)
        return alike && !this.#findBy('byRawName', other.rawName(alike))
            ? alike
            : ''
    }

    /**
     * Tells whether nets of two documents are the same. Of several nets that
     * differ only in case just one is a counterpart, but the counterpart of
     * each of them is the same.
     * @param {string | undefined} key Net key in this document.
     * @param {NetNameIndex} other Nets of the other document.
     * @param {string | undefined} otherKey Net key in the other document.
     * @returns {boolean}
     */
    isSameNet(key, other, otherKey) {
        if (!key || !otherKey) return false

        return (
            this.counterpart(key, other) === otherKey ||
            other.counterpart(otherKey, this) === key
        )
    }

    /**
     * Finds a net by one kind of its names, exact spellings first.
     * @param {'byKey' | 'byRawName'} kind Kind of the name.
     * @param {string} name Requested name.
     * @returns {string} Net key, or an empty text.
     */
    #findBy(kind, name) {
        for (const lookup of this.#lookups) {
            const key = lookup[kind].get(lookup.spell(name))
            if (key) return key
        }
        return ''
    }

    /**
     * Collects the raw name of each net.
     * @param {{ key: string, rawName?: string }[]} nets Nets of a document.
     * @returns {Map<string, string>} Raw names by key.
     */
    static #collectRawNames(nets) {
        const rawNames = new Map()
        for (const { key, rawName } of nets) {
            if (!key) continue
            const known = rawNames.get(key)
            if (known === undefined || (known === key && rawName)) {
                rawNames.set(key, rawName || key)
            }
        }
        return rawNames
    }

    /**
     * Collects the keys by one text of each net. The first net keeps a text
     * that several of them share.
     * @param {Map<string, string>} rawNames Raw names by key.
     * @param {(entry: [string, string]) => string} textOf Returns the text of a net.
     * @returns {Map<string, string>} Keys by text.
     */
    static #lookup(rawNames, textOf) {
        const keys = new Map()
        for (const entry of rawNames) {
            const text = textOf(entry)
            if (text && !keys.has(text)) keys.set(text, entry[0])
        }
        return keys
    }
}
