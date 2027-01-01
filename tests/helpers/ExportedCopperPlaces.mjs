import { PcbAssemblyGeometryBuilder } from 'pcb-scene3d-viewer/scene3d'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EcadScene3dService } from '../../src/core/ecad/EcadScene3dService.mjs'
import { covers } from './AssemblyExportTriangles.mjs'

const MIL = 0.0254

/**
 * Opens a board and exports its bodies.
 * @param {string} fileName File name.
 * @param {ArrayBuffer} content File.
 * @param {{ width: number, height: number }} board Size of the board in millimeters.
 * @returns {Promise<(side: 'top' | 'bottom', x: number, y: number) => boolean[]>} Tells for each copper body at a place in millimeters from the upper left corner whether it is bare.
 */
export async function copperOf(fileName, content, board) {
    const scene = await EcadScene3dService.prepare(
        EcadParserService.parseArrayBuffer(fileName, content)
    )
    const { meshes } = await PcbAssemblyGeometryBuilder.build(scene, {
        includeModels: false
    })
    return (side, x, y) => {
        const point = [
            (x - board.width / 2) / MIL,
            (board.height / 2 - y) / MIL
        ]
        return meshes
            .filter(
                ({ name, faces, vertices }) =>
                    name.startsWith('copper-' + side) &&
                    faces.some((face) =>
                        face.slice(2).some((_, index) =>
                            covers(
                                [0, index + 1, index + 2].map((corner) =>
                                    vertices[face[corner]].slice(0, 2)
                                ),
                                point
                            )
                        )
                    )
            )
            .map(({ name }) => name.includes('-bare-'))
    }
}
