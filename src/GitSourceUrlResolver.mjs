import { EcadFormatRegistry } from './core/ecad/EcadFormatRegistry.mjs'
import { GitSourceError } from './GitSourceError.mjs'

/**
 * Resolves browser Git hosting URLs into raw ECAD source descriptors.
 */
export class GitSourceUrlResolver {
    /**
     * Normalizes a raw, GitHub blob, or GitLab blob/raw URL.
     * @param {string} sourceUrl URL supplied by the user.
     * @returns {{ rawUrl: string, fileName: string, formatFamily: string, fileType: string }}
     */
    static normalizeSourceUrl(sourceUrl) {
        const parsedUrl = GitSourceUrlResolver.#parseHttpsUrl(sourceUrl)

        if (parsedUrl.hostname === 'raw.githubusercontent.com') {
            return GitSourceUrlResolver.#buildResolvedUrl(parsedUrl.href)
        }

        if (parsedUrl.hostname === 'github.com') {
            return GitSourceUrlResolver.#normalizeGitHubSourceUrl(parsedUrl)
        }

        if (parsedUrl.hostname === 'gitlab.com') {
            return GitSourceUrlResolver.#normalizeGitLabSourceUrl(parsedUrl)
        }

        throw new GitSourceError('unsupportedAddress')
    }

    /**
     * Normalizes a query value in owner/repo/path form.
     * @param {string} githubPath Query path.
     * @param {string} [ref] Optional git ref.
     * @returns {{ rawUrl: string, fileName: string, formatFamily: string, fileType: string }}
     */
    static normalizeGitHubPath(githubPath, ref = 'main') {
        const parts = String(githubPath || '')
            .split('/')
            .filter(Boolean)
            .map((part) => GitSourceUrlResolver.#decodeUrlPathPart(part))

        if (parts.length < 3) {
            throw new GitSourceError('sourceFormat')
        }

        const rawPath = [
            parts[0],
            parts[1],
            GitSourceUrlResolver.#decodeUrlPathPart(String(ref || 'main')),
            ...parts.slice(2)
        ]
            .map((part) => GitSourceUrlResolver.#encodePathPart(part))
            .join('/')

        return GitSourceUrlResolver.#buildResolvedUrl(
            'https://raw.githubusercontent.com/' + rawPath
        )
    }

    /**
     * Normalizes a GitHub or GitLab tree URL to a folder API source.
     * @param {string} sourceUrl URL supplied by the user.
     * @returns {{ provider: string, providerLabel: string, apiUrl: string, projectPath?: string, ref?: string, directoryPath?: string } | null}
     */
    static normalizeTreeUrl(sourceUrl) {
        const parsedUrl = GitSourceUrlResolver.#parseHttpsUrl(sourceUrl)

        if (parsedUrl.hostname === 'github.com') {
            return (
                GitSourceUrlResolver.#normalizeGitHubTreeUrl(parsedUrl) ||
                GitSourceUrlResolver.#normalizeGitHubProjectRootUrl(parsedUrl)
            )
        }

        if (parsedUrl.hostname === 'gitlab.com') {
            return (
                GitSourceUrlResolver.#normalizeGitLabTreeUrl(parsedUrl) ||
                GitSourceUrlResolver.#normalizeGitLabProjectRootUrl(parsedUrl)
            )
        }

        return null
    }

    /**
     * Resolves a project-home descriptor into a root-folder API source.
     * @param {object} source Hosted project descriptor.
     * @param {string} defaultBranch Repository default branch.
     * @returns {object} Root folder source.
     */
    static resolveProjectRootSource(source, defaultBranch) {
        const ref = String(defaultBranch || '').trim()
        if (!ref) {
            throw new GitSourceError('noDefaultBranch', {
                provider: GitSourceUrlResolver.getProviderLabel(source)
            })
        }

        if (source?.provider === 'github') {
            return {
                provider: 'github',
                providerLabel: 'GitHub',
                apiUrl: GitSourceUrlResolver.#buildGitHubContentsApiUrl(
                    String(source.owner || ''),
                    String(source.repositoryName || ''),
                    ref,
                    []
                )
            }
        }

        return {
            provider: 'gitlab',
            providerLabel: 'GitLab',
            apiUrl: GitSourceUrlResolver.#buildGitLabTreeApiUrl(
                String(source?.projectPath || ''),
                ref,
                ''
            ),
            projectPath: String(source?.projectPath || ''),
            ref,
            directoryPath: ''
        }
    }

    /**
     * Selects the one supported ECAD source to load from a hosted folder.
     * @param {object[]} entries Git host folder API entries.
     * @param {{ provider: string, providerLabel: string, projectPath?: string, ref?: string, apiUrl?: string, directoryPath?: string }} treeSource Folder source.
     * @returns {{ rawUrl: string, fileName: string, formatFamily: string, fileType: string }}
     */
    static selectDirectorySource(entries, treeSource) {
        const candidates = entries
            .map((entry) =>
                GitSourceUrlResolver.buildDirectoryCandidate(entry, treeSource)
            )
            .filter(Boolean)
            .sort((left, right) => {
                const priority =
                    GitSourceUrlResolver.#getDirectorySourcePriority(left) -
                    GitSourceUrlResolver.#getDirectorySourcePriority(right)

                if (priority !== 0) return priority
                return left.fileName.localeCompare(right.fileName)
            })

        if (!candidates.length) {
            throw new GitSourceError('noDesign', {
                provider: GitSourceUrlResolver.getProviderLabel(treeSource)
            })
        }

        const bestPriority = GitSourceUrlResolver.#getDirectorySourcePriority(
            candidates[0]
        )
        const preferredCandidates = candidates.filter(
            (candidate) =>
                GitSourceUrlResolver.#getDirectorySourcePriority(candidate) ===
                bestPriority
        )

        if (preferredCandidates.length > 1) {
            throw new GitSourceError('multipleDesigns', {
                provider: GitSourceUrlResolver.getProviderLabel(treeSource)
            })
        }

        const selected = candidates[0]
        if (
            ['kicad_pro', 'kicad_sch'].includes(selected.fileType) &&
            treeSource.apiUrl
        ) {
            // A project can reference other files. Resolve its location from
            // the selected folder and revision, never an entry's download URL.
            const name = selected.fileName
            if (/[/\\\p{Cc}]/u.test(name))
                throw new GitSourceError('sourceFormat')
            if (treeSource.provider === 'gitlab') {
                selected.rawUrl = GitSourceUrlResolver.#buildGitLabRawUrl(
                    treeSource.projectPath,
                    treeSource.ref,
                    [treeSource.directoryPath, name].filter(Boolean).join('/')
                )
            } else {
                const url = new URL(treeSource.apiUrl)
                const [, , owner, repository, , ...folder] =
                    url.pathname.split('/')
                selected.rawUrl = GitSourceUrlResolver.normalizeGitHubPath(
                    [
                        owner,
                        repository,
                        ...folder,
                        encodeURIComponent(name)
                    ].join('/'),
                    url.searchParams.get('ref')
                ).rawUrl
            }
        }
        return selected
    }

    /**
     * Builds a supported source candidate from one folder API entry.
     * @param {object} entry Git host folder API entry.
     * @param {{ provider: string, projectPath?: string, ref?: string }} treeSource Folder source.
     * @returns {{ rawUrl: string, fileName: string, formatFamily: string, fileType: string } | null}
     */
    static buildDirectoryCandidate(entry, treeSource) {
        const file = GitSourceUrlResolver.resolveDirectoryFile(
            entry,
            treeSource
        )
        if (!file) return null

        const role = EcadFormatRegistry.resolveNativeRole(file.fileName)
        if (!role) return null

        return {
            ...file,
            formatFamily: role.sourceFormat,
            fileType: role.fileType
        }
    }

    /**
     * Builds an Altium project manifest candidate from one folder API entry.
     * @param {object} entry Git host folder API entry.
     * @param {{ provider: string, projectPath?: string, ref?: string }} treeSource Folder source.
     * @returns {{ rawUrl: string, fileName: string } | null}
     */
    static buildAltiumProjectCandidate(entry, treeSource) {
        const file = GitSourceUrlResolver.resolveDirectoryFile(
            entry,
            treeSource
        )
        if (
            !file ||
            EcadFormatRegistry.resolveCompanionFormat(file.fileName) !==
                'altium-project'
        ) {
            return null
        }
        return file
    }

    /**
     * Resolves the name and raw URL of a hosted Git file, ignoring directories.
     * @param {object} entry Git host folder API entry.
     * @param {{ provider?: string, projectPath?: string, ref?: string } | string} treeSource Folder source.
     * @returns {{ rawUrl: string, fileName: string } | null}
     */
    static resolveDirectoryFile(entry, treeSource) {
        const fileName = String(entry?.name || '')
        if (!fileName) return null

        if (treeSource?.provider === 'gitlab') {
            if (entry.type !== 'blob' || !entry.path) return null

            return {
                fileName,
                rawUrl: GitSourceUrlResolver.#buildGitLabRawUrl(
                    String(treeSource.projectPath || ''),
                    String(treeSource.ref || 'main'),
                    String(entry.path)
                )
            }
        }

        if (entry.type !== 'file' || !entry.download_url) return null
        return { fileName, rawUrl: String(entry.download_url) }
    }

    /**
     * Finds an existing child directory, preferring the exact spelling when
     * the repository contains several names differing only in case.
     * @param {object[]} entries Parent directory listing.
     * @param {{ provider?: string } | string} treeSource Folder source.
     * @param {string} name Conventional directory name.
     * @returns {string} Name as stored in Git, or an empty string if absent.
     */
    static findChildDirectoryName(entries, treeSource, name) {
        const type = treeSource?.provider === 'gitlab' ? 'tree' : 'dir'
        const target = name.toLowerCase()
        let match = ''
        for (const entry of entries) {
            if (entry?.type !== type || typeof entry.name !== 'string') continue
            if (entry.name === name) return name
            if (!match && entry.name.toLowerCase() === target) {
                match = entry.name
            }
        }
        return match
    }

    /**
     * Builds an API URL for a project-relative child folder.
     * @param {{ provider?: string, apiUrl?: string, projectPath?: string, ref?: string, directoryPath?: string } | string} directorySource Parent directory source.
     * @param {string} relativePath Child folder path.
     * @returns {string}
     */
    static buildChildDirectoryApiUrl(directorySource, relativePath) {
        if (typeof directorySource === 'string') {
            return GitSourceUrlResolver.#buildGitHubChildContentsApiUrl(
                directorySource,
                relativePath
            )
        }

        if (directorySource?.provider === 'gitlab') {
            return GitSourceUrlResolver.#buildGitLabTreeApiUrl(
                String(directorySource.projectPath || ''),
                String(directorySource.ref || 'main'),
                GitSourceUrlResolver.#joinRelativePaths(
                    directorySource.directoryPath,
                    relativePath
                )
            )
        }

        return GitSourceUrlResolver.#buildGitHubChildContentsApiUrl(
            String(directorySource?.apiUrl || ''),
            relativePath
        )
    }

    /**
     * Resolves the CORS-safe fetch URL for one hosted raw source URL.
     * @param {string} rawUrl Raw source URL.
     * @returns {string}
     */
    static resolveFetchUrl(rawUrl) {
        let parsedUrl
        try {
            parsedUrl = GitSourceUrlResolver.#parseHttpsUrl(rawUrl)
        } catch (_error) {
            return rawUrl
        }

        if (parsedUrl.hostname !== 'gitlab.com') {
            return rawUrl
        }

        const normalized = GitSourceUrlResolver.#parseGitLabWorktreeUrl(
            parsedUrl,
            ['raw']
        )
        if (!normalized) {
            return rawUrl
        }

        return GitSourceUrlResolver.#buildGitLabApiRawUrl(
            normalized.projectPath,
            normalized.ref,
            normalized.path
        )
    }

    /**
     * Derives public GitHub API addresses without forwarding URL credentials
     * or following addresses supplied in a directory listing.
     * @param {string} rawUrl Original companion URL.
     * @returns {{directoryUrl: string, blobsUrl: string, path: string} | null}
     */
    static resolveGitHubModelSource(rawUrl) {
        const url = new URL(rawUrl)
        if (
            url.origin !== 'https://raw.githubusercontent.com' ||
            url.username ||
            url.password ||
            url.search ||
            url.hash
        )
            return null

        const [owner, repo, revision, ...parts] = url.pathname
            .slice(1)
            .split('/')
            .map(decodeURIComponent)
        let ref = revision
        if (revision === 'refs' && ['heads', 'tags'].includes(parts[0])) {
            ref = [revision, ...parts.splice(0, 2)].join('/')
        }
        if (
            !ref ||
            !parts.length ||
            [owner, repo, ...ref.split('/'), ...parts].some(
                (part) =>
                    !part ||
                    part === '.' ||
                    part === '..' ||
                    /[\\/\p{Cc}]/u.test(part)
            )
        )
            return null

        return {
            directoryUrl: GitSourceUrlResolver.#buildGitHubContentsApiUrl(
                owner,
                repo,
                ref,
                parts.slice(0, -1)
            ),
            blobsUrl:
                GitSourceUrlResolver.#buildGitHubProjectMetadataApiUrl(
                    owner,
                    repo
                ) + '/git/blobs/',
            path: parts.join('/')
        }
    }

    /**
     * Resolves the address of the content that a Git LFS pointer stands for.
     * GitLab delivers it from the same endpoint on request, and GitHub from a
     * host of its own. Both allow requests from other websites.
     * @param {string} rawUrl Raw URL of the pointer.
     * @returns {string} Address of the content, or an empty string for other hosts.
     */
    static resolveLfsFetchUrl(rawUrl) {
        let fetchUrl
        try {
            fetchUrl = GitSourceUrlResolver.#parseHttpsUrl(
                GitSourceUrlResolver.resolveFetchUrl(rawUrl)
            )
        } catch (_error) {
            return ''
        }

        if (fetchUrl.hostname === 'raw.githubusercontent.com') {
            return (
                'https://media.githubusercontent.com/media' + fetchUrl.pathname
            )
        }

        if (
            fetchUrl.hostname === 'gitlab.com' &&
            fetchUrl.pathname.startsWith('/api/')
        ) {
            fetchUrl.searchParams.set('lfs', 'true')
            return fetchUrl.href
        }

        return ''
    }

    /**
     * Returns the display label for one Git host source.
     * @param {{ providerLabel?: string, provider?: string } | null} source Source descriptor.
     * @returns {string}
     */
    static getProviderLabel(source) {
        if (source?.providerLabel) {
            return String(source.providerLabel)
        }

        return source?.provider === 'gitlab' ? 'GitLab' : 'GitHub'
    }

    /**
     * Parses an HTTPS URL.
     * @param {string} sourceUrl Candidate URL.
     * @returns {URL}
     */
    static #parseHttpsUrl(sourceUrl) {
        let parsedUrl
        try {
            parsedUrl = new URL(String(sourceUrl || '').trim())
        } catch (_error) {
            throw new GitSourceError('invalidAddress')
        }

        if (parsedUrl.protocol !== 'https:') {
            throw new GitSourceError('httpsOnly')
        }

        return parsedUrl
    }

    /**
     * Normalizes a github.com/blob URL.
     * @param {URL} parsedUrl Parsed GitHub URL.
     * @returns {{ rawUrl: string, fileName: string, formatFamily: string, fileType: string }}
     */
    static #normalizeGitHubSourceUrl(parsedUrl) {
        const parts = parsedUrl.pathname.split('/').filter(Boolean)
        if (parts.length < 5 || parts[2] !== 'blob') {
            throw new GitSourceError('unsupportedGitHub')
        }

        const rawPath = parts
            .slice(0, 2)
            .concat(parts.slice(3))
            .map((part) => GitSourceUrlResolver.#decodeUrlPathPart(part))
            .map((part) => GitSourceUrlResolver.#encodePathPart(part))
            .join('/')

        return GitSourceUrlResolver.#buildResolvedUrl(
            'https://raw.githubusercontent.com/' + rawPath
        )
    }

    /**
     * Normalizes a gitlab.com blob or raw URL.
     * @param {URL} parsedUrl Parsed GitLab URL.
     * @returns {{ rawUrl: string, fileName: string, formatFamily: string, fileType: string }}
     */
    static #normalizeGitLabSourceUrl(parsedUrl) {
        const normalized = GitSourceUrlResolver.#parseGitLabWorktreeUrl(
            parsedUrl,
            ['blob', 'raw']
        )
        if (!normalized) {
            throw new GitSourceError('unsupportedGitLab')
        }

        return GitSourceUrlResolver.#buildResolvedUrl(
            GitSourceUrlResolver.#buildGitLabRawUrl(
                normalized.projectPath,
                normalized.ref,
                normalized.path
            )
        )
    }

    /**
     * Normalizes a GitHub tree URL to a Contents API URL.
     * @param {URL} parsedUrl Parsed GitHub URL.
     * @returns {{ provider: string, providerLabel: string, apiUrl: string } | null}
     */
    static #normalizeGitHubTreeUrl(parsedUrl) {
        const parts = parsedUrl.pathname.split('/').filter(Boolean)
        if (parts[2] !== 'tree') {
            return null
        }

        if (parts.length < 4) {
            throw new GitSourceError('incompleteTree')
        }

        const [owner, repositoryName, , ref, ...directoryParts] = parts.map(
            (part) => GitSourceUrlResolver.#decodeUrlPathPart(part)
        )

        return {
            provider: 'github',
            providerLabel: 'GitHub',
            apiUrl: GitSourceUrlResolver.#buildGitHubContentsApiUrl(
                owner,
                repositoryName,
                ref,
                directoryParts
            )
        }
    }

    /**
     * Normalizes a GitHub project-home URL to a metadata API source.
     * @param {URL} parsedUrl Parsed GitHub URL.
     * @returns {{ provider: string, providerLabel: string, metadataApiUrl: string, owner: string, repositoryName: string } | null}
     */
    static #normalizeGitHubProjectRootUrl(parsedUrl) {
        const parts = parsedUrl.pathname.split('/').filter(Boolean)
        if (parts.length !== 2) return null

        const [owner, repositoryName] = parts.map((part) =>
            GitSourceUrlResolver.#decodeUrlPathPart(part)
        )

        return {
            provider: 'github',
            providerLabel: 'GitHub',
            metadataApiUrl:
                GitSourceUrlResolver.#buildGitHubProjectMetadataApiUrl(
                    owner,
                    repositoryName
                ),
            owner,
            repositoryName
        }
    }

    /**
     * Normalizes a GitLab tree URL to a Repository Tree API URL.
     * @param {URL} parsedUrl Parsed GitLab URL.
     * @returns {{ provider: string, providerLabel: string, apiUrl: string, projectPath: string, ref: string, directoryPath: string } | null}
     */
    static #normalizeGitLabTreeUrl(parsedUrl) {
        const normalized = GitSourceUrlResolver.#parseGitLabWorktreeUrl(
            parsedUrl,
            ['tree']
        )
        if (!normalized) {
            return null
        }

        return {
            provider: 'gitlab',
            providerLabel: 'GitLab',
            apiUrl: GitSourceUrlResolver.#buildGitLabTreeApiUrl(
                normalized.projectPath,
                normalized.ref,
                normalized.path
            ),
            projectPath: normalized.projectPath,
            ref: normalized.ref,
            directoryPath: normalized.path
        }
    }

    /**
     * Normalizes a GitLab project-home URL to a metadata API source.
     * @param {URL} parsedUrl Parsed GitLab URL.
     * @returns {{ provider: string, providerLabel: string, metadataApiUrl: string, projectPath: string } | null}
     */
    static #normalizeGitLabProjectRootUrl(parsedUrl) {
        const parts = parsedUrl.pathname.split('/').filter(Boolean)
        if (parts.length < 2 || parts.includes('-')) return null

        const projectPath = parts
            .map((part) => GitSourceUrlResolver.#decodeUrlPathPart(part))
            .join('/')

        return {
            provider: 'gitlab',
            providerLabel: 'GitLab',
            metadataApiUrl:
                GitSourceUrlResolver.#buildGitLabProjectMetadataApiUrl(
                    projectPath
                ),
            projectPath
        }
    }

    /**
     * Parses GitLab `/-/{blob,raw,tree}/ref/path` URLs.
     * @param {URL} parsedUrl Parsed GitLab URL.
     * @param {string[]} allowedActions Supported worktree actions.
     * @returns {{ projectPath: string, ref: string, path: string } | null}
     */
    static #parseGitLabWorktreeUrl(parsedUrl, allowedActions) {
        const parts = parsedUrl.pathname.split('/').filter(Boolean)
        const separatorIndex = parts.indexOf('-')
        if (separatorIndex < 1 || parts.length < separatorIndex + 3) {
            return null
        }

        const action = parts[separatorIndex + 1]
        if (!allowedActions.includes(action)) {
            return null
        }

        const projectPath = parts
            .slice(0, separatorIndex)
            .map((part) => decodeURIComponent(part))
            .join('/')
        const ref = decodeURIComponent(parts[separatorIndex + 2] || '')
        const path = parts
            .slice(separatorIndex + 3)
            .map((part) => decodeURIComponent(part))
            .join('/')

        return projectPath && ref && (path || action === 'tree')
            ? { projectPath, ref, path }
            : null
    }

    /**
     * Builds a GitHub project metadata API URL.
     * @param {string} owner Repository owner.
     * @param {string} repositoryName Repository name.
     * @returns {string}
     */
    static #buildGitHubProjectMetadataApiUrl(owner, repositoryName) {
        return (
            'https://api.github.com/repos/' +
            GitSourceUrlResolver.#encodePathPart(owner) +
            '/' +
            GitSourceUrlResolver.#encodePathPart(repositoryName)
        )
    }

    /**
     * Builds a GitLab project metadata API URL.
     * @param {string} projectPath GitLab project path.
     * @returns {string}
     */
    static #buildGitLabProjectMetadataApiUrl(projectPath) {
        return (
            'https://gitlab.com/api/v4/projects/' +
            encodeURIComponent(projectPath)
        )
    }

    /**
     * Builds a GitHub Contents API URL for one repository path.
     * @param {string} owner Repository owner.
     * @param {string} repo Repository name.
     * @param {string} ref Git ref.
     * @param {string[]} pathParts Directory path parts.
     * @returns {string}
     */
    static #buildGitHubContentsApiUrl(owner, repo, ref, pathParts) {
        const encodedPath = pathParts
            .map((part) => GitSourceUrlResolver.#encodePathPart(part))
            .join('/')
        const baseUrl =
            'https://api.github.com/repos/' +
            GitSourceUrlResolver.#encodePathPart(owner) +
            '/' +
            GitSourceUrlResolver.#encodePathPart(repo) +
            '/contents'
        const contentsUrl = encodedPath ? baseUrl + '/' + encodedPath : baseUrl

        return (
            contentsUrl +
            '?ref=' +
            GitSourceUrlResolver.#encodePathPart(ref || 'main')
        )
    }

    /**
     * Builds a GitLab Repository Tree API URL.
     * @param {string} projectPath GitLab project path.
     * @param {string} ref Git ref.
     * @param {string} directoryPath Project-relative directory path.
     * @returns {string}
     */
    static #buildGitLabTreeApiUrl(projectPath, ref, directoryPath) {
        const parsedUrl = new URL(
            'https://gitlab.com/api/v4/projects/' +
                encodeURIComponent(projectPath) +
                '/repository/tree'
        )
        const path = GitSourceUrlResolver.#normalizeRelativePath(directoryPath)

        if (path) {
            parsedUrl.searchParams.set('path', path)
        }
        parsedUrl.searchParams.set('ref', String(ref || 'main'))
        parsedUrl.searchParams.set('per_page', '100')

        return parsedUrl.href
    }

    /**
     * Builds a CORS-enabled GitLab Repository Files raw API URL.
     * @param {string} projectPath GitLab project path.
     * @param {string} ref Git ref.
     * @param {string} filePath Project-relative file path.
     * @returns {string}
     */
    static #buildGitLabApiRawUrl(projectPath, ref, filePath) {
        const parsedUrl = new URL(
            'https://gitlab.com/api/v4/projects/' +
                encodeURIComponent(projectPath) +
                '/repository/files/' +
                encodeURIComponent(filePath) +
                '/raw'
        )

        parsedUrl.searchParams.set('ref', String(ref || 'main'))
        return parsedUrl.href
    }

    /**
     * Builds metadata for one raw URL.
     * @param {string} rawUrl Raw Git source URL.
     * @returns {{ rawUrl: string, fileName: string, formatFamily: string, fileType: string }}
     */
    static #buildResolvedUrl(rawUrl) {
        const parsedUrl = new URL(rawUrl)
        const fileName = decodeURIComponent(
            parsedUrl.pathname.split('/').filter(Boolean).at(-1) || ''
        )
        const role = EcadFormatRegistry.resolveNativeRole(fileName)

        if (!role) {
            throw new GitSourceError('fileType')
        }

        return {
            rawUrl,
            fileName,
            formatFamily: role.sourceFormat,
            fileType: role.fileType
        }
    }

    /**
     * Builds a GitLab raw file URL.
     * @param {string} projectPath GitLab project path.
     * @param {string} ref Git ref.
     * @param {string} filePath Project-relative file path.
     * @returns {string}
     */
    static #buildGitLabRawUrl(projectPath, ref, filePath) {
        return (
            'https://gitlab.com/' +
            GitSourceUrlResolver.#encodePath(projectPath) +
            '/-/raw/' +
            GitSourceUrlResolver.#encodePathPart(ref || 'main') +
            '/' +
            GitSourceUrlResolver.#encodePath(filePath)
        )
    }

    /**
     * Builds a child GitHub Contents API URL below an existing folder URL.
     * @param {string} contentsApiUrl Parent Contents API URL.
     * @param {string} relativePath Child folder path.
     * @returns {string}
     */
    static #buildGitHubChildContentsApiUrl(contentsApiUrl, relativePath) {
        const parsedUrl = new URL(contentsApiUrl)
        const childParts = String(relativePath || '')
            .split('/')
            .filter(Boolean)
            .map((part) => GitSourceUrlResolver.#encodePathPart(part))

        parsedUrl.pathname =
            parsedUrl.pathname.replace(/\/+$/u, '') + '/' + childParts.join('/')
        return parsedUrl.href
    }

    /**
     * Returns source discovery priority for hosted folders.
     * @param {{ fileType: string }} source Candidate source.
     * @returns {number}
     */
    static #getDirectorySourcePriority(source) {
        const priorities = {
            kicad_pro: 0,
            kicad_pcb: 1,
            kicad_sch: 2,
            pcbdoc: 3,
            schdoc: 4,
            circuitjson: 5
        }

        return priorities[source.fileType] ?? 99
    }

    /**
     * Joins two project-relative paths.
     * @param {string | undefined} basePath Base path.
     * @param {string} childPath Child path.
     * @returns {string}
     */
    static #joinRelativePaths(basePath, childPath) {
        return [basePath, childPath]
            .map((part) =>
                String(part || '')
                    .trim()
                    .replaceAll('\\', '/')
            )
            .filter(Boolean)
            .join('/')
    }

    /**
     * Normalizes a project-relative path for API query usage.
     * @param {string} path Candidate path.
     * @returns {string}
     */
    static #normalizeRelativePath(path) {
        return String(path || '')
            .replaceAll('\\', '/')
            .split('/')
            .filter(Boolean)
            .join('/')
    }

    /**
     * Encodes a slash-delimited path.
     * @param {string} path Slash-delimited path.
     * @returns {string}
     */
    static #encodePath(path) {
        return String(path || '')
            .split('/')
            .filter(Boolean)
            .map((part) => GitSourceUrlResolver.#encodePathPart(part))
            .join('/')
    }

    /**
     * Decodes one URL-derived path segment.
     * @param {string} part URL path segment.
     * @returns {string}
     */
    static #decodeUrlPathPart(part) {
        return decodeURIComponent(String(part || ''))
    }

    /**
     * Encodes one decoded path segment.
     * @param {string} part Path segment.
     * @returns {string}
     */
    static #encodePathPart(part) {
        return encodeURIComponent(String(part || ''))
    }
}
