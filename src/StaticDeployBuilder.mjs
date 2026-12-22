import path from 'node:path'
import {
    cp,
    mkdir,
    readFile,
    readdir,
    rename,
    rm,
    writeFile
} from 'node:fs/promises'
import { ServerAssetVersioner } from './ServerAssetVersioner.mjs'
import { StaticModuleBundler } from './StaticModuleBundler.mjs'
import { StaticReleaseRewriter } from './StaticReleaseRewriter.mjs'

const noStoreCacheControl = 'no-store, no-cache, must-revalidate, max-age=0'
const releaseCacheControl = 'public, max-age=31536000, immutable'
const originAgentClusterHeaderValue = '?1'
const permissionsPolicyHeaderValue = 'tools=(self)'
const browserDependencyAssets = [
    {
        sourceParts: [
            'node_modules',
            '@mcp-b',
            'global',
            'dist',
            'index.iife.js'
        ],
        outputParts: [
            'node_modules',
            '@mcp-b',
            'global',
            'dist',
            'index.iife.js'
        ]
    },
    {
        sourceParts: ['node_modules', 'altium-toolkit', 'src'],
        outputParts: ['node_modules', 'altium-toolkit', 'src']
    },
    {
        sourceParts: ['node_modules', 'kicad-toolkit', 'src'],
        outputParts: ['node_modules', 'kicad-toolkit', 'src']
    },
    {
        sourceParts: ['node_modules', 'circuitjson-toolkit', 'src'],
        outputParts: ['node_modules', 'circuitjson-toolkit', 'src']
    },
    {
        sourceParts: ['node_modules', 'gerber-toolkit', 'src'],
        outputParts: ['node_modules', 'gerber-toolkit', 'src']
    },
    {
        sourceParts: ['node_modules', 'pcb-scene3d-viewer', 'src'],
        outputParts: ['node_modules', 'pcb-scene3d-viewer', 'src']
    },
    {
        sourceParts: ['node_modules', '@sunbox', 'occt-import-js', 'dist'],
        outputParts: ['node_modules', '@sunbox', 'occt-import-js', 'dist']
    },
    {
        sourceParts: ['node_modules', 'earcut', 'src', 'earcut.js'],
        outputParts: ['node_modules', 'earcut', 'src', 'earcut.js']
    },
    {
        sourceParts: ['node_modules', 'fflate', 'esm', 'browser.js'],
        outputParts: ['node_modules', 'fflate', 'esm', 'browser.js']
    },
    {
        sourceParts: [
            'node_modules',
            'polygon-clipping',
            'dist',
            'polygon-clipping.esm.js'
        ],
        outputParts: [
            'node_modules',
            'polygon-clipping',
            'dist',
            'polygon-clipping.esm.js'
        ]
    },
    {
        sourceParts: ['node_modules', 'robust-predicates', 'index.js'],
        outputParts: ['node_modules', 'robust-predicates', 'index.js']
    },
    {
        sourceParts: ['node_modules', 'robust-predicates', 'esm'],
        outputParts: ['node_modules', 'robust-predicates', 'esm']
    },
    {
        sourceParts: ['node_modules', 'splaytree', 'dist', 'splaytree.js'],
        outputParts: ['node_modules', 'splaytree', 'dist', 'splaytree.js']
    },
    {
        sourceParts: ['node_modules', 'three', 'build', 'three.module.js'],
        outputParts: ['node_modules', 'three', 'build', 'three.module.js']
    },
    {
        sourceParts: ['node_modules', 'three', 'build', 'three.core.js'],
        outputParts: ['node_modules', 'three', 'build', 'three.core.js']
    },
    {
        sourceParts: [
            'node_modules',
            'three',
            'examples',
            'jsm',
            'controls',
            'OrbitControls.js'
        ],
        outputParts: [
            'node_modules',
            'three',
            'examples',
            'jsm',
            'controls',
            'OrbitControls.js'
        ]
    },
    {
        sourceParts: [
            'node_modules',
            'three',
            'examples',
            'jsm',
            'loaders',
            '3MFLoader.js'
        ],
        outputParts: [
            'node_modules',
            'three',
            'examples',
            'jsm',
            'loaders',
            '3MFLoader.js'
        ]
    },
    {
        sourceParts: [
            'node_modules',
            'three',
            'examples',
            'jsm',
            'loaders',
            'VRMLLoader.js'
        ],
        outputParts: [
            'node_modules',
            'three',
            'examples',
            'jsm',
            'loaders',
            'VRMLLoader.js'
        ]
    },
    {
        sourceParts: [
            'node_modules',
            'three',
            'examples',
            'jsm',
            'libs',
            'chevrotain.module.min.js'
        ],
        outputParts: [
            'node_modules',
            'three',
            'examples',
            'jsm',
            'libs',
            'chevrotain.module.min.js'
        ]
    },
    {
        sourceParts: [
            'node_modules',
            'three',
            'examples',
            'jsm',
            'libs',
            'fflate.module.js'
        ],
        outputParts: [
            'node_modules',
            'three',
            'examples',
            'jsm',
            'libs',
            'fflate.module.js'
        ]
    }
]

/**
 * Builds an Apache/shared-hosting frontend artifact from the browser source
 * tree by applying the same version rewrites as the local Node server.
 */
export class StaticDeployBuilder {
    /** Release file with the root `.htaccess` that activates the release. */
    static activationFile = 'root.htaccess'

    /**
     * Builds one deploy directory that mirrors the document root: the release
     * in its own directory plus the two root files that activate it.
     * @param {{ projectRoot: string, sourceRoot: string, outputRoot: string }} options
     * @returns {Promise<{ version: string, outputRoot: string, releaseId: string, releaseRoot: string }>}
     */
    static async build(options) {
        const projectRoot = path.resolve(String(options?.projectRoot || ''))
        const sourceRoot = path.resolve(String(options?.sourceRoot || ''))
        const outputRoot = path.resolve(String(options?.outputRoot || ''))
        const version = await StaticDeployBuilder.readAppVersion(projectRoot)

        StaticDeployBuilder.#assertSafeOutputPath(sourceRoot, outputRoot)

        await rm(outputRoot, { force: true, recursive: true })
        const releasesRoot = path.join(
            outputRoot,
            StaticReleaseRewriter.releasesDirectory
        )
        const pendingRoot = path.join(
            releasesRoot,
            StaticReleaseRewriter.pendingReleaseId
        )
        await StaticDeployBuilder.copySourceTree(sourceRoot, pendingRoot)
        await StaticDeployBuilder.copyBrowserDependencyAssets(
            projectRoot,
            pendingRoot
        )
        await cp(
            path.join(projectRoot, 'package.json'),
            path.join(pendingRoot, 'package.json')
        )
        await StaticDeployBuilder.rewriteStaticAssets(pendingRoot, version)
        await StaticReleaseRewriter.bindAssets(pendingRoot)
        await StaticModuleBundler.bundle(pendingRoot, version)

        const documents = StaticReleaseRewriter.listPublicDocuments(
            await StaticReleaseRewriter.listFiles(pendingRoot)
        ).filter((name) => name !== 'index.html')
        // The pending policy takes part in the hash, a changed policy is a new
        // release as well.
        await StaticDeployBuilder.writeApacheCachePolicy(pendingRoot, {
            releaseId: StaticReleaseRewriter.pendingReleaseId,
            documents
        })
        const releaseId = await StaticReleaseRewriter.createReleaseId(
            pendingRoot,
            version
        )
        await StaticReleaseRewriter.assignReleaseId(pendingRoot, releaseId)
        await StaticDeployBuilder.writeApacheCachePolicy(pendingRoot, {
            releaseId,
            documents
        })

        const releaseRoot = path.join(releasesRoot, releaseId)
        await rename(pendingRoot, releaseRoot)
        await cp(
            path.join(releaseRoot, StaticDeployBuilder.activationFile),
            path.join(outputRoot, '.htaccess')
        )
        await cp(
            path.join(releaseRoot, 'package.json'),
            path.join(outputRoot, 'package.json')
        )

        return { version, outputRoot, releaseId, releaseRoot }
    }

    /**
     * Reads the package version used as the static asset cache key.
     * @param {string} projectRoot
     * @returns {Promise<string>}
     */
    static async readAppVersion(projectRoot) {
        const packageRaw = await readFile(
            path.join(projectRoot, 'package.json'),
            'utf8'
        )
        const pkg = JSON.parse(packageRaw)
        return String(pkg?.version || '').trim()
    }

    /**
     * Copies the browser source tree to a clean output directory.
     * @param {string} sourceRoot
     * @param {string} outputRoot
     * @returns {Promise<void>}
     */
    static async copySourceTree(sourceRoot, outputRoot) {
        await rm(outputRoot, { force: true, recursive: true })
        await mkdir(path.dirname(outputRoot), { recursive: true })
        await cp(sourceRoot, outputRoot, {
            recursive: true,
            filter: (sourcePath) =>
                !StaticDeployBuilder.#isIgnoredDeploySource(sourcePath)
        })
    }

    /**
     * Copies browser dependency modules that static hosting must serve from
     * the same `/node_modules/` paths used by the import map.
     * @param {string} projectRoot
     * @param {string} outputRoot
     * @returns {Promise<void>}
     */
    static async copyBrowserDependencyAssets(projectRoot, outputRoot) {
        await Promise.all(
            browserDependencyAssets.map((asset) =>
                StaticDeployBuilder.#copyBrowserDependencyAsset(
                    projectRoot,
                    outputRoot,
                    asset
                )
            )
        )
    }

    /**
     * Rewrites index.html and local module imports with the app version key.
     * @param {string} outputRoot
     * @param {string} version
     * @returns {Promise<void>}
     */
    static async rewriteStaticAssets(outputRoot, version) {
        const indexPath = path.join(outputRoot, 'index.html')
        const indexHtml = await readFile(indexPath, 'utf8')
        const modulePaths = await StaticDeployBuilder.#collectMatchingFiles(
            outputRoot,
            (filePath) =>
                (filePath.endsWith('.mjs') || filePath.endsWith('.js')) &&
                !StaticDeployBuilder.#isOcctRuntimeAsset(filePath)
        )

        await writeFile(
            indexPath,
            ServerAssetVersioner.rewriteHtmlDocument(indexHtml, version)
        )
        await Promise.all(
            modulePaths.map((modulePath) =>
                StaticDeployBuilder.#rewriteJavaScriptModule(
                    modulePath,
                    version
                )
            )
        )
    }

    /**
     * Writes the root Apache policy that activates one release. It is stored
     * in the release under a name Apache does not apply to that directory.
     * @param {string} releaseRoot
     * @param {{ releaseId: string, documents: string[] }} release
     * @returns {Promise<void>}
     */
    static async writeApacheCachePolicy(releaseRoot, release) {
        await writeFile(
            path.join(releaseRoot, StaticDeployBuilder.activationFile),
            StaticDeployBuilder.buildApacheCachePolicy(release)
        )
    }

    /**
     * Builds the root Apache policy of one release: it maps the public URLs to
     * the release directory and sets the cache headers. Replacing this one file
     * switches every page at once.
     * @param {{ releaseId: string, documents?: string[] }} release
     * @returns {string}
     */
    static buildApacheCachePolicy({ releaseId, documents = [] }) {
        const releases = StaticReleaseRewriter.releasesDirectory
        const target = releases + '/' + releaseId
        const pages = documents.filter((name) => name.endsWith('.html'))
        const files = documents.filter((name) => !name.endsWith('.html'))
        const escape = (name) => name.replaceAll('.', '\\.')
        const alternatives = (names) => names.map(escape).join('|')
        const activation = escape(StaticDeployBuilder.activationFile)

        return [
            '# Generated by npm run build:static.',
            '# Active release: ' + releaseId,
            '<IfModule mod_rewrite.c>',
            '    RewriteEngine On',
            '    RewriteRule ^\\.usage-data(?:/|$) - [F,END]',
            // Server code in subdirectories and the stored policy have no
            // public address at all. PHP also runs with a path behind its name.
            `    RewriteRule ^${releases}/[^/]+/(?:.+/[^/]+\\.(?:html|php)|${activation})(?:/|$) - [R=404,END]`,
            // Pages of a release have one public address, the root URL. Only the
            // address the browser asked for tells it from a rewritten one,
            // content negotiation makes Apache forget the END flag.
            `    RewriteCond %{THE_REQUEST} \\s/+${releases}/`,
            `    RewriteRule ^${releases}/[^/]+/[^/]+\\.(?:html|php)(?:/|$) - [R=404,END]`,
            '    RewriteCond %{REQUEST_FILENAME} !-f',
            `    RewriteRule ^${releases}/. - [R=404,END]`,
            // The same holds for the lifetime: a page that Apache finds by
            // content negotiation passes these rules a second time with the
            // address of its file in the release.
            `    RewriteCond %{THE_REQUEST} \\s/+${releases}/`,
            `    RewriteRule ^${releases}/. - [E=RELEASE_FILE:1,END]`,
            `    RewriteRule ^${releases}/. - [END]`,
            `    RewriteRule ^(?:index(?:\\.html|\\.php)?)?$ ${target}/index.php [END]`,
            ...(pages.length
                ? [
                      `    RewriteRule ^(${alternatives(
                          pages.map((name) => name.slice(0, -'.html'.length))
                      )})(?:\\.html)?$ ${target}/$1.html [END]`
                  ]
                : []),
            ...(files.length
                ? [
                      `    RewriteRule ^(${alternatives(files)})$ ${target}/$1 [END]`
                  ]
                : []),
            `    RewriteRule ^((?:${StaticReleaseRewriter.publicDirectories.join('|')})/.+)$ ${target}/$1 [END]`,
            '    RewriteCond %{REQUEST_FILENAME} !-f',
            '    RewriteCond %{REQUEST_URI} !\\.[^/]+$',
            `    RewriteRule ^ ${target}/index.php [END]`,
            '</IfModule>',
            '<IfModule mod_headers.c>',
            `    Header set X-App-Release "${releaseId}"`,
            `    Header set Origin-Agent-Cluster "${originAgentClusterHeaderValue}"`,
            `    Header set Permissions-Policy "${permissionsPolicyHeaderValue}"`,
            // The address of a release file changes with its content, so a
            // browser needs it once. A page has to name the active release.
            `    Header set Cache-Control "${releaseCacheControl}" env=RELEASE_FILE`,
            '    <FilesMatch "\\.(?:html|css|mjs|js|json|wasm|svg|txt|xml)$">',
            `        Header set Cache-Control "${noStoreCacheControl}" env=!RELEASE_FILE`,
            '    </FilesMatch>',
            '</IfModule>',
            ''
        ].join('\n')
    }

    /**
     * Copies one browser dependency file or directory into the deploy tree.
     * @param {string} projectRoot
     * @param {string} outputRoot
     * @param {{ sourceParts: string[], outputParts: string[] }} asset
     * @returns {Promise<void>}
     */
    static async #copyBrowserDependencyAsset(projectRoot, outputRoot, asset) {
        const sourcePath = path.join(projectRoot, ...asset.sourceParts)
        const outputPath = path.join(outputRoot, ...asset.outputParts)

        await mkdir(path.dirname(outputPath), { recursive: true })
        await cp(sourcePath, outputPath, { recursive: true })
    }

    /**
     * Rewrites one JavaScript module file in place.
     * @param {string} modulePath
     * @param {string} version
     * @returns {Promise<void>}
     */
    static async #rewriteJavaScriptModule(modulePath, version) {
        const source = await readFile(modulePath, 'utf8')
        await writeFile(
            modulePath,
            ServerAssetVersioner.rewriteJavaScriptModule(source, version)
        )
    }

    /**
     * Recursively collects files matching a predicate.
     * @param {string} directory
     * @param {(filePath: string) => boolean} predicate
     * @returns {Promise<string[]>}
     */
    static async #collectMatchingFiles(directory, predicate) {
        const entries = await readdir(directory, { withFileTypes: true })
        const nestedFiles = await Promise.all(
            entries.map(async (entry) => {
                const entryPath = path.join(directory, entry.name)
                if (entry.isDirectory()) {
                    return StaticDeployBuilder.#collectMatchingFiles(
                        entryPath,
                        predicate
                    )
                }

                if (entry.isFile() && predicate(entryPath)) {
                    return [entryPath]
                }

                return []
            })
        )

        return nestedFiles.flat()
    }

    /**
     * Returns true for generated OCCT runtime files that must stay byte-exact.
     * @param {string} filePath Candidate deploy path.
     * @returns {boolean}
     */
    static #isOcctRuntimeAsset(filePath) {
        return filePath.includes(
            path.join('node_modules', '@sunbox', 'occt-import-js', 'dist') +
                path.sep
        )
    }

    /**
     * Returns true for files that should not be uploaded to shared hosting.
     * @param {string} sourcePath
     * @returns {boolean}
     */
    static #isIgnoredDeploySource(sourcePath) {
        const baseName = path.basename(sourcePath)
        return (
            baseName === '.usage-data' ||
            baseName === '.DS_Store' ||
            baseName === '.env' ||
            baseName.startsWith('.env.')
        )
    }

    /**
     * Guards against deleting the source tree or filesystem root.
     * @param {string} sourceRoot
     * @param {string} outputRoot
     * @returns {void}
     */
    static #assertSafeOutputPath(sourceRoot, outputRoot) {
        const filesystemRoot = path.parse(outputRoot).root

        if (!outputRoot || outputRoot === filesystemRoot) {
            throw new Error('Refusing to write static deploy output at root.')
        }

        if (outputRoot === sourceRoot) {
            throw new Error('Refusing to overwrite the source directory.')
        }

        if (sourceRoot.startsWith(outputRoot + path.sep)) {
            throw new Error('Refusing to write output above the source tree.')
        }
    }
}
