import { LocalFileSelectionCollector } from './LocalFileSelectionCollector.mjs'

/** Message key for a chosen folder that holds no file ECAD Forge can open. */
const NO_SUPPORTED_FILES_MESSAGE = 'status.folderNoSupportedFiles'

/** Message key for a chosen folder that could not be read while searched. */
const UNREADABLE_FOLDER_MESSAGE = 'status.folderUnreadable'

/** Class of the panels that show the page takes the files dragged over it. */
const DRAG_CLASS = 'is-dragover'

/**
 * Binds local file and folder intake controls for AppView. Searching a folder
 * can take a while, so `onChosen` tells when files or a folder were chosen. The
 * callback gets its result together with the files.
 */
export class AppViewLocalFileBinder {
    /**
     * Binds local intake inputs.
     * @param {{ fileInput?: HTMLInputElement | null, folderInput?: HTMLInputElement | null, windowRef?: Window | object | null, activity?: object, callback: (files: File[], intake?: any) => void, onFolderProblem?: (messageKey: string) => void, onChosen?: () => any }} options Binding options.
     * @returns {void}
     */
    static bind(options) {
        AppViewLocalFileBinder.#bindFileInput(options)
        AppViewLocalFileBinder.#bindFolderInput(options)
    }

    /**
     * Binds drops of files and folders for the whole page. A file that lands
     * where nobody takes it is opened by the browser itself, which leaves the
     * app and closes the open documents.
     * @param {{ documentRef: Document, panels?: (Element | null)[], activity?: object, callback: (files: File[], intake?: any) => void, onFolderProblem?: (messageKey: string) => void, onChosen?: () => any }} options Binding options.
     * @returns {void}
     */
    static bindDrop(options) {
        const { documentRef } = options
        for (const type of ['dragenter', 'dragover']) {
            documentRef.addEventListener(type, (event) => {
                if (!AppViewLocalFileBinder.#carriesFiles(event)) return

                event.preventDefault()
                event.dataTransfer.dropEffect = 'copy'
                AppViewLocalFileBinder.#markPanels(options.panels, true)
            })
        }

        documentRef.addEventListener('dragleave', (event) => {
            // With a next element the pointer is still over the page.
            if (event.relatedTarget) return
            AppViewLocalFileBinder.#markPanels(options.panels, false)
        })

        documentRef.addEventListener('drop', (event) => {
            if (!AppViewLocalFileBinder.#carriesFiles(event)) return

            event.preventDefault()
            AppViewLocalFileBinder.#markPanels(options.panels, false)
            void AppViewLocalFileBinder.#openDrop(options, event.dataTransfer)
        })
    }

    /**
     * Returns true when a drag brings files. Dragged text and links keep the
     * behavior of the browser, so that they can be dropped into a text field.
     * @param {DragEvent} event Drag event.
     * @returns {boolean}
     */
    static #carriesFiles(event) {
        return Array.from(event.dataTransfer?.types || []).includes('Files')
    }

    /**
     * Marks the panels while files are dragged over the page.
     * @param {(Element | null)[] | undefined} panels Panels to mark.
     * @param {boolean} marked Whether files are over the page.
     * @returns {void}
     */
    static #markPanels(panels, marked) {
        for (const panel of panels || []) {
            panel?.classList[marked ? 'add' : 'remove'](DRAG_CLASS)
        }
    }

    /**
     * Opens the files of one drop. A dropped folder that opens nothing says
     * why, as a chosen folder does.
     * @param {{ activity?: object, callback: (files: File[], intake?: any) => void, onFolderProblem?: (messageKey: string) => void, onChosen?: () => any }} options Binding options.
     * @param {DataTransfer} transfer Data of the drop.
     * @returns {Promise<void>}
     */
    static async #openDrop(options, transfer) {
        const intake = options.onChosen?.()
        let files
        try {
            files = await LocalFileSelectionCollector.collectDrop(transfer, {
                activity: options.activity
            })
        } catch {
            options.onFolderProblem?.(UNREADABLE_FOLDER_MESSAGE)
            return
        }

        AppViewLocalFileBinder.#openFolderFiles(options, files, intake)
    }

    /**
     * Binds the normal file picker.
     * @param {{ fileInput?: HTMLInputElement | null, windowRef?: Window | object | null, activity?: object, callback: (files: File[], intake?: any) => void, onChosen?: () => any }} options Binding options.
     * @returns {void}
     */
    static #bindFileInput(options) {
        options.fileInput?.addEventListener('change', async () => {
            if (!options.fileInput?.files?.length) return

            const selectedFiles = [...options.fileInput.files]
            options.fileInput.value = ''
            const intake = options.onChosen?.()
            const files =
                await LocalFileSelectionCollector.collectFileInputSelection(
                    selectedFiles,
                    {
                        windowRef: options.windowRef || globalThis,
                        activity: options.activity
                    }
                )
            options.callback(files, intake)
        })
    }

    /**
     * Binds the directory picker. A chosen folder either opens its supported
     * files or names the reason why nothing opens; a closed picker does
     * neither.
     * @param {{ folderInput?: HTMLInputElement | null, windowRef?: Window | object | null, activity?: object, callback: (files: File[], intake?: any) => void, onFolderProblem?: (messageKey: string) => void, onChosen?: () => any }} options Binding options.
     * @returns {void}
     */
    static #bindFolderInput(options) {
        options.folderInput?.addEventListener('click', async (event) => {
            const windowRef = options.windowRef || globalThis
            if (typeof windowRef?.showDirectoryPicker !== 'function') return

            event.preventDefault()
            let selectedFiles
            let intake
            try {
                selectedFiles =
                    await LocalFileSelectionCollector.collectFolderInputSelection(
                        {
                            windowRef,
                            activity: options.activity,
                            onChosen: () => (intake = options.onChosen?.())
                        }
                    )
            } catch {
                options.onFolderProblem?.(UNREADABLE_FOLDER_MESSAGE)
                return
            }
            // No folder was chosen, so there is nothing to open or report.
            if (!selectedFiles) return

            AppViewLocalFileBinder.#openFolderFiles(
                options,
                selectedFiles,
                intake
            )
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
                ),
                options.onChosen?.()
            )
        })
    }

    /**
     * Opens the supported files of a chosen folder, or reports that it holds
     * none.
     * @param {{ callback: (files: File[], intake?: any) => void, onFolderProblem?: (messageKey: string) => void, onChosen?: () => any }} options Binding options.
     * @param {File[]} files Supported files of the chosen folder.
     * @param {any} intake Result of `onChosen` for this folder.
     * @returns {void}
     */
    static #openFolderFiles(options, files, intake) {
        if (files.length) {
            options.callback(files, intake)
            return
        }

        options.onFolderProblem?.(NO_SUPPORTED_FILES_MESSAGE)
    }
}
