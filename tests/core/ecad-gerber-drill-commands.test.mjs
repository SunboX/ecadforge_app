import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadGerberFabrication } from '../../src/core/ecad/EcadGerberFabrication.mjs'
import { EcadRendererService } from '../../src/core/ecad/EcadRendererService.mjs'
import { EcadScene3dService } from '../../src/core/ecad/EcadScene3dService.mjs'
import { PcbAssemblyExportService } from '../../src/core/PcbAssemblyExportService.mjs'
import { FakeGerberApp } from '../helpers/FakeGerberApp.mjs'
import { FakeGerberPackage } from '../helpers/FakeGerberPackage.mjs'
import { FakeViewerPage } from '../helpers/FakeViewerPage.mjs'

/**
 * Opens files like the app.
 * @param {{ [path: string]: string }} files Contents by path.
 * @returns {Promise<object>} Opened document.
 */
const open = async (files) => {
    const [{ documentModel }] = await FakeViewerPage.open(files)
    return documentModel
}

/**
 * Reads the holes of the opened files.
 * @param {object} documentModel Opened document.
 * @returns {string[]} Place, size, and plating of every hole in millimeters.
 */
const holes = (documentModel) =>
    EcadGerberFabrication.layers(documentModel).flatMap(({ drills }) =>
        drills.map((hole) =>
            [
                ...(hole.type === 'slot'
                    ? [hole.x1, hole.y1, hole.x2, hole.y2]
                    : [hole.x, hole.y]),
                hole.diameter,
                hole.plated ? 'plated' : 'bare'
            ].join(' ')
        )
    )

/**
 * Writes the drill files of a metric board again, with numbers that leave out
 * the decimal point.
 * @param {{ [path: string]: string }} files Contents by path.
 * @param {string} unit Line that states the unit.
 * @returns {{ [path: string]: string }}
 */
const withoutPoints = (files, unit) =>
    Object.fromEntries(
        Object.entries(files).map(([path, text]) => [
            path,
            path.endsWith('.drl')
                ? text
                      .replace('METRIC', unit)
                      .replace(/(?<=[XYA])-?\d+\.\d+/gu, (number) =>
                          String(Math.round(Number(number) * 1000))
                      )
                : text
        ])
    )

/**
 * Exports a board without parts.
 * @param {object} documentModel Opened document.
 * @returns {Promise<Uint8Array>} GLB file.
 */
const exported = async (documentModel) => {
    const { bytes } = await new PcbAssemblyExportService({
        boardTextureRenderer: null
    }).export({
        format: 'glb',
        documentModel,
        sessionAssets: [],
        includeModels: false,
        renderFallbackBodies: false
    })
    return new Uint8Array(bytes)
}

test('Holes that a drill file states in short are all there', async () => {
    const [short, full] = await Promise.all(
        [true, false].map((isShort) => open(FakeGerberPackage.drilled(isShort)))
    )

    assert.deepEqual(holes(short), [
        ...[6, 8, 10, 12, 14, 16].map((x) => `${x} 26 1 plated`),
        '22 13 25 13 1 plated',
        ...['6 20', '8 20', '8 18'].map((place) => `${place} 0.6 plated`),
        ...[6, 8, 11, 13, 16, 18].map((x) => `${x} 6 0.6 plated`),
        '34 6 3.2 bare'
    ])
    assert.deepEqual(holes(short), holes(full))

    for (const side of ['top', 'bottom']) {
        const [one, other] = [short, full].map((documentModel) =>
            EcadRendererService.renderPcb(documentModel, { side }).split('<')
        )
        assert.deepEqual(one, other, side)
    }
    assert.deepEqual(
        EcadScene3dService.build(short).detail,
        EcadScene3dService.build(full).detail
    )
    assert.deepEqual(await exported(short), await exported(full))
})

test('Metric drill files can leave out the decimal points', async () => {
    const files = FakeGerberPackage.drilled()
    const expected = holes(await open(files))

    for (const unit of ['METRIC,TZ', 'METRIC,TZ,000.000']) {
        assert.deepEqual(
            holes(await open(withoutPoints(files, unit))),
            expected,
            unit
        )
    }
})

test('The app tells which holes only the machine knows', async () => {
    const files = FakeGerberPackage.drilled()
    const path = 'made/board-PTH.drl'
    const board = await FakeGerberApp.open({ board: files })
    const written = await FakeGerberApp.open({
        board: {
            ...files,
            // The machine drills a text at 20, 20.
            [path]: files[path].replace('M30', 'M97,A1\nX20.0Y20.0\nM30')
        }
    })
    const [model, writtenModel] = [board, written].map(
        (app) => app.snapshot.documentModel
    )
    assert.deepEqual(holes(writtenModel), holes(model))

    for (const [app, expected] of [
        [board, false],
        [written, true]
    ]) {
        app.set({ activeView: 'diagnostics' })
        assert.equal(
            app.viewer.content.textContent.includes('Drill command M97'),
            expected
        )
    }
})
