/**
 * Matches elements of a fake page against the CSS selectors that the app uses:
 * names, classes, ids, attributes, `:not()`, `:is()`, `:where()`, `:scope`, and
 * the descendant and child combinators.
 */
export class FakeSelector {
    /**
     * Selectors that were read before. A test asks for the same rules for every
     * shape of a drawing.
     * @type {{ lists: Map<string, string[]>, steps: Map<string, { compound: string, isChild: boolean }[]> }}
     */
    static #known = { lists: new Map(), steps: new Map() }

    /**
     * Tells whether an element matches a selector list.
     * @param {any} element Fake element.
     * @param {string} selector Selector list.
     * @param {any} [scope] Element that `:scope` stands for.
     * @returns {boolean}
     */
    static matches(element, selector, scope = null) {
        return FakeSelector.#list(selector).some((part) =>
            FakeSelector.#matchesSteps(
                element,
                FakeSelector.#steps(part),
                scope
            )
        )
    }

    /**
     * Tells how much a selector list weighs for an element, which decides
     * between the rules of a style sheet.
     * @param {any} element Fake element.
     * @param {string} selector Selector list.
     * @returns {number} Weight of the heaviest matching selector, or -1 when none matches.
     */
    static weight(element, selector) {
        const weights = FakeSelector.#list(selector)
            .filter((part) => FakeSelector.matches(element, part))
            .map((part) => FakeSelector.#specificity(part))
        return Math.max(-1, ...weights)
    }

    /**
     * Counts the ids, classes, and names of a selector. Classes weigh a hundred
     * times as much as names, and ids a hundred times as much as classes.
     * @param {string} selector Selector without commas at its top level.
     * @returns {number}
     */
    static #specificity(selector) {
        let weight = 0
        for (const { compound } of FakeSelector.#steps(selector)) {
            let rest = compound
            while (rest) {
                const simple = FakeSelector.#firstSimple(rest)
                rest = rest.slice(simple.length)
                const [, pseudo, list] =
                    /^:([\w-]+)\((.*)\)$/s.exec(simple) || []
                if (simple === '*' || pseudo === 'where') continue
                if (pseudo) {
                    // `:is()` and `:not()` weigh as much as what they hold.
                    weight += Math.max(
                        ...FakeSelector.#list(list).map((part) =>
                            FakeSelector.#specificity(part)
                        )
                    )
                } else if (simple.startsWith('#')) weight += 10000
                else weight += /^[.[:]/.test(simple) ? 100 : 1
            }
        }
        return weight
    }

    /**
     * Splits a selector list into its selectors.
     * @param {string} list Selector list.
     * @returns {string[]}
     */
    static #list(list) {
        const { lists } = FakeSelector.#known
        if (!lists.has(list)) lists.set(list, FakeSelector.#split(list, ','))
        return lists.get(list)
    }

    /**
     * Splits a selector into compounds and the combinators in front of them.
     * @param {string} selector Selector without commas at its top level.
     * @returns {{ compound: string, isChild: boolean }[]}
     */
    static #steps(selector) {
        const known = FakeSelector.#known.steps.get(selector)
        if (known) return known

        const steps = []
        let isChild = false
        for (const part of FakeSelector.#split(
            selector.replace(/\s*>\s*/g, ' > '),
            ' '
        )) {
            if (part === '>') {
                isChild = true
                continue
            }
            steps.push({ compound: part, isChild })
            isChild = false
        }
        FakeSelector.#known.steps.set(selector, steps)
        return steps
    }

    /**
     * Matches an element against the steps of a selector from its end.
     * @param {any} element Fake element.
     * @param {{ compound: string, isChild: boolean }[]} steps Selector steps.
     * @param {any} scope Element that `:scope` stands for.
     * @returns {boolean}
     */
    static #matchesSteps(element, steps, scope) {
        const { compound, isChild } = steps.at(-1)
        if (!FakeSelector.#matchesCompound(element, compound, scope)) {
            return false
        }
        const rest = steps.slice(0, -1)
        if (!rest.length) return true

        let parent = element.parentElement
        while (parent) {
            if (FakeSelector.#matchesSteps(parent, rest, scope)) return true
            if (isChild) return false
            parent = parent.parentElement
        }
        return false
    }

    /**
     * Matches an element against one compound selector.
     * @param {any} element Fake element.
     * @param {string} compound Compound selector.
     * @param {any} scope Element that `:scope` stands for.
     * @returns {boolean}
     */
    static #matchesCompound(element, compound, scope) {
        let rest = compound
        while (rest) {
            const simple = FakeSelector.#firstSimple(rest)
            if (!FakeSelector.#matchesSimple(element, simple, scope)) {
                return false
            }
            rest = rest.slice(simple.length)
        }
        return true
    }

    /**
     * Returns the first simple selector of a compound.
     * @param {string} compound Compound selector.
     * @returns {string}
     */
    static #firstSimple(compound) {
        const simple =
            /^(?:\*|[a-z][\w-]*|[.#][\w-]+|\[[^\]]*\]|:[\w-]+)/i.exec(
                compound
            )?.[0]
        if (!simple) throw new Error('Unknown selector: ' + compound)
        if (compound[simple.length] !== '(') return simple

        let depth = 0
        for (let index = simple.length; index < compound.length; index += 1) {
            if (compound[index] === '(') depth += 1
            if (compound[index] === ')') depth -= 1
            if (!depth) return compound.slice(0, index + 1)
        }
        throw new Error('Open parenthesis: ' + compound)
    }

    /**
     * Matches an element against one simple selector.
     * @param {any} element Fake element.
     * @param {string} simple Simple selector.
     * @param {any} scope Element that `:scope` stands for.
     * @returns {boolean}
     */
    static #matchesSimple(element, simple, scope) {
        if (simple === '*') return true
        if (simple === ':scope') return element === scope
        if (simple.startsWith('.')) {
            return element.classList.contains(simple.slice(1))
        }
        if (simple.startsWith('#')) {
            return element.getAttribute('id') === simple.slice(1)
        }
        if (simple.startsWith('[')) {
            return FakeSelector.#matchesAttribute(element, simple)
        }
        const [, pseudo, list] = /^:([\w-]+)\((.*)\)$/s.exec(simple) || []
        if (pseudo) {
            const isMatch = FakeSelector.matches(element, list, scope)
            return pseudo === 'not' ? !isMatch : isMatch
        }
        if (simple.startsWith(':')) return false
        return element.localName.toLowerCase() === simple.toLowerCase()
    }

    /**
     * Matches an element against an attribute selector.
     * @param {any} element Fake element.
     * @param {string} simple Attribute selector.
     * @returns {boolean}
     */
    static #matchesAttribute(element, simple) {
        const [, name, operator, , quoted, plain] =
            /^\[\s*([\w:-]+)\s*(?:([~^$*]?=)\s*(?:(["'])(.*)\3|([^\]"']*)))?\s*\]$/.exec(
                simple
            )
        const value = element.getAttribute(name)
        const wanted = quoted ?? plain ?? ''
        if (value === null) return false
        if (!operator) return true
        if (operator === '=') return value === wanted
        if (operator === '^=') return value.startsWith(wanted)
        if (operator === '$=') return value.endsWith(wanted)
        if (operator === '*=') return value.includes(wanted)
        return value.split(/\s+/).includes(wanted)
    }

    /**
     * Splits a text outside of brackets, parentheses, and quotation marks.
     * @param {string} text Selector text.
     * @param {string} separator Single character.
     * @returns {string[]}
     */
    static #split(text, separator) {
        const parts = ['']
        let depth = 0
        let quote = ''
        for (const character of String(text).replace(/\s+/g, ' ')) {
            if (quote) quote = character === quote ? '' : quote
            else if (`"'`.includes(character)) quote = character
            else if ('[('.includes(character)) depth += 1
            else if ('])'.includes(character)) depth -= 1
            if (character === separator && !depth && !quote) parts.push('')
            else parts[parts.length - 1] += character
        }
        return parts.map((part) => part.trim()).filter(Boolean)
    }
}
