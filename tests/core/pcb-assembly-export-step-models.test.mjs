import assert from 'node:assert/strict'
import test from 'node:test'
import {
    PcbAssemblyModelMeshLoader,
    PcbScene3dStepLoader
} from 'pcb-scene3d-viewer/scene3d'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { PcbAssemblyExportService } from '../../src/core/PcbAssemblyExportService.mjs'

// The GLTF loader reports its progress with an event that Node.js does not have.
globalThis.ProgressEvent ??= class extends Event {}

const MM_PER_METER = 1000
const RADIUS = 2
const WALL_HEIGHT = 1
const TIP_HEIGHT = 1

/**
 * Writes a cylinder with a flat bottom and a given end on top.
 * @param {string} end STEP entities of this end. Entity #40 is its edge loop at the wall.
 * @param {string} faces References to the faces of this end.
 * @returns {string} STEP file in millimeters.
 */
function bodyWithEnd(end, faces) {
    return `ISO-10303-21;
HEADER;
FILE_DESCRIPTION((''),'2;1');
FILE_NAME('','',(''),(''),'','','');
FILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 3 1 1 }'));
ENDSEC;
DATA;
#1=DIRECTION('',(0.,0.,1.));
#2=DIRECTION('',(1.,0.,0.));
#3=CARTESIAN_POINT('',(0.,0.,0.));
#4=CARTESIAN_POINT('',(0.,0.,${WALL_HEIGHT}.));
#5=AXIS2_PLACEMENT_3D('',#3,#1,#2);
#6=AXIS2_PLACEMENT_3D('',#4,#1,#2);
#7=CARTESIAN_POINT('',(${RADIUS}.,0.,0.));
#8=VERTEX_POINT('',#7);
#9=CIRCLE('',#5,${RADIUS}.);
#10=EDGE_CURVE('',#8,#8,#9,.T.);
#11=CARTESIAN_POINT('',(${RADIUS}.,0.,${WALL_HEIGHT}.));
#12=VERTEX_POINT('',#11);
#13=CIRCLE('',#6,${RADIUS}.);
#20=PLANE('',#5);
#21=ORIENTED_EDGE('',*,*,#10,.F.);
#22=EDGE_LOOP('',(#21));
#23=FACE_OUTER_BOUND('',#22,.T.);
#24=ADVANCED_FACE('',(#23),#20,.F.);
#30=CYLINDRICAL_SURFACE('',#5,${RADIUS}.);
#31=ORIENTED_EDGE('',*,*,#10,.T.);
#32=EDGE_LOOP('',(#31));
#33=FACE_OUTER_BOUND('',#32,.T.);
#34=FACE_BOUND('',#40,.T.);
#35=ADVANCED_FACE('',(#33,#34),#30,.T.);
${end}
#100=CLOSED_SHELL('',(#24,#35,${faces}));
#101=MANIFOLD_SOLID_BREP('',#100);
#102=(LENGTH_UNIT()NAMED_UNIT(*)SI_UNIT(.MILLI.,.METRE.));
#103=(NAMED_UNIT(*)PLANE_ANGLE_UNIT()SI_UNIT($,.RADIAN.));
#104=(NAMED_UNIT(*)SI_UNIT($,.STERADIAN.)SOLID_ANGLE_UNIT());
#105=UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(1.E-7),#102,'distance_accuracy_value','');
#106=(GEOMETRIC_REPRESENTATION_CONTEXT(3)GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((#105))GLOBAL_UNIT_ASSIGNED_CONTEXT((#102,#103,#104))REPRESENTATION_CONTEXT('','3D'));
#107=ADVANCED_BREP_SHAPE_REPRESENTATION('',(#101,#5),#106);
#108=APPLICATION_CONTEXT('mechanical design');
#109=PRODUCT_CONTEXT('',#108,'mechanical');
#110=PRODUCT('body','body','',(#109));
#111=PRODUCT_DEFINITION_FORMATION('','',#110);
#112=PRODUCT_DEFINITION_CONTEXT('part definition',#108,'design');
#113=PRODUCT_DEFINITION('','',#111,#112);
#114=PRODUCT_DEFINITION_SHAPE('','',#113);
#115=SHAPE_DEFINITION_REPRESENTATION(#114,#107);
ENDSEC;
END-ISO-10303-21;
`
}

/**
 * Writes a cylinder that ends in a half ball, like the body of a round LED.
 * The directions of the ball belong to its notation. They do not change the shape.
 * @param {string} pole Direction from the center of the ball to its pole.
 * @param {string} start Direction at which the angles around the pole start.
 * @returns {string} STEP file in millimeters.
 */
function roundBody(pole, start) {
    return bodyWithEnd(
        `#39=ORIENTED_EDGE('',*,*,#41,.F.);
#40=EDGE_LOOP('',(#39));
#41=EDGE_CURVE('',#12,#12,#13,.T.);
#42=DIRECTION('',(${pole}));
#43=DIRECTION('',(${start}));
#44=AXIS2_PLACEMENT_3D('',#4,#42,#43);
#45=SPHERICAL_SURFACE('',#44,${RADIUS}.);
#46=ORIENTED_EDGE('',*,*,#41,.T.);
#47=EDGE_LOOP('',(#46));
#48=FACE_OUTER_BOUND('',#47,.T.);
#49=ADVANCED_FACE('',(#48),#45,.T.);`,
        '#49'
    )
}

/**
 * Writes a cylinder with a pointed end in two halves, like the tip of a pin.
 * Both halves lie on a line that turns around the axis of the cylinder.
 * @param {boolean} startsAtTip Whether this line starts at the tip or at the wall.
 *     The shape stays the same.
 * @returns {string} STEP file in millimeters.
 */
function pointedBody(startsAtTip) {
    const [line, outside] = startsAtTip ? ['#63', '.F.'] : ['#54', '.T.']
    return bodyWithEnd(
        `#38=ORIENTED_EDGE('',*,*,#46,.F.);
#39=ORIENTED_EDGE('',*,*,#45,.F.);
#40=EDGE_LOOP('',(#38,#39));
#41=CARTESIAN_POINT('',(-${RADIUS}.,0.,${WALL_HEIGHT}.));
#42=VERTEX_POINT('',#41);
#43=CARTESIAN_POINT('',(0.,0.,${WALL_HEIGHT + TIP_HEIGHT}.));
#44=VERTEX_POINT('',#43);
#45=EDGE_CURVE('',#12,#42,#13,.T.);
#46=EDGE_CURVE('',#42,#12,#13,.T.);
#52=DIRECTION('',(-${RADIUS}.,0.,${TIP_HEIGHT}.));
#53=VECTOR('',#52,1.);
#54=LINE('',#11,#53);
#55=EDGE_CURVE('',#12,#44,#54,.T.);
#56=DIRECTION('',(${RADIUS}.,0.,${TIP_HEIGHT}.));
#57=VECTOR('',#56,1.);
#58=LINE('',#41,#57);
#59=EDGE_CURVE('',#42,#44,#58,.T.);
#61=DIRECTION('',(${RADIUS}.,0.,-${TIP_HEIGHT}.));
#62=VECTOR('',#61,1.);
#63=LINE('',#43,#62);
#64=AXIS1_PLACEMENT('',#3,#1);
#65=SURFACE_OF_REVOLUTION('',${line},#64);
#70=ORIENTED_EDGE('',*,*,#45,.T.);
#71=ORIENTED_EDGE('',*,*,#59,.T.);
#72=ORIENTED_EDGE('',*,*,#55,.F.);
#73=EDGE_LOOP('',(#70,#71,#72));
#74=FACE_OUTER_BOUND('',#73,.T.);
#75=ADVANCED_FACE('',(#74),#65,${outside});
#80=ORIENTED_EDGE('',*,*,#46,.T.);
#81=ORIENTED_EDGE('',*,*,#55,.T.);
#82=ORIENTED_EDGE('',*,*,#59,.F.);
#83=EDGE_LOOP('',(#80,#81,#82));
#84=FACE_OUTER_BOUND('',#83,.T.);
#85=ADVANCED_FACE('',(#84),#65,${outside});`,
        '#75,#85'
    )
}

/**
 * Exports a board with one part as GLB and lists the triangles of this part.
 * @param {string} payloadText STEP file of the part.
 * @returns {Promise<number[][][]>} Triangles in millimeters.
 */
async function exportedPart(payloadText) {
    const source =
        '(kicad_pcb (version 20240108) (generator pcbnew)' +
        ' (general (thickness 1.6)) (paper "A4")' +
        ' (layers (0 "F.Cu" signal) (31 "B.Cu" signal)' +
        ' (44 "Edge.Cuts" user))' +
        ' (gr_rect (start 0 0) (end 40 20)' +
        ' (stroke (width 0.05) (type default)) (fill none)' +
        ' (layer "Edge.Cuts"))' +
        ' (footprint "Fixture:Round" (layer "F.Cu") (at 10 5 90)' +
        ' (property "Reference" "D1" (at 0 -4) (layer "F.SilkS"))' +
        ' (pad "1" smd rect (at 0 0) (size 1 1) (layers "F.Cu"))' +
        ' (model "${KIPRJMOD}/round.step" (offset (xyz 0 0 0))' +
        ' (scale (xyz 1 1 1)) (rotate (xyz 0 0 0)))))'
    const { bytes } = await new PcbAssemblyExportService({
        boardTextureRenderer: null,
        // Node.js has no Web Workers, so the importer is called directly.
        modelMeshLoader: new PcbAssemblyModelMeshLoader({
            stepLoader: new PcbScene3dStepLoader({
                importerLoader: () => import('trislate'),
                stepWorkerFactory: null
            })
        })
    }).export({
        format: 'glb',
        documentModel: EcadParserService.parseArrayBuffer(
            'neutral.kicad_pcb',
            new TextEncoder().encode(source).buffer
        ),
        sessionAssets: [
            {
                name: 'round.step',
                relativePath: 'round.step',
                format: 'step',
                payloadText
            }
        ]
    })
    const { scene } = await new GLTFLoader().parseAsync(
        new Uint8Array(bytes).buffer,
        ''
    )
    const triangles = []
    scene.updateMatrixWorld(true)
    scene.traverse((part) => {
        if (!part.isMesh || !part.name.startsWith('component-D1')) return
        const geometry = part.geometry.index
            ? part.geometry.toNonIndexed()
            : part.geometry
        const { array } = geometry
            .clone()
            .applyMatrix4(part.matrixWorld)
            .scale(MM_PER_METER, MM_PER_METER, MM_PER_METER)
            .getAttribute('position')
        for (let index = 0; index < array.length; index += 9) {
            triangles.push(
                [0, 3, 6].map((corner) =>
                    Array.from(
                        array.subarray(index + corner, index + corner + 3)
                    )
                )
            )
        }
    })
    return triangles
}

/**
 * Measures the surface of triangles.
 * @param {number[][][]} triangles Triangles.
 * @returns {number} Area.
 */
function areaOf(triangles) {
    return triangles.reduce((sum, [a, b, c]) => {
        const [u, v] = [b, c].map((corner) =>
            corner.map((value, axis) => value - a[axis])
        )
        const normal = [0, 1, 2].map((axis) => {
            const [next, last] = [(axis + 1) % 3, (axis + 2) % 3]
            return u[next] * v[last] - u[last] * v[next]
        })
        return sum + Math.hypot(...normal) / 2
    }, 0)
}

/**
 * Counts the sides of triangles without a neighbor. A closed body has none.
 * @param {number[][][]} triangles Triangles.
 * @returns {number} Number of sides on the border of a gap.
 */
function gapSides(triangles) {
    const uses = new Map()
    for (const triangle of triangles) {
        const corners = triangle.map((corner) =>
            corner.map((value) => value.toFixed(4)).join()
        )
        corners.forEach((corner, index) => {
            const next = corners[(index + 1) % 3]
            // The triangles at a pole of the ball have a side without length.
            if (corner === next) return
            const side = [corner, next].sort().join(' ')
            uses.set(side, (uses.get(side) || 0) + 1)
        })
    }
    return [...uses.values()].filter((count) => count % 2).length
}

test('exported parts with round ends are closed in any notation', async () => {
    const area = 2 * Math.PI * RADIUS * WALL_HEIGHT + 3 * Math.PI * RADIUS ** 2
    for (const [pole, start] of [
        ['0.,0.,1.', '1.,0.,0.'],
        ['0.,1.,0.', '0.,0.,1.'],
        ['1.,0.,0.', '0.,1.,0.']
    ]) {
        const triangles = await exportedPart(roundBody(pole, start))
        const share = areaOf(triangles) / area

        assert.ok(share > 0.99 && share <= 1.001, `${pole}: area ${share}`)
        assert.equal(gapSides(triangles), 0, pole)
    }
})

test('exported parts with a turned tip are closed and stay small', async () => {
    const slant = Math.hypot(RADIUS, TIP_HEIGHT)
    const area = Math.PI * RADIUS * (RADIUS + 2 * WALL_HEIGHT + slant)
    for (const startsAtTip of [false, true]) {
        const triangles = await exportedPart(pointedBody(startsAtTip))
        const share = areaOf(triangles) / area
        const notation = startsAtTip ? 'from the tip' : 'to the tip'

        assert.ok(share > 0.99 && share <= 1.001, `${notation}: area ${share}`)
        assert.equal(gapSides(triangles), 0, notation)
        // A cone needs a triangle for each side of its rim. The bottom and the
        // wall take about as many, so a few hundred are enough for this part.
        assert.ok(triangles.length < 400, `${notation}: ${triangles.length}`)
    }
})
