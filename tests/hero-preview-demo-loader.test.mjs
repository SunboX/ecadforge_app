import assert from 'node:assert/strict'
import test from 'node:test'
import { zipSync } from 'fflate'
import { EcadParserService } from '../src/core/ecad/EcadParserService.mjs'
import { EcadScene3dService } from '../src/core/ecad/EcadScene3dService.mjs'
import { HeroPreviewDemoLoader } from '../src/HeroPreviewDemoLoader.mjs'
import { FakePartDocuments } from './helpers/FakePartDocuments.mjs'

/**
 * Verifies landing-preview parsing is schedulable so it does not compete with
 * first viewer startup work.
 */
test('HeroPreviewDemoLoader schedules demo parsing on idle', async () => {
    const originalRequestIdleCallback = globalThis.requestIdleCallback
    let idleRequest = null
    const fetchedUrls = []
    const view = {
        documents: [],
        setHeroPreviewDocuments(documentModels) {
            this.documents = documentModels
        }
    }
    const parser = {
        parseCount: 0,
        async parseEntries(_entries) {
            this.parseCount += 1
            return {
                documents: [{ fileName: 'preview-board.kicad_pcb' }]
            }
        }
    }

    globalThis.requestIdleCallback = (callback, options) => {
        idleRequest = { callback, options }
        return 1
    }

    try {
        const scheduled = HeroPreviewDemoLoader.schedule(view, {
            fetcher: async (url) => {
                fetchedUrls.push(url)
                return new Response('demo', { status: 200 })
            },
            parser
        })

        assert.equal(scheduled, true)
        assert.equal(parser.parseCount, 0)
        assert.equal(fetchedUrls.length, 0)
        assert.equal(idleRequest?.options?.timeout, 1500)

        await idleRequest.callback()

        assert.equal(parser.parseCount, 1)
        assert.deepEqual(view.documents, [
            { fileName: 'preview-board.kicad_pcb' }
        ])
        assert.equal(fetchedUrls.length, 3)
    } finally {
        if (originalRequestIdleCallback === undefined) {
            delete globalThis.requestIdleCallback
        } else {
            globalThis.requestIdleCallback = originalRequestIdleCallback
        }
    }
})

test('3D resolves a deferred model archive against the preview board without parsing again', async () => {
    const fetched = []
    const parsed = []
    const board = FakePartDocuments.board([
        FakePartDocuments.footprint({
            more: '(model "${KIPRJMOD}/models/block.wrl" (offset (xyz 0 0 0)) (scale (xyz 1 1 1)) (rotate (xyz 0 0 0)))'
        })
    ])
    const bytes = new TextEncoder().encode(
        '#VRML V2.0 utf8\nShape { geometry Box { } }'
    )
    const archive = zipSync({
        'block.wrl': bytes,
        'notes.txt': new Uint8Array([0])
    })
    let documentModel
    let loadModelAssets
    const view = {
        /** Retains the callback instead of starting another download. */
        setHeroPreviewDocuments(documents, load) {
            documentModel = documents[0]
            loadModelAssets = load
        }
    }
    await HeroPreviewDemoLoader.load(view, {
        /** Record requests without accessing any real project files. */
        async fetcher(url, { signal }) {
            fetched.push({ url, signal })
            return new Response(url.endsWith('.zip') ? archive : board)
        },
        parser: {
            /** Parse only the generated board and record every batch. */
            async parseEntries(entries) {
                parsed.push(
                    entries.map((entry) => entry.name.split('.').at(-1))
                )
                const pcb = entries.find((entry) =>
                    entry.name.endsWith('.kicad_pcb')
                )
                return {
                    documents: [
                        EcadParserService.parseArrayBuffer(
                            'preview.kicad_pcb',
                            pcb.buffer
                        )
                    ]
                }
            }
        }
    })
    assert.deepEqual(parsed, [['kicad_pro', 'kicad_sch', 'kicad_pcb']])
    assert.equal(fetched.length, 3)
    const controller = new AbortController()
    const sessionAssets = await loadModelAssets(controller.signal)
    assert.equal(parsed.length, 1)
    assert.equal(fetched.at(-1).signal, controller.signal)
    assert.equal(fetched.at(-1).url, '/demo/kicad/models.zip')
    assert.equal(sessionAssets.length, 1)
    assert.equal(sessionAssets[0].relativePath, 'models/block.wrl')
    assert.equal(sessionAssets[0].format, 'wrl')
    assert.deepEqual(sessionAssets[0].bytes, bytes)
    const scene = await EcadScene3dService.prepare(
        EcadScene3dService.workerDocument(documentModel),
        { sessionAssets }
    )
    assert.equal(scene.externalPlacements.length, 1)
    assert.deepEqual(scene.externalPlacements[0].externalModel.bytes, bytes)
    controller.abort()
    assert.deepEqual(await loadModelAssets(controller.signal), [])
    assert.equal(fetched.length, 4)
})

test('an aborted model request ignores a late response before unpacking it', async () => {
    let loadModelAssets
    let release
    const view = {
        /** Capture the on-demand model loader. */
        setHeroPreviewDocuments(_documents, load) {
            loadModelAssets = load
        }
    }
    await HeroPreviewDemoLoader.load(view, {
        /** Simulate a network response arriving after cancellation. */
        async fetcher(url) {
            if (url.endsWith('.zip')) {
                return new Promise((resolve) => {
                    release = resolve
                })
            }
            return new Response('preview')
        },
        parser: { parseEntries: () => ({ documents: [] }) }
    })
    const controller = new AbortController()
    const pending = loadModelAssets(controller.signal)
    controller.abort()
    release(new Response('invalid archive'))
    assert.deepEqual(await pending, [])
})
