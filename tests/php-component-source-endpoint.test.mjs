import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { ServerProcess } from './helpers/ServerProcess.mjs'

const endpointPath = fileURLToPath(
    new URL('../api/component-source.php', import.meta.url)
)

/**
 * Starts a fake upstream source service.
 * @param {import('node:test').TestContext} t Test context.
 * @returns {Promise<ServerProcess>}
 */
async function startUpstream(t) {
    const root = join(
        tmpdir(),
        'ecadforge-component-source-' + String(Date.now())
    )
    await mkdir(root, { recursive: true })
    await writeFile(
        join(root, 'router.php'),
        `<?php
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
if ($path === '/search') {
    header('Content-Type: application/json');
    echo json_encode(['result' => [[
        'display_title' => 'Fake connector',
        'product_code' => 'C2040',
        'attributes' => ['3D Model' => 'seed-model']
    ]]]);
    return;
}
if ($path === '/components/seed-model') {
    header('Content-Type: application/json');
    echo json_encode(['code' => 0, 'result' => ['3d_model_uuid' => 'resolved-model']]);
    return;
}
if ($path === '/models/resolved-model') {
    header('Content-Type: model/step');
    echo 'ISO-10303-21;';
    return;
}
http_response_code(404);
echo 'Not Found';
`
    )

    return await ServerProcess.startPhp(t, {
        cwd: root,
        router: join(root, 'router.php')
    })
}

/**
 * Runs the component-source PHP endpoint on PHP's built-in server.
 * @param {import('node:test').TestContext} t Test context.
 * @param {string} upstreamBaseUrl Fake upstream base URL.
 * @returns {Promise<ServerProcess>}
 */
async function startEndpoint(t, upstreamBaseUrl) {
    return await ServerProcess.startPhp(t, {
        cwd: new URL('../api/', import.meta.url),
        env: {
            ECAD_FORGE_EASYEDA_SEARCH_API: upstreamBaseUrl + '/search',
            ECAD_FORGE_EASYEDA_COMPONENT_API: upstreamBaseUrl + '/components/',
            ECAD_FORGE_EASYEDA_STEP_API: upstreamBaseUrl + '/models/'
        }
    })
}

test('php component-source endpoint proxies search, detail, and STEP bytes', async (t) => {
    const upstream = await startUpstream(t)
    const endpoint = await startEndpoint(t, upstream.address)

    const searchResponse = await endpoint.fetch(
        '/component-source.php?path=search&q=C2040&limit=1'
    )
    const searchPayload = await searchResponse.json()
    const componentResponse = await endpoint.fetch(
        '/component-source.php?path=components/seed-model'
    )
    const componentPayload = await componentResponse.json()
    const modelResponse = await endpoint.fetch(
        '/component-source.php?path=models/resolved-model.step'
    )
    const modelText = await modelResponse.text()

    assert.equal(searchResponse.ok, true)
    assert.equal(searchPayload.results[0].id, 'seed-model')
    assert.equal(searchPayload.results[0].name, 'Fake connector')
    assert.equal(componentResponse.ok, true)
    assert.equal(
        componentPayload.models[0].sourceUrl,
        'models/resolved-model.step'
    )
    assert.equal(modelResponse.ok, true)
    assert.equal(modelText, 'ISO-10303-21;')
    assert.equal(endpointPath.endsWith('api/component-source.php'), true)
})
