import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

/**
 * Reads the kinds of files the local file dialog offers.
 * @returns {Promise<string[]>}
 */
async function readOfferedKinds() {
    const page = await readFile(
        new URL('../../src/index.html', import.meta.url),
        'utf8'
    )
    const input = page.match(/<input\s[^>]*?id="fileInput"[^>]*>/u)?.[0] || ''
    return (input.match(/accept="([^"]+)"/u)?.[1] || '').split(',')
}

test('the file dialog offers files whose endings the system does not know', async () => {
    const kinds = await readOfferedKinds()

    // iOS maps every ending to a registered type and greys out the rest, so
    // endings alone would lock nearly all design files.
    assert.ok(kinds.includes('application/octet-stream'))
})

test('the file dialog still names the design files by their endings', async () => {
    const kinds = await readOfferedKinds()

    for (const ending of [
        '.SchDoc',
        '.PcbDoc',
        '.kicad_sch',
        '.kicad_wks',
        '.kicad_pcb',
        '.json',
        '.gbr',
        '.zip'
    ]) {
        assert.ok(kinds.includes(ending), ending)
    }
})
