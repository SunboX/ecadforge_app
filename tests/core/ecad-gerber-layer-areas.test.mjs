import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EcadRendererService } from '../../src/core/ecad/EcadRendererService.mjs'

/**
 * Draws one path of a fake layer behind a clear exposure, so that the layer
 * has to be composed.
 * @param {string} name File name.
 * @param {number} width Diameter of the round aperture.
 * @param {number[][]} points Corners in millionths of a millimeter.
 * @returns {{ name: string, buffer: ArrayBuffer }}
 */
function layer(name, width, points) {
    const text = [
        '%FSLAX46Y46*%',
        '%MOMM*%',
        `%ADD10C,${width}*%`,
        'D10*',
        '%LPC*%',
        'X0Y0D03*',
        '%LPD*%',
        ...points.map(([x, y], index) => `X${x}Y${y}D0${index ? 1 : 2}*`),
        'M02*'
    ].join('\n')
    return { name, buffer: new TextEncoder().encode(text).buffer }
}

/**
 * Flashes one macro of 2 by 1 mm on a fake layer that has to be composed.
 * @param {string} name File name.
 * @param {number[][]} flashes Centers in millionths of a millimeter.
 * @returns {{ name: string, buffer: ArrayBuffer }}
 */
function macroLayer(name, flashes) {
    const text = [
        '%FSLAX46Y46*%',
        '%MOMM*%',
        '%AMBLOCK*21,1,2,1,0,0,0*%',
        '%ADD10BLOCK*%',
        'D10*',
        '%LPC*%',
        'X30000000Y30000000D03*',
        '%LPD*%',
        ...flashes.map(([x, y]) => `X${x}Y${y}D03*`),
        'M02*'
    ].join('\n')
    return { name, buffer: new TextEncoder().encode(text).buffer }
}

/**
 * Measures the area inside a closed outline.
 * @param {{ x: number, y: number }[]} corners Corners in order.
 * @returns {number} Area in square millimeters.
 */
function area(corners) {
    const doubled = corners.reduce((sum, corner, index) => {
        const next = corners[(index + 1) % corners.length]
        return sum + corner.x * next.y - next.x * corner.y
    }, 0)
    return Math.abs(doubled) / 2
}

test('A fabrication package opens although the edges of a layer almost meet', async () => {
    const { documents, diagnostics } = await EcadParserService.parseEntries(
        [
            layer('Fake-F_Cu.gtl', 0.554, [
                [0, 0],
                [48260, -152400],
                [-20320, -35560],
                [-157480, -106680]
            ]),
            layer('Fake-B_Cu.gbl', 0.3, [
                [0, 0],
                [5000000, 0]
            ])
        ],
        { worker: false }
    )

    assert.equal(documents.length, 1)
    assert.deepEqual(diagnostics, [])
    const sides = documents[0].model
        .filter((row) => row.type === 'pcb_copper_pour')
        .map((row) => row.layer)
    assert.deepEqual([...new Set(sides)].sort(), ['bottom', 'top'])
    assert.match(
        EcadRendererService.renderPcb(documents[0]),
        /<svg[^>]*pcb-svg/u
    )
})

test('A stroke of a composed layer covers the round ends of its pen', async () => {
    const { documents, diagnostics } = await EcadParserService.parseEntries(
        [
            layer('Fake-F_Cu.gtl', 2, [
                [5000000, 5000000],
                [15000000, 5000000]
            ])
        ],
        { worker: false }
    )
    const rows = documents[0].model.filter(
        (row) => row.type === 'pcb_copper_pour'
    )

    assert.deepEqual(diagnostics, [])
    assert.equal(rows.length, 1)
    // 10 mm of a line 2 mm wide, and half a pen at each of its ends.
    const corners = rows[0].brep_shape.outer_ring.vertices
    const columns = corners.map(({ x }) => x)
    assert.deepEqual([Math.min(...columns), Math.max(...columns)], [4, 16])
    assert.ok(Math.abs(area(corners) - (20 + Math.PI)) < 0.05)
})

test('Equal macros and equal layers keep their own places and sides', async () => {
    const flashes = [
        [2000000, 3000000],
        [9000000, 3000000],
        [9000000, 8000000]
    ]
    const { documents, diagnostics } = await EcadParserService.parseEntries(
        [
            macroLayer('Fake-F_Cu.gtl', flashes),
            macroLayer('Fake-B_Cu.gbl', flashes)
        ],
        { worker: false }
    )
    const areas = documents
        .flatMap((document) => document.model)
        .filter((row) => row.type === 'pcb_copper_pour')
        .map((row) => {
            const corners = row.brep_shape.outer_ring.vertices
            const columns = corners.map(({ x }) => x)
            const lines = corners.map(({ y }) => y)
            assert.ok(Math.abs(area(corners) - 2) < 0.001)
            return [
                row.layer,
                (Math.min(...columns) + Math.max(...columns)) / 2,
                (Math.min(...lines) + Math.max(...lines)) / 2
            ].join(' ')
        })
        .sort()

    assert.deepEqual(diagnostics, [])
    assert.deepEqual(areas, [
        'bottom 2 3',
        'bottom 9 3',
        'bottom 9 8',
        'top 2 3',
        'top 9 3',
        'top 9 8'
    ])
})
