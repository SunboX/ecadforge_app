import assert from 'node:assert/strict'
import test from 'node:test'
import {
    CircuitJsonKicadProjectExporter,
    SExpressionParser,
    SExpressionTree
} from 'kicad-toolkit/extensions'
import { PcbScene3dCopperTextFactory } from 'pcb-scene3d-viewer/scene3d'
import { EcadRendererService } from '../../src/core/ecad/EcadRendererService.mjs'
import { EcadScene3dService } from '../../src/core/ecad/EcadScene3dService.mjs'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'

const ANGLES = [0, 30, 90, 250]
const CASES = ['F.SilkS', 'B.SilkS', 'F.Cu', 'B.Cu'].flatMap((layer) =>
    [false, true].flatMap((isMirrored) =>
        ['board', 'part', 'dimension'].flatMap((owner) =>
            ANGLES.map((angle) => ({ layer, isMirrored, owner, angle }))
        )
    )
)

/**
 * Opens an invented KiCad board with one slanted text, directly and once more
 * from the CircuitJSON file of the board.
 * @param {{ layer: string, isMirrored: boolean, owner: string, angle: number }} text Text.
 * @returns {Promise<object[]>} Both document models.
 */
async function open({ layer, isMirrored, owner, angle }) {
    const rest = `(layer "${layer}") (effects (font (size 1 1) (thickness 0.15))
        (justify left${isMirrored ? ' mirror' : ''}))`
    const side = layer[0]
    const nodes = {
        board: `(gr_text "-" (at 60 60 ${angle}) ${rest})`,
        part: `(footprint "Made:Text" (layer "${side}.Cu") (at 58 57 75)
            (property "Reference" "U1" (at 0 -9) (layer "${side}.Fab") (hide yes))
            (fp_text user "-" (at 1 2 ${angle} unlocked) ${rest}))`,
        dimension: `(dimension (type leader) (layer "${layer}")
            (pts (xy 40 40) (xy 44 42)) (height 0)
            (format (units 3) (units_format 0) (precision 4) (override_value "-"))
            (style (thickness 0.1) (arrow_length 1) (text_position_mode 2)
                (extension_offset 0.5))
            (gr_text "-" (at 60 60 ${angle}) ${rest}))`
    }
    const [direct] = await FakePartDocuments.open({
        'made/text.kicad_pcb': FakePartDocuments.board([nodes[owner]])
    })
    const [again] = await FakePartDocuments.open({
        'made/text.circuit.json': JSON.stringify(direct.documentModel.model)
    })
    return [direct.documentModel, again.documentModel]
}

/**
 * Checks the direction in which a text reads. KiCad mirrors it first and then
 * turns it against the clock as seen from the top, on both sides of the board.
 * @param {{ x: number, y: number }[]} stroke Ends of the letter `-`, `y` down.
 * @param {{ isMirrored: boolean, angle: number }} text Text.
 * @param {string} name Name of the case.
 * @returns {void}
 */
function assertDirection([start, end], { isMirrored, angle }, name) {
    const turn = (angle * Math.PI) / 180
    const sign = isMirrored ? -1 : 1
    const length = Math.hypot(end.x - start.x, end.y - start.y)
    const distance = Math.hypot(
        (end.x - start.x) / length - sign * Math.cos(turn),
        (end.y - start.y) / length + sign * Math.sin(turn)
    )
    assert.ok(distance < 0.001, name)
}

/**
 * Names a case.
 * @param {{ layer: string, isMirrored: boolean, owner: string, angle: number }} text Text.
 * @returns {string}
 */
function nameOf({ layer, isMirrored, owner, angle }) {
    return `${owner} ${layer} ${isMirrored ? 'mirrored' : 'normal'} ${angle}`
}

test('the board view turns texts of KiCad boards as KiCad does', async () => {
    for (const text of CASES) {
        const [direct] = await open(text)
        const svg = EcadRendererService.renderPcb(direct, {
            side: text.layer.startsWith('B') ? 'bottom' : 'top'
        })
        const [, transform] = svg.match(
            /class="pcb-label"[^>]*aria-label="-"[^>]*transform="([^"]*)"/u
        )
        const turned = Number(transform.match(/rotate\(([-\d.]+)/u)[1])
        const sign = transform.includes('scale(-1 1)') ? -1 : 1
        const turn = (turned * Math.PI) / 180
        assertDirection(
            [
                { x: 0, y: 0 },
                { x: sign * Math.cos(turn), y: sign * Math.sin(turn) }
            ],
            text,
            nameOf(text)
        )
    }
})

test('the 3D view turns texts of KiCad boards as KiCad does', async () => {
    for (const text of CASES) {
        for (const [index, model] of (await open(text)).entries()) {
            const { detail } = EcadScene3dService.build(model)
            const [shown] = [
                ...detail.copperTexts,
                ...detail.silkscreen.top.texts,
                ...detail.silkscreen.bottom.texts
            ]
            const [stroke] =
                PcbScene3dCopperTextFactory.strokeLines(shown).strokes
            assertDirection(
                stroke,
                text,
                `${nameOf(text)} ${index ? 'reopened' : 'direct'}`
            )
        }
    }
})

test('exported KiCad boards keep the angles of texts', async () => {
    for (const text of CASES) {
        const [{ model }] = await open(text)
        const { entries } = CircuitJsonKicadProjectExporter.export(model)
        const { bytes } = entries.find(({ path }) =>
            path.endsWith('.kicad_pcb')
        )
        const board = SExpressionParser.parse(new TextDecoder().decode(bytes))
        const nodes = [
            ...SExpressionTree.children(board, 'gr_text'),
            ...SExpressionTree.children(board, 'footprint').flatMap((part) =>
                SExpressionTree.children(part, 'fp_text')
            )
        ]
        const node = nodes.find((entry) => entry.includes('-'))
        const at = SExpressionTree.child(node, 'at')
        const justify = SExpressionTree.child(
            SExpressionTree.child(node, 'effects'),
            'justify'
        )
        assert.equal(Number(at[3] || 0), text.angle, nameOf(text))
        assert.equal(justify.includes('mirror'), text.isMirrored, nameOf(text))
    }
})
