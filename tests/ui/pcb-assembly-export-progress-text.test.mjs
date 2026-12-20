import assert from 'node:assert/strict'
import test from 'node:test'
import { PcbAssemblyExportProgressText } from '../../src/ui/PcbAssemblyExportProgressText.mjs'
import { UiText } from '../../src/ui/UiText.mjs'

// Made-up translations that differ from the English fallback text.
const PSEUDO = {
    'exportProgress.scene': 'Szene vorbereiten',
    'exportProgress.write': '{format}-Ausgabe schreiben',
    'exportProgress.encode': '{format}-Datei kodieren',
    'exportProgress.ready': 'Ausgabe fertig',
    'exportProgress.geometry': 'Geometrie aufbauen',
    'exportProgress.copperTracks': 'Bahnen {completed} von {total}',
    'exportProgress.models': 'Modelle {completed} von {total}',
    'exportProgress.geometryDone': 'Geometrie fertig',
    'sidebar.pinCountOne': '{count} Anschluss',
    'sidebar.pinCountOther': '{count} Anschlüsse'
}

/**
 * Looks up one made-up translation, or answers the key like the app does.
 * @param {string} key Message key.
 * @returns {string}
 */
function translate(key) {
    return PSEUDO[key] || key
}

test('UiText.format fills placeholders and keeps unknown ones', () => {
    assert.equal(
        UiText.format(translate, 'exportProgress.copperTracks', {
            completed: 3,
            total: 12
        }),
        'Bahnen 3 von 12'
    )
    assert.equal(
        UiText.format(translate, 'exportProgress.copperTracks', {
            completed: 3
        }),
        'Bahnen 3 von {total}'
    )
    // A key the catalog lacks falls back to the English message.
    assert.equal(
        UiText.format(translate, 'export.done', { fileName: 'demo.glb' }),
        'Exported demo.glb'
    )
    assert.equal(
        UiText.format(null, 'export.done', { fileName: 'demo.glb' }),
        'Exported demo.glb'
    )
})

test('UiText.formatCount picks the singular only for one', () => {
    const count = (value) =>
        UiText.formatCount(
            translate,
            value,
            'sidebar.pinCountOne',
            'sidebar.pinCountOther'
        )

    assert.equal(count(1), '1 Anschluss')
    assert.equal(count(0), '0 Anschlüsse')
    assert.equal(count(4), '4 Anschlüsse')
    assert.equal(
        UiText.formatCount(
            null,
            2,
            'export.doneWithWarningsOne',
            'export.doneWithWarningsOther',
            { fileName: 'demo.step' }
        ),
        'Exported demo.step with 2 warnings'
    )
})

test('export phases use the language of the interface', () => {
    const message = (progress) =>
        PcbAssemblyExportProgressText.message(progress, translate)

    assert.equal(
        message({
            value: 5,
            message: 'Preparing 3D scene data',
            phase: 'scene'
        }),
        'Szene vorbereiten'
    )
    assert.equal(
        message({
            value: 75,
            message: 'Writing STEP assembly',
            phase: 'write',
            format: 'step'
        }),
        'STEP-Ausgabe schreiben'
    )
    assert.equal(
        message({
            value: 92,
            message: 'Encoding GLB download',
            phase: 'encode',
            format: 'glb'
        }),
        'GLB-Datei kodieren'
    )
    assert.deepEqual(
        PcbAssemblyExportProgressText.localize(
            { value: 100, message: 'Export ready', phase: 'ready' },
            translate
        ),
        { value: 100, message: 'Ausgabe fertig' }
    )
})

test('geometry stages show their counts in the interface language', () => {
    const message = (progress) =>
        PcbAssemblyExportProgressText.message(
            { phase: 'geometry', message: 'English text', ...progress },
            translate
        )

    assert.equal(
        message({ stage: 'copper-tracks', completed: 4, total: 9 }),
        'Bahnen 4 von 9'
    )
    assert.equal(
        message({ stage: 'models', completed: 1, total: 2 }),
        'Modelle 1 von 2'
    )
    assert.equal(message({ stage: 'complete' }), 'Geometrie fertig')
    // Unknown stages and stages without counts show the general text.
    assert.equal(
        message({ stage: 'future-stage', completed: 1, total: 2 }),
        'Geometrie aufbauen'
    )
    assert.equal(message({ stage: 'copper-tracks' }), 'Geometrie aufbauen')
    assert.equal(message({}), 'Geometrie aufbauen')
})

test('progress without a known phase keeps the text of the exporter', () => {
    assert.equal(
        PcbAssemblyExportProgressText.message(
            { value: 63, message: 'Writing GLB assembly' },
            translate
        ),
        'Writing GLB assembly'
    )
    assert.equal(
        PcbAssemblyExportProgressText.message(
            { value: 70, message: 'Custom step', phase: 'unknown' },
            translate
        ),
        'Custom step'
    )
    // A phase whose value is missing keeps the exporter text as well.
    assert.equal(
        PcbAssemblyExportProgressText.message(
            { value: 75, message: 'Writing assembly', phase: 'write' },
            translate
        ),
        'Writing assembly'
    )
    assert.equal(PcbAssemblyExportProgressText.message(null, translate), '')
})
