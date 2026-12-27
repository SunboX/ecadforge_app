import { GitProjectStartup } from './GitProjectStartup.mjs'

// Do not wait for project downloads here. The app takes ownership once ready.
if (
    !document.prerendering &&
    navigator.onLine !== false &&
    !navigator.connection?.saveData
) {
    GitProjectStartup.prepare(window.location.href)
}
