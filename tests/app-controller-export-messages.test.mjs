import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { Parser } from 'circuitjson-toolkit/parser'
import { AppControllerPcbAssemblyExport } from '../src/AppControllerPcbAssemblyExport.mjs'
import { AppControllerSelectedPartExport } from '../src/AppControllerSelectedPartExport.mjs'

/**
 * Builds a translator from the German catalog of the app.
 * @returns {Promise<(key: string) => string>}
 */
async function loadGermanTranslator() {
    const raw = await readFile(
        new URL('../src/i18n/de.json', import.meta.url),
        'utf8'
    )
    const messages = JSON.parse(raw)
    return (key) => messages[key] || key
}

/**
 * Builds a fake view that records export feedback.
 * @returns {object}
 */
function createRecordingView() {
    const view = {
        events: [],
        statuses: [],
        downloads: [],
        showExportProgress: (progress) =>
            view.events.push({ type: 'show', ...progress }),
        updateExportProgress: (progress) =>
            view.events.push({ type: 'update', ...progress }),
        hideExportProgress: () => view.events.push({ type: 'hide' }),
        downloadBytes: (fileName) => view.downloads.push(fileName),
        setStatus: (message, status = 'info') =>
            view.statuses.push({ message, status })
    }
    return view
}

/**
 * Builds a state stub with one fake board document.
 * @param {object} [documentModel] Document model.
 * @returns {{ getSnapshot: () => object }}
 */
function createState(documentModel = { fileName: 'fake-board.kicad_pcb' }) {
    return {
        getSnapshot: () => ({
            activeDocumentId: 'doc-1',
            documentModel,
            documents: [{ id: 'doc-1', documentModel }],
            selectedPcbComponents: { 'doc-1': 'Q7' },
            sessionAssets: []
        })
    }
}

test('PCB assembly export reports progress and result in German', async () => {
    const translate = await loadGermanTranslator()
    const view = createRecordingView()

    await AppControllerPcbAssemblyExport.handle({
        change: { documentId: 'doc-1', format: 'step' },
        state: createState(),
        view,
        translate,
        pcbAssemblyExportService: {
            async export(options) {
                options.onProgress({
                    value: 5,
                    message: 'Preparing 3D scene data',
                    phase: 'scene'
                })
                options.onProgress({
                    value: 40,
                    message: 'Building copper tracks 2/5',
                    phase: 'geometry',
                    stage: 'copper-tracks',
                    completed: 2,
                    total: 5
                })
                options.onProgress({
                    value: 75,
                    message: 'Writing STEP assembly',
                    phase: 'write',
                    format: 'step'
                })
                return {
                    fileName: 'fake-board.step',
                    bytes: new Uint8Array([1]),
                    contentType: 'model/step',
                    diagnostics: [
                        { severity: 'warning', message: 'Fake A' },
                        { severity: 'warning', message: 'Fake B' }
                    ]
                }
            }
        }
    })

    assert.deepEqual(view.events, [
        {
            type: 'show',
            title: 'PCB-Baugruppe wird exportiert',
            value: 0,
            message: 'Export der PCB-Baugruppe wird vorbereitet'
        },
        { type: 'update', value: 5, message: '3D-Szenendaten vorbereiten' },
        {
            type: 'update',
            value: 40,
            message: 'Leiterbahnen aufbauen 2/5'
        },
        { type: 'update', value: 75, message: 'STEP-Baugruppe schreiben' },
        { type: 'hide' }
    ])
    assert.deepEqual(view.statuses, [
        {
            message: 'fake-board.step mit 2 Warnungen exportiert',
            status: 'info'
        }
    ])
})

test('failed exports name the failure in German and keep its details', async () => {
    const translate = await loadGermanTranslator()
    const view = createRecordingView()

    await AppControllerPcbAssemblyExport.handle({
        change: { documentId: 'doc-1', format: 'glb' },
        state: createState(),
        view,
        translate,
        pcbAssemblyExportService: {
            async export() {
                throw new Error('No board outline found.')
            }
        }
    })
    await AppControllerPcbAssemblyExport.handle({
        change: { documentId: 'doc-1', format: 'pick-place-csv' },
        state: createState(null),
        view,
        translate,
        pcbAssemblyExportService: { export: async () => ({}) }
    })
    await AppControllerSelectedPartExport.handle({
        change: { documentId: 'doc-1', format: 'kicad' },
        state: createState(),
        view,
        translate,
        selectedPartExportService: {
            async export() {
                throw new Error('No board outline found.')
            }
        }
    })

    assert.equal(
        view.statuses[0].message,
        'Export der PCB-Baugruppe fehlgeschlagen: No board outline found.'
    )
    assert.match(
        view.statuses[1].message,
        /^Fertigungsexport fehlgeschlagen: ./u
    )
    assert.equal(
        view.statuses[2].message,
        'Export des ausgewählten Bauteils fehlgeschlagen: No board outline found.'
    )
    assert.deepEqual(
        view.statuses.map((entry) => entry.status),
        ['error', 'error', 'error']
    )
})

test('finished downloads are reported in German', async () => {
    const translate = await loadGermanTranslator()
    const view = createRecordingView()
    const documentModel = Parser.parse({
        fileName: 'fake-placement.json',
        data: JSON.stringify([
            {
                type: 'pcb_board',
                pcb_board_id: 'board_1',
                center: { x: 0, y: 0 },
                width: 10,
                height: 5
            },
            {
                type: 'source_component',
                source_component_id: 'source_q7',
                name: 'Q7',
                ftype: 'simple_chip'
            },
            {
                type: 'pcb_component',
                pcb_component_id: 'pcb_q7',
                source_component_id: 'source_q7',
                center: { x: 1, y: 2 },
                width: 3,
                height: 2,
                rotation: 0,
                layer: 'top'
            }
        ])
    })

    await AppControllerPcbAssemblyExport.handle({
        change: { documentId: 'doc-1', format: 'pick-place-csv' },
        state: createState(documentModel),
        view,
        translate,
        pcbAssemblyExportService: { export: async () => ({}) }
    })
    await AppControllerSelectedPartExport.handle({
        change: { documentId: 'doc-1', format: 'kicad' },
        state: createState(),
        view,
        translate,
        selectedPartExportService: {
            export: async () => ({
                archiveName: 'Q7-kicad-part.zip',
                archiveBytes: new Uint8Array([1])
            })
        }
    })

    assert.deepEqual(
        view.statuses.map((entry) => entry.message),
        [
            'fake-placement-pick-place.csv exportiert',
            'Q7-kicad-part.zip exportiert'
        ]
    )
})

test('what an exported part lacks is reported in German', async () => {
    const translate = await loadGermanTranslator()
    const codes = [
        ['selected_part_symbol_generated'],
        ['selected_part_symbol_unavailable'],
        ['other', 'selected_part_pads_without_number'],
        ['selected_part_symbol_generated', 'selected_part_pads_unavailable'],
        ['other', 'other'],
        ['other'],
        []
    ]
    const view = createRecordingView()

    for (const list of codes) {
        const diagnostics = list.map((code) => ({
            severity: 'warning',
            code,
            message: 'Fake'
        }))
        await AppControllerSelectedPartExport.handle({
            change: { documentId: 'doc-1', format: 'kicad' },
            state: createState(),
            view,
            translate,
            selectedPartExportService: {
                export: async () => ({
                    archiveName: 'LAND-kicad-part.zip',
                    archiveBytes: new Uint8Array([1]),
                    manifest: { diagnostics }
                })
            }
        })
    }

    assert.deepEqual(
        view.statuses.map((entry) => entry.message),
        [
            'LAND-kicad-part.zip exportiert. Kein offener Schaltplan dieses Designs zeigt Q7, das Symbol ist deshalb nur ein Kasten mit Pins.',
            'LAND-kicad-part.zip ohne Symbol exportiert, weil kein offener Schaltplan dieses Designs Q7 zeigt.',
            'LAND-kicad-part.zip exportiert. Die Padnummern von Q7 sind nicht bekannt, Symbol und Footprint sind deshalb noch nicht verbunden.',
            'LAND-kicad-part.zip exportiert. Aus der offenen Platine ließen sich keine Pads von Q7 lesen, das Footprint hat deshalb keine.',
            'LAND-kicad-part.zip mit 2 Warnungen exportiert',
            'LAND-kicad-part.zip mit 1 Warnung exportiert',
            'LAND-kicad-part.zip exportiert'
        ]
    )
})
