import assert from 'node:assert/strict'
import test from 'node:test'
import { PcbDrawingPageStyles } from '../../src/core/PcbDrawingPageStyles.mjs'

const DRAWING = {}

/**
 * Creates a page with one linked stylesheet.
 * @param {string[]} rules Rules of the stylesheet.
 * @param {Record<string, string>} values Computed values of the drawing.
 * @param {string} [theme] Theme of the page.
 * @returns {object}
 */
function createPage(rules, values, theme) {
    return {
        documentElement: { dataset: theme ? { theme } : {} },
        defaultView: {
            getComputedStyle: (element) => {
                assert.equal(element, DRAWING)
                return { getPropertyValue: (name) => values[name] || '' }
            }
        },
        styleSheets: [
            {
                href: 'https://app.invalid/style.css',
                cssRules: rules.map((cssText) => ({
                    cssText,
                    selectorText: cssText.split('{')[0]
                }))
            }
        ]
    }
}

test('a drawing takes the look of the page along', () => {
    const page = createPage(
        [
            '.pcb-track{stroke:var(--line);}',
            '.pcb-a > .pcb-b{fill:var(--none, var( --area , red));}',
            '.menu{color:red;}'
        ],
        {
            '--line': ' rgb(1, 2, 3) ',
            '--area': '#abc',
            color: 'black',
            'font-family': '"Made Up", serif',
            'background-image': 'none'
        },
        'dark"'
    )

    assert.equal(
        PcbDrawingPageStyles.embed(
            '<svg class="pcb-svg"><style>.x{fill:var(--line)}</style><g style="fill:var(--none,blue)"/><text>var(x)</text></svg>',
            page,
            DRAWING
        ),
        '<svg data-theme="dark" class="pcb-svg"><style>' +
            '.pcb-track{stroke:rgb(1, 2, 3);}\n' +
            '.pcb-a > .pcb-b{fill:#abc;}\n' +
            ":root{color:black!important;font-family:'Made Up', serif!important;background-image:none!important;border:0!important;border-radius:0!important;box-shadow:none!important;}" +
            '</style><style>.x{fill:rgb(1, 2, 3)}</style><g style="fill:blue"/><text>var(x)</text></svg>'
    )
})

test('shapes of a file keep an opacity that differs from shape to shape', () => {
    const page = createPage(
        [
            '.pcb-a{--pcb-own-opacity:0.8;}',
            '.pcb-b{--pcb-own-opacity:var(--b);}'
        ],
        { '--b': '0.6' }
    )
    const rule = 'opacity:0.5;opacity:calc(0.5 * var(--pcb-own-opacity, 1));'

    assert.match(
        PcbDrawingPageStyles.embed(
            `<svg><style>.x{${rule}fill:var(--none, red)}</style></svg>`,
            page,
            DRAWING
        ),
        new RegExp(
            '\\{--pcb-own-opacity:0\\.8;\\}[^]*\\{--pcb-own-opacity:0\\.6;\\}' +
                `[^]*\\.x\\{${rule.replace(/[.*()]/gu, '\\$&')}fill:red\\}`,
            'u'
        )
    )
})

test('a drawing without a page stays as it is', () => {
    const svg = '<svg class="pcb-svg"><g fill="var(--line)"/></svg>'

    for (const [page, drawing] of [
        [null, null],
        [undefined, DRAWING],
        [{}, DRAWING],
        [createPage([], {}), null]
    ]) {
        assert.equal(PcbDrawingPageStyles.embed(svg, page, drawing), svg)
    }
})

test('a variable that is never closed ends the replacement', () => {
    assert.match(
        PcbDrawingPageStyles.embed(
            '<svg><g style="a:var(--a);b:var(--b"/></svg>',
            createPage([], { '--a': '1' }),
            DRAWING
        ),
        /<g style="a:1;b:var\(--b"\/>/u
    )
})
