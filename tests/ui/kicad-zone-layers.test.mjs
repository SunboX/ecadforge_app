import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { FakeBoardApp } from '../helpers/FakeBoardApp.mjs'
import { FakeViewerPage } from '../helpers/FakeViewerPage.mjs'
import { SvgPaint } from '../helpers/SvgPaint.mjs'

const SHEET = await readFile(
    new URL('../../src/styles/25-kicad-pcb.css', import.meta.url),
    'utf8'
)
const LAYERS = ['F.SilkS', 'B.SilkS', 'F.Mask', 'B.Mask']

/**
 * Writes the corners of a square.
 * @param {number} x Left edge in millimeters.
 * @param {number} y Upper edge in millimeters.
 * @returns {string}
 */
function square(x, y) {
    return `(pts (xy ${x} ${y}) (xy ${x + 4} ${y}) (xy ${x + 4} ${y + 4}) (xy ${x} ${y + 4}))`
}

/**
 * Opens a board that holds, for each layer beside the copper, an area that
 * KiCad fills on the left and a drawn polygon on the right.
 * @returns {Promise<{ app: FakeBoardApp, id: string }>}
 */
async function openBoard() {
    const areas = LAYERS.map((layer, index) => {
        const y = 82 + 8 * index
        return `(zone (net 0) (net_name "") (layer "${layer}") (hatch edge 0.5) (fill yes)
          (polygon ${square(104, y)}) (filled_polygon (layer "${layer}") ${square(104, y)}))
         (gr_poly ${square(114, y)} (stroke (width 0) (type solid)) (fill solid) (layer "${layer}"))`
    })
    const documents = await FakeViewerPage.open({
        'made/board.kicad_pcb': `(kicad_pcb (version 20221018) (generator pcbnew)
         (layers (0 "F.Cu" signal) (31 "B.Cu" signal) (36 "B.SilkS" user) (37 "F.SilkS" user) (38 "B.Mask" user) (39 "F.Mask" user) (44 "Edge.Cuts" user))
         (net 0 "") (net 1 "A")
         (gr_rect (start 100 80) (end 130 120) (stroke (width 0.2) (type solid)) (fill none) (layer "Edge.Cuts"))
         (zone (net 1) (net_name "A") (layer "F.Cu") (hatch edge 0.5) (fill yes)
          (polygon ${square(122, 82)}) (filled_polygon (layer "F.Cu") ${square(122, 82)}))
         ${areas.join('\n')})`
    })
    return { app: new FakeBoardApp(documents), id: documents[0].id }
}

/**
 * Tells how the areas on one layer look.
 * @param {FakeBoardApp} app Opened board.
 * @param {string} layer Name of the layer.
 * @returns {object[]}
 */
function looks({ drawing }, layer) {
    const paint = new SvgPaint(SHEET, drawing)
    return drawing
        .querySelectorAll('.pcb-drawing, .pcb-zone')
        .filter((shape) => shape.getAttribute('data-layer') === layer)
        .map((shape) =>
            Object.fromEntries(
                [
                    'fill',
                    'fill-opacity',
                    'stroke',
                    'opacity',
                    'display',
                    'visibility'
                ].map((property) => [property, paint.value(shape, property)])
            )
        )
}

test('Areas that KiCad fills beside the copper look like their layer', async () => {
    const { app } = await openBoard()
    for (const side of ['top', 'bottom']) {
        app.turn(side)
        const [copper] = looks(app, 'F.Cu')
        for (const layer of LAYERS) {
            const shown = looks(app, layer)
            if (layer.startsWith('F') !== (side === 'top')) {
                assert.deepEqual(shown, [], `${layer} from the ${side}`)
                continue
            }
            const [first, second, ...rest] = shown
            assert.deepEqual(rest, [])
            assert.deepEqual(first, second, layer)
            assert.notEqual(first.fill, copper.fill, layer)
        }
    }
})

test('A measured area lists areas beside the copper like drawings', async () => {
    const { app } = await openBoard()
    /**
     * Selects the square at a place.
     * @param {number} x Left edge in millimeters.
     * @param {number} y Upper edge in millimeters.
     * @returns {{ kind: string, detail: string }[]}
     */
    const listed = (x, y) =>
        app
            .selectArea([x - 1, y - 1], [x + 5, y + 5])
            .filter(({ kind }) => kind !== 'board')

    for (const y of [82, 98]) {
        assert.equal(listed(104, y).length, 1)
        assert.deepEqual(listed(104, y), listed(114, y))
    }
    assert.deepEqual(listed(122, 82), [{ kind: 'zone', detail: 'A · top' }])
})

test('Areas beside the copper disappear with their layer', async () => {
    const { app, id } = await openBoard()
    const before = looks(app, 'F.Mask')
    app.set({ hiddenPcbLayers: { [id]: ['F.SilkS'] } })

    const hidden = looks(app, 'F.SilkS')
    for (const { display, visibility, opacity } of hidden) {
        assert.ok(
            display === 'none' || visibility === 'hidden' || opacity === '0'
        )
    }
    assert.deepEqual(looks(app, 'F.Mask'), before)
})
