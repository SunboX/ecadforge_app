import assert from 'node:assert/strict'
import {
    access,
    mkdir,
    mkdtemp,
    readFile,
    readdir,
    rm,
    writeFile
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { FtpReleaseTransport } from '../scripts/lib/FtpReleaseTransport.mjs'
import { StaticReleaseDeployer } from '../scripts/lib/StaticReleaseDeployer.mjs'
import { StaticDeployBuilder } from '../src/StaticDeployBuilder.mjs'
import { FakeFtpServer } from './helpers/FakeFtpServer.mjs'

const HOUR = 3600000

/**
 * Creates a document root behind a fake FTP server and a deployer for it.
 * @param {import('node:test').TestContext} t
 * @param {{ server?: object, deployer?: object, connections?: number }} [options]
 * @returns {Promise<object>}
 */
async function createHost(t, options = {}) {
    const scratch = await mkdtemp(path.join(tmpdir(), 'release-deployer-'))
    const site = path.join(scratch, 'site')
    await mkdir(site)
    const server = new FakeFtpServer(site, options.server)
    const transport = new FtpReleaseTransport({
        host: '127.0.0.1',
        port: await server.start(),
        user: 'deploy',
        password: 'local-test',
        connections: options.connections ?? 3,
        retryDelay: 1
    })
    const clock = { now: 1000 * HOUR }
    const deployer = new StaticReleaseDeployer({
        transport,
        now: () => clock.now,
        ...options.deployer
    })
    t.after(async () => {
        transport.close()
        await server.stop()
        await rm(scratch, { recursive: true, force: true })
    })
    return { scratch, site, server, deployer, clock }
}

/**
 * Writes a small build in the layout of the static deploy builder.
 * @param {string} scratch
 * @param {string} version
 * @returns {Promise<string>} Build directory.
 */
async function createBuild(scratch, version) {
    const buildRoot = path.join(scratch, 'build-' + version)
    const releaseRoot = path.join(buildRoot, 'releases', version + '-id')
    await mkdir(path.join(releaseRoot, 'core', 'deep'), { recursive: true })
    const files = {
        'index.html': `page ${version}`,
        'main.mjs': `main ${version}`,
        'core/deep/module.mjs': `module ${version}`,
        'package.json': JSON.stringify({ version }),
        [StaticDeployBuilder.activationFile]:
            StaticDeployBuilder.buildApacheCachePolicy({
                releaseId: version + '-id'
            })
    }
    for (const [name, content] of Object.entries(files)) {
        await writeFile(path.join(releaseRoot, name), content)
    }
    return buildRoot
}

/**
 * Reads the release the document root currently serves and requires it to be
 * complete.
 * @param {string} site
 * @returns {Promise<string>} Active version.
 */
async function readServedVersion(site) {
    const policy = await readFile(path.join(site, '.htaccess'), 'utf8')
    const id = policy.match(/^# Active release: (\S+)$/m)?.[1]
    if (!id) {
        assert.equal(await readFile(path.join(site, 'main.mjs'), 'utf8'), 'old')
        return 'old'
    }
    const version = id.replace(/-id$/, '')
    const release = path.join(site, 'releases', id)
    const read = (name) => readFile(path.join(release, name), 'utf8')
    assert.equal(await read('index.html'), `page ${version}`)
    assert.equal(await read('main.mjs'), `main ${version}`)
    assert.equal(await read('core/deep/module.mjs'), `module ${version}`)
    assert.match(policy, /<\/IfModule>\n$/)
    return version
}

/**
 * Returns whether a file exists.
 * @param {...string} parts
 * @returns {Promise<boolean>}
 */
function exists(...parts) {
    return access(path.join(...parts)).then(
        () => true,
        () => false
    )
}

/**
 * Writes the layout older deployments uploaded into the document root.
 * @param {string} site
 * @returns {Promise<void>}
 */
async function createLegacySite(site) {
    await mkdir(path.join(site, 'core'))
    await mkdir(path.join(site, 'api'))
    await writeFile(path.join(site, '.htaccess'), 'old policy\n')
    await writeFile(path.join(site, 'main.mjs'), 'old')
    await writeFile(path.join(site, 'core', 'old.mjs'), 'old')
    await writeFile(path.join(site, 'core', 'notes.txt'), 'not deployed')
    await writeFile(path.join(site, 'api', 'app-meta.php'), 'php')
    await writeFile(path.join(site, 'package.json'), '{"version":"0.9.0"}')
    await writeFile(
        path.join(site, '.ftp-deploy-src-state.json'),
        JSON.stringify({
            data: [
                { type: 'file', name: '.htaccess' },
                { type: 'folder', name: 'core' },
                { type: 'file', name: 'core/old.mjs' },
                { type: 'file', name: 'main.mjs' },
                { type: 'file', name: 'api/app-meta.php' },
                { type: 'file', name: '../outside.txt' }
            ]
        })
    )
}

test('visitors get one complete release at every moment of an upload', async (t) => {
    const served = []
    let site = ''
    const host = await createHost(t, {
        server: {
            onStore: async () => {
                served.push(await readServedVersion(site))
            }
        }
    })
    site = host.site
    await createLegacySite(site)

    await host.deployer.deploy({
        buildRoot: await createBuild(host.scratch, '1.0.0')
    })
    assert.equal(await readServedVersion(site), '1.0.0')
    const first = served.splice(0)
    assert.equal(first[0], 'old')
    assert.equal(first.at(-1), '1.0.0')

    await host.deployer.deploy({
        buildRoot: await createBuild(host.scratch, '1.1.0')
    })
    assert.equal(await readServedVersion(site), '1.1.0')
    const firstNew = served.indexOf('1.1.0')
    assert.ok(firstNew > 0)
    assert.ok(served.slice(0, firstNew).every((entry) => entry === '1.0.0'))
    assert.ok(served.slice(firstNew).every((entry) => entry === '1.1.0'))
    assert.equal(
        await readFile(path.join(site, 'package.json'), 'utf8'),
        '{"version":"1.1.0"}'
    )
    assert.equal(await exists(site, '.htaccess.next'), false)
})

test('an upload that never completes leaves the public release alone', async (t) => {
    const host = await createHost(t, {
        server: {
            onStore: (name, content) =>
                name.includes('1.1.0-id/core')
                    ? content.subarray(0, 3)
                    : undefined
        }
    })
    await host.deployer.deploy({
        buildRoot: await createBuild(host.scratch, '1.0.0')
    })
    const buildRoot = await createBuild(host.scratch, '1.1.0')
    await assert.rejects(
        host.deployer.deploy({ buildRoot }),
        /1 files did not arrive, first core\/deep\/module\.mjs/
    )
    assert.equal(await readServedVersion(host.site), '1.0.0')
})

test('a dropped connection and too few connections do not stop an upload', async (t) => {
    let drops = 2
    const host = await createHost(t, {
        connections: 5,
        server: {
            maxLogins: 2,
            onStore: () => (drops-- > 0 ? null : undefined)
        }
    })
    await host.deployer.deploy({
        buildRoot: await createBuild(host.scratch, '1.0.0')
    })
    assert.equal(await readServedVersion(host.site), '1.0.0')
})

test('an interrupted upload continues with the missing files only', async (t) => {
    const stored = []
    const host = await createHost(t, {
        server: { onStore: (name) => void stored.push(name) }
    })
    const release = path.join(host.site, 'releases', '1.0.0-id')
    await mkdir(release, { recursive: true })
    await writeFile(path.join(release, 'index.html'), 'page 1.0.0')
    await writeFile(path.join(release, 'main.mjs'), 'ma')
    await host.deployer.deploy({
        buildRoot: await createBuild(host.scratch, '1.0.0')
    })
    assert.equal(await readServedVersion(host.site), '1.0.0')
    assert.equal(stored.includes('releases/1.0.0-id/index.html'), false)
    assert.equal(stored.includes('releases/1.0.0-id/main.mjs'), true)
})

test('a host that refuses to rename over files still switches', async (t) => {
    const host = await createHost(t, { server: { renameOverwrites: false } })
    for (const version of ['1.0.0', '1.1.0']) {
        await host.deployer.deploy({
            buildRoot: await createBuild(host.scratch, version)
        })
        assert.equal(await readServedVersion(host.site), version)
    }
    assert.equal(await exists(host.site, '.htaccess.next'), false)
})

test('a release the site does not serve is switched back', async (t) => {
    const probe = {
        assertFile: async () => {},
        assertActive: async ({ version }) => {
            if (version === '1.1.0') throw new Error('not served')
        }
    }
    const host = await createHost(t, { deployer: { probe } })
    await host.deployer.deploy({
        buildRoot: await createBuild(host.scratch, '1.0.0')
    })
    const buildRoot = await createBuild(host.scratch, '1.1.0')
    await assert.rejects(host.deployer.deploy({ buildRoot }), /not served/)
    assert.equal(await readServedVersion(host.site), '1.0.0')
})

test('a rollback returns to the previous, a named, and the first layout', async (t) => {
    const host = await createHost(t)
    await createLegacySite(host.site)
    for (const version of ['1.0.0', '1.1.0', '1.2.0']) {
        host.clock.now += HOUR
        await host.deployer.deploy({
            buildRoot: await createBuild(host.scratch, version)
        })
    }
    await host.deployer.rollBack()
    assert.equal(await readServedVersion(host.site), '1.1.0')
    await host.deployer.rollBack('1.0.0-id')
    assert.equal(await readServedVersion(host.site), '1.0.0')
    assert.equal(
        await readFile(path.join(host.site, 'package.json'), 'utf8'),
        '{"version":"1.0.0"}'
    )
    await host.deployer.rollBack('legacy')
    assert.equal(await readServedVersion(host.site), 'old')
    await assert.rejects(
        host.deployer.rollBack('9.9.9-id'),
        /not on the server/
    )
    await assert.rejects(host.deployer.rollBack('../api'), /Invalid release id/)
})

test('old releases go after a grace period, recent ones and unknown ones stay', async (t) => {
    const host = await createHost(t, {
        deployer: { keepReleases: 1, keepHours: 24 }
    })
    await createLegacySite(host.site)
    const deploy = async (version, hours) => {
        host.clock.now += hours * HOUR
        await host.deployer.deploy({
            buildRoot: await createBuild(host.scratch, version)
        })
        return (await readdir(path.join(host.site, 'releases'))).sort()
    }
    await deploy('1.0.0', 0)
    await deploy('1.1.0', 1)
    await mkdir(path.join(host.site, 'releases', 'interrupted-id'))
    assert.deepEqual(await deploy('1.2.0', 1), [
        '1.0.0-id',
        '1.1.0-id',
        '1.2.0-id',
        'history.json',
        'interrupted-id',
        'legacy'
    ])
    assert.deepEqual(await deploy('1.3.0', 30), [
        '1.2.0-id',
        '1.3.0-id',
        'history.json',
        'legacy'
    ])
    // The last public release stays however long ago it was replaced.
    assert.deepEqual(await deploy('1.3.0', 90), [
        '1.2.0-id',
        '1.3.0-id',
        'history.json',
        'legacy'
    ])
})

test('files without release directory are removed only on request', async (t) => {
    const host = await createHost(t)
    await createLegacySite(host.site)
    await assert.rejects(host.deployer.removeLegacy(), /still active/)
    await host.deployer.deploy({
        buildRoot: await createBuild(host.scratch, '1.0.0')
    })
    assert.equal(await exists(host.site, 'main.mjs'), true)

    await host.deployer.removeLegacy()
    assert.equal(await readServedVersion(host.site), '1.0.0')
    assert.equal(await exists(host.site, 'main.mjs'), false)
    assert.equal(await exists(host.site, 'core', 'old.mjs'), false)
    assert.equal(await exists(host.site, 'core', 'notes.txt'), true)
    assert.equal(await exists(host.site, 'api', 'app-meta.php'), true)
    assert.equal(await exists(host.site, 'releases', 'legacy'), false)
    assert.ok(host.server.log.every((entry) => !entry.includes('..')))
})

test('the PHP endpoints are replaced without the dotfiles of the host', async (t) => {
    const host = await createHost(t)
    const apiRoot = path.join(host.scratch, 'api')
    await mkdir(apiRoot)
    await writeFile(path.join(apiRoot, 'app-meta.php'), 'new php')
    await writeFile(path.join(apiRoot, '.htaccess'), 'local rules')
    await host.deployer.deploy({
        buildRoot: await createBuild(host.scratch, '1.0.0'),
        apiRoot
    })
    assert.equal(
        await readFile(path.join(host.site, 'api', 'app-meta.php'), 'utf8'),
        'new php'
    )
    assert.equal(await exists(host.site, 'api', '.htaccess'), false)
    assert.ok(host.server.log.includes('RNTO api/app-meta.php'))
})
