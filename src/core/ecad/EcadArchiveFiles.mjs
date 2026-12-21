import { Inflate, inflateSync } from 'fflate'
import { ZipArchiveInspector } from 'circuitjson-toolkit/project'
import { EcadProjectPath } from './EcadProjectPath.mjs'

const DEFLATED = 8
const INFLATE_STEP = 1024

/**
 * Unpacks single files of a ZIP archive. The toolkits read archives of their
 * formats themselves; the CircuitJSON toolkit leaves the unpacking to its host.
 * The shared inspector checks the directory and the limits of an archive
 * before anything is unpacked.
 */
export class EcadArchiveFiles {
    /**
     * Lists the files of an archive without unpacking them.
     * @param {{ name: string, buffer: ArrayBuffer }} archive Archive entry.
     * @returns {{ name: string, payload: Uint8Array, member: Record<string, any> }[]} Packed files.
     * @throws {Error} When the archive is damaged or not supported.
     */
    static list(archive) {
        const bytes = new Uint8Array(archive.buffer)
        const folder = EcadProjectPath.archiveFolder(archive.name)
        return ZipArchiveInspector.inspect(bytes, {
            archiveName: archive.name,
            archiveDepth: 1
        })
            .entries.filter(
                (member) =>
                    !member.directory && EcadProjectPath.isVisible(member.name)
            )
            .map((member) => ({
                name: folder + '/' + member.name,
                payload: bytes.subarray(
                    member.payloadOffset,
                    member.payloadOffset + member.compressedSize
                ),
                member
            }))
    }

    /**
     * Returns the start of a file as text without unpacking the rest.
     * @param {{ payload: Uint8Array, member: Record<string, any> }} file Packed file.
     * @param {number} length Number of bytes that are needed.
     * @returns {string} Start of the file, as far as it can be read.
     */
    static start(file, length) {
        if (file.member.method !== DEFLATED) {
            return new TextDecoder().decode(file.payload.subarray(0, length))
        }

        const start = new Uint8Array(length)
        let filled = 0
        const inflate = new Inflate((chunk) => {
            const part = chunk.subarray(0, length - filled)
            start.set(part, filled)
            filled += part.byteLength
        })
        try {
            for (
                let offset = 0;
                offset < file.payload.byteLength && filled < length;
                offset += INFLATE_STEP
            ) {
                inflate.push(
                    file.payload.subarray(offset, offset + INFLATE_STEP)
                )
            }
        } catch {
            // What was unpacked before the damage still names the format.
        }
        return new TextDecoder().decode(start.subarray(0, filled))
    }

    /**
     * Unpacks one file and checks it against the directory of its archive.
     * @param {{ name: string, payload: Uint8Array, member: Record<string, any> }} file Packed file.
     * @returns {{ name: string, buffer: ArrayBuffer }} Project entry.
     * @throws {Error} When the file is damaged.
     */
    static read(file) {
        try {
            const bytes =
                file.member.method === DEFLATED
                    ? inflateSync(file.payload, {
                          out: new Uint8Array(file.member.uncompressedSize)
                      })
                    : file.payload.slice()
            ZipArchiveInspector.verifyExtractedBytes(file.member, bytes)
            return { name: file.name, buffer: bytes.buffer }
        } catch (cause) {
            throw Object.assign(
                new Error('This file is damaged in its ZIP archive.', {
                    cause
                }),
                { code: 'ERR_ARCHIVE_INVALID' }
            )
        }
    }
}
