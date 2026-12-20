import { LocalFileSelectionCollector } from './LocalFileSelectionCollector.mjs'

/** Message key for a chosen folder that holds no file ECAD Forge can open. */
const NO_SUPPORTED_FILES_MESSAGE = 'status.folderNoSupportedFiles'

/** Message key for a chosen folder that could not be read while searched. */
const UNREADABLE_FOLDER_MESSAGE = 'status.folderUnreadable'

/**
 * Binds local file and folder intake controls for AppView.
 */
export class AppViewLocalFileBinder {
    /**
     * Binds local intake inputs.
     * @param {{ fileInput?: HTMLInputElement | null, folderInput?: HTMLInputElement | null, windowRef?: Window | object | null, activity?: object, callback: (files: File[]) => void, onFolderProblem?: (messageKey: string) => void }} options Binding options.
     * @returns {void}
     */
    static bind(options) {
        AppViewLocalFileBinder.#bindFileInput(options)
        AppViewLocalFileBinder.#bindFolderInput(options)
    }

    /**
     * Binds the normal file picker.
     * @param {{ fileInput?: HTMLInputElement | null, windowRef?: Window | object | null, activity?: object, callback: (files: File[]) => void }} options Binding options.
     * @returns {void}
     */
    static #bindFileInput(options) {
        options.fileInput?.addEventListener('change', async () => {
            if (!options.fileInput?.files?.length) return

            const selectedFiles = [...options.fileInput.files]
            options.fileInput.value = ''
            options.callback(
                await LocalFileSelectionCollector.collectFileInputSelection(
                    selectedFiles,
                    {
                        windowRef: options.windowRef || globalThis,
                        activity: options.activity
                    }
                )
            )
        })
    }

    /**
     * Binds the directory picker. A chosen folder either opens its supported
     * files or names the reason why nothing opens; a closed picker does
     * neither.
     * @param {{ folderInput?: HTMLInputElement | null, windowRef?: Window | object | null, activity?: object, callback: (files: File[]) => void, onFolderProblem?: (messageKey: string) => void }} options Binding options.
     * @returns {void}
     */
    static #bindFolderInput(options) {
        options.folderInput?.addEventListener('click', async (event) => {
            const windowRef = options.windowRef || globalThis
            if (typeof windowRef?.showDirectoryPicker !== 'function') return

            event.preventDefault()
            let selectedFiles
            try {
                selectedFiles =
                    await LocalFileSelectionCollector.collectFolderInputSelection(
                        { windowRef, activity: options.activity }
                    )
            } catch {
                options.onFolderProblem?.(UNREADABLE_FOLDER_MESSAGE)
                return
            }
            // No folder was chosen, so there is nothing to open or report.
            if (!selectedFiles) return

            AppViewLocalFileBinder.#openFolderFiles(options, selectedFiles)
        })

        // Browsers without directory handles end here. A closed dialog fires
        // `cancel` instead, and the value is emptied after each use, so
        // `change` means that a folder was chosen.
        options.folderInput?.addEventListener('change', () => {
            const folderInput = options.folderInput
            if (!folderInput) return

            const chosenFiles = [...(folderInput.files || [])]
            folderInput.value = ''
            AppViewLocalFileBinder.#openFolderFiles(
                options,
                LocalFileSelectionCollector.selectSupportedFolderFiles(
                    chosenFiles
                )
            )
        })
    }

    /**
     * Opens the supported files of a chosen folder, or reports that it holds
     * none.
     * @param {{ callback: (files: File[]) => void, onFolderProblem?: (messageKey: string) => void }} options Binding options.
     * @param {File[]} files Supported files of the chosen folder.
     * @returns {void}
     */
    static #openFolderFiles(options, files) {
        if (files.length) {
            options.callback(files)
            return
        }

        options.onFolderProblem?.(NO_SUPPORTED_FILES_MESSAGE)
    }
}
