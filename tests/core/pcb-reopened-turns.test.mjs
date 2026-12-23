import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EcadRendererService } from '../../src/core/ecad/EcadRendererService.mjs'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'
import { createNativePcbBuffer } from '../helpers/FakeNativePcbBuffers.mjs'

const SIDES = ['top', 'bottom']
const MIL = 0.0254

/** Parts of the invented boards: one on each side, turned by 30 degrees. */
const PARTS = [
    { reference: 'U1', x: 60, y: 60, angle: 30 },
    { reference: 'U2', x: 80, y: 60, angle: 30, isBottom: true }
]

/** Long and narrow, so that a wrong turn shows. */
const PAD = ['1', 0, 0, 10, 3, 0.6]

/**
 * Opens a file the way the app does.
 * @param {string} name Name of the file.
 * @param {string | ArrayBuffer} content Content.
 * @returns {object}
 */
function open(name, content) {
    return EcadParserService.parseArrayBuffer(
        name,
        typeof content === 'string'
            ? new TextEncoder().encode(content).buffer
            : content
    )
}

/**
 * Opens an invented board and the CircuitJSON file that was saved from it.
 * @param {string} name Name of the file.
 * @param {string | ArrayBuffer} content Content.
 * @returns {{ direct: object, reopened: object }}
 */
function openBoth(name, content) {
    const direct = open(name, content)
    return {
        direct,
        reopened: open('made.circuit.json', JSON.stringify(direct.model))
    }
}

/**
 * Opens an invented KiCad board with a narrow pad, a slot, and a text on every
 * part. KiCad mirrors texts on the bottom.
 * @returns {{ direct: object, reopened: object }}
 */
function openKicad() {
    const footprints = PARTS.map((part) => {
        const flip = part.isBottom ? -1 : 1
        const turn = part.angle + flip * PAD[3]
        return FakePartDocuments.footprint({
            ...part,
            pads: [PAD],
            more: `(pad "2" thru_hole oval (at 0 ${flip * 6} ${turn}) (size 3 1.2)
                (drill oval 2.2 0.6) (layers "*.Cu" "*.Mask"))
                (fp_text user "TURN" (at 0 ${flip * 9} ${part.angle})
                (layer "${part.isBottom ? 'B' : 'F'}.SilkS") (effects
                (font (size 1 1)) ${part.isBottom ? '(justify mirror)' : ''}))`
        })
    })
    return openBoth(
        'made/turned.kicad_pcb',
        FakePartDocuments.board(footprints)
    )
}

/**
 * Opens an invented Altium board with a narrow pad on every part.
 * @returns {{ direct: object, reopened: object }}
 */
function openAltium() {
    const parts = PARTS.map(({ reference, x, angle, isBottom }) => ({
        designator: reference,
        footprint: 'NARROW',
        side: isBottom ? 'bottom' : 'top',
        rotation: angle,
        pads: [
            { name: '1', x: x * 20, y: 1000, sizes: [[120, 24]], rotation: 40 }
        ]
    }))
    const outline = [
        { x: 0, y: 0 },
        { x: 2000, y: 0 },
        { x: 2000, y: 2000 },
        { x: 0, y: 2000 }
    ]
    return openBoth(
        'made/turned.PcbDoc',
        createNativePcbBuffer(parts, { outline })
    )
}

/**
 * Reads how far the drawn shapes of a kind are turned, as a line without a
 * direction, in the order of their places.
 * @param {object} documentModel Opened board.
 * @param {string} side Shown side.
 * @param {RegExp} kind Class of the shapes.
 * @returns {string[]} Place and angle from 0 up to 180.
 */
function drawnTurns(documentModel, side, kind) {
    const drawing = String(
        EcadRendererService.renderPcb(documentModel, { side })
    )
    const turns = (drawing.match(/<\w+ [^>]*>/gu) || [])
        .filter((tag) => kind.test(tag))
        .map((tag) => /rotate\((\S+) (\S+) ([^)]+)\)/u.exec(tag))
        .filter(Boolean)
        .map(([, angle, x, y]) => [
            Number(Number(x).toFixed(3)),
            Number(Number(y).toFixed(3)),
            Number(((Number(angle) + 720) % 180).toFixed(3))
        ])
    return [...new Set(turns.map(String))].sort()
}

/**
 * Lists the points around a place where a click meets a pad.
 * @param {object} documentModel Opened board.
 * @param {string} side Shown side.
 * @param {{ x: number, y: number }} place Middle of the pad in millimeters.
 * @param {number} [unit] Millimeters in a unit of the board.
 * @returns {string[]}
 */
function clicks(documentModel, side, place, unit = 1) {
    const steps = Array.from({ length: 17 }, (_, index) => (index - 8) * 0.19)
    return steps.flatMap((x) =>
        steps
            .filter((y) =>
                EcadRendererService.hitTestPcb(
                    documentModel,
                    { x: (place.x + x) / unit, y: (place.y + y) / unit },
                    { side, tolerance: 0 }
                ).some((hit) => /pad|via/u.test(hit.kind || hit.type || ''))
            )
            .map((y) => `${x.toFixed(2)} ${y.toFixed(2)}`)
    )
}

test('a reopened KiCad board draws turned pads and slots as the file itself', () => {
    const { direct, reopened } = openKicad()

    for (const side of SIDES) {
        const pads = /class="pcb-(?:pad|via)[ "]/u
        const drawn = drawnTurns(reopened, side, pads)

        // Pads at 40 degrees on the top and 20 on the bottom against the clock.
        assert.ok(drawn.includes('60,60,140'), `${side}: ${drawn}`)
        assert.ok(drawn.includes('80,60,160'), `${side}: ${drawn}`)
        assert.equal(drawn.length, 4)
        assert.deepEqual(drawn, drawnTurns(direct, side, pads))

        const holes = /class="pcb-(?:pad-drill|via__hole)[ "]/u
        const slots = drawnTurns(reopened, side, holes)
        assert.equal(slots.length, 2, `${side}: ${slots}`)
        assert.deepEqual(slots, drawnTurns(direct, side, holes))
    }
})

test('clicks meet the turned pads of a reopened KiCad board on both sides', () => {
    const { direct, reopened } = openKicad()

    PARTS.forEach((part, index) => {
        const side = SIDES[index]
        const met = clicks(direct, side, part)

        assert.ok(met.length > 20, side)
        assert.deepEqual(clicks(reopened, side, part), met, side)
    })
})

test('texts of a reopened KiCad board lean as KiCad draws them', () => {
    const { reopened } = openKicad()

    // 30 degrees against the clock on both sides, seen from the top.
    for (const side of SIDES) {
        const texts = drawnTurns(reopened, side, /class="pcb-silkscreen"/u)
        for (const place of ['64.5,67.794,150', '75.5,52.206,150']) {
            assert.ok(texts.includes(place), `${side}: ${texts}`)
        }
    }
})

test('a reopened Altium board shows and selects turned pads as the file itself', () => {
    const { direct, reopened } = openAltium()

    PARTS.forEach((part, index) => {
        const side = SIDES[index]
        const place = { x: part.x * 20 * MIL, y: 1000 * MIL }
        const met = clicks(direct, side, place, MIL)

        assert.ok(met.length > 20, side)
        assert.deepEqual(clicks(reopened, side, place), met, side)
        assert.deepEqual(
            drawnTurns(reopened, side, /class="pcb-pad /u).map(
                (turn) => turn.split(',')[2]
            ),
            ['140', '140']
        )
    })
})
