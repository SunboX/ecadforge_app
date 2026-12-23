import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadLocalizedBomRenderer } from '../../src/core/ecad/EcadLocalizedBomRenderer.mjs'

/**
 * Creates rows of a made-up parts list.
 * @param {number} count Number of rows.
 * @returns {object[]}
 */
function createRows(count) {
    return Array.from({ length: count }, (_, index) => ({
        designators: ['R' + (count - index)],
        quantity: 1,
        value: index + 1 + 'k',
        pattern: '0603',
        source: 'made/resistor'
    }))
}

/**
 * Renders a parts list with the English texts of the renderer.
 * @param {number} count Number of rows.
 * @param {object} [options] Further options.
 * @returns {string}
 */
function render(count, options = {}) {
    return EcadLocalizedBomRenderer.render(createRows(count), {
        translate: (key) => key,
        ...options
    })
}

test('the header of the parts list counts one row in the singular', () => {
    const count = (number) =>
        '<p><span data-bom-count data-bom-total="' +
        number +
        '" aria-live="polite">' +
        number +
        '</span> grouped row'

    assert.ok(render(1).includes(count(1) + '</p>'))
    assert.ok(render(2).includes(count(2) + 's</p>'))
})

test('a translated count may stand anywhere in its message', () => {
    const markup = render(3, {
        translate: (key) =>
            key === 'preview.groupedRowsOther' ? 'Zeilen <{count}>' : key
    })

    assert.match(
        markup,
        /<p>Zeilen &lt;<span data-bom-count [^>]*>3<\/span>&gt;<\/p>/
    )
})

for (const isKiCad of [true, false]) {
    const kind = isKiCad ? 'KiCad' : 'other'
    test('a picture of the ' + kind + ' parts list has no controls', () => {
        const picture = render(2, { isKiCad, interactive: false })

        assert.doesNotMatch(
            picture,
            /<input|<button|data-bom-search|data-bom-no-matches/
        )
        assert.match(picture, /<th scope="col">Designators<\/th>/)
        // It lists the rows in the same order as the table of the BOM tab.
        assert.ok(picture.indexOf('<td>R1</td>') > 0)
        assert.ok(
            picture.indexOf('<td>R1</td>') < picture.indexOf('<td>R2</td>')
        )
        assert.match(render(2, { isKiCad }), /<input[^>]*data-bom-filter/)
    })
}
