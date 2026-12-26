import assert from 'node:assert/strict'
import test from 'node:test'
import { FakeBoardApp } from '../helpers/FakeBoardApp.mjs'
import { FakePartDocuments } from '../helpers/FakePartDocuments.mjs'

/**
 * Opens an invented board with parts on both sides.
 * @returns {Promise<{ app: FakeBoardApp, side: () => string, select: (key: string) => void, set: (field: string, value: any) => void }>}
 */
async function openBoard() {
    const documents = await FakePartDocuments.open({
        'made/sides.kicad_pcb': FakePartDocuments.board(
            [
                { reference: 'R1', x: 60, y: 60 },
                { reference: 'R2', x: 60, y: 80, isBottom: true },
                { reference: 'R3', x: 80, y: 80, isBottom: true }
            ].map((place) =>
                FakePartDocuments.footprint({
                    ...place,
                    pads: [['1', 0, 0, 0, 1, 1]]
                })
            )
        )
    })
    const app = new FakeBoardApp(documents)
    const [{ id }] = documents

    return {
        app,
        side: () =>
            app.viewer.content.innerHTML.match(
                /data-pcb-view-active-side="([^"]+)"/
            )?.[1],
        select: (key) => app.set({ selectedPcbComponents: { [id]: key } }),
        set: (field, value) => app.set({ [field]: { [id]: value } })
    }
}

test('The side chosen by hand stays while a part of the other side is selected', async () => {
    const { app, side, select, set } = await openBoard()

    select('R2')
    assert.equal(side(), 'bottom')
    app.turn('top')
    assert.equal(side(), 'top')

    for (const [change, act] of [
        ['hidden layer', () => set('hiddenPcbLayers', ['F.Silkscreen'])],
        ['hidden objects', () => set('hiddenPcbObjects', ['tracks'])],
        ['slider', () => set('pcbObjectOpacities', { pads: 0.5 })],
        ['selected net', () => set('selectedNets', 'NET_A')],
        ['sidebar', () => app.set({ activeSidebarTab: 'layers' })],
        ['language', () => app.set({ locale: 'de' })]
    ]) {
        act()
        assert.equal(side(), 'top', change)
    }
})

test('A newly selected part turns the board to its side', async () => {
    const { app, side, select } = await openBoard()

    select('R2')
    app.turn('top')
    select('R3')
    assert.equal(side(), 'bottom')
    select('R1')
    assert.equal(side(), 'top')

    // Without a selection, the side stays, and the same part counts again.
    app.turn('bottom')
    select('')
    assert.equal(side(), 'bottom')
    select('R1')
    assert.equal(side(), 'top')
})
