import { Parser } from 'circuitjson-toolkit/parser'

/**
 * Builds canonical rows of fake schematic sheets. Placed parts state no size,
 * as native files store none.
 */
export class FakeSchematicRows {
    /**
     * Parses rows into a canonical document with one sheet of 400 by 300. The
     * rows count `y` down the sheet, as those of the KiCad tools do.
     * @param {...(object | object[])} rows Canonical rows or lists of them.
     * @returns {object} Canonical document.
     */
    static document(...rows) {
        return FakeSchematicRows.#parse([
            {
                type: 'source_project_metadata',
                software_used_string: 'KiCad'
            },
            ...rows.flat()
        ])
    }

    /**
     * Parses the same rows into a document of a program that counts `y` up.
     * @param {...(object | object[])} rows Rows that count `y` down the sheet.
     * @returns {object} Canonical document.
     */
    static foreignDocument(...rows) {
        return FakeSchematicRows.#parse(
            JSON.parse(JSON.stringify(rows.flat()), (key, value) =>
                /^y[12]?$/u.test(key) ? 300 - value : value
            )
        )
    }

    /**
     * Parses rows together with their sheet.
     * @param {object[]} rows Canonical rows.
     * @returns {object} Canonical document.
     */
    static #parse(rows) {
        return Parser.parse({
            fileName: 'sheet.json',
            data: JSON.stringify([
                {
                    type: 'schematic_sheet',
                    schematic_sheet_id: 'sheet_1',
                    width: 400,
                    height: 300
                },
                ...rows
            ])
        })
    }

    /**
     * Builds one component and the parts it is drawn in.
     * @param {string} name Component name.
     * @param {{ id: string, x: number, y: number }[]} parts Drawn parts with the
     * origin of their symbol.
     * @param {object} [fields] Further fields of every drawn part.
     * @returns {object[]} Source component and drawn parts.
     */
    static component(name, parts, fields = {}) {
        return [
            {
                type: 'source_component',
                source_component_id: 'source_' + name,
                name,
                ftype: 'simple_chip'
            },
            ...parts.map(({ id, x, y }) => ({
                type: 'schematic_component',
                schematic_component_id: id,
                source_component_id: 'source_' + name,
                center: { x, y },
                size: { width: 0, height: 0 },
                ...fields
            }))
        ]
    }

    /**
     * Builds one rectangle of a part.
     * @param {string} part Drawn part.
     * @param {number} x Left edge.
     * @param {number} y Upper edge.
     * @param {number} width Width.
     * @param {number} height Height.
     * @returns {object} Rectangle row.
     */
    static rect(part, x, y, width, height) {
        return {
            type: 'schematic_rect',
            schematic_rect_id: ['rect', part, x, y].join('_'),
            schematic_component_id: part,
            center: { x: x + width / 2, y: y + height / 2 },
            width,
            height,
            stroke_width: 1,
            is_filled: true
        }
    }

    /**
     * Builds one line of a part.
     * @param {string} part Drawn part.
     * @param {number[]} start Start point.
     * @param {number[]} end End point.
     * @param {number} [width] Stroke width.
     * @returns {object} Line row.
     */
    static line(part, [x1, y1], [x2, y2], width = 1) {
        return {
            type: 'schematic_line',
            schematic_line_id: ['line', part, x1, y1, x2, y2].join('_'),
            schematic_component_id: part,
            x1,
            y1,
            x2,
            y2,
            stroke_width: width
        }
    }

    /**
     * Builds one text of a part.
     * @param {string} part Drawn part.
     * @param {string} text Visible text.
     * @param {number} x Horizontal position.
     * @param {number} y Vertical position.
     * @param {object} [fields] Further fields.
     * @returns {object} Text row.
     */
    static text(part, text, x, y, fields = {}) {
        return {
            type: 'schematic_text',
            schematic_text_id: ['text', part, x, y].join('_'),
            schematic_component_id: part,
            text,
            position: { x, y },
            anchor: 'left',
            font_size: 10,
            rotation: 0,
            ...fields
        }
    }

    /**
     * Builds one pin that stands at the body of its symbol.
     * @param {string} component Component name.
     * @param {number} number Pin number.
     * @param {number} x Horizontal position of the body end.
     * @param {number} y Vertical position of the body end.
     * @param {'left' | 'right' | 'up' | 'down'} side Side the pin points to.
     * @param {object} [drawing] Drawn part and length of the line, as far as
     * the document states them.
     * @returns {object[]} Source port and drawn port.
     */
    static pin(component, number, x, y, side, drawing = {}) {
        const id = [component, number].join('_')

        return [
            {
                type: 'source_port',
                source_port_id: 'port_' + id,
                source_component_id: 'source_' + component,
                name: 'P' + number,
                pin_number: number
            },
            {
                type: 'schematic_port',
                schematic_port_id: 'drawn_port_' + id,
                source_port_id: 'port_' + id,
                center: { x, y },
                facing_direction: side,
                ...drawing
            }
        ]
    }

    /**
     * Builds one wire and the net it belongs to.
     * @param {string} name Net name.
     * @param {number[]} from Start point.
     * @param {number[]} to End point.
     * @returns {object[]} Net, trace and drawn wire.
     */
    static wire(name, from, to) {
        return [
            {
                type: 'source_net',
                source_net_id: 'net_' + name,
                name,
                member_source_group_ids: []
            },
            {
                type: 'source_trace',
                source_trace_id: 'trace_' + name,
                connected_source_port_ids: [],
                connected_source_net_ids: ['net_' + name]
            },
            {
                type: 'schematic_trace',
                schematic_trace_id: 'drawn_trace_' + name,
                source_trace_id: 'trace_' + name,
                junctions: [],
                edges: [
                    {
                        from: { x: from[0], y: from[1] },
                        to: { x: to[0], y: to[1] }
                    }
                ]
            }
        ]
    }
}
