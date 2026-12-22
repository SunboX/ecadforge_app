import assert from 'node:assert/strict'
import test from 'node:test'
import {
    PcbLibModelParser,
    PcbLibStreamExtractor
} from 'altium-toolkit/extensions'
import { SExpressionTree } from 'kicad-toolkit/extensions'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'

const { child, children } = SExpressionTree
const MILLIMETERS = 0.0254

/** Overlay on the top as Altium Designer numbers it. */
const TOP_OVERLAY = 33

/** Dark modules of the QR code for the letter A, each a third of a millimeter wide. */
const CODE_AREA = 236 / 9

/**
 * Computes the area of an outline.
 * @param {number[][]} points Corners.
 * @returns {number}
 */
function area(points) {
    return Math.abs(
        points.reduce((sum, [x, y], index) => {
            const [nextX, nextY] = points[(index + 1) % points.length]
            return sum + (x * nextY - nextX * y) / 2
        }, 0)
    )
}

/**
 * Opens a made-up part with a dashed line and a barcode on its silkscreen.
 * @param {boolean} isBottom Whether the part lies on the bottom.
 * @returns {Promise<object[]>}
 */
function openPart(isBottom) {
    const layer = `(layer "${isBottom ? 'B' : 'F'}.SilkS")`
    return FakePartDocuments.open({
        'made/part.kicad_pcb': FakePartDocuments.board([
            FakePartDocuments.footprint({
                isBottom,
                more: `(fp_line (start 0 5) (end 6 5)
                        (stroke (width 0.2) (type dash)) ${layer})
                    (barcode (at 10 10 0) ${layer} (size 7 7) (text "A")
                        (text_height 1) (type qr) (ecc_level L) (hide yes)
                        (knockout no))`
            })
        ])
    })
}

for (const isBottom of [false, true]) {
    const side = isBottom ? 'bottom' : 'top'

    test(`KiCad footprints keep gaps and bars on the silkscreen: ${side}`, async () => {
        const result = await FakePartDocuments.export(
            'kicad',
            await openPart(isBottom)
        )
        const root = result.tree(
            result.paths.find((path) => /^kicad\/[^/]+\.kicad_mod$/u.test(path))
        )
        const onSilkscreen = (kind) =>
            children(root, kind).filter(
                (node) => child(node, 'layer')?.[1] === 'F.SilkS'
            )
        const dashes = onSilkscreen('fp_line').filter(
            (node) => Number(child(child(node, 'stroke'), 'width')[1]) === 0.2
        )
        const dark = onSilkscreen('fp_poly').reduce(
            (sum, node) =>
                sum +
                area(
                    children(child(node, 'pts'), 'xy').map((point) =>
                        point.slice(1).map(Number)
                    )
                ),
            0
        )

        assert.equal(dashes.length, 2)
        assert.ok(Math.abs(dark - CODE_AREA) < 0.01, `${dark}`)
    })

    test(`Altium footprints keep gaps and bars on the overlay: ${side}`, async () => {
        const result = await FakePartDocuments.export(
            'altium',
            await openPart(isBottom)
        )
        const path = result.paths.find((name) => /\.PcbLib$/u.test(name))
        const [footprint] = PcbLibModelParser.parse(
            'made.PcbLib',
            PcbLibStreamExtractor.extractFromArrayBuffer(
                result.bytes(path).slice().buffer
            )
        ).pcbLibrary.footprints
        const onOverlay = (kind) =>
            footprint[kind].filter(({ layerId }) => layerId === TOP_OVERLAY)
        const dashes = onOverlay('tracks').filter(
            ({ width }) => Math.abs(width * MILLIMETERS - 0.2) < 0.001
        )
        const dark = onOverlay('regions').reduce(
            (sum, { points }) =>
                sum + area(points.map(({ x, y }) => [x, y])) * MILLIMETERS ** 2,
            0
        )

        assert.equal(dashes.length, 2)
        assert.ok(Math.abs(dark - CODE_AREA) < 0.01, `${dark}`)
    })
}
