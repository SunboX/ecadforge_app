import assert from 'node:assert/strict'
import test from 'node:test'
import { Parser } from 'circuitjson-toolkit/parser'
import { EcadDocumentComponents } from '../../src/core/ecad/EcadDocumentComponents.mjs'
import { EcadPcbInspectionModel } from '../../src/core/ecad/EcadPcbInspectionModel.mjs'
import { PcbComponentSelectionModel } from '../../src/core/PcbComponentSelectionModel.mjs'
import { PcbDrawingFrame } from '../../src/core/PcbDrawingFrame.mjs'
import { PcbSelectionMarkerBoundsResolver } from '../../src/ui/PcbSelectionMarkerBoundsResolver.mjs'
import { PcbViewRenderer } from '../../src/ui/PcbViewRenderer.mjs'
import { ViewerSidebarComponentRenderer } from '../../src/ui/ViewerSidebarComponentRenderer.mjs'
import { ViewerSidebarInteractionInspectorRenderer } from '../../src/ui/ViewerSidebarInteractionInspectorRenderer.mjs'
import { ViewerSidebarRenderer } from '../../src/ui/ViewerSidebarRenderer.mjs'
import { FakeSharedReferenceBoards } from '../helpers/FakeSharedReferenceBoards.mjs'

const { PLACES, SHARED } = FakeSharedReferenceBoards

/**
 * Opens the fake board as CircuitJSON.
 * @returns {object}
 */
function openCircuitJson() {
    return Parser.parse({
        fileName: 'shared.json',
        data: JSON.stringify(FakeSharedReferenceBoards.circuitJson())
    })
}

/**
 * Renders the board with one selected part.
 * @param {object} documentModel Board document.
 * @param {number} index Position of the part.
 * @returns {{ key: string, html: string, marker: { x: number, y: number, width: number, height: number } }}
 */
function select(documentModel, index) {
    const row = EcadDocumentComponents.resolve(documentModel)[index]
    const key = PcbComponentSelectionModel.resolveComponentKey(row, index)
    const html = PcbViewRenderer.render(
        documentModel,
        PLACES[index].isBottom ? 'bottom' : 'top',
        null,
        [],
        [],
        key
    )
    return {
        key,
        html,
        marker: PcbSelectionMarkerBoundsResolver.resolve(html, key)
    }
}

test('the marker lies on the selected part only', async () => {
    const [{ documentModel: kicad }] = await FakeSharedReferenceBoards.kicad()
    const boards = [
        ['kicad', kicad, 1, 8],
        ['altium', FakeSharedReferenceBoards.altium(), 10, 70],
        ['circuitjson', openCircuitJson(), 1, 5]
    ]
    for (const [form, documentModel, scale, limit] of boards) {
        PLACES.forEach((place, index) => {
            const { html, marker } = select(documentModel, index)
            // CircuitJSON counts y up, so its board is drawn turned over.
            const placeY = PcbDrawingFrame.point(
                { x: place.x, y: place.y * scale },
                PcbDrawingFrame.ySum(html)
            ).y

            assert.ok(marker, form)
            assert.ok(marker.width < limit, form + ' ' + marker.width)
            // The bottom view may mirror the board, its rows stay in place.
            assert.ok(
                Math.abs(marker.y + marker.height / 2 - placeY) < 1.5 * scale,
                form
            )
            if (place.isBottom) return
            assert.ok(
                Math.abs(marker.x + marker.width / 2 - place.x * scale) <
                    1.5 * scale,
                form
            )
        })
    }
})

test('a KiCad drawing lights up the footprint that is selected', async () => {
    const [{ documentModel }] = await FakeSharedReferenceBoards.kicad()
    const styleOf = (index) =>
        /pcb-component-highlight-style">([\s\S]*?)<\/style>/u.exec(
            select(documentModel, index).html
        )[1]

    assert.match(
        styleOf(1),
        /\[data-footprint-id='footprint:LOGO\*\*:1'\], [^{]*\{ opacity: 1/u
    )
    // The end of the reference belongs to it, so R1 leaves R10 alone.
    assert.match(styleOf(3), /\[data-footprint-id\^='footprint:R1:'\]/u)
})

test('the parts list marks one row and shows the reference in each', () => {
    const documentModel = openCircuitJson()
    const html = ViewerSidebarComponentRenderer.render(
        {
            activeDocumentId: 'doc-1',
            documentModel,
            documents: [{ id: 'doc-1', documentModel }],
            selectedPcbComponents: { 'doc-1': 'part_1' }
        },
        (key) => key
    )
    const rows = [
        ...html.matchAll(
            /data-pcb-component-key="([^"]*)"[^>]*aria-pressed="([^"]*)"[^>]*><span class="viewer-sidebar__component-ref">([^<]*)</gu
        )
    ].map(([, key, pressed, label]) => [key, pressed, label])

    assert.deepEqual(rows, [
        ['part_0', 'false', SHARED],
        ['part_1', 'true', SHARED],
        ['R1', 'false', 'R1'],
        ['R10', 'false', 'R10'],
        ['part_2', 'false', SHARED]
    ])
})

test('panels name the selected part by its reference', () => {
    const documentModel = openCircuitJson()
    const panel = ViewerSidebarRenderer.render(
        {
            activeDocumentId: 'doc-1',
            activeSidebarTab: 'model3d',
            activeView: '3d',
            documentModel,
            documents: [{ id: 'doc-1', documentModel }],
            selectedPcbComponents: { 'doc-1': 'part_1' }
        },
        (key) => key
    )

    assert.match(panel, /<strong>LOGO\*\*<\/strong>/u)
    assert.match(panel, /data-pcb-component-key="part_1"/u)
    assert.deepEqual(
        EcadPcbInspectionModel.resolve(documentModel).pads.map(
            ({ refdes }) => refdes
        ),
        PLACES.map(({ reference }) => reference)
    )

    const candidate = {
        kind: 'pad',
        componentKey: 'part_1',
        componentReference: SHARED
    }
    const inspector = ViewerSidebarInteractionInspectorRenderer.render(
        {
            activeDocumentId: 'doc-1',
            pcbInteractionPreview: {
                documentId: 'doc-1',
                candidates: [candidate],
                selectedCandidate: candidate
            }
        },
        (key) => key
    )
    assert.match(inspector, /LOGO\*\*/u)
    assert.doesNotMatch(inspector, /part_1/u)
})
