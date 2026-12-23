import { UiText } from './ui/UiText.mjs'

/**
 * English texts of everything that can go wrong with a Git address.
 * @type {Record<string, string>}
 */
const MESSAGES = {
    'git.error.fileBlocked':
        'Could not fetch the {provider} file. The request may be blocked by the network or browser CORS policy.',
    'git.error.fileHttp':
        '{provider} returned HTTP {status} for the requested ECAD file.',
    'git.error.fileType':
        'This Git source file type is not supported yet. ECAD Forge supports selected Altium, KiCad, Gerber, and CircuitJSON design files.',
    'git.error.folderBlocked':
        'Could not fetch the {provider} folder. The request may be blocked by the network or browser CORS policy.',
    'git.error.folderHttp':
        '{provider} returned HTTP {status} for the requested {provider} folder.',
    'git.error.folderUnreadable':
        'Could not read the {provider} folder listing.',
    'git.error.httpsOnly': 'Git URL loading requires an HTTPS URL.',
    'git.error.incompleteTree':
        'GitHub tree URLs must include owner, repository, and branch.',
    'git.error.invalidAddress': 'Please enter a valid GitHub or GitLab URL.',
    'git.error.multipleDesigns':
        'This {provider} folder contains multiple supported ECAD files. Please paste the specific project file URL.',
    'git.error.multipleProjects':
        'This {provider} folder contains multiple Altium project files. Please paste the specific project file URL.',
    'git.error.noDefaultBranch':
        'The {provider} project does not expose a default branch.',
    'git.error.noDesign':
        'This {provider} folder does not contain a supported ECAD file.',
    'git.error.notFolder': 'This {provider} URL does not point to a folder.',
    'git.error.projectBlocked':
        'Could not fetch the {provider} project metadata. The request may be blocked by the network or browser CORS policy.',
    'git.error.projectHttp':
        '{provider} returned HTTP {status} for the requested project.',
    'git.error.projectInvalid':
        'The {provider} project metadata response is invalid.',
    'git.error.projectUnreadable':
        'Could not read the {provider} project metadata.',
    'git.error.projectWithoutDocuments':
        'This Altium project file does not list supported schematic or PCB documents.',
    'git.error.rateLimit':
        'GitHub API rate limit is exhausted for folder discovery. Paste a GitHub blob/raw file URL instead, or use a shared ECAD Forge link with a direct file path. Wait until GitHub resets the public API quota.',
    'git.error.rateLimitUntil':
        'GitHub API rate limit is exhausted for folder discovery. Paste a GitHub blob/raw file URL instead, or use a shared ECAD Forge link with a direct file path. Try again after {time} (local time).',
    'git.error.sourceFormat':
        'GitHub source must use owner/repo/path/to/file format.',
    'git.error.unavailable': '{provider} URL loading is not available here.',
    'git.error.unsupportedAddress':
        'Only GitHub or GitLab blob/tree URLs, raw.githubusercontent.com URLs, or GitLab raw URLs are supported.',
    'git.error.unsupportedGitHub':
        'Only GitHub blob/tree URLs or raw.githubusercontent.com URLs are supported.',
    'git.error.unsupportedGitLab':
        'Only GitLab blob/raw file URLs or tree folder URLs are supported.'
}

/**
 * Error of a Git address. Its message is English, and its key and values let
 * the page show the same text in the chosen language.
 */
export class GitSourceError extends Error {
    /** @type {string} */
    messageKey

    /** @type {Record<string, unknown>} */
    messageValues

    /**
     * @param {string} messageKey Message key without its `git.error.` prefix.
     * @param {Record<string, unknown>} [messageValues] Placeholder values.
     */
    constructor(messageKey, messageValues = {}) {
        const key = 'git.error.' + messageKey
        super(UiText.format((name) => MESSAGES[name], key, messageValues))
        this.messageKey = key
        this.messageValues = messageValues
    }

    /**
     * Returns a copy of every English text by key, so that the language files
     * can be checked against it.
     * @returns {Record<string, string>}
     */
    static messages() {
        return { ...MESSAGES }
    }
}
