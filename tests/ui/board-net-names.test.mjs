import assert from 'node:assert/strict'
import test from 'node:test'
import { FakeNetBoards } from '../helpers/FakeNetBoards.mjs'
import { FakeNetPage } from '../helpers/FakeNetPage.mjs'

const { NAMES, PLACES, rowOf } = FakeNetBoards
const SIDES = ['top', 'bottom']

/**
 * Lists the rows of copper that light up.
 * @param {FakeNetPage} page Page.
 * @returns {number[]}
 */
const litRows = (page) => [...new Set(page.lit.map(FakeNetPage.rowOf))]

test('every row of the net list lights the copper of its net on both sides', async () => {
    const page = await FakeNetPage.kicad()
    assert.deepEqual(
        page.rows.map(FakeNetPage.nameIn).sort(),
        [...NAMES].sort()
    )

    for (const side of SIDES) {
        page.turnTo(side)
        NAMES.forEach((name, index) => {
            page.press(name)
            assert.deepEqual(page.pressed, [name], side)
            assert.deepEqual(litRows(page), [rowOf(index)], `${side} ${name}`)
            // Two tracks, one pad, and the ring and hole of a via.
            assert.equal(page.lit.length, 5, `${side} ${name}`)

            page.press(name)
            assert.deepEqual(page.pressed, [], `${side} ${name}`)
            assert.equal(page.lit.length, 0, `${side} ${name}`)
        })
    }
})

test('a click on copper marks the row of its net on both sides', async () => {
    const page = await FakeNetPage.kicad()

    for (const side of SIDES) {
        page.turnTo(side)
        NAMES.forEach((name, index) => {
            const place = index % 2 ? PLACES.track : PLACES.via
            page.point('click', place, rowOf(index))
            assert.deepEqual(page.pressed, [name], side)
            assert.deepEqual(litRows(page), [rowOf(index)], `${side} ${name}`)

            page.point('click', place, rowOf(index))
            assert.deepEqual(page.pressed, [], `${side} ${name}`)
            assert.equal(page.lit.length, 0, `${side} ${name}`)
        })
    }
})

test('a net under the pointer lights up together with its row', async () => {
    const page = await FakeNetPage.kicad()

    for (const [name, place] of [
        ['/A_B', PLACES.track],
        ['/A-B', PLACES.via],
        ['X', PLACES.pad],
        ["/IT'S", PLACES.track]
    ]) {
        const row = rowOf(NAMES.indexOf(name))
        page.point('mousemove', place, row)
        assert.deepEqual(page.previewed, [name])
        assert.deepEqual(litRows(page), [row], name)
        assert.deepEqual(page.pressed, [], name)
    }
})

test('the net list finds nets by the names of the file and of the document', async () => {
    const page = await FakeNetPage.kicad()

    for (const [text, names] of [
        ['+3V3', ['+3V3']],
        ['p3v3', ['+3V3']],
        ['/~{reset', ['/~{RESET}']],
        ['bus[0', ['/BUS[0]']],
        ['BUS_1', ['/BUS{1}']],
        ['a-b', ['/A-B']],
        ['a_b_2', ['/A_B']],
        ['größe', ['/Größe']],
        ['net-(', ['Net-(R1-Pad1)']],
        ['nothing', []]
    ]) {
        assert.deepEqual(page.search(text), names, text)
    }
    assert.equal(page.search('').length, NAMES.length)
})

test('the button beside a net copies the name of the file', async () => {
    const page = await FakeNetPage.kicad()
    const copied = page.rows.map((row) =>
        row.parentElement
            .querySelector('[data-component-copy-text]')
            .getAttribute('data-component-copy-text')
    )

    assert.deepEqual(copied, page.rows.map(FakeNetPage.nameIn))
    assert.deepEqual(copied.sort(), [...NAMES].sort())
})

test('a measured area marks the net of the copper inside of it', async () => {
    const page = await FakeNetPage.kicad()

    for (const name of ['/A-B', '/A_B', '+3V3', 'X', '/X']) {
        const row = rowOf(NAMES.indexOf(name))
        page.pressTool('[data-pcb-measure-tool="bounds"]')
        page.point('click', PLACES.area - 2, row - 0.5)
        page.point('click', PLACES.area + 2, row + 0.5)
        page.pressTool('[data-pcb-measure-action="select"]')
        assert.deepEqual(page.pressed, [name])
        assert.deepEqual(litRows(page), [row], name)
    }
})

test('a KiCad board saved as CircuitJSON keeps its nets apart', async () => {
    const page = await FakeNetPage.circuitJson()
    assert.deepEqual(
        page.rows.map(FakeNetPage.nameIn).sort(),
        [...NAMES].sort()
    )

    for (const side of SIDES) {
        page.turnTo(side)
        NAMES.forEach((name, index) => {
            page.press(name)
            assert.deepEqual(page.pressed, [name], side)
            assert.deepEqual(litRows(page), [rowOf(index)], `${side} ${name}`)
        })
    }

    page.turnTo('top')
    const rows = new Map(
        page.rows.map((row) => [
            row.getAttribute('data-pcb-net-key'),
            rowOf(NAMES.indexOf(FakeNetPage.nameIn(row)))
        ])
    )
    const copper = page.drawing.querySelectorAll('[data-pcb-net-name]')
    assert.ok(copper.length > NAMES.length)
    for (const shape of copper) {
        const key = shape.getAttribute('data-pcb-net-name')
        assert.equal(FakeNetPage.rowOf(shape), rows.get(key), key)
    }
})
