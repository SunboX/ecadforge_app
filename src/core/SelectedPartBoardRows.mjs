import { SelectedPartRows } from './SelectedPartRows.mjs'

/**
 * Collects the rows of one footprint. Pads and holes without a number have the
 * running number of the board in the rows of the toolkits, which can take the
 * id of another pin or pass for its number. Holes without copper have a pin
 * there as well.
 */
export class SelectedPartBoardRows {
    /**
     * Collects the rows of the footprint with one row for every pin.
     * @param {{ elements: object[], component: object }} board Footprint of the part.
     * @returns {object[]}
     */
    static collect({ elements, component }) {
        const owned = elements.filter(
            (element) =>
                element === component ||
                (element?.type !== 'pcb_component' &&
                    element?.pcb_component_id === component.pcb_component_id) ||
                (element?.type === 'source_port' &&
                    element.source_component_id ===
                        component.source_component_id)
        )
        const rows = SelectedPartBoardRows.#withDistinctPins(
            SelectedPartRows.hasCountedPads(elements)
                ? SelectedPartBoardRows.#withOpenNumbers(owned)
                : owned
        )
        const holes = rows.filter((row) => row.type === 'pcb_hole')
        const ports = rows.filter((row) => row.type === 'pcb_port')
        const holePorts = new Set(
            ports.filter((port) =>
                holes.some((hole) => hole.x === port.x && hole.y === port.y)
            )
        )
        const pinsOf = (list) =>
            new Set(list.map((port) => port.source_port_id))
        const holePins = pinsOf([...holePorts])
        const padPins = pinsOf(ports.filter((port) => !holePorts.has(port)))
        const known = new Set()
        return rows.filter((row) => {
            if (row.type !== 'source_port') return !holePorts.has(row)
            const id = row.source_port_id
            const isRepeated = known.has(id)
            known.add(id)
            return !isRepeated && (padPins.has(id) || !holePins.has(id))
        })
    }

    /**
     * Calls the pads and their pins `?1`, `?2`, and so on, because their
     * numbers are not known.
     * @param {object[]} rows Rows of the footprint.
     * @returns {object[]}
     */
    static #withOpenNumbers(rows) {
        const names = new Map()
        for (const row of rows) {
            const number = SelectedPartRows.pinNumber(row)
            if (SelectedPartRows.isPad(row) && !names.has(number)) {
                names.set(number, '?' + (names.size + 1))
            }
        }
        return rows.map((row) => {
            const isPin = row.type === 'source_port'
            const name = names.get(SelectedPartRows.pinNumber(row))
            if (!name || !(isPin || SelectedPartRows.isPad(row))) return row
            const open = { ...row, port_hints: [name] }
            if (isPin) open.name = name
            delete open.pin_number
            return open
        })
    }

    /**
     * Gives pins ids of their own that share one although their numbers
     * differ. A row belongs to the last row above it that has the id.
     * @param {object[]} rows Rows of the footprint.
     * @returns {object[]}
     */
    static #withDistinctPins(rows) {
        const used = new Set(
            rows.flatMap((row) => [row.source_port_id, row.pcb_port_id])
        )
        const pins = new Map()
        const pinEndings = new Map()
        const portEndings = new Map()
        const ended = (row, field, ending) =>
            ending ? { ...row, [field]: row[field] + ending } : row
        return rows.map((row) => {
            const id = row.source_port_id
            if (row.type === 'source_port') {
                const endings = pins.get(id) || new Map()
                const number = SelectedPartRows.pinNumber(row)
                if (!endings.has(number)) {
                    let count = endings.size + 1
                    while (count > 1 && used.has(id + '_' + count)) count += 1
                    endings.set(number, count > 1 ? '_' + count : '')
                    used.add(id + endings.get(number))
                }
                pins.set(id, endings)
                pinEndings.set(id, endings.get(number))
                return ended(row, 'source_port_id', pinEndings.get(id))
            }
            if (row.type === 'pcb_port') {
                portEndings.set(row.pcb_port_id, pinEndings.get(id))
                return ended(
                    ended(row, 'source_port_id', pinEndings.get(id)),
                    'pcb_port_id',
                    pinEndings.get(id)
                )
            }
            return ended(row, 'pcb_port_id', portEndings.get(row.pcb_port_id))
        })
    }
}
