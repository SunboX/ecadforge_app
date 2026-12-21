import { zipSync } from 'fflate'
import { ZipArchiveInspector } from 'circuitjson-toolkit/project'

const ENCODER = new TextEncoder()

/**
 * Builds ZIP archives with invented files of every supported format.
 */
export class FakeProjectArchives {
    /** An Altium sheet with one line, in text form. */
    static SHEET =
        '|HEADER=Schematic Document' +
        '|RECORD=31|CustomX=200|CustomY=120|VisibleGridSize=10|SnapGridSize=5' +
        '|UseCustomSheet=T|BorderOn=F|TitleBlockOn=F|CustomMarginWidth=10' +
        '|CustomXZones=6|CustomYZones=4|FontIdCount=1|Size1=10' +
        '|FontName1=Times New Roman|Bold1=F|Rotation1=0' +
        '|RECORD=13|Location.X=20|Location.Y=40|Corner.X=90|Corner.Y=40' +
        '|LineWidth=1|Color=128|IndexInSheet=1'

    /** An Altium project file that lists one sheet. */
    static PROJECT =
        '[Design]\r\nVersion=1.0\r\n[Document1]\r\nDocumentPath=sheet.SchDoc\r\n'

    /** A KiCad board with one edge. */
    static BOARD =
        '(kicad_pcb (version 20241229)' +
        ' (gr_line (start 0 0) (end 10 0) (layer "Edge.Cuts")))'

    /** A Gerber layer with one trace. */
    static LAYER = [
        '%FSLAX24Y24*%',
        '%MOMM*%',
        '%ADD10C,0.5*%',
        'D10*',
        'X010000Y010000D02*',
        'X020000Y010000D01*',
        'M02*'
    ].join('\n')

    /** A pointer of the kind a clone without Git LFS holds in place of a file. */
    static POINTER =
        'version https://git-lfs.github.com/spec/v1\n' +
        'oid sha256:' +
        '5e'.repeat(32) +
        '\nsize 81920\n'

    /**
     * Builds a CircuitJSON file with some resistors.
     * @param {number} [count] Number of resistors.
     * @returns {string} File text.
     */
    static circuit(count = 1) {
        return JSON.stringify(
            Array.from({ length: count }, (_, index) => ({
                type: 'source_component',
                source_component_id: 'part-' + index,
                ftype: 'simple_resistor',
                name: 'R' + (index + 1),
                resistance: 100 + index
            }))
        )
    }

    /**
     * Packs files into an archive.
     * @param {Record<string, string | ArrayBuffer | Uint8Array>} files File contents by path.
     * @returns {ArrayBuffer} Archive bytes.
     */
    static zip(files) {
        const members = Object.entries(files).map(([name, content]) => [
            name,
            typeof content === 'string'
                ? ENCODER.encode(content)
                : new Uint8Array(content)
        ])
        const archive = zipSync(Object.fromEntries(members))
        return archive.buffer.slice(
            archive.byteOffset,
            archive.byteOffset + archive.byteLength
        )
    }

    /**
     * Damages the end of one packed file, as an interrupted copy does.
     * @param {ArrayBuffer} archive Archive bytes.
     * @param {string} name Path of the file in the archive.
     * @returns {ArrayBuffer} Archive with the damaged file.
     */
    static damage(archive, name) {
        const damaged = archive.slice(0)
        const member = ZipArchiveInspector.inspect(archive).entries.find(
            (entry) => entry.name === name
        )
        const length = Math.min(4, member.compressedSize)
        new Uint8Array(
            damaged,
            member.payloadOffset + member.compressedSize - length,
            length
        ).fill(0)
        return damaged
    }
}
