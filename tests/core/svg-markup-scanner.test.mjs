import assert from 'node:assert/strict'
import test from 'node:test'
import { SvgMarkupScanner } from '../../src/core/SvgMarkupScanner.mjs'

// Text with a character outside of Latin-1 takes another path in the engine.
const LARGE = '\u03a9' + '{"a":"b > c"} '.repeat(900_000)

test('a start tag ends behind its attribute values', () => {
    for (const [markup, expected] of [
        ['<g/><text x="1">a</text>', '<text x="1">'],
        ['<text a="1 > 0" b = \'>\'>a', '<text a="1 > 0" b = \'>\'>'],
        ['<text a="1"" b>a', '<text a="1"" b>'],
        ['<text a="1>a', '<text a="1>'],
        ['<text\n>a', '<text\n>'],
        ['<text/>', '<text/>'],
        ['<textPath x="1"/><text>', '<text>']
    ]) {
        const tag = SvgMarkupScanner.startTag(markup, 'text')
        assert.equal(tag.text, expected)
        assert.equal(markup.slice(tag.start, tag.end), expected)
    }
    for (const markup of ['', '<g/>', '<text', '<text x="1"', '<texts>']) {
        assert.equal(SvgMarkupScanner.startTag(markup, 'text'), null)
    }
})

test('every start tag of a name is replaced', () => {
    assert.equal(
        SvgMarkupScanner.replaceStartTags(
            '<g><text x="1">a</text><text>b</text></g>',
            'text',
            (tag) => tag.replace('<text', '<text y="2"')
        ),
        '<g><text y="2" x="1">a</text><text y="2">b</text></g>'
    )
    assert.equal(
        SvgMarkupScanner.replaceStartTags('<g/>', 'text', () => ''),
        '<g/>'
    )
})

test('elements are removed with their content', () => {
    for (const [markup, expected] of [
        ['<a/><metadata>{}</metadata><b/>', '<a/><b/>'],
        ['<metadata id="1">x</metadata><b/><metadata></metadata>', '<b/>'],
        ['<metadata/><b/><metadata>x</metadata>', '<b/>'],
        ['<metadata>x<b/>', '<metadata>x<b/>'],
        ['<b/>', '<b/>']
    ]) {
        assert.equal(
            SvgMarkupScanner.removeElements(markup, 'metadata'),
            expected
        )
    }
})

test('an element ends behind the elements of its name in it', () => {
    for (const [element, rest] of [
        ['<g><g/><g x="1"><g></g></g>a</g>', '<g></g>'],
        ['<g/>', '<g></g>'],
        ['<g><b/></g>', '</g>']
    ]) {
        const text = element + rest
        const tag = SvgMarkupScanner.startTag(text, 'g')
        assert.equal(
            SvgMarkupScanner.elementEnd(text, 'g', tag),
            element.length
        )
    }
    for (const markup of ['<g>', '<g><g></g>']) {
        const tag = SvgMarkupScanner.startTag(markup, 'g')
        assert.equal(SvgMarkupScanner.elementEnd(markup, 'g', tag), -1)
    }
})

test('elements are chosen by their start tag', () => {
    assert.equal(
        SvgMarkupScanner.removeElements(
            '<g class="a"><g class="b"><g>1</g></g><g>2</g></g><g class="b"/>',
            'g',
            (tag) => tag.includes('class="b"')
        ),
        '<g class="a"><g>2</g></g>'
    )
})

test('content and attributes of any size are read', () => {
    const element = `<metadata>${LARGE}</metadata>`
    assert.equal(
        SvgMarkupScanner.removeElements(
            `<a/>${element}<b/>${element}<c/>`,
            'metadata'
        ),
        '<a/><b/><c/>'
    )
    const tag = `<svg data-a='${LARGE}'>`
    assert.equal(SvgMarkupScanner.startTag(tag + '<g/>', 'svg').end, tag.length)
})
