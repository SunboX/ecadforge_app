import { unzipSync } from 'fflate'
import { SExpressionParser, SExpressionTree } from 'kicad-toolkit/extensions'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { SelectedPartExportService } from '../../src/core/SelectedPartExportService.mjs'

const FONT = '(effects (font (size 1.27 1.27)))'
const STROKE = '(stroke (width 0.254) (type default))'

/**
 * Writes fake KiCad documents that show one part, opens them the way the app
 * does, and reads the files of its export.
 */
export class FakePartDocuments {
    /**
     * Pins of the fake symbol: number, name, place of the wire end, direction,
     * and length. No two sides are alike, so a turned or mirrored pin shows.
     */
    static PINS = Object.freeze([
        ['1', 'IN', -7.62, 2.54, 0, 2.54],
        ['2', 'OUT', 8.89, 0, 180, 3.81],
        ['4', 'GND', -1.27, -8.89, 90, 5.08],
        ['A3', 'TOP', 1.27, 6.35, 270, 1.27]
    ])

    /** Drawing of the fake symbol. */
    static BODY = `(rectangle (start -5.08 5.08) (end 5.08 -3.81) ${STROKE} (fill (type background)))
        (polyline (pts (xy -3.81 3.81) (xy -1.27 3.81) (xy -3.81 1.27)) ${STROKE} (fill (type outline)))
        (circle (center 2.54 2.54) (radius 1.27) ${STROKE} (fill (type color) (color 40 160 60 1)))
        (arc (start 1.27 0) (mid 2.54 1.27) (end 3.81 0) ${STROKE} (fill (type none)))`

    /** Pads of the fake footprint: number, place, angle, and size. */
    static PADS = Object.freeze([
        ['1', -2, -0.5, 0, 1, 0.5],
        ['2', 0, 1, 45, 1.2, 0.4],
        ['4', -1, 2, 0, 0.6, 0.9],
        ['A3', 1.5, 0.6, 30, 1.6, 1]
    ])

    /**
     * Writes a pin of a library symbol.
     * @param {[string, string, number, number, number, number]} pin Number, name, place, direction, and length.
     * @returns {string}
     */
    static pin([number, name, x, y, angle, length]) {
        return `(pin passive line (at ${x} ${y} ${angle}) (length ${length})
            (name "${name}" ${FONT}) (number "${number}" ${FONT}))`
    }

    /**
     * Writes a library symbol.
     * @param {{ name?: string, units?: { body?: string, pins: Array }[] }} [options] Name and units, by default the fake symbol.
     * @returns {string}
     */
    static symbol({ name = 'UNEVEN', units } = {}) {
        const list = units || [
            { body: FakePartDocuments.BODY, pins: FakePartDocuments.PINS }
        ]
        return `(symbol "Made:${name}" (pin_names (offset 0.508)) (in_bom yes) (on_board yes)
            (property "Reference" "U" (at 0 8.89 0) ${FONT})
            (property "Value" "${name}" (at 0 -10.16 0) ${FONT})
            ${list
                .map(
                    ({ body = '', pins }, index) =>
                        `(symbol "${name}_${index + 1}_1" ${body} ${pins
                            .map((pin) => FakePartDocuments.pin(pin))
                            .join(' ')})`
                )
                .join(' ')})`
    }

    /**
     * Writes a sheet.
     * @param {{ reference?: string, symbol?: string, value?: string, place?: string, unit?: number, id?: string, more?: string }[]} [parts] Parts on the sheet, with further nodes. The place is what KiCad writes, with a turn and a mirror. The value is the name of the symbol unless it is given.
     * @param {string[]} [symbols] Library symbols of the sheet.
     * @returns {string}
     */
    static sheet(parts = [{}], symbols = [FakePartDocuments.symbol()]) {
        const placed = parts.map(
            (
                {
                    reference = 'U1',
                    symbol = 'UNEVEN',
                    value = symbol,
                    place = '(at 50.8 63.5 0)',
                    unit = 1,
                    id,
                    more = ''
                },
                index
            ) => `(symbol (lib_id "Made:${symbol}") ${place} (unit ${unit})
                (in_bom yes) (on_board yes)
                (uuid "${id || '00000000-0000-0000-0000-0000000001' + String(index).padStart(2, '0')}")
                (property "Reference" "${reference}" (at 50.8 50.8 0) ${FONT})
                (property "Value" "${value}" (at 50.8 76.2 0) ${FONT}) ${more})`
        )
        return `(kicad_sch (version 20250114) (generator "made")
            (uuid "00000000-0000-0000-0000-000000000001") (paper "A4")
            (lib_symbols ${symbols.join(' ')}) ${placed.join(' ')})`
    }

    /**
     * Writes a footprint on a board the way KiCad stores one: pads state their
     * angle on the board, and a footprint on the bottom side turns over around
     * its horizontal axis.
     * @param {{ reference?: string, name?: string, value?: string, x?: number, y?: number, angle?: number, isBottom?: boolean, pads?: Array, more?: string }} [options] Names, placement, pads, and further nodes.
     * @returns {string}
     */
    static footprint({
        reference = 'U1',
        name = 'LAND',
        value = 'UNEVEN',
        x = 60,
        y = 60,
        angle = 0,
        isBottom = false,
        pads = FakePartDocuments.PADS,
        more = ''
    } = {}) {
        const side = isBottom ? 'B' : 'F'
        const flip = isBottom ? -1 : 1
        const turned = (own) => (((flip * own + angle) % 360) + 360) % 360
        const nodes = pads.map(
            ([number, px, py, own, width, height]) =>
                `(pad "${number}" smd rect (at ${px} ${flip * py} ${turned(own)})
                    (size ${width} ${height}) (layers "${side}.Cu" "${side}.Mask" "${side}.Paste"))`
        )
        return `(footprint "Made:${name}" (layer "${side}.Cu") (at ${x} ${y} ${angle})
            (property "Reference" "${reference}" (at 0 ${flip * -3} ${angle}) (layer "${side}.SilkS") ${FONT})
            (property "Value" "${value}" (at 0 ${flip * 3} ${angle}) (layer "${side}.Fab") ${FONT})
            (fp_line (start -3 ${flip * -1.5}) (end 2 ${flip * -1.5})
                (stroke (width 0.12) (type solid)) (layer "${side}.SilkS"))
            (pad "" np_thru_hole circle (at 2.5 ${flip * -1} ${turned(0)})
                (size 0.8 0.8) (drill 0.8) (layers "*.Cu" "*.Mask"))
            ${nodes.join(' ')} ${more})`
    }

    /**
     * Writes a board.
     * @param {string[]} [footprints] Footprints on the board.
     * @param {number} [innerLayers] Number of inner copper layers.
     * @returns {string}
     */
    static board(
        footprints = [FakePartDocuments.footprint()],
        innerLayers = 0
    ) {
        const inner = Array.from(
            { length: innerLayers },
            (_, index) => `(${index + 1} "In${index + 1}.Cu" signal)`
        )
        return `(kicad_pcb (version 20240108) (generator "made")
            (general (thickness 1.6)) (paper "A4")
            (layers (0 "F.Cu" signal) ${inner.join(' ')} (31 "B.Cu" signal) (44 "Edge.Cuts" user))
            ${footprints.join(' ')}
            (gr_rect (start 40 40) (end 110 140) (stroke (width 0.1) (type default))
                (fill none) (layer "Edge.Cuts")))`
    }

    /**
     * Opens files the way the app does.
     * @param {Record<string, string | Uint8Array>} files Contents by their path.
     * @returns {Promise<{ id: string, documentModel: object }[]>}
     */
    static async open(files) {
        const { documents } = await EcadParserService.parseEntries(
            Object.entries(files).map(([name, content]) => ({
                name,
                buffer: (typeof content === 'string'
                    ? new TextEncoder().encode(content)
                    : content
                ).buffer
            })),
            { worker: false }
        )
        return documents.map((documentModel, index) => ({
            id: 'document-' + index,
            documentModel
        }))
    }

    /**
     * Exports a part of opened documents.
     * @param {string} format Target format.
     * @param {{ id: string, documentModel: object }[]} documents Opened documents.
     * @param {{ active?: string, part?: string, service?: object, options?: object }} [options] Path of the shown document, reference of the part, and further options.
     * @returns {Promise<{ manifest: object, paths: string[], text: (path: string) => string, tree: (path: string) => Array, bytes: (path: string) => Uint8Array }>}
     */
    static async export(
        format,
        documents,
        {
            active,
            part = 'U1',
            service = new SelectedPartExportService(),
            options
        } = {}
    ) {
        const shown =
            documents.find(
                ({ documentModel }) =>
                    documentModel.source?.fileName === active ||
                    (!active && documentModel.source?.fileType === 'kicad_pcb')
            ) || documents[0]
        const result = await service.export({
            format,
            documentId: shown.id,
            selectedComponentKey: part,
            documentModel: shown.documentModel,
            documents,
            ...options
        })
        const zip = unzipSync(result.archiveBytes)
        const text = (path) => new TextDecoder().decode(zip[path])
        return {
            manifest: result.manifest,
            paths: Object.keys(zip),
            bytes: (path) => zip[path],
            text,
            tree: (path) => SExpressionParser.parse(text(path))
        }
    }

    /**
     * Exports a part as CircuitJSON and opens only that file.
     * @param {{ id: string, documentModel: object }[]} documents Opened documents.
     * @param {object} [options] Options of the export.
     * @returns {Promise<{ id: string, documentModel: object }[]>}
     */
    static async alone(documents, options) {
        const { paths, text } = await FakePartDocuments.export(
            'circuitjson',
            documents,
            options
        )
        return FakePartDocuments.open({
            'made/part.circuit.json': text(
                paths.find((path) => path.endsWith('.circuit.json'))
            )
        })
    }

    /**
     * Reads the pins of an exported symbol.
     * @param {Array} library Tree of a symbol library.
     * @returns {Array[][]} Pins like `PINS` in each unit, in the order of their numbers.
     */
    static pinsOf(library) {
        const [symbol] = SExpressionTree.children(library, 'symbol')
        // A symbol with one unit holds its pins itself.
        return [symbol, ...SExpressionTree.children(symbol, 'symbol')]
            .map((unit) =>
                SExpressionTree.children(unit, 'pin')
                    .map((pin) => [
                        String(SExpressionTree.child(pin, 'number')[1]),
                        SExpressionTree.child(pin, 'name')[1],
                        ...SExpressionTree.child(pin, 'at').slice(1),
                        SExpressionTree.child(pin, 'length')[1]
                    ])
                    .sort((left, right) => (left[0] < right[0] ? -1 : 1))
            )
            .filter((pins) => pins.length)
    }

    /**
     * Reads the pads of an exported footprint.
     * @param {Array} footprint Tree of a footprint file.
     * @returns {Array[]} Pads like `PADS`, in the order of their numbers.
     */
    static padsOf(footprint) {
        return SExpressionTree.children(footprint, 'pad')
            .filter((pad) => pad[2] !== 'np_thru_hole')
            .map((pad) => {
                const [x, y, angle = 0] = SExpressionTree.child(
                    pad,
                    'at'
                ).slice(1)
                return [
                    String(pad[1]),
                    x,
                    y,
                    angle,
                    ...SExpressionTree.child(pad, 'size').slice(1)
                ]
            })
            .sort((left, right) => (left[0] < right[0] ? -1 : 1))
    }
}
