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
