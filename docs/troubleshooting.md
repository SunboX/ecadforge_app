# Troubleshooting

## Server does not start (EADDRINUSE)

`Server could not start: listen EADDRINUSE` names a port in use. The other
program need not be a server: on macOS its connection to another computer can
hold the port as well. Use a different port:

```bash
PORT=3100 npm start
```

## Browser loads a blank page

- Check console for module import errors.
- Verify `src/main.mjs` exists and matches the script tag in `src/index.html`.
- Confirm the browser supports module workers.
- If the console reports `Failed to resolve module specifier "fflate"`, confirm the import map in `src/index.html` includes `fflate` and the local server is rewriting toolkit worker modules when testing through `npm start`. The deployed files name no package, the build resolves all of them.
- If the console reports `Failed to resolve module specifier "altium-toolkit"`, `kicad-toolkit`, `gerber-toolkit`, or `circuitjson-toolkit`, confirm `npm install` has installed the toolkit packages. Parser worker failures should fall back to direct parsing instead of leaving the viewer in a permanent loading state.

## Interrupted startup downloads

Check the Network panel with the HTTP cache enabled. A transfer can end early
even after status 200. Look at transferred bytes and the final page state.
After an interruption the page retries the failed file and continues serially.
A fetch followed by a module import of the same URL can be a cache hit.
Private sessions and developer tools that disable caching can cause additional
network transfers. If the retry budget runs out, use **Reload** once the
connection is available again.

## LIVE works locally but not after deployment

- Check the header `X-App-Release` of <https://ecadforge.app/>. It names the active release. If it is an older one, read the log of the FTP workflow: a release that the site did not serve correctly is switched back.
- Return to the previous release with the workflow action `rollback`, see [deployment](deployment.md).
- Run `npm run build:static` and verify `.deploy-src/releases/<id>/index.html` loads `/releases/<id>/main.mjs?v=<package version>`.
- Confirm LIVE serves `/releases/<id>/main.mjs` and every file in `/releases/<id>/chunks/` that it imports.
- Check one LIVE asset response, such as `/releases/<id>/main.mjs`, for `Cache-Control: public, max-age=31536000, immutable`, and the start page for `no-store, no-cache, must-revalidate, max-age=0`. If a header is missing, verify the generated root `.htaccess` was uploaded.

## LIVE 3D tab returns `404` for Three.js or STEP assets

- The paths below start with `/releases/<id>` on LIVE, `<id>` is the value of the header `X-App-Release`.
- Confirm LIVE serves `/node_modules/three/build/three.module.js`.
- Confirm LIVE serves `/node_modules/three/examples/jsm/controls/OrbitControls.js`.
- Confirm LIVE serves `/node_modules/trislate/src/browser/import-worker.mjs` and every file
  in `/chunks/` that it imports. The worker starts with a few small files and asks for the
  files of the STEP reader when the first model comes. The large files should
  arrive one at a time. Previously completed files can come from the browser cache.
- A failed dynamic import can name a module whose own request succeeded. Check
  that the browser finished downloading every dependency. When a worker fails
  before its first message, the viewer starts a fresh worker and resends the
  same model up to twice. An error after progress or a result from the reader
  is reported immediately.
- With `npm start`, the single modules of the STEP importer come from
  `/node_modules/trislate/src/`.
- Ignore `runtime.lastError` messages from browser extensions unless the failing URL belongs to this app.

## All-Inkl LIVE returns `/api/app-meta` 404

- Confirm the FTP workflow has uploaded the PHP files of the repository `api/` directory to `/api/`. It leaves out `api/.htaccess`.
- Verify the repository root `package.json` is present on LIVE and readable by the PHP runtime.
- If your host does not honor `api/.htaccess`, the browser will retry `/api/app-meta.php`.

## Native file shows little or no geometry

- Open the `Diagnostics` tab and inspect recovered record counts.
- Some Altium constructs are still parsed through printable-record recovery only, unsupported advanced KiCad S-expression items are emitted as diagnostics where possible, and Gerber archives need matching fabrication layers to form a useful composite view.
- Start by checking whether the file still yields component placements, layer stack data, fabrication layers, or text records.

## An Altium file is reported as a Git LFS pointer

A repository that keeps its Altium files in Git LFS holds a small pointer file
in their place when it is cloned without Git LFS or downloaded as a ZIP
archive. ECAD Forge reports such a file as `This file is a Git LFS pointer, not
an Altium document.` with the size of the stored file, and opens the other
chosen files, also inside a ZIP archive. Install Git LFS, run `git lfs pull` in
the clone, and open the file again. The raw address of GitHub also answers with
the pointer for such a file, so it cannot be opened through a GitHub address
yet.

A file that is empty or holds no Altium record at all, such as a web page saved
under the name of the file, is reported in the same way. It no longer opens as
an empty sheet.

## A ZIP archive opens in part or not at all

An archive opens by its content, whatever its name says. The message names the
archive or the file inside it:

- `This archive holds no Altium, KiCad, Gerber, or CircuitJSON document.`
  means that no file inside has one of these formats. An archive inside the
  archive is not opened. When the message names one, unpack it and open it
  alone.
- `This file is damaged in its ZIP archive.` means that only this file did not
  open. Pack or download the archive again.
- `Failed to parse <archive> (Gerber fabrication package)` means that only the
  fabrication files of the archive did not open. The other formats are named in
  the same way, for example as `KiCad project`.
- `ZIP end-of-central-directory record was not found.` and
  `ZIP archive is truncated.` mean that the end of the archive is missing, which
  happens when a download breaks off, or that the file is no ZIP archive.
- `Encrypted ZIP entries are not supported.` means that the archive has a
  password. Unpack it and open the folder or the files.

## A Gerber package reports areas that could not be computed

The `Diagnostics` tab names a file whose areas `could not be computed and are
missing in the CircuitJSON model`, as `GERBER_AREA_NOT_COMPUTED` for single
areas and as `GERBER_LAYER_NOT_COMPUTED` for a whole layer. This is a warning:
the file was read, and the PCB and 3D views, which use the native layers, show
it completely. Only the CircuitJSON model lacks these areas.

## Copper appears inside a mounting-hole clearance

Altium numeric region kinds distinguish solid copper from polygon cutouts,
outline regions, and cavities. The 3D scene builder must honor those kinds as
well as explicit cutout flags. A polygon cutout is a pour clearance, not an
additional copper fill or a hole through the substrate.

Curved fill contours carry an explicit signed sweep across the angle boundary
and preserve reversed traversal and major arcs. The mesh resolver samples
segment boundaries rather than treating arc centers as polygon vertices.
Regression tests cover both board faces with synthetic drilled copper and
rounded contours. Verify close-up geometry after importing the original file
again; an existing scene retains its earlier prepared data.

## Drag-and-drop does nothing

- Files and folders can be dropped anywhere on the page. Before version 1.13.201 the browser opened a file that missed the upload zone by itself and closed the open documents. Load the page again to get a newer version.
- A message that the files were only added to the session means that they were 3D models or libraries. Open the board or schematic they belong to.
- Confirm the file extension is `.SchDoc`, `.PcbDoc`, `.json`, `.kicad_pro`, `.kicad_sch`, `.kicad_pcb`, `.gbr`, `.gtl`, `.gbl`, `.gto`, `.gbo`, `.gts`, `.gbs`, `.drl`, `.xln`, or `.zip`.
- A `Canonical extension data is too large` diagnostic means the shared toolkit rejected the parsed native model before rendering. Native records and derived indexes can be much larger than the source file. Keep the extension and worker document/project capacities aligned in `circuitjson-toolkit`; byte, depth, and metadata limits must still reject oversized input without dropping document data.
- Try the explicit file picker in the header.
- Check the browser console for worker or module-loading errors.

## Design files are greyed out on an iPad or iPhone

- Before version 1.13.176, Safari on iOS locked every file whose ending iOS does not know, for example `.PcbDoc`, `.kicad_pcb`, and Gerber files. Load the page again to get a newer version.
- ZIP archives and `.json` files could always be chosen.

## "Open folder" reports that no supported design file was found

- ECAD Forge searches the chosen folder and all of its subfolders for Altium, KiCad, Gerber/Excellon, and CircuitJSON files and their companion libraries and 3D models. Other files are ignored.
- Choose the folder that holds the project, or open its files with "Open local files".

## "Open folder" reports that the folder could not be read

- The folder or one of its supported files was moved, deleted, or became unreadable while ECAD Forge searched it, for example on a removed drive or in a synchronized folder that was still downloading.
- Make sure the folder is available, then choose it again. Nothing was opened, and an open document stays as it was.

## GitHub folder URL reports an API rate limit

- GitHub tree folder URLs need a public GitHub API folder listing before the app can discover the supported ECAD file.
- If the public API quota is exhausted, wait for the reset time shown in the app or paste a direct GitHub blob/raw URL for the `.SchDoc`, `.PcbDoc`, `.json`, `.kicad_pro`, `.kicad_sch`, `.kicad_pcb`, Gerber, or Excellon file.
- Direct raw/blob file URLs do not need the folder listing step.
- For STEP models the app can also look up file sizes and request large files
  as Git blobs. If GitHub declines either request, the app automatically uses
  the original file address. You can leave the 3D view open while it loads.

## Tests fail after refactor

- Ensure moved files are reflected in test imports.
- Keep line-limit and structure tests updated with intentional layout changes.
- If parser sample tests fail, run the test suite in the relevant `altium-toolkit` or `kicad-toolkit` repository and inspect its repo-owned fake fixture coverage.
