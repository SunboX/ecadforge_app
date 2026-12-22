import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const workflowPath = new URL(
    '../.github/workflows/deploy-ftp.yml',
    import.meta.url
)

/**
 * Verifies every part of a release goes through the deployer, which uploads
 * next to the public release and switches at the end. A direct sync into the
 * document root would mix two releases while it runs.
 */
test('ftp workflow publishes the build only as a complete release', async () => {
    const workflow = await readFile(workflowPath, 'utf8')
    const block = workflow.match(
        /name: Deploy static release\n[\s\S]*?run: npm run deploy:static\n/
    )?.[0]

    assert.ok(block)
    assert.match(block, /if: steps\.changes\.outputs\.frontend == 'true'/)
    assert.ok(
        workflow.indexOf('run: npm run build:static') < workflow.indexOf(block)
    )
    assert.doesNotMatch(workflow, /server-dir: \.\/\n/)
    assert.doesNotMatch(workflow, /server-dir: \.\/api\//)
    for (const source of ['package.json', 'src/**', 'scripts/**', 'api/**']) {
        assert.match(
            workflow.match(/frontend:\n[\s\S]*?docs:/)[0],
            new RegExp("- '" + source.replaceAll('*', '\\*') + "'")
        )
    }
})

/**
 * Verifies a rollback can be started by hand and does not run the upload.
 */
test('ftp workflow offers a manual rollback', async () => {
    const workflow = await readFile(workflowPath, 'utf8')

    assert.match(workflow, /workflow_dispatch:/)
    assert.match(workflow, /options: \['rollback', 'remove-legacy'\]/)
    assert.match(
        workflow,
        /manage:\n\s+if: github\.event_name == 'workflow_dispatch'/
    )
    assert.match(workflow, /deploy:\n\s+if: github\.event_name == 'push'/)
    assert.match(
        workflow,
        /run: npm run deploy:static -- "\$ACTION" "\$RELEASE"/
    )
})

/**
 * Verifies the FTP workflow installs npm package dependencies before the
 * static deploy builder copies browser toolkit modules out of node_modules.
 */
test('ftp workflow installs browser build dependencies before static build', async () => {
    const workflow = await readFile(workflowPath, 'utf8')
    const installIndex = workflow.indexOf(
        'name: Install frontend build dependencies'
    )
    const structuredDataCheckIndex = workflow.indexOf(
        'name: Check structured data freshness'
    )
    const buildIndex = workflow.indexOf(
        'name: Build static frontend deployment'
    )

    assert.ok(installIndex > -1)
    assert.ok(structuredDataCheckIndex > installIndex)
    assert.ok(buildIndex > structuredDataCheckIndex)
    assert.ok(buildIndex > installIndex)
    assert.doesNotMatch(workflow, /Checkout local toolkit dependencies/)
    assert.doesNotMatch(workflow, /git clone --depth 1/)
    assert.match(
        workflow,
        /name: Install frontend build dependencies[\s\S]*?run: npm ci/
    )
    assert.match(
        workflow,
        /name: Check structured data freshness[\s\S]*?run: npm run check:structured-data/
    )
})

/**
 * Verifies dependency refreshes rely on the static artifact upload for
 * rewritten browser modules instead of running a second node_modules sync.
 */
test('ftp workflow avoids a separate browser node_modules deploy', async () => {
    const workflow = await readFile(workflowPath, 'utf8')

    assert.doesNotMatch(workflow, /Deploy node_modules to \.\/node_modules\//)
    assert.doesNotMatch(
        workflow,
        /Retry deploy node_modules to \.\/node_modules\//
    )
    assert.doesNotMatch(workflow, /server-dir: \.\/node_modules\//)
    assert.doesNotMatch(workflow, /\.ftp-deploy-nm-state\.json/)
    assert.doesNotMatch(workflow, /run: npm ci --omit=dev/)
})

/**
 * Verifies dependency metadata stays aligned for the FTP deployment workflow.
 */
test('package lock root dependencies match package manifest', async () => {
    const packageRaw = await readFile(
        new URL('../package.json', import.meta.url),
        'utf8'
    )
    const lockRaw = await readFile(
        new URL('../package-lock.json', import.meta.url),
        'utf8'
    )
    const pkg = JSON.parse(packageRaw)
    const lock = JSON.parse(lockRaw)

    assert.deepEqual(lock.packages?.['']?.dependencies, pkg.dependencies)
})
