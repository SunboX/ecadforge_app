import assert from 'node:assert/strict'
import test from 'node:test'
import { SvgXmlWriter } from '../../src/core/SvgXmlWriter.mjs'

/**
 * Creates an element as the HTML parser of a browser leaves it.
 * @param {string[]} names Names of its attributes.
 * @param {object[]} [children] Elements in it.
 * @returns {object}
 */
function createElement(names, children = []) {
    return {
        attributes: names.map((name) => ({ name })),
        removeAttribute(name) {
            this.attributes = this.attributes.filter(
                (attribute) => attribute.name !== name
            )
        },
        querySelectorAll: () => children
    }
}

test('characters that XML cannot hold are removed', () => {
    assert.equal(
        SvgXmlWriter.write(
            '<svg>\u0000a\u0008\t\n\r\u001f\ufffe\ud83d\u03a9 \ud83d\ude00</svg>'
        ),
        '<svg>a\t\n\r\u03a9 \ud83d\ude00</svg>'
    )
    assert.equal(SvgXmlWriter.write(null), '')
})

test('a browser leaves out attributes that XML cannot name', (context) => {
    const inner = createElement(['data-a', '<', 'xlink:href'])
    const svg = createElement(['viewBox', '"', '="'], [inner])
    let parsed = []
    globalThis.DOMParser = class {
        parseFromString(...options) {
            parsed = options
            return {
                querySelector: () => (options[0].includes('<svg') ? svg : null)
            }
        }
    }
    globalThis.XMLSerializer = class {
        serializeToString(element) {
            return [element, ...element.querySelectorAll()]
                .map(({ attributes }) =>
                    attributes.map(({ name }) => name).join(' ')
                )
                .join('\u0001|')
        }
    }
    context.after(() => {
        delete globalThis.DOMParser
        delete globalThis.XMLSerializer
    })

    assert.equal(
        SvgXmlWriter.write('<svg viewBox="0 0 1 1"" ="">\u0001</svg>'),
        'viewBox|data-a xlink:href'
    )
    assert.deepEqual(parsed, [
        '<svg viewBox="0 0 1 1"" =""></svg>',
        'text/html'
    ])
    assert.equal(SvgXmlWriter.write('<p></p>'), '')
})
