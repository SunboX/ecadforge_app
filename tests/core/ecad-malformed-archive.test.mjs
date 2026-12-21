import assert from 'node:assert/strict'
import test from 'node:test'
import { zipSync } from 'fflate'
import { FakeProjectArchives } from '../helpers/FakeProjectArchives.mjs'
import { FakeZip64Archives } from '../helpers/FakeZip64Archives.mjs'
import { IsolatedArchiveParser } from '../helpers/IsolatedArchiveParser.mjs'

const ENCODER = new TextEncoder()

const PROJECTS = [
    {
        format: 'Altium',
        files: {
            'fixture.SchDoc': ENCODER.encode(FakeProjectArchives.SHEET)
        }
    },
    {
        format: 'CircuitJSON',
        files: {
            'fixture.json': ENCODER.encode(FakeProjectArchives.circuit())
        }
    },
    {
        format: 'Gerber',
        files: { 'fixture.gtl': ENCODER.encode(FakeProjectArchives.LAYER) }
    },
    {
        format: 'KiCad',
        files: {
            'fixture.kicad_pcb': ENCODER.encode(FakeProjectArchives.BOARD)
        }
    }
]

for (const { format, files } of PROJECTS) {
    test(`${format} archive with a complete directory loads`, async () => {
        const result = await IsolatedArchiveParser.parse(
            'fixture.zip',
            zipSync(files)
        )

        assert.deepEqual(result, {
            finished: true,
            documentCount: 1,
            message: ''
        })
    })

    test(`${format} archive without its announced ZIP64 sizes is rejected`, async () => {
        const result = await IsolatedArchiveParser.parse(
            'fixture.zip',
            FakeZip64Archives.withoutSizes(files)
        )

        assert.equal(result.finished, true, 'loading must come to an end')
        assert.equal(result.documentCount, 0)
        assert.match(result.message, /ZIP64 archives are not supported/u)
    })

    test(`${format} archive with such a directory in its comment loads by its own`, async () => {
        const result = await IsolatedArchiveParser.parse(
            'fixture.zip',
            FakeZip64Archives.withoutSizesInComment(files)
        )

        assert.deepEqual(result, {
            finished: true,
            documentCount: 1,
            message: ''
        })
    })
}
