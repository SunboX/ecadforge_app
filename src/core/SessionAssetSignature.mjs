/**
 * Compares the files that belong to a session by what they are. Every copy of
 * the app state holds new rows for the same files.
 */
export class SessionAssetSignature {
    /**
     * Builds a stable text for assets that affect the models of a 3D scene.
     * @param {any[]} sessionAssets Session assets.
     * @returns {string}
     */
    static of(sessionAssets) {
        return JSON.stringify(
            (Array.isArray(sessionAssets) ? sessionAssets : []).map((asset) => [
                String(asset?.name || ''),
                String(asset?.relativePath || ''),
                String(asset?.sourceUrl || ''),
                String(asset?.source || ''),
                String(asset?.componentKey || ''),
                String(asset?.format || '')
            ])
        )
    }
}
