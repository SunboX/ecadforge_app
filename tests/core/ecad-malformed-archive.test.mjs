import assert from 'node:assert/strict'
import test from 'node:test'
import { zipSync } from 'fflate'
import { FakeZip64Archives } from '../helpers/FakeZip64Archives.mjs'
import { IsolatedArchiveParser } from '../helpers/IsolatedArchiveParser.mjs'

const ENCODER = new TextEncoder()

const PROJECTS = [
    {
        format: 'Gerber',
        files: {
            'fixture.gtl': ENCODER.encode(
                [
                    '%FSLAX24Y24*%',
                    '%MOMM*%',
                    '%ADD10C,0.5*%',
                    'D10*',
                    'X010000Y010000D02*',
                    'X020000Y010000D01*',
                    'M02*'
                ].join('\n')
            )
        }
    },
    {
        format: 'KiCad',
        files: {
            'fixture.kicad_pcb': ENCODER.encode(`(kicad_pcb
                (version 20241229)
                (gr_line (start 0 0) (end 10 0) (layer "Edge.Cuts"))
            )`)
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

    test(`${format} archive with such a directory in its comment is rejected`, async () => {
        const result = await IsolatedArchiveParser.parse(
            'fixture.zip',
            FakeZip64Archives.withoutSizesInComment(files)
        )

        assert.equal(result.finished, true, 'loading must come to an end')
        assert.equal(result.documentCount, 0)
        assert.notEqual(result.message, '')
    })
}
