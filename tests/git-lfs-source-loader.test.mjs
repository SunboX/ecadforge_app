import assert from 'node:assert/strict'
import test from 'node:test'
import { GitHubSourceLoader } from '../src/GitHubSourceLoader.mjs'
import { GitSourceUrlResolver } from '../src/GitSourceUrlResolver.mjs'

const MODEL_TEXT = 'ISO-10303-21;\nEND-ISO-10303-21;\n'
const BOARD_TEXT = `
    (kicad_pcb
        (footprint "Fixture:Body"
            (property "Reference" "J1")
            (model "\${KIPRJMOD}/parts.3dshapes/body.step"
                (offset (xyz 0 0 0))
                (scale (xyz 1 1 1))
                (rotate (xyz 0 0 0))
            )
        )
    )
`
const GITLAB_FILES =
    'https://gitlab.com/api/v4/projects/acme%2Fgroup%2Fdemo/repository/files/'
const GITLAB_BOARD = GITLAB_FILES + 'board.kicad_pcb/raw?ref=main'
const GITLAB_MODEL = GITLAB_FILES + 'parts.3dshapes%2Fbody.step/raw?ref=main'
const GITHUB_RAW = 'https://raw.githubusercontent.com/acme/demo/main/'
const GITHUB_MEDIA = 'https://media.githubusercontent.com/media/acme/demo/main/'

/**
 * Builds the pointer that Git LFS keeps in place of a file.
 * @param {number} size Size of the stored content in bytes.
 * @param {string} [lineEnd] Line end of the checkout.
 * @returns {string} Pointer text.
 */
function createPointer(size, lineEnd = '\n') {
    return [
        'version https://git-lfs.github.com/spec/v1',
        'oid sha256:' + 'a1'.repeat(32),
        'size ' + size,
        ''
    ].join(lineEnd)
}

/**
 * Builds a fetch double that answers unknown addresses with 404.
 * @param {Record<string, string>} bodies Bodies by address.
 * @returns {{ fetcher: (url: string) => Promise<Response>, urls: string[] }} Double and the requested addresses.
 */
function createFetchDouble(bodies) {
    const urls = []
    return {
        urls,
        async fetcher(url) {
            urls.push(String(url))
            return Object.hasOwn(bodies, url)
                ? new Response(bodies[url], { status: 200 })
                : new Response('missing', { status: 404 })
        }
    }
}

/**
 * Reads the text of the only model of a loaded source.
 * @param {{ assets: { data: Uint8Array }[] }} source Loaded source.
 * @returns {string} Model text.
 */
function readModel(source) {
    assert.equal(source.assets.length, 1)
    return new TextDecoder().decode(source.assets[0].data)
}

test('GitHubSourceLoader loads 3D models that GitLab keeps in Git LFS', async () => {
    const { fetcher, urls } = createFetchDouble({
        [GITLAB_BOARD]: BOARD_TEXT,
        [GITLAB_MODEL]: createPointer(MODEL_TEXT.length),
        [GITLAB_MODEL + '&lfs=true']: MODEL_TEXT
    })

    const source = await new GitHubSourceLoader({ fetcher }).loadUrl(
        'https://gitlab.com/acme/group/demo/-/blob/main/board.kicad_pcb'
    )

    assert.equal(readModel(source), MODEL_TEXT)
    assert.equal(source.assets[0].relativePath, 'parts.3dshapes/body.step')
    // Only the file with a pointer takes a second request.
    assert.deepEqual(urls, [
        GITLAB_BOARD,
        GITLAB_MODEL,
        GITLAB_MODEL + '&lfs=true'
    ])
})

test('GitHubSourceLoader loads 3D models that GitHub keeps in Git LFS', async () => {
    for (const lineEnd of ['\n', '\r\n']) {
        const { fetcher } = createFetchDouble({
            [GITHUB_RAW + 'board.kicad_pcb']: BOARD_TEXT,
            [GITHUB_RAW + 'parts.3dshapes/body.step']: createPointer(
                MODEL_TEXT.length,
                lineEnd
            ),
            [GITHUB_MEDIA + 'parts.3dshapes/body.step']: MODEL_TEXT
        })

        const source = await new GitHubSourceLoader({ fetcher }).loadUrl(
            'https://github.com/acme/demo/blob/main/board.kicad_pcb'
        )

        assert.equal(readModel(source), MODEL_TEXT)
    }
})

test('GitHubSourceLoader loads design files that a host keeps in Git LFS', async () => {
    const { fetcher } = createFetchDouble({
        [GITHUB_RAW + 'board.kicad_pcb']: createPointer(BOARD_TEXT.length),
        [GITHUB_MEDIA + 'board.kicad_pcb']: BOARD_TEXT
    })

    const source = await new GitHubSourceLoader({ fetcher }).loadUrl(
        'https://github.com/acme/demo/blob/main/board.kicad_pcb'
    )

    assert.equal(new TextDecoder().decode(source.entries[0].buffer), BOARD_TEXT)
    // The models are found in the content, not in the pointer.
    assert.equal(source.modelReferences.length, 1)
})

test('GitHubSourceLoader keeps the pointer when the host has no content for it', async () => {
    const pointer = createPointer(MODEL_TEXT.length)
    for (const answer of [undefined, pointer, 'This object is gone.']) {
        const { fetcher } = createFetchDouble({
            [GITLAB_BOARD]: pointer,
            ...(answer === undefined
                ? {}
                : { [GITLAB_BOARD + '&lfs=true']: answer })
        })

        const source = await new GitHubSourceLoader({ fetcher }).loadUrl(
            'https://gitlab.com/acme/group/demo/-/blob/main/board.kicad_pcb'
        )

        assert.equal(
            new TextDecoder().decode(source.entries[0].buffer),
            pointer
        )
    }
})

test('GitHubSourceLoader requests files that only resemble a pointer once', async () => {
    const pointer = createPointer(MODEL_TEXT.length)
    const lookalikes = [
        '',
        'size 12\n',
        pointer.replace('version', 'note'),
        pointer.replace(/^oid.*\n/mu, ''),
        pointer.replace(/^size.*\n/mu, ''),
        '(kicad_pcb)\n' + pointer,
        pointer + ' '.repeat(1024)
    ]
    for (const text of lookalikes) {
        const { fetcher, urls } = createFetchDouble({
            [GITHUB_RAW + 'board.kicad_pcb']: text
        })

        const source = await new GitHubSourceLoader({ fetcher }).loadUrl(
            'https://github.com/acme/demo/blob/main/board.kicad_pcb'
        )

        assert.equal(new TextDecoder().decode(source.entries[0].buffer), text)
        assert.deepEqual(urls, [GITHUB_RAW + 'board.kicad_pcb'])
    }
})

test('GitSourceUrlResolver resolves content addresses only for known hosts', () => {
    assert.equal(
        GitSourceUrlResolver.resolveLfsFetchUrl(
            'https://gitlab.com/acme/group/demo/-/raw/main/parts.3dshapes/body.step'
        ),
        GITLAB_MODEL + '&lfs=true'
    )
    assert.equal(
        GitSourceUrlResolver.resolveLfsFetchUrl(
            GITHUB_RAW + 'parts%20a/body%23.step'
        ),
        GITHUB_MEDIA + 'parts%20a/body%23.step'
    )
    for (const url of [
        'https://example.com/acme/demo/main/body.step',
        'https://gitlab.com/acme',
        'body.step'
    ]) {
        assert.equal(GitSourceUrlResolver.resolveLfsFetchUrl(url), '')
    }
})
