import assert from 'node:assert/strict'
import test from 'node:test'
import { PcbNetHighlightCssRenderer } from '../../src/ui/PcbNetHighlightCssRenderer.mjs'
import { PcbViewRenderer } from '../../src/ui/PcbViewRenderer.mjs'

/**
 * Creates a made-up board with one pad of each kind and a via on one net.
 * @returns {object}
 */
function createPadAndViaDocument() {
    return {
        kind: 'pcb',
        fileName: 'net-highlight-fake.PcbDoc',
        summary: { title: 'Net highlight fake' },
        pcb: {
            boardOutline: {
                minX: 0,
                minY: 0,
                widthMil: 400,
                heightMil: 200,
                segments: [
                    { type: 'line', x1: 0, y1: 0, x2: 400, y2: 0 },
                    { type: 'line', x1: 400, y1: 0, x2: 400, y2: 200 },
                    { type: 'line', x1: 400, y1: 200, x2: 0, y2: 200 },
                    { type: 'line', x1: 0, y1: 200, x2: 0, y2: 0 }
                ]
            },
            layers: [{ name: 'Top Layer' }, { name: 'Bottom Layer' }],
            tracks: [],
            components: [],
            pads: [
                {
                    x: 80,
                    y: 100,
                    sizeTopX: 40,
                    sizeTopY: 60,
                    layerId: 1,
                    netName: 'SENSE_A'
                },
                {
                    x: 200,
                    y: 100,
                    sizeTopX: 60,
                    sizeTopY: 60,
                    holeDiameter: 30,
                    layerId: 74,
                    netName: 'SENSE_A'
                }
            ],
            vias: [
                {
                    x: 320,
                    y: 100,
                    diameter: 40,
                    holeDiameter: 20,
                    netName: 'SENSE_A'
                }
            ]
        },
        bom: []
    }
}

/**
 * Returns the selectors of the highlight rules that set a fill color.
 * @returns {string}
 */
function fillRuleSelectors() {
    return [
        ...PcbNetHighlightCssRenderer.render().matchAll(/([^{}]+)\{([^{}]*)\}/g)
    ]
        .filter((rule) => /(?:^|;)\s*fill:/.test(rule[2]))
        .map((rule) => rule[1])
        .join(',')
}

test('PcbNetHighlightCssRenderer fills pads and vias with the color of the tracks', () => {
    const css = PcbNetHighlightCssRenderer.render()
    const trackColor = css.match(/ stroke: (rgba\([^)]+\)) !important/)?.[1]
    const fillColors = [
        ...css.matchAll(/ fill: (rgba\([^)]+\)) !important/g)
    ].map((match) => match[1])

    assert.ok(trackColor)
    assert.deepEqual(fillColors, [trackColor])
    assert.match(
        fillRuleSelectors(),
        /\.pcb-net-highlight:is\(\.pcb-pad, \.pcb-via\)/
    )
})

test('PcbNetHighlightCssRenderer reaches the copper shapes inside grouped pads and vias', () => {
    const html = PcbViewRenderer.render(createPadAndViaDocument(), 'top')
    const selectors = fillRuleSelectors()

    for (const [group, shape, count] of [
        ['pcb-pad', 'pcb-pad__ring', 2],
        ['pcb-via', 'pcb-via__pad', 1]
    ]) {
        const groups = html.match(
            new RegExp(
                '<g (?=[^>]*data-pcb-net-name="SENSE_A")[^>]*class="' +
                    group +
                    '[ "][^>]*><(?:rect|circle) class="' +
                    shape +
                    '"',
                'g'
            )
        )
        assert.equal(groups?.length, count, group)
        assert.match(
            selectors,
            new RegExp('\\.pcb-net-highlight :is\\([^)]*\\.' + shape + '\\b')
        )
    }
})

test('PcbNetHighlightCssRenderer leaves drill holes in their own color', () => {
    assert.doesNotMatch(fillRuleSelectors(), /__hole|-drill|\[fill\]/)
})
