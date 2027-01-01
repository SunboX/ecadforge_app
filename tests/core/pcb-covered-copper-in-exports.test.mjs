import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import test from 'node:test'
import { PcbScene3dMaskCoveredCopperMaterial } from 'pcb-scene3d-viewer/scene3d'
import { PcbAssemblyExportService } from '../../src/core/PcbAssemblyExportService.mjs'
import { PcbBoardArtworkStyles } from '../../src/core/PcbBoardArtworkStyles.mjs'
import { EcadScene3dService } from '../../src/core/ecad/EcadScene3dService.mjs'
import { FakeGerberApp } from '../helpers/FakeGerberApp.mjs'
import { FakeViewerPage } from '../helpers/FakeViewerPage.mjs'
import { SvgPaint } from '../helpers/SvgPaint.mjs'

const COPPER = '#edcf62'
const PICTURE_GREEN = 0x3f9a76
const STYLES = new URL('../../src/styles/', import.meta.url)
// A picture stands alone, so rules for the theme of the page never match in it.
const PAGE = readdirSync(STYLES)
    .filter((name) => name.endsWith('.css') && !name.includes('theme'))
    .sort()
    .map((name) => readFileSync(new URL(name, STYLES), 'utf8'))
    .join('\n')

/**
 * Returns the color of copper under a mask in the 3D view.
 * @param {number} mask Packed mask color.
 * @returns {string} CSS color.
 */
function tint(mask) {
    return (
        '#' +
        PcbScene3dMaskCoveredCopperMaterial.resolveColor(mask)
            .toString(16)
            .padStart(6, '0')
    )
}

/**
 * Writes a board with copper of every kind.
 * @param {{ color?: string, tented?: boolean }} [options] Mask color, and whether the mask covers the via.
 * @returns {string} KiCad board file.
 */
function kicadBoard({ color, tented = true } = {}) {
    const mask = color
        ? `(stackup (layer "F.Mask" (type "Top Solder Mask") (color "${color}")))`
        : ''
    const tenting = tented ? '' : '(tenting none)'
    return `(kicad_pcb (version 20240108) (generator "made")
(general (thickness 1.6))
(layers (0 "F.Cu" signal) (31 "B.Cu" signal) (37 "F.SilkS" user) (39 "F.Mask" user) (44 "Edge.Cuts" user))
(setup ${mask})
(net 0 "") (net 1 "A")
(gr_rect (start 0 0) (end 60 40) (stroke (width 0.1) (type solid)) (fill none) (layer "Edge.Cuts"))
(gr_line (start 5 30) (end 15 30) (stroke (width 0.5) (type solid)) (layer "F.Cu"))
(gr_text "L" (at 40 30) (layer "F.Cu") (effects (font (size 3 3) (thickness 0.4))))
(segment (start 10 10) (end 30 10) (width 0.5) (layer "F.Cu") (net 1))
(arc (start 30 10) (mid 32 12) (end 30 14) (width 0.5) (layer "F.Cu") (net 1))
(via (at 20 20) (size 1) (drill 0.5) (layers "F.Cu" "B.Cu") ${tenting} (net 1))
(zone (net 1) (net_name "A") (layer "F.Cu") (hatch edge 0.5) (fill yes)
 (polygon (pts (xy 42 5) (xy 55 5) (xy 55 15) (xy 42 15)))
 (filled_polygon (layer "F.Cu") (pts (xy 42 5) (xy 55 5) (xy 55 15) (xy 42 15))))
(footprint "made:pad" (layer "F.Cu") (at 10 10)
 (pad "1" smd rect (at 0 0) (size 2 2) (layers "F.Cu" "F.Mask") (net 1 "A"))))`
}

/**
 * Opens a board, and tells the colors of its shapes in the exported picture.
 * @param {{ [path: string]: string }} files Files by path.
 * @returns {Promise<{ scene: object, documentModel: object, colors: (selector: string, property: string) => string[] }>}
 */
async function openPicture(files) {
    const [{ documentModel }] = await FakeViewerPage.open(files)
    const { drawing } = new FakeGerberApp([{ id: 'board', documentModel }])
    const scene = await EcadScene3dService.prepare(documentModel, {
        sessionAssets: []
    })
    const paint = new SvgPaint(
        PAGE +
            '\n' +
            PcbBoardArtworkStyles.render(null, {
                boardColor: PcbBoardArtworkStyles.boardColor(scene),
                coveredCopper: PcbBoardArtworkStyles.coveredCopper(scene)
            }),
        drawing
    )
    const resolve = (element, text) => {
        const [, name] = /^var\(\s*(--[\w-]+)/u.exec(text || '') || []
        return name ? resolve(element, paint.value(element, name)) : text
    }
    return {
        scene,
        documentModel,
        colors: (selector, property) => [
            ...new Set(
                drawing
                    .querySelectorAll(selector)
                    .filter((shape) => paint.own(shape, 'display') !== 'none')
                    .map((shape) =>
                        resolve(shape, paint.value(shape, property))
                    )
            )
        ]
    }
}

test('pictures show copper under the mask as the 3D view does', async () => {
    for (const [color, mask] of [
        ['Blue', null],
        ['Black', null],
        [undefined, PICTURE_GREEN]
    ]) {
        const { scene, colors } = await openPicture({
            'made.kicad_pcb': kicadBoard({ color })
        })
        const covered = tint(mask ?? scene.board.surfaceColor)
        for (const [selector, property] of [
            ['.pcb-segment', 'stroke'],
            ['.pcb-arc', 'stroke'],
            ['.pcb-drawing--copper', 'stroke'],
            ['.pcb-zone', 'fill'],
            [".pcb-label[data-layer='F.Cu']", 'stroke'],
            ['.pcb-via', 'fill']
        ]) {
            assert.deepEqual(colors(selector, property), [covered], selector)
        }
        assert.deepEqual(colors('.pcb-pad', 'fill'), [COPPER])
    }
})

test('the outline of a pour is no copper of the picture', () => {
    assert.match(
        PcbBoardArtworkStyles.render(null),
        /\.pcb-svg \.pcb-polygon,[^{}]*\{display:none!important;\}/u
    )
})

test('bare vias keep the color of copper', async () => {
    const { scene, colors } = await openPicture({
        'made.kicad_pcb': kicadBoard()
    })
    const bare = {
        ...scene,
        detail: {
            ...scene.detail,
            vias: scene.detail.vias.map((via) => ({
                ...via,
                isTentingTop: false,
                isTentingBottom: false
            }))
        }
    }

    assert.ok(scene.detail.vias.length)
    assert.deepEqual(colors('.pcb-via', 'fill'), [tint(PICTURE_GREEN)])
    assert.equal(PcbBoardArtworkStyles.coveredCopper(scene).vias, true)
    assert.equal(PcbBoardArtworkStyles.coveredCopper(bare).vias, false)
    assert.doesNotMatch(
        PcbBoardArtworkStyles.render(null, {
            coveredCopper: PcbBoardArtworkStyles.coveredCopper(bare)
        }),
        /\.pcb-svg \.pcb-via[,{]/u
    )
})

test('a source that says nothing on its mask has bare copper', () => {
    const scene = { board: {}, detail: { tracks: [{ layer: 'top' }] } }

    assert.equal(PcbBoardArtworkStyles.coveredCopper(scene), null)
    assert.equal(PcbBoardArtworkStyles.coveredCopper(null), null)
    assert.match(
        PcbBoardArtworkStyles.render(null),
        /--pcb-mask-covered-fill:#edcf62;/u
    )
})

test('exported tracks have the color of the picture below them', async () => {
    const picture = 'data:image/png;base64,YQ=='
    const { scene, documentModel } = await openPicture({
        'made.kicad_pcb': kicadBoard()
    })
    const trackColor = async (format, boardTextureRenderer) => {
        const { bytes } = await new PcbAssemblyExportService({
            boardTextureRenderer
        }).export({
            format,
            documentModel,
            sceneDescription: scene,
            includeModels: false
        })
        const { meshes, materials, nodes } = JSON.parse(
            new TextDecoder().decode(bytes)
        )
        const node = nodes.find(({ name }) => name === 'copper-top-track-1')
        return materials[
            meshes[node.mesh].primitives[0].material
        ].pbrMetallicRoughness.baseColorFactor
            .slice(0, 3)
            .map((value) =>
                Math.round(
                    255 *
                        (value <= 0.0031308
                            ? value * 12.92
                            : 1.055 * value ** (1 / 2.4) - 0.055)
                )
            )
            .reduce((text, value) => {
                return text + value.toString(16).padStart(2, '0')
            }, '#')
    }

    assert.equal(
        await trackColor('gltf', {
            render: () => ({ top: picture, bottom: picture })
        }),
        tint(PICTURE_GREEN)
    )
    // The plain board has a green of its own. The default renderer draws no
    // pictures outside of a browser.
    for (const renderer of [null, undefined]) {
        assert.equal(await trackColor('gltf', renderer), tint(0x0d522e))
    }
})
