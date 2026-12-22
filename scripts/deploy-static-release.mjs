import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { FtpReleaseTransport } from './lib/FtpReleaseTransport.mjs'
import { ReleaseSiteProbe } from './lib/ReleaseSiteProbe.mjs'
import { StaticReleaseDeployer } from './lib/StaticReleaseDeployer.mjs'

const projectRoot = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '..'
)
const [action = 'deploy', releaseId = ''] = process.argv.slice(2)
const { env } = process
if (!['deploy', 'rollback', 'remove-legacy'].includes(action)) {
    throw new Error(
        'Usage: deploy-static-release.mjs [deploy | rollback [release-id] | remove-legacy]'
    )
}
for (const name of ['FTP_SERVER', 'FTP_USERNAME', 'FTP_PASSWORD', 'SITE_URL']) {
    if (!env[name]) throw new Error('Missing environment variable ' + name)
}

const transport = new FtpReleaseTransport({
    host: env.FTP_SERVER,
    port: Number(env.FTP_PORT) || 21,
    user: env.FTP_USERNAME,
    password: env.FTP_PASSWORD,
    secure: env.FTP_PROTOCOL === 'ftps',
    connections: Number(env.FTP_CONNECTIONS) || 4
})
const deployer = new StaticReleaseDeployer({
    transport,
    probe: new ReleaseSiteProbe({ siteUrl: env.SITE_URL }),
    log: (message) => console.log(message)
})

try {
    if (action === 'rollback') {
        await deployer.rollBack(releaseId)
    } else if (action === 'remove-legacy') {
        await deployer.removeLegacy()
    } else {
        await deployer.deploy({
            buildRoot: path.join(projectRoot, '.deploy-src'),
            apiRoot: path.join(projectRoot, 'api')
        })
    }
} finally {
    transport.close()
}
