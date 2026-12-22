import path from 'node:path'
import { createHash } from 'node:crypto'
import { readFile, readdir, writeFile } from 'node:fs/promises'

const REWRITTEN_EXTENSIONS = new Set(['.html', '.mjs', '.js', '.css'])
const PUBLIC_DOCUMENT_EXTENSIONS = new Set(['.html', '.svg', '.txt', '.xml'])
const QUOTED_ROOT_PATH =
    /(["'`]|url\(\s*)(\/(?!\/)[^"'`()?#$\s<>\\]*)(?=["'`()?#$])/g

/**
 * Binds the assets of one built frontend to the directory of its release, so a
 * page can only ever load modules of the release it belongs to.
 */
export class StaticReleaseRewriter {
    /** Public directory that contains one subdirectory per release. */
    static releasesDirectory = 'releases'

    /** Directories whose files other sites address by their root URL. */
    static publicDirectories = ['og']

    /** Stands in for the release id until the content hash is known. */
    static pendingReleaseId = 'pending-release-id'

    /**
     * Returns the public URL directory of one release.
     * @param {string} releaseId
     * @returns {string}
     */
    static releaseBasePath(releaseId) {
        return '/' + StaticReleaseRewriter.releasesDirectory + '/' + releaseId
    }

    /**
     * Lists every file of one directory tree with `/` separated paths.
     * @param {string} root
     * @returns {Promise<string[]>}
     */
    static async listFiles(root) {
        const entries = await readdir(root, {
            recursive: true,
            withFileTypes: true
        })
        return entries
            .filter((entry) => entry.isFile())
            .map((entry) =>
                path
                    .relative(root, path.join(entry.parentPath, entry.name))
                    .split(path.sep)
                    .join('/')
            )
            .sort()
    }

    /**
     * Moves quoted root paths of release assets below one base path.
     * App routes, public files, and API endpoints keep their root path: they
     * name no asset file and no asset directory with a trailing slash.
     * @param {string} source
     * @param {{ files: Set<string>, directories: Set<string> }} assets
     * @param {string} basePath
     * @returns {string}
     */
    static rewriteAssetPaths(source, assets, basePath) {
        return String(source || '').replace(
            QUOTED_ROOT_PATH,
            (match, prefix, assetPath) => {
                const relativePath = assetPath.slice(1)
                // A file name in an asset directory counts even if the file is
                // missing, no other release may answer for it.
                const isAsset =
                    assets.files.has(relativePath) ||
                    ((relativePath.endsWith('/') ||
                        path.posix.extname(relativePath) !== '') &&
                        assets.directories.has(
                            relativePath.slice(0, relativePath.lastIndexOf('/'))
                        ))
                return isAsset ? prefix + basePath + assetPath : match
            }
        )
    }

    /**
     * Lists the root files with a public address of their own.
     * @param {string[]} files Release files.
     * @returns {string[]}
     */
    static listPublicDocuments(files) {
        return files.filter(
            (file) =>
                !file.includes('/') &&
                PUBLIC_DOCUMENT_EXTENSIONS.has(path.posix.extname(file))
        )
    }

    /**
     * Indexes the files and directories only the release itself addresses.
     * @param {string[]} files Release files.
     * @returns {{ files: Set<string>, directories: Set<string> }}
     */
    static indexAssets(files) {
        const documents = new Set(
            StaticReleaseRewriter.listPublicDocuments(files)
        )
        const assets = files.filter(
            (file) =>
                !documents.has(file) &&
                !StaticReleaseRewriter.publicDirectories.includes(
                    file.split('/')[0]
                )
        )
        return {
            files: new Set(assets),
            directories: StaticReleaseRewriter.indexDirectories(assets)
        }
    }

    /**
     * Collects every directory above the given files.
     * @param {string[]} files
     * @returns {Set<string>}
     */
    static indexDirectories(files) {
        const directories = new Set()
        for (const file of files) {
            let directory = path.posix.dirname(file)
            while (directory !== '.') {
                directories.add(directory)
                directory = path.posix.dirname(directory)
            }
        }
        return directories
    }

    /**
     * Rewrites all asset paths of one release tree to the pending release id.
     * @param {string} releaseRoot
     * @returns {Promise<void>}
     */
    static async bindAssets(releaseRoot) {
        const files = await StaticReleaseRewriter.listFiles(releaseRoot)
        const assets = StaticReleaseRewriter.indexAssets(files)
        const basePath = StaticReleaseRewriter.releaseBasePath(
            StaticReleaseRewriter.pendingReleaseId
        )
        await StaticReleaseRewriter.#rewriteFiles(
            releaseRoot,
            files,
            (source) =>
                StaticReleaseRewriter.rewriteAssetPaths(
                    source,
                    assets,
                    basePath
                )
        )
    }

    /**
     * Derives the release id from the version and the content of every file, so
     * two different builds never share a directory.
     * @param {string} releaseRoot
     * @param {string} version
     * @returns {Promise<string>}
     */
    static async createReleaseId(releaseRoot, version) {
        const hash = createHash('sha256')
        for (const file of await StaticReleaseRewriter.listFiles(releaseRoot)) {
            const content = await readFile(path.join(releaseRoot, file))
            hash.update(file + '\0' + content.length + '\0')
            hash.update(content)
        }
        const safeVersion =
            String(version || '').replace(/[^0-9A-Za-z.]+/g, '-') || '0'
        return safeVersion + '-' + hash.digest('hex').slice(0, 12)
    }

    /**
     * Replaces the pending release id in one release tree.
     * @param {string} releaseRoot
     * @param {string} releaseId
     * @returns {Promise<void>}
     */
    static async assignReleaseId(releaseRoot, releaseId) {
        const pendingPath = StaticReleaseRewriter.releaseBasePath(
            StaticReleaseRewriter.pendingReleaseId
        )
        const releasePath = StaticReleaseRewriter.releaseBasePath(releaseId)
        await StaticReleaseRewriter.#rewriteFiles(
            releaseRoot,
            await StaticReleaseRewriter.listFiles(releaseRoot),
            (source) => source.replaceAll(pendingPath, releasePath)
        )
    }

    /**
     * Applies one text rewrite and writes only the files it changes.
     * @param {string} root
     * @param {string[]} files
     * @param {(source: string) => string} rewrite
     * @returns {Promise<void>}
     */
    static async #rewriteFiles(root, files, rewrite) {
        await Promise.all(
            files
                .filter((file) =>
                    REWRITTEN_EXTENSIONS.has(path.posix.extname(file))
                )
                .map(async (file) => {
                    const filePath = path.join(root, file)
                    const source = await readFile(filePath, 'utf8')
                    const rewritten = rewrite(source)
                    if (rewritten !== source) {
                        await writeFile(filePath, rewritten)
                    }
                })
        )
    }
}
