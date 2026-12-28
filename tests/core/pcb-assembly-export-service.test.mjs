import assert from 'node:assert/strict'
import test from 'node:test'
import { PcbAssemblyExportService } from '../../src/core/PcbAssemblyExportService.mjs'
import { PcbAssemblyExportProgressText } from '../../src/ui/PcbAssemblyExportProgressText.mjs'
import { UiText } from '../../src/ui/UiText.mjs'
import { ASSEMBLY_READERS } from '../helpers/AssemblyExportTriangles.mjs'

/**
 * Builds a compact scene description with board, fabrication details, and
 * mixed component model formats.
 * @returns {object}
 */
function createSceneDescription() {
    return {
        sourceFormat: 'kicad',
        board: {
            widthMil: 1000,
            heightMil: 500,
            thicknessMil: 62,
            centerX: 0,
            centerY: 0,
            segments: []
        },
        components: [
            { designator: 'U1', externalModel: { name: 'u1.step' } },
            { designator: 'J1', externalModel: { name: 'j1.wrl' } },
            { designator: 'R9', externalModel: null }
        ],
        externalPlacements: [
            {
                designator: 'U1',
                mountSide: 'top',
                rotationDeg: 0,
                positionMil: { x: 80, y: 40, z: 38 },
                modelTransform: null,
                externalModel: {
                    format: 'step',
                    name: 'u1.step',
                    file: new Uint8Array([1, 2, 3])
                }
            },
            {
                designator: 'J1',
                mountSide: 'bottom',
                rotationDeg: 90,
                positionMil: { x: -120, y: -60, z: -38 },
                modelTransform: null,
                externalModel: {
                    format: 'wrl',
                    name: 'j1.wrl',
                    file: new TextEncoder().encode('#VRML V2.0 utf8')
                }
            }
        ],
        detail: {
            tracks: [
                {
                    layer: 'top',
                    x1: -200,
                    y1: 0,
                    x2: 200,
                    y2: 0,
                    width: 20
                }
            ],
            arcs: [],
            fills: [
                {
                    layer: 'bottom',
                    points: [
                        { x: -80, y: -80 },
                        { x: -20, y: -80 },
                        { x: -20, y: -20 },
                        { x: -80, y: -20 }
                    ]
                }
            ],
            polygons: [],
            pads: [
                {
                    x: 0,
                    y: 100,
                    rotation: 0,
                    shapeTop: 2,
                    shapeBottom: 2,
                    sizeTopX: 70,
                    sizeTopY: 40,
                    sizeBottomX: 60,
                    sizeBottomY: 36
                }
            ],
            vias: [{ x: 150, y: 90, diameter: 35, holeDiameter: 14 }],
            copperTexts: [
                {
                    x: -150,
                    y: 130,
                    side: 'front',
                    value: 'PWR',
                    sizeX: 60,
                    sizeY: 28
                }
            ],
            silkscreen: {
                top: {
                    tracks: [
                        {
                            x1: -100,
                            y1: 180,
                            x2: 100,
                            y2: 180,
                            width: 8
                        }
                    ],
                    arcs: [],
                    fills: [],
                    texts: [{ x: 0, y: 205, text: 'A1', height: 35 }]
                },
                bottom: {
                    tracks: [],
                    arcs: [],
                    fills: [],
                    texts: []
                }
            }
        }
    }
}

/**
 * Builds a compact element-array document that can render PCB top/bottom SVG
 * artwork for assembly texture export.
 * @returns {object[]}
 */
function createCircuitJsonPcbDocument() {
    const documentModel = [
        {
            type: 'pcb_board',
            pcb_board_id: 'board_1',
            center: { x: 0, y: 0 },
            width: 10,
            height: 6
        },
        {
            type: 'pcb_trace',
            pcb_trace_id: 'trace_top',
            route: [
                {
                    route_type: 'wire',
                    x: -3,
                    y: 0,
                    width: 0.35,
                    layer: 'top'
                },
                {
                    route_type: 'wire',
                    x: 3,
                    y: 0,
                    width: 0.35,
                    layer: 'top'
                }
            ],
            net: 'SIG'
        }
    ]
    Object.assign(documentModel, {
        fileName: 'texture-board.json',
        kind: 'pcb',
        sourceFormat: 'circuitjson'
    })
    return documentModel
}

/**
 * Builds a deterministic fake mesh loader for external component models.
 * @returns {(placement: object) => Promise<object>}
 */
function createModelMeshLoader() {
    return async (placement) => ({
        name: placement.externalModel.name,
        sourceFormat: placement.externalModel.format,
        vertices: [
            [-10, -10, -5],
            [10, -10, -5],
            [10, 10, -5],
            [-10, 10, -5],
            [-10, -10, 5],
            [10, -10, 5],
            [10, 10, 5],
            [-10, 10, 5]
        ],
        faces: [
            [0, 1, 2, 3],
            [4, 7, 6, 5],
            [0, 4, 5, 1],
            [1, 5, 6, 2],
            [2, 6, 7, 3],
            [3, 7, 4, 0]
        ]
    })
}

/**
 * Extracts the JSON chunk from a binary GLB.
 * @param {Uint8Array} glb Binary GLB.
 * @returns {object}
 */
function parseGlbJson(glb) {
    const buffer = Buffer.from(glb)
    const jsonLength = buffer.readUInt32LE(12)
    return JSON.parse(buffer.toString('utf8', 20, 20 + jsonLength).trim())
}

/**
 * Extracts the binary chunk from a binary GLB.
 * @param {Uint8Array} glb Binary GLB.
 * @returns {Buffer}
 */
function parseGlbBinaryChunk(glb) {
    const buffer = Buffer.from(glb)
    const jsonLength = buffer.readUInt32LE(12)
    const binHeaderOffset = 20 + jsonLength
    const binLength = buffer.readUInt32LE(binHeaderOffset)

    assert.equal(
        buffer.toString('utf8', binHeaderOffset + 4, binHeaderOffset + 7),
        'BIN'
    )
    return buffer.subarray(binHeaderOffset + 8, binHeaderOffset + 8 + binLength)
}

/**
 * Reads one GLB image buffer view.
 * @param {object} gltf GLTF JSON chunk.
 * @param {Buffer} binaryChunk GLB binary chunk.
 * @param {object} image GLTF image record.
 * @returns {Buffer}
 */
function readGlbImageBytes(gltf, binaryChunk, image) {
    assert.equal(Number.isInteger(image?.bufferView), true)
    const bufferView = gltf.bufferViews[image.bufferView]
    assert.ok(bufferView)
    return binaryChunk.subarray(
        Number(bufferView.byteOffset || 0),
        Number(bufferView.byteOffset || 0) + Number(bufferView.byteLength || 0)
    )
}

/**
 * Finds the first camera node in a GLTF document.
 * @param {object} gltf GLTF JSON chunk.
 * @returns {object}
 */
function findCameraNode(gltf) {
    const node = gltf.nodes.find((candidate) =>
        Number.isInteger(candidate.camera)
    )
    assert.ok(node)
    return node
}

test('PcbAssemblyExportService exports a full PCB assembly as STEP', async () => {
    const service = new PcbAssemblyExportService({
        modelMeshLoader: createModelMeshLoader()
    })

    const result = await service.export({
        format: 'step',
        documentModel: { fileName: 'fake-board.kicad_pcb' },
        sceneDescription: createSceneDescription()
    })
    const stepText = new TextDecoder().decode(result.bytes)

    assert.equal(result.fileName, 'fake-board-assembly.step')
    assert.equal(result.contentType, 'model/step')
    assert.match(stepText, /ISO-10303-21/)
    assert.match(stepText, /MANIFOLD_SOLID_BREP\('board'/)
    assert.match(stepText, /MANIFOLD_SOLID_BREP\('copper-top-track-1'/)
    assert.match(stepText, /MANIFOLD_SOLID_BREP\('pad-top-1'/)
    assert.match(stepText, /MANIFOLD_SOLID_BREP\('pad-bottom-1'/)
    assert.match(stepText, /MANIFOLD_SOLID_BREP\('via-1'/)
    assert.match(stepText, /MANIFOLD_SOLID_BREP\('copper-top-text-1-island-1'/)
    assert.match(stepText, /MANIFOLD_SOLID_BREP\('silkscreen-top-track-1'/)
    assert.match(stepText, /MANIFOLD_SOLID_BREP\('component-U1'/)
    assert.match(stepText, /MANIFOLD_SOLID_BREP\('component-J1'/)
    assert.ok(
        result.diagnostics.some(
            (diagnostic) => diagnostic.code === 'component_wrl_faceted_step'
        )
    )
    assert.ok(
        result.diagnostics.some(
            (diagnostic) => diagnostic.code === 'component_model_missing'
        )
    )
})

test('PcbAssemblyExportService exports a full PCB assembly as WRL', async () => {
    const service = new PcbAssemblyExportService({
        modelMeshLoader: createModelMeshLoader()
    })

    const result = await service.export({
        format: 'wrl',
        documentModel: { fileName: 'fake-board.kicad_pcb' },
        sceneDescription: createSceneDescription()
    })
    const wrlText = new TextDecoder().decode(result.bytes)

    assert.equal(result.fileName, 'fake-board-assembly.wrl')
    assert.equal(result.contentType, 'model/vrml')
    assert.match(wrlText, /#VRML V2\.0 utf8/)
    assert.match(wrlText, /DEF board Shape/)
    assert.match(wrlText, /DEF copper_top_track_1 Shape/)
    assert.match(wrlText, /DEF copper_top_text_1_island_1 Shape/)
    assert.match(wrlText, /DEF pad_bottom_1 Shape/)
    assert.match(wrlText, /DEF silkscreen_top_track_1 Shape/)
    assert.match(wrlText, /DEF component_U1 Shape/)
    assert.match(wrlText, /DEF component_J1 Shape/)
})

test('PcbAssemblyExportService exports a full PCB assembly as GLB', async () => {
    const service = new PcbAssemblyExportService({
        modelMeshLoader: createModelMeshLoader()
    })

    const result = await service.export({
        format: 'glb',
        documentModel: { fileName: 'fake-board.kicad_pcb' },
        sceneDescription: createSceneDescription()
    })
    const buffer = Buffer.from(result.bytes)
    const gltf = parseGlbJson(result.bytes)

    assert.equal(result.fileName, 'fake-board-assembly.glb')
    assert.equal(result.contentType, 'model/gltf-binary')
    assert.equal(buffer.toString('utf8', 0, 4), 'glTF')
    assert.equal(buffer.readUInt32LE(4), 2)
    assert.equal(gltf.asset.version, '2.0')
    assert.equal(gltf.cameras[0].type, 'perspective')
    assert.ok(findCameraNode(gltf).translation.every(Number.isFinite))
    assert.ok(result.meshCount > 0)
})

/**
 * Measures one coordinate of an exported body in mils, including its
 * translation when several nodes share the same mesh.
 * @param {object} gltf Parsed scene.
 * @param {string} name Body name.
 * @param {'min'|'max'} bound End of the axis to measure.
 * @param {number} axis Height is Y in glTF.
 * @returns {number}
 */
function meshBound(gltf, name, bound, axis = 1) {
    const node = gltf.nodes.find((entry) => entry.name === name)
    assert.ok(node, name)
    const { POSITION } = gltf.meshes[node.mesh].primitives[0].attributes
    const local = gltf.accessors[POSITION][bound][axis]
    return (local + (node.translation?.[axis] || 0)) / 0.0000254
}

test('only GLB separates copper surfaces on textured and plain board faces', async () => {
    const service = new PcbAssemblyExportService({
        boardTextureRenderer: {
            render: () => ({ bottom: 'data:image/png;base64,YQ==' })
        }
    })
    const { board, detail } = createSceneDescription()
    const sides = ['top', 'bottom']
    detail.tracks.push({ ...detail.tracks[0], layer: 'bottom' })
    detail.fills.unshift({ ...detail.fills[0], layer: 'top' })
    detail.arcs = sides.map((layer) => ({
        layer,
        radius: 40,
        width: 10,
        sweepAngle: 90
    }))
    const sceneDescription = { board, detail }
    for (const format of ['gltf', 'glb']) {
        const { bytes } = await service.export({ format, sceneDescription })
        const gltf =
            format === 'glb'
                ? parseGlbJson(bytes)
                : JSON.parse(new TextDecoder().decode(bytes))
        assert.equal(gltf.images.length, 1)
        const rise = format === 'glb' ? 0.25 : 0
        // The unmodified copper ends 2.2 mil above each board face.
        const surface = board.thicknessMil / 2 + 2.2
        for (const [index, side] of sides.entries()) {
            const bound = side === 'top' ? 'max' : 'min'
            const sign = side === 'top' ? 1 : -1
            for (const [name, offset] of [
                [`copper-${side}-fill-${index + 1}`, 0],
                [`copper-${side}-track-${index + 1}`, rise],
                [`copper-${side}-arc-${index + 1}`, rise],
                [`pad-${side}-1`, 2 * rise]
            ]) {
                const height = sign * meshBound(gltf, name, bound)
                assert.ok(
                    Math.abs(height - surface - offset) < 0.001,
                    `${format} ${name} at ${height} mil`
                )
            }
        }
        const text = meshBound(gltf, 'copper-top-text-1-island-1', 'max')
        assert.ok(Math.abs(text - surface - rise) < 0.001)
        const width =
            meshBound(gltf, 'via-1', 'max', 0) -
            meshBound(gltf, 'via-1', 'min', 0)
        assert.ok(
            Math.abs(width - (detail.vias[0].diameter - 2 * rise)) < 0.001
        )
    }
})

test('STEP and WRL retain the physical copper thickness on both faces', async () => {
    const service = new PcbAssemblyExportService()
    const { board, detail } = createSceneDescription()
    const sceneDescription = { board, detail: { pads: detail.pads } }
    const surface = (board.thicknessMil / 2 + 2.2) * 0.0254
    for (const format of ['step', 'wrl']) {
        const { bytes } = await service.export({ format, sceneDescription })
        const triangles = await ASSEMBLY_READERS[format](bytes)
        const heights = triangles.flat().map(([, y]) => y)
        assert.ok(Math.abs(Math.max(...heights) - surface) < 0.00001, format)
        assert.ok(Math.abs(Math.min(...heights) + surface) < 0.00001, format)
    }
})

test('PcbAssemblyExportService forwards GLB scene camera options', async () => {
    const service = new PcbAssemblyExportService({
        modelMeshLoader: createModelMeshLoader()
    })

    const result = await service.export({
        format: 'glb',
        documentModel: { fileName: 'fake-board.kicad_pcb' },
        sceneDescription: createSceneDescription(),
        sceneCameraPreset: 'top',
        sceneCameraAspectRatio: 0.5,
        sceneCameraFovDegrees: 50
    })
    const gltf = parseGlbJson(result.bytes)
    const cameraNode = findCameraNode(gltf)

    assert.equal(gltf.cameras[0].perspective.aspectRatio, 0.5)
    assert.equal(
        Math.round(gltf.cameras[0].perspective.yfov * 1000),
        Math.round(((50 * Math.PI) / 180) * 1000)
    )
    assert.ok(
        Math.abs(cameraNode.translation[1]) >
            Math.abs(cameraNode.translation[0])
    )
    assert.ok(
        Math.abs(cameraNode.translation[1]) >
            Math.abs(cameraNode.translation[2])
    )
})

test('PcbAssemblyExportService leaves boards plain when no picture can be drawn', async () => {
    const service = new PcbAssemblyExportService({
        modelMeshLoader: createModelMeshLoader()
    })
    const result = await service.export({
        format: 'glb',
        documentModel: createCircuitJsonPcbDocument(),
        sceneDescription: createSceneDescription()
    })
    const gltf = parseGlbJson(result.bytes)

    // This runtime has no canvas, and GLTF does not know SVG pictures.
    assert.equal(gltf.images, undefined)
    assert.ok(
        gltf.materials.every(
            (material) => !material.pbrMetallicRoughness.baseColorTexture
        )
    )
    assert.deepEqual(
        result.diagnostics
            .filter((entry) => entry.code === 'board_artwork_unavailable')
            .map((entry) => [entry.severity, entry.message]),
        [
            [
                'warning',
                'The board is exported without the picture of its top and bottom side.'
            ]
        ]
    )
})

test('PcbAssemblyExportService passes board texture image options to GLB exports', async () => {
    const renderCalls = []
    const service = new PcbAssemblyExportService({
        modelMeshLoader: createModelMeshLoader(),
        boardTextureRenderer: {
            render(documentModel, options) {
                renderCalls.push({ documentModel, options })
                return {
                    top:
                        'data:image/png;base64,' +
                        Buffer.from('top-png').toString('base64'),
                    bottom:
                        'data:image/png;base64,' +
                        Buffer.from('bottom-png').toString('base64')
                }
            }
        }
    })

    const documentModel = createCircuitJsonPcbDocument()
    const sceneDescription = createSceneDescription()
    const result = await service.export({
        format: 'glb',
        documentModel,
        sceneDescription,
        boardTextureResolution: 768
    })
    const gltf = parseGlbJson(result.bytes)
    const binaryChunk = parseGlbBinaryChunk(result.bytes)
    const imagePayloads = gltf.images.map((image) => {
        assert.equal(image.uri, undefined)
        assert.equal(image.mimeType, 'image/png')
        return readGlbImageBytes(gltf, binaryChunk, image).toString('utf8')
    })

    assert.equal(renderCalls.length, 1)
    assert.equal(renderCalls[0].documentModel, documentModel)
    assert.equal(renderCalls[0].options.sceneDescription, sceneDescription)
    assert.equal(
        result.diagnostics.some(
            (entry) => entry.code === 'board_artwork_unavailable'
        ),
        false
    )
    assert.equal(renderCalls[0].options.resolution, 768)
    assert.deepEqual(imagePayloads.sort(), ['bottom-png', 'top-png'])
})

test('PcbAssemblyExportService forwards assembly export options', async () => {
    const prepareCalls = []
    const textureCalls = []
    const sessionAssets = [{ name: 'model.step' }]
    const modelUrlResolver = () => null
    const service = new PcbAssemblyExportService({
        sceneService: {
            async prepare(documentModel, options) {
                prepareCalls.push({ documentModel, options })
                return createSceneDescription()
            }
        },
        modelMeshLoader: createModelMeshLoader(),
        boardTextureRenderer: {
            render(documentModel, options) {
                textureCalls.push({ documentModel, options })
                return null
            }
        }
    })
    const documentModel = createCircuitJsonPcbDocument()

    await service.export({
        format: 'glb',
        documentModel,
        sessionAssets,
        includeModels: false,
        renderFallbackBodies: false,
        boardDrillQuality: 'high',
        drawFauxBoard: true,
        projectBaseUrl: 'https://assets.invalid/projects/fake/',
        modelUrlResolver,
        boardTextureShowNotes: true
    })

    assert.equal(prepareCalls.length, 1)
    assert.equal(prepareCalls[0].documentModel, documentModel)
    assert.deepEqual(prepareCalls[0].options.sessionAssets, sessionAssets)
    assert.equal(prepareCalls[0].options.includeModels, false)
    assert.equal(prepareCalls[0].options.renderFallbackBodies, false)
    assert.equal(prepareCalls[0].options.boardDrillQuality, 'high')
    assert.equal(prepareCalls[0].options.drawFauxBoard, true)
    assert.equal(
        prepareCalls[0].options.projectBaseUrl,
        'https://assets.invalid/projects/fake/'
    )
    assert.equal(prepareCalls[0].options.modelUrlResolver, modelUrlResolver)
    assert.equal(textureCalls.length, 1)
    assert.equal(textureCalls[0].options.showNotes, true)
})

test('PcbAssemblyExportService reports measured export progress steps', async () => {
    const progressEvents = []
    const service = new PcbAssemblyExportService({
        modelMeshLoader: createModelMeshLoader()
    })

    await service.export({
        format: 'step',
        documentModel: { fileName: 'fake-board.kicad_pcb' },
        sceneDescription: createSceneDescription(),
        onProgress(progress) {
            progressEvents.push(progress)
        }
    })

    assert.ok(progressEvents.length > 8)
    assert.deepEqual(progressEvents.at(0), {
        value: 5,
        message: 'Preparing 3D scene data',
        phase: 'scene'
    })
    assert.equal(progressEvents.at(-1).value, 100)
    assert.equal(progressEvents.at(-1).message, 'Export ready')
    assert.equal(progressEvents.at(-1).phase, 'ready')
    assert.deepEqual(
        [...new Set(progressEvents.map((event) => event.phase))],
        ['scene', 'geometry', 'write', 'encode', 'ready']
    )
    assert.ok(
        progressEvents
            .filter((event) => ['write', 'encode'].includes(event.phase))
            .every((event) => event.format === 'step')
    )
    assert.ok(
        progressEvents.every(
            (event, index) =>
                index === 0 || event.value >= progressEvents[index - 1].value
        )
    )
    assert.ok(
        progressEvents.some(
            (event) => event.message === 'Building board substrate'
        )
    )
    assert.ok(
        progressEvents.some((event) =>
            event.message.startsWith('Building copper tracks ')
        )
    )
    assert.ok(
        progressEvents.some((event) =>
            event.message.startsWith('Building pads ')
        )
    )
    assert.ok(
        progressEvents.some((event) =>
            event.message.startsWith('Loading component models ')
        )
    )
    assert.ok(
        progressEvents.some(
            (event) => event.message === 'Encoding STEP download'
        )
    )
})

/**
 * Verifies every export step carries what the interface needs to show it in
 * the user's language, also the geometry steps of the 3D library.
 */
test('PcbAssemblyExportService progress can be shown in any language', async () => {
    const progressEvents = []
    const service = new PcbAssemblyExportService({
        modelMeshLoader: createModelMeshLoader()
    })
    const english = UiText.fallbackMessages()
    // Marks every message, so text without marks bypassed the translation.
    const translate = (key) =>
        Object.hasOwn(english, key) ? '[[' + english[key] + ']]' : key

    await service.export({
        format: 'glb',
        documentModel: { fileName: 'fake-board.kicad_pcb' },
        sceneDescription: createSceneDescription(),
        onProgress(progress) {
            progressEvents.push(progress)
        }
    })

    const geometryEvents = progressEvents.filter(
        (event) => event.phase === 'geometry'
    )
    assert.ok(geometryEvents.length > 3)
    assert.ok(geometryEvents.every((event) => event.stage))
    for (const event of progressEvents) {
        const message = PcbAssemblyExportProgressText.message(event, translate)
        assert.match(message, /^\[\[.+\]\]$/u, event.message)
        assert.doesNotMatch(message, /\{\w+\}/u, event.message)
    }
    assert.ok(
        progressEvents.some(
            (event) =>
                PcbAssemblyExportProgressText.message(event, translate) ===
                '[[Building copper tracks ' +
                    event.completed +
                    '/' +
                    event.total +
                    ']]'
        )
    )
    assert.ok(
        progressEvents.some(
            (event) =>
                PcbAssemblyExportProgressText.message(event, translate) ===
                '[[Encoding GLB download]]'
        )
    )
})

test('PcbAssemblyExportService exports the bodies that a board file describes', async () => {
    for (const format of ['step', 'wrl', 'gltf']) {
        const service = new PcbAssemblyExportService({
            modelMeshLoader: createModelMeshLoader(),
            boardTextureRenderer: null
        })
        const result = await service.export({
            format,
            documentModel: createCircuitJsonPcbDocument(),
            sceneDescription: {
                ...createSceneDescription(),
                staticBodyPlacements: [
                    {
                        designator: 'R9',
                        mountSide: 'top',
                        rotationDeg: 0,
                        positionMil: { x: 200, y: 100, z: 51 },
                        geometry: {
                            kind: 'cylinder',
                            radiusMil: 20,
                            heightMil: 40
                        }
                    }
                ]
            }
        })

        assert.match(
            new TextDecoder().decode(result.bytes),
            /component[-_]R9[-_]solid[-_]1/u
        )
        assert.equal(
            result.diagnostics.some((entry) =>
                /R9/u.test(JSON.stringify(entry))
            ),
            false
        )
    }
})
