import { EcadPartFacts } from './ecad/EcadPartFacts.mjs'

/** A reference with a number, also with letters behind it. `R?` has none. */
const NUMBERED_REFERENCE = /\d[^?]*$/u

/**
 * One drawing of a symbol on a sheet, either all of it or one of its units.
 * @typedef {{ documentModel: object, elements: object[], source: object, component: object }} DrawnUnit
 */

/**
 * Tells the drawings with the reference of a part apart. A sheet can repeat a
 * unit, and other symbols can have the same reference. Rows of KiCad sheets name
 * the library symbol and the unit of every drawing. Others only show pins.
 */
export class SelectedPartUnits {
    /**
     * Leaves out what one sheet draws twice. A drawing repeats another one of
     * the same symbol that shows the same unit or, if the symbol has only one,
     * the same fields. Where the rows do not tell, or where the reference still
     * waits for its number, it repeats those that have all of its pins.
     * @param {DrawnUnit[]} units Drawings with the reference on one sheet.
     * @param {string} reference Reference of the part.
     * @returns {DrawnUnit[]} Drawings in the order of the sheet.
     */
    static distinct(units, reference) {
        const isNumbered = SelectedPartUnits.isNumbered(reference)
        const shown = new Set()
        return SelectedPartUnits.#withNewPins(units, (unit, isOfPart) => {
            const key =
                isOfPart || isNumbered ? SelectedPartUnits.#key(unit) : ''
            if (!key) return null
            const isNew = !shown.has(key)
            shown.add(key)
            return isNew
        })
    }

    /**
     * Tells whether a reference has its number, so that it names one part.
     * @param {string} reference Reference.
     * @returns {boolean}
     */
    static isNumbered(reference) {
        return NUMBERED_REFERENCE.test(reference)
    }

    /**
     * Picks the drawings that together form one symbol, in which every pin
     * stands once: the units of the part, and others that bring further pins.
     * @param {DrawnUnit[]} units Different drawings with the reference.
     * @returns {DrawnUnit[]} Drawings in their order.
     */
    static ofOneSymbol(units) {
        return SelectedPartUnits.#withNewPins(units, (unit, isOfPart) =>
            isOfPart ? true : null
        )
    }

    /**
     * Tells whether a drawing on another sheet belongs to the part. It then
     * shows the same symbol as one of the drawings and brings pins of its own,
     * for which the footprint has pads. Another part or an older copy of the
     * sheet has another symbol, repeats the pins, or numbers them differently.
     * @param {DrawnUnit[]} drawings Drawings found so far.
     * @param {DrawnUnit} unit Drawing on another sheet.
     * @param {Set<string>} pads Numbers of the pads.
     * @returns {boolean}
     */
    static isFurther(drawings, unit, pads) {
        const name = SelectedPartUnits.#symbolName(unit)
        const alike = drawings.filter(
            (drawing) => SelectedPartUnits.#symbolName(drawing) === name
        )
        if (!alike.length) return false

        const drawn = new Set(alike.flatMap(SelectedPartUnits.pins))
        const pins = SelectedPartUnits.pins(unit)
        const added = pins.filter((pin) => !drawn.has(pin))
        const isPadNamed = [...drawn].some((pin) => pads.has(pin))
        return (
            added.some((pin) => !isPadNamed || pads.has(pin)) &&
            (added.length === pins.length ||
                SelectedPartUnits.value(unit) ===
                    SelectedPartUnits.value(alike[0]))
        )
    }

    /**
     * Returns the value that a drawing shows. The source component has only the
     * one of the first symbol with the reference.
     * @param {DrawnUnit} unit Drawing.
     * @returns {string}
     */
    static value(unit) {
        const { properties } = SelectedPartUnits.#settings(unit)
        return SelectedPartUnits.#text(
            properties?.Value?.value ?? unit.source?.display_value
        )
    }

    /**
     * Returns the numbers of the pins that a drawing shows, or their names
     * where they have no number.
     * @param {DrawnUnit} unit Drawing.
     * @returns {string[]}
     */
    static pins({ elements, component }) {
        const ports = new Map()
        const drawn = []
        for (const element of elements) {
            if (element?.type === 'source_port') {
                ports.set(element.source_port_id, element)
            } else if (
                element?.type === 'schematic_port' &&
                SelectedPartUnits.isOwned(element, component)
            ) {
                drawn.push(element)
            }
        }
        return drawn
            .map((port) => ports.get(port.source_port_id) || port)
            .map(
                (port) =>
                    EcadPartFacts.pinNumber(port) ||
                    'name:' + SelectedPartUnits.#text(port.name)
            )
    }

    /**
     * Tells whether a row draws a part of a schematic component or symbol.
     * @param {object} element Candidate row.
     * @param {object} component Schematic component or symbol.
     * @returns {boolean}
     */
    static isOwned(element, component) {
        return ['schematic_component_id', 'schematic_symbol_id'].some(
            (field) =>
                Boolean(component[field]) &&
                element?.[field] === component[field]
        )
    }

    /**
     * Keeps drawings that are new. The numbered units of the part come first,
     * so none of them is missing because another symbol has its pins.
     * @param {DrawnUnit[]} units Drawings with one reference.
     * @param {(unit: DrawnUnit, isOfPart: boolean) => boolean | null} decide Tells whether a drawing is new, or nothing if its pins decide.
     * @returns {DrawnUnit[]} Drawings in their order.
     */
    static #withNewPins(units, decide) {
        const isUnit = (unit) => SelectedPartUnits.#settings(unit).unit > 0
        const part = units.find(isUnit)
        const isOfPart = (unit) =>
            isUnit(unit) &&
            SelectedPartUnits.#symbolKey(unit) ===
                SelectedPartUnits.#symbolKey(part)
        const drawn = new Set()
        const isNew = (unit) => {
            const pins = SelectedPartUnits.pins(unit)
            const isAdded =
                decide(unit, isOfPart(unit)) ??
                (!pins.length || pins.some((pin) => !drawn.has(pin)))
            pins.forEach((pin) => drawn.add(pin))
            return isAdded
        }
        const kept = new Set([
            ...units.filter(isOfPart).filter(isNew),
            ...units.filter((unit) => !isOfPart(unit)).filter(isNew)
        ])
        return units.filter((unit) => kept.has(unit))
    }

    /**
     * Names what a drawing shows. Two drawings with one name show the same.
     * @param {DrawnUnit} unit Drawing.
     * @returns {string} Empty if the rows do not tell.
     */
    static #key(unit) {
        const {
            unit: number,
            unitCount,
            properties
        } = SelectedPartUnits.#settings(unit)
        const symbol = SelectedPartUnits.#symbolKey(unit)
        if (number > 0) return JSON.stringify([symbol, number])
        if (unitCount !== 1) return ''
        const fields = Object.entries(properties || {})
            .map(([name, field]) => [name, field?.value])
            .sort(([left], [right]) => (left < right ? -1 : 1))
        return JSON.stringify([symbol, fields])
    }

    /**
     * Names the symbol of a drawing with its number of units. A symbol that was
     * changed in its library can have another number under the same name.
     * @param {DrawnUnit} unit Drawing.
     * @returns {string}
     */
    static #symbolKey(unit) {
        return JSON.stringify([
            SelectedPartUnits.#symbolName(unit),
            SelectedPartUnits.#settings(unit).unitCount ?? null
        ])
    }

    /**
     * Returns the library symbol of a drawing. The source component has only
     * that of the first symbol with the reference.
     * @param {DrawnUnit} unit Drawing.
     * @returns {string}
     */
    static #symbolName(unit) {
        return SelectedPartUnits.#text(
            SelectedPartUnits.#settings(unit).libraryReference ||
                unit.source?.library_reference ||
                unit.source?.manufacturer_part_number
        )
    }

    /**
     * Returns what the rows of a KiCad symbol state beside its drawing.
     * @param {DrawnUnit} unit Drawing.
     * @returns {Record<string, any>}
     */
    static #settings({ component }) {
        return component.metadata?.kicad_symbol || {}
    }

    /**
     * Converts an optional value to trimmed text.
     * @param {unknown} value Candidate value.
     * @returns {string}
     */
    static #text(value) {
        return String(value ?? '').trim()
    }
}
