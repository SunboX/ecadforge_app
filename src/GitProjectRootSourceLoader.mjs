import { GitSourceError } from './GitSourceError.mjs'
import { GitSourceUrlResolver } from './GitSourceUrlResolver.mjs'

/**
 * Resolves hosted Git repository metadata before root-folder discovery.
 */
export class GitProjectRootSourceLoader {
    /**
     * Resolves repository metadata into a concrete root-folder source.
     * @param {object} source Hosted Git source descriptor.
     * @param {(url: string) => Promise<Response>} fetcher Fetch dependency.
     * @returns {Promise<object>} Concrete folder source.
     */
    static async resolve(source, fetcher) {
        if (!source?.metadataApiUrl) return source

        const provider = GitSourceUrlResolver.getProviderLabel(source)
        if (typeof fetcher !== 'function') {
            throw new GitSourceError('unavailable', { provider })
        }

        let response
        try {
            response = await fetcher(source.metadataApiUrl)
        } catch (_error) {
            throw new GitSourceError('projectBlocked', { provider })
        }

        if (!response?.ok) {
            throw new GitSourceError('projectHttp', {
                provider,
                status: response?.status || 0
            })
        }

        let payload
        try {
            payload = await response.json()
        } catch (_error) {
            throw new GitSourceError('projectUnreadable', { provider })
        }

        if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
            throw new GitSourceError('projectInvalid', { provider })
        }

        return GitSourceUrlResolver.resolveProjectRootSource(
            source,
            payload.default_branch
        )
    }
}
