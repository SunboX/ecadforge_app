import path from 'node:path'
import { readFile, readdir, stat } from 'node:fs/promises'
import { StaticDeployBuilder } from '../../src/StaticDeployBuilder.mjs'
import { StaticReleaseRewriter } from '../../src/StaticReleaseRewriter.mjs'

const RELEASES = StaticReleaseRewriter.releasesDirectory
const HISTORY_PATH = RELEASES + '/history.json'
const LEGACY_ID = 'legacy'
const LEGACY_STATE_PATHS = [
    '.ftp-deploy-src-state.json',
    '.ftp-deploy-root-meta-state.json',
    'api/.ftp-deploy-api-state.json'
]
const LEGACY_STATE_PATH = LEGACY_STATE_PATHS[0]
const KEPT_ROOT_ENTRIES = new Set([
    '.htaccess',
    'package.json',
    'api',
    'docs',
    RELEASES
])
const RELEASE_ID_PATTERN = /^[0-9A-Za-z][0-9A-Za-z._-]*$/
const UPLOAD_PASSES = 3
const HOUR = 3600000

/**
 * Publishes complete frontend releases next to each other and switches the site
 * between them by replacing the root `.htaccess`.
 */
export class StaticReleaseDeployer {
    #transport
    #probe
    #log
    #now
    #keepReleases
    #keepHours

    /**
     * @param {{ transport: import('./FtpReleaseTransport.mjs').FtpReleaseTransport, probe?: import('./ReleaseSiteProbe.mjs').ReleaseSiteProbe | null, log?: (message: string) => void, now?: () => number, keepReleases?: number, keepHours?: number }} options
     */
    constructor(options) {
        this.#transport = options.transport
        this.#probe = options.probe || null
        this.#log = options.log || (() => {})
        this.#now = options.now || Date.now
        this.#keepReleases = options.keepReleases ?? 3
        this.#keepHours = options.keepHours ?? 24
    }

    /**
     * Uploads one built release completely, checks it, and only then makes it
     * the public one.
     * @param {{ buildRoot: string, apiRoot?: string }} options
     * @returns {Promise<{ releaseId: string, previousId: string | null }>}
     */
    async deploy({ buildRoot, apiRoot }) {
        const releaseId = await StaticReleaseDeployer.#readBuiltId(buildRoot)
        const releaseRoot = path.join(buildRoot, RELEASES, releaseId)
        const previousId = await this.#preserveLegacy(await this.readActiveId())

        this.#log(`Uploading release ${releaseId}, ${previousId} stays active`)
        await this.#uploadRelease(releaseRoot, releaseId)
        if (apiRoot) await this.#uploadApi(apiRoot)
        await this.#probe?.assertFile(
            `/${RELEASES}/${releaseId}/main.mjs`,
            await readFile(path.join(releaseRoot, 'main.mjs'), 'utf8')
        )
        await this.#switch(releaseId, previousId)
        await this.#cleanUp(releaseId)
        return { releaseId, previousId }
    }

    /**
     * Makes an earlier release public again, by default the last replaced one.
     * @param {string} [requestedId]
     * @returns {Promise<{ releaseId: string, previousId: string | null }>}
     */
    async rollBack(requestedId = '') {
        const previousId = await this.readActiveId()
        const releaseId =
            requestedId ||
            (await this.#readHistory())
                .filter((entry) => entry.activatedAt && entry.id !== previousId)
                .sort((a, b) => b.replacedAt - a.replacedAt)[0]?.id
        if (!releaseId) throw new Error('There is no earlier release.')
        if (releaseId === previousId) {
            throw new Error(`Release ${releaseId} is already active.`)
        }
        await this.#switch(releaseId, previousId)
        return { releaseId, previousId }
    }

    /**
     * Removes the files of the layout without release directories. They stay
     * until this is asked for, because open pages still load modules from them.
     * @returns {Promise<number>} Number of removed files.
     */
    async removeLegacy() {
        const activeId = await this.readActiveId()
        if (!activeId) {
            throw new Error('The files without release are still active.')
        }
        const state = await this.#transport.read(LEGACY_STATE_PATH)
        if (!state) return 0
        const entries = JSON.parse(state).data.filter(
            (entry) =>
                !KEPT_ROOT_ENTRIES.has(entry.name.split('/')[0]) &&
                !entry.name.split('/').includes('..')
        )
        const files = entries
            .filter((entry) => entry.type === 'file')
            .map((entry) => entry.name)
        await this.#removeTree(`${RELEASES}/${LEGACY_ID}`)
        await this.#writeHistory(
            (await this.#readHistory()).filter(
                (entry) => entry.id !== LEGACY_ID
            )
        )
        await this.#transport.forEach(files, (file) =>
            this.#transport.remove(file)
        )
        await this.#removeDirectories(
            entries
                .filter((entry) => entry.type === 'folder')
                .map((entry) => entry.name)
        )
        for (const statePath of LEGACY_STATE_PATHS) {
            await this.#transport.remove(statePath)
        }
        this.#log(`Removed ${files.length} files without release directory`)
        return files.length
    }

    /**
     * Reads the id of the public release, or null before the first one.
     * @returns {Promise<string | null>}
     */
    async readActiveId() {
        const policy = await this.#transport.read('.htaccess')
        return policy?.match(/^# Active release: (\S+)$/m)?.[1] || null
    }

    /**
     * Returns the one release id of a build.
     * @param {string} buildRoot
     * @returns {Promise<string>}
     */
    static async #readBuiltId(buildRoot) {
        const ids = await readdir(path.join(buildRoot, RELEASES))
        if (ids.length !== 1 || !RELEASE_ID_PATTERN.test(ids[0])) {
            throw new Error('Expected one built release in ' + buildRoot)
        }
        return ids[0]
    }

    /**
     * Stores the activation files of the layout without release directories
     * once, so it can be restored like any other release.
     * @param {string | null} activeId
     * @returns {Promise<string | null>} Id to return to.
     */
    async #preserveLegacy(activeId) {
        if (activeId) return activeId
        const policy = await this.#transport.read('.htaccess')
        const manifest = await this.#transport.read('package.json')
        if (policy === null || manifest === null) return null
        const directory = `${RELEASES}/${LEGACY_ID}`
        await this.#transport.createDirectory(RELEASES)
        await this.#transport.createDirectory(directory)
        await this.#transport.store(
            { text: policy },
            `${directory}/${StaticDeployBuilder.activationFile}`
        )
        await this.#transport.store(
            { text: manifest },
            directory + '/package.json'
        )
        return LEGACY_ID
    }

    /**
     * Uploads missing files until every file has arrived with its full size.
     * An interrupted upload continues where it stopped.
     * @param {string} releaseRoot
     * @param {string} releaseId
     * @returns {Promise<void>}
     */
    async #uploadRelease(releaseRoot, releaseId) {
        const target = `${RELEASES}/${releaseId}`
        const files = await StaticReleaseRewriter.listFiles(releaseRoot)
        const sizes = new Map(
            await Promise.all(
                files.map(async (file) => [
                    file,
                    (await stat(path.join(releaseRoot, file))).size
                ])
            )
        )
        await this.#createDirectories(target, files)
        for (let pass = 1; ; pass += 1) {
            const remote = new Map(
                (await this.#listTree(target)).files.map((entry) => [
                    entry.path.slice(target.length + 1),
                    entry.size
                ])
            )
            const missing = files.filter(
                (file) => remote.get(file) !== sizes.get(file)
            )
            this.#log(
                `${files.length - missing.length} of ${files.length} files are complete`
            )
            if (missing.length === 0) return
            if (pass > UPLOAD_PASSES) {
                throw new Error(
                    `${missing.length} files did not arrive, first ${missing[0]}`
                )
            }
            await this.#transport.forEach(missing, (file) =>
                this.#transport.store(
                    path.join(releaseRoot, file),
                    `${target}/${file}`
                )
            )
        }
    }

    /**
     * Creates the directories of a release, parents first.
     * @param {string} target
     * @param {string[]} files
     * @returns {Promise<void>}
     */
    async #createDirectories(target, files) {
        const directories = [
            ...StaticReleaseRewriter.indexDirectories(files)
        ].map((directory) => `${target}/${directory}`)
        await this.#transport.createDirectory(RELEASES)
        await this.#transport.createDirectory(target)
        await this.#eachDepth(directories, false, (directory) =>
            this.#transport.createDirectory(directory)
        )
    }

    /**
     * Replaces the PHP endpoints one by one. Dotfiles belong to the host.
     * @param {string} apiRoot
     * @returns {Promise<void>}
     */
    async #uploadApi(apiRoot) {
        await this.#transport.createDirectory('api')
        for (const file of await StaticReleaseRewriter.listFiles(apiRoot)) {
            if (file.includes('/') || file.startsWith('.')) continue
            await this.#transport.replace(
                path.join(apiRoot, file),
                'api/' + file
            )
        }
    }

    /**
     * Activates one release, and the previous one again if the site does not
     * serve the new one.
     * @param {string} releaseId
     * @param {string | null} previousId
     * @returns {Promise<void>}
     */
    async #switch(releaseId, previousId) {
        const release = await this.#readActivation(releaseId)
        // A damaged predecessor must not block the release that repairs it.
        const previous =
            previousId && previousId !== releaseId
                ? await this.#readActivation(previousId).catch(() => null)
                : null
        await this.#activate(release)
        try {
            await this.#probe?.assertActive({
                releaseId: releaseId === LEGACY_ID ? null : releaseId,
                version: release.version
            })
        } catch (error) {
            if (previous) {
                await this.#activate(previous)
                this.#log(`Switched back to ${previousId}`)
            }
            throw error
        }
        await this.#recordSwitch(releaseId, previousId)
        this.#log(`Release ${releaseId} is active`)
    }

    /**
     * Reads the root files that activate one uploaded release.
     * @param {string} releaseId
     * @returns {Promise<{ policy: string, manifest: string, version: string }>}
     */
    async #readActivation(releaseId) {
        if (!RELEASE_ID_PATTERN.test(releaseId)) {
            throw new Error('Invalid release id.')
        }
        const directory = `${RELEASES}/${releaseId}`
        const policy = await this.#transport.read(
            `${directory}/${StaticDeployBuilder.activationFile}`
        )
        const manifest = await this.#transport.read(directory + '/package.json')
        if (!policy || !manifest) {
            throw new Error(`Release ${releaseId} is not on the server.`)
        }
        return { policy, manifest, version: JSON.parse(manifest).version }
    }

    /**
     * Replaces the root files. The first one switches the site.
     * @param {{ policy: string, manifest: string }} release
     * @returns {Promise<void>}
     */
    async #activate(release) {
        await this.#transport.replace({ text: release.policy }, '.htaccess')
        await this.#transport.replace(
            { text: release.manifest },
            'package.json'
        )
    }

    /**
     * Notes when releases became public and when they were replaced.
     * @param {string} releaseId
     * @param {string | null} previousId
     * @returns {Promise<void>}
     */
    async #recordSwitch(releaseId, previousId) {
        const now = this.#now()
        const history = await this.#readHistory()
        const previous = history.find((entry) => entry.id === previousId)
        const others = history.filter(
            (entry) => entry.id !== releaseId && entry.id !== previousId
        )
        await this.#writeHistory([
            ...others,
            ...(previousId && previousId !== releaseId
                ? [
                      {
                          id: previousId,
                          activatedAt: previous?.activatedAt || now,
                          replacedAt: now
                      }
                  ]
                : []),
            { id: releaseId, activatedAt: now, replacedAt: null }
        ])
    }

    /**
     * Removes releases that no open page should need any more. A failure here
     * must not fail a release that is already public.
     * @param {string} activeId
     * @returns {Promise<void>}
     */
    async #cleanUp(activeId) {
        try {
            const now = this.#now()
            const present = (await this.#transport.list(RELEASES))
                .filter((entry) => entry.isDirectory)
                .map((entry) => entry.name)
            const known = (await this.#readHistory()).filter((entry) =>
                present.includes(entry.id)
            )
            // An interrupted upload leaves a directory nobody recorded. It gets
            // the same grace period from now on.
            const unknown = present
                .filter((id) => !known.some((entry) => entry.id === id))
                .map((id) => ({ id, activatedAt: null, replacedAt: now }))
            const replaced = known
                .filter(
                    (entry) => entry.id !== activeId && entry.id !== LEGACY_ID
                )
                .sort((a, b) => b.replacedAt - a.replacedAt)
            const spared = replaced
                .filter((entry) => entry.activatedAt)
                .slice(0, this.#keepReleases)
            const expired = replaced.filter(
                (entry) =>
                    !spared.includes(entry) &&
                    now - entry.replacedAt >= this.#keepHours * HOUR
            )
            await this.#writeHistory(
                [...known, ...unknown].filter(
                    (entry) => !expired.includes(entry)
                )
            )
            for (const { id } of expired) {
                await this.#removeTree(`${RELEASES}/${id}`)
                this.#log(`Removed release ${id}`)
            }
        } catch (error) {
            this.#log('Old releases were not removed: ' + error.message)
        }
    }

    /**
     * Reads the recorded releases. Unreadable records count as none, cleanup
     * then starts a new grace period for every directory.
     * @returns {Promise<{ id: string, activatedAt: number | null, replacedAt: number | null }[]>}
     */
    async #readHistory() {
        try {
            const text = await this.#transport.read(HISTORY_PATH)
            const releases = JSON.parse(text || '{}').releases
            return Array.isArray(releases)
                ? releases.filter((entry) => RELEASE_ID_PATTERN.test(entry?.id))
                : []
        } catch (error) {
            if (error instanceof SyntaxError) return []
            throw error
        }
    }

    /**
     * Stores the recorded releases.
     * @param {object[]} releases
     * @returns {Promise<void>}
     */
    async #writeHistory(releases) {
        await this.#transport.replace(
            { text: JSON.stringify({ releases }, null, 4) + '\n' },
            HISTORY_PATH
        )
    }

    /**
     * Lists a remote directory tree.
     * @param {string} root
     * @returns {Promise<{ files: { path: string, size: number }[], directories: string[] }>}
     */
    async #listTree(root) {
        const files = []
        const directories = []
        let level = [root]
        while (level.length > 0) {
            const next = []
            await this.#transport.forEach(level, async (directory) => {
                const entries = await this.#transport.list(directory)
                for (const entry of entries || []) {
                    const entryPath = `${directory}/${entry.name}`
                    if (entry.isDirectory) next.push(entryPath)
                    else files.push({ path: entryPath, size: entry.size })
                }
            })
            directories.push(...next)
            level = next
        }
        return { files, directories }
    }

    /**
     * Removes one release directory. Its activation file goes first, so nobody
     * can switch to a release that is only partly there.
     * @param {string} root
     * @returns {Promise<void>}
     */
    async #removeTree(root) {
        await this.#transport.remove(
            `${root}/${StaticDeployBuilder.activationFile}`
        )
        const { files, directories } = await this.#listTree(root)
        await this.#transport.forEach(files, (file) =>
            this.#transport.remove(file.path)
        )
        await this.#removeDirectories([...directories, root])
    }

    /**
     * Removes empty directories, children first.
     * @param {string[]} directories
     * @returns {Promise<void>}
     */
    async #removeDirectories(directories) {
        await this.#eachDepth(directories, true, (directory) =>
            this.#transport.removeDirectory(directory)
        )
    }

    /**
     * Runs one task per directory, one depth after the other.
     * @param {string[]} directories
     * @param {boolean} deepestFirst
     * @param {(directory: string) => Promise<void>} task
     * @returns {Promise<void>}
     */
    async #eachDepth(directories, deepestFirst, task) {
        const levels = new Map()
        for (const directory of directories) {
            const depth = directory.split('/').length
            levels.set(depth, [...(levels.get(depth) || []), directory])
        }
        const depths = [...levels.keys()].sort((a, b) =>
            deepestFirst ? b - a : a - b
        )
        for (const depth of depths) {
            await this.#transport.forEach(levels.get(depth), task)
        }
    }
}
