import assert from 'node:assert/strict'
import test from 'node:test'
import { FakeGerberApp } from '../helpers/FakeGerberApp.mjs'

const ALL_FILES = 'F_Cu B_Cu F_SilkS Edge_Cuts PTH NPTH'

/**
 * Describes what the app shows of the board with some layers switched off.
 * @param {string} files Names of the visible files.
 * @param {string} [side] Board side.
 * @returns {object}
 */
const board = (files, side = 'top') => ({
    mode: 'composite',
    side,
    button: side,
    files,
    marked: 'Composite'
})

test('The layer list hides and shows layers of a Gerber board', async () => {
    const app = await FakeGerberApp.open()

    for (const [names, rest] of [
        ['F_Cu', 'B_Cu F_SilkS Edge_Cuts PTH NPTH'],
        ['B_Cu', 'F_Cu F_SilkS Edge_Cuts PTH NPTH'],
        ['F_Cu B_Cu', 'F_SilkS Edge_Cuts PTH NPTH'],
        ['F_SilkS', 'F_Cu B_Cu Edge_Cuts PTH NPTH'],
        ['Edge_Cuts', 'F_Cu B_Cu F_SilkS PTH NPTH'],
        ['PTH', 'F_Cu B_Cu F_SilkS Edge_Cuts NPTH'],
        ['Edge_Cuts PTH NPTH', 'F_Cu B_Cu F_SilkS'],
        // The drawing of the whole board has no masks and no paste.
        ['F_Mask', ALL_FILES],
        ['F_Paste B_Paste', ALL_FILES]
    ]) {
        app.pressLayer('toggle', names)
        assert.deepEqual(app.shown, board(rest), names + ' off')
        app.pressLayer('toggle', names)
        assert.deepEqual(app.shown, board(ALL_FILES), names + ' on')
    }
})

test('The layer list shows single layers of a Gerber board', async () => {
    const app = await FakeGerberApp.open()

    for (const [names, files] of [
        ['F_Cu B_Cu', 'F_Cu B_Cu'],
        ['F_Cu', 'F_Cu'],
        // The board stays as it lies, seen from the top.
        ['B_Cu', 'B_Cu'],
        ['F_SilkS B_SilkS', 'F_SilkS'],
        ['F_SilkS', 'F_SilkS'],
        ['Edge_Cuts PTH NPTH', 'Edge_Cuts PTH NPTH'],
        ['Edge_Cuts', 'Edge_Cuts'],
        ['NPTH', 'NPTH']
    ]) {
        app.pressLayer('only', names)
        assert.deepEqual(app.shown, board(files), names)
    }
    for (const [preset, files] of [
        ['front', 'F_Cu F_SilkS Edge_Cuts PTH NPTH'],
        ['back', 'B_Cu Edge_Cuts PTH NPTH'],
        ['copper', 'F_Cu B_Cu'],
        ['drawings', 'F_SilkS Edge_Cuts'],
        ['all', ALL_FILES]
    ]) {
        app.pressPreset(preset)
        assert.deepEqual(app.shown, board(files), preset)
    }
})

test('Layers that a Gerber board leaves out show up on their own', async () => {
    const app = await FakeGerberApp.open()

    for (const names of [
        'F_Mask B_Mask',
        'F_Mask',
        'B_Mask',
        'F_Paste B_Paste',
        'F_Paste',
        'B_Paste',
        // The silkscreen of the side that is turned away.
        'B_SilkS'
    ]) {
        app.pressLayer('only', names)
        assert.deepEqual(app.shown, { ...board(names), mode: 'separated' })
    }

    app.turn('bottom')
    assert.deepEqual(app.shown, board('B_SilkS', 'bottom'))
    app.pressPreset('all')
    app.turn('top')
    assert.deepEqual(app.shown, board(ALL_FILES))
})

test('The layer list leads from a chosen Gerber file to the board', async () => {
    const app = await FakeGerberApp.open()

    app.choose('B_Mask')
    app.pressLayer('toggle', 'F_Cu')
    assert.deepEqual(
        app.shown,
        board('B_Cu B_SilkS Edge_Cuts PTH NPTH', 'bottom')
    )

    // A chosen file is shown even though the layer list hides its layer.
    app.choose('F_Cu')
    assert.equal(app.shown.files, 'F_Cu')
    app.chooseBoard()
    assert.deepEqual(app.shown, board('B_Cu F_SilkS Edge_Cuts PTH NPTH'))

    app.choose('F_Paste')
    app.pressPreset('copper')
    assert.deepEqual(app.shown, board('F_Cu B_Cu'))

    app.choose('F_Paste')
    app.pressKey('2')
    assert.deepEqual(app.shown, board('F_Cu'))
    app.pressKey('2')
    assert.deepEqual(app.shown, board('F_Cu B_Cu'))
})

test('Faded and hidden shapes stay so in every Gerber drawing', async () => {
    const app = await FakeGerberApp.open()
    assert.equal(app.objectRules, '')

    app.set({
        pcbObjectOpacities: { board: { tracks: 40 } },
        hiddenPcbObjects: { board: ['pads'] }
    })
    const rules = app.objectRules
    assert.match(
        rules,
        /\.pcb-svg--gerber \.pcb-track[^{}]* \{[^{}]* fill-opacity: 0\.4\b/
    )
    assert.match(rules, /\.pcb-svg--gerber \.pcb-pad[^{}]* \{ opacity: 0(?!\.)/)

    for (const name of ['F_Cu', 'B_Mask', 'PTH']) {
        app.choose(name)
        assert.equal(app.objectRules, rules, name)
    }
    app.set({ pcbObjectOpacities: {}, hiddenPcbObjects: {} })
    assert.equal(app.objectRules, '')
    assert.equal(app.shown.files, 'PTH')
})
