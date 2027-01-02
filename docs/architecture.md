# Architecture

## Runtime Modules

- `src/index.html`: static viewer shell with file intake, tabs, and render anchors
- `src/main.mjs`: bootstrap and dependency wiring
- `src/StartupGuard.mjs`: classic script that runs before every other file; loads the page
  again once when a file marked with `data-startup` does not arrive, then shows a message
- `src/AppVersionWatcher.mjs`: follows the version the server offers; an idle page
  reloads itself, a page with open files stays and offers the new version through
  `src/ui/AppUpdateNoticeController.mjs` in the footer
- `src/AppController.mjs`: file intake, worker coordination, state transitions
- `src/AppControllerParserClient.mjs`: talks to the parser worker and reads in the
  page where there is none
- `src/AppControllerEarlyDrawing.mjs`: the drawing that the parser worker sends ahead
  of its documents, one per load
- `src/AnalyticsTrackerLoader.mjs`: deployed-origin analytics tracker loader that disables production-key analytics on local/private dev origins and synchronizes retained host context when the remote tracker loads
- `src/StartupSourceResolver.mjs`: route and query-string startup source detection
- `src/startGitProject.mjs` and `src/GitProjectStartup.mjs` start an explicit
  public GitHub project as soon as the loader is available. The UI takes its
  promise once for the exact page address. The normal controller handles
  parsing, deferred sources, analytics and errors. Prerendering, offline mode
  and data saver leave the request to the controller.
- `src/DemoProjectRegistry.mjs`: bundled demo metadata, source URLs, and license metadata
- `src/GitHubSourceLoader.mjs`: GitHub/GitLab raw/blob/tree URL loading, folder discovery, browser fetch handling, Gerber/CircuitJSON direct-source handling, and project-local KiCad model asset discovery
- `GitKicadSheetLoader` follows KiCad sheet references with a queue of unique
  paths. The selected schematic and its hierarchy reach the parser together,
  independently of deferred PCB and model downloads. `KicadSheetPath` uses
  the toolkit syntax tree and normalizes paths for Git, local directory
  handles and clicks. `KicadSheetNavigation` uses that same resolution for
  drawing clicks and the Project tree, scoped to one opening. Each drawing
  appears once per parent. A branch ends at a circular reference.
- `KicadSheetTreeController` keeps the selected path of document IDs and the
  folded branches in the viewer. `ParentSheetButton` and the tree both use
  this path, even if a different sidebar tab is open. The ordinary document
  selector updates the drawing and URL. A direct URL identifies a file, so a
  shared sheet initially uses its first path in the tree.
- `src/ProjectFileBatches.mjs` starts Git and demo downloads for the requested view first. With `view=pcb`, the boards can render while the sheets and their layouts download. With `view=schematic`, the sheets can render while the boards download. The controller adds the remaining files to the same project after the first render, reusing the project metadata. A link to a specific Git document keeps its existing priority.
- `src/GitHubCompanionAssetLoader.mjs` uses the Altium project listing to find the optional `3D Bodies` directory. It requests the directory only when listed, using the spelling returned by GitHub or GitLab. Missing models do not prevent the project from opening.
- `src/GitSourceUrlResolver.mjs`: Git host URL normalization and folder API entry resolution for GitHub and GitLab sources
- `src/GitFileFetcher.mjs`: requests the files of a hosted repository and replaces a Git LFS pointer by the content that it stands for; when the host does not deliver the content, the pointer goes on to the parser, which names it
- `src/GitSourceError.mjs`: every problem of a Git address with its message key, its values, and its English text; `AppControllerMessages.getErrorMessage` shows it in the language of the page
- `src/PrivacySafeAnalytics.mjs`: event wrapper that emits activation, view, and WebMCP method-usage events without file names, raw URLs, contents, or WebMCP payload data; it also publishes allowlisted version, runtime phase, format/view, document-count, and render-graph statistics for later error recordings
- `src/core/AppState.mjs`: normalized view state container and explicit
  changed-root publisher for self-adjusting render propagation
- `src/core/ecad/*.mjs`: format registry, common parser/project facade, and
  shared CircuitJSON context/render/interaction/scene services
- `src/core/simulation/*.mjs`: local SPICE simulation worker client and message contract, and `SimulationDocumentRows.mjs`, which collects the experiments, sources, probes, graphs, and results stored in an opened CircuitJSON document and names the parts, pins, and nets they belong to
- `src/core/webmcp/*.mjs`: configured WebMCP runtime loader, adapter, and read-only loaded-session dispatch to toolkit-owned netlist query services
- Toolkit roots: the same 18 common parser, project, document-context,
  renderer, interaction, query, manufacturing, simulation, scene,
  capabilities, units, error, and self-adjusting-computation classes across
  all four source packages
- Toolkit `/extensions`: retained source-native renderers, query helpers,
  workers, extension resolvers, and detailed inspection APIs used only when no
  source-neutral equivalent exists
- `circuitjson-toolkit`: immutable CircuitJSON documents, reusable indexes and
  derived caches, deterministic rendering and interaction, manufacturing,
  local simulation, canonical scene preparation, and the shared synchronous
  dynamic-dependency runtime with reverse reader lists, ordered propagation,
  and trace reclamation. Version 1.4.0 divides
  trusted structured-clone adoption into bounded traversal, binary-protection,
  and property-locking slices while the default preparation path retains exact
  defensive binary-value handling. Since 1.4.11 every property is read once,
  records are locked one pause after they are complete, and a record of any
  width is divided into slices
- `src/ui/AppView.mjs`: tab rendering, summary cards, diagnostics, and content mounting
- `src/ui/AppViewRenderGraph.mjs`: six named state-to-DOM computations with
  selective atomic inputs and from-scratch-compatible trace reuse
- `src/ui/AppViewStatusMessageController.mjs`: status messages in the box over
  the open document, or in the status line of the landing page
- `src/ui/SoundControl.mjs` keeps the two channel levels, ambience switch
  and master preference in `ecadforge.sound` in local storage. Changes stay
  outside the drawing state and propagate through browser storage events.
- `src/ui/InterfaceSoundEvents.mjs` maps control activations, mouse entry,
  project readiness and direct status messages to cues. It waits for mouse
  movement so redrawing a control under a stationary cursor stays quiet.
  `BoardHoverFeedback` uses existing component and net picks in the PCB
  viewer and the 3D canvas cursor state. No second hit test is needed.
  Nets and components each have a hover sound and a selection sound,
  shared between the drawings and the sidebar. All hover sounds share a
  short rate limit and yield to pending clicks and messages.
- The activity indicator, export dialog, landing preview and current external
  worksheet report active work and any known fraction. `SoundPlayer` tracks
  these in a map and gives the newest measured bar priority over spinners.
  One fixed-speed loop contains 17 short electronic ticks over 1.92 seconds.
  Crossing a five percentage point boundary briefly raises the loop gain
  by 38%. It returns to the current level with a 110 ms time constant.
  Accents are at least 160 ms apart. They never start a second source.
  The optional ambience has its own gain. Holding the final percentage
  on screen after completion does not extend playback. Hiding or muting
  the page cancels pending starts as well as running loops.
- `src/ui/SoundPlayer.mjs` uses one Web Audio context after interaction.
  The viewer serves both original sound assets from its own release. The
  effect offsets address a mono PCM WAV so encoder padding cannot move a
  short click. The optional stereo MP3 contains a 21-second crossfaded loop
  with one extra second at each end. Only a visible page with the background
  enabled requests it. No third-party sound service runs in the app.
- `src/ui/ViewerFullscreenController.mjs`: fullscreen button of the viewer tabs;
  the whole page enters the browser's fullscreen mode, so that messages and
  dialogs outside the viewer stay visible, and the body class
  `is-viewer-fullscreen` hides the header and footer. Without the Fullscreen API,
  or when the browser refuses it, the class alone fills the window
- `src/ui/ViewerSidebarResizeController.mjs`: handle between sidebar and drawing.
  It writes the chosen width with its limits into the custom property
  `--viewer-sidebar-width` of the stage, so the browser keeps the limits when the
  window changes, and stores the width in pixels in local storage under
  `ecadforge.sidebarWidth`. The handle stands outside the sidebar markup, which
  is replaced with every change of the app state
- `src/ui/Scene3dControlsToggleController.mjs`: hides and shows the sidebar
  inside the 3D view. `AppViewScene3dShellRenderer` adds one button for each
  direction to the 3D toolbar, and the class `is-scene-3d-controls-collapsed` of
  the stage decides which one is visible. The class stands on the stage, because
  the 3D view is replaced with every other board. Local storage keeps the choice
  under `ecadforge.scene3dControlsCollapsed`
- `src/ui/AppViewLocalFileBinder.mjs` and
  `src/ui/LocalFileSelectionCollector.mjs`: file and folder pickers and drops
  anywhere on the page; a folder, chosen or dropped, opens its supported files
  or reports why nothing opens
- `src/ui/RenderedFocusKeeper.mjs`: gives the keyboard focus back to the new
  version of a control after the markup around it was written again. The sidebar
  and the board toolbar are drawn anew with every change of the app state, which
  would otherwise move the focus to the start of the page. A control is found
  again by `data-focus-key`, else by its `id` and `data-*` attributes, of which
  one value may have changed
- `src/ui/PcbViewMount.mjs`, `src/ui/SchematicViewMount.mjs`, and
  `src/ui/MarkupUpdater.mjs`: keep the drawings and the sidebar in the page and
  exchange only what differs in the next state. `docs/performance.md` tells how
  views are split for this and what to look out for
- `src/workers/EarlyDrawingBuilder.mjs`, `src/ui/EarlyDrawing.mjs`, and
  `src/ui/AppViewEarlyDrawingPanel.mjs`: draw the first board or sheet in the
  parser worker, hand it to its document, and show it until then
- `src/ui/SvgViewportPresenter.mjs`: moves the finished picture of a large
  drawing while it is dragged or zoomed
- `src/ui/Scene3dPreloadScheduler.mjs`: loads the scripts and workers of the 3D
  view in idle time while a board is in view
- `src/ui/ViewTabIntent.mjs`, `src/AppControllerViewIntent.mjs`, and
  `src/Scene3dViewAhead.mjs`: prepare the scene of a board while the pointer rests on
  the 3D tab, before the click
- `src/BrowserAddress.mjs`: writes the address of the page once a visitor pauses
- `src/ui/SimulationResultPanelRenderer.mjs` and
  `src/ui/SimulationGraphGeometry.mjs`: the simulations of an opened CircuitJSON
  document in the `Info` panel. Graphs keep their real range of time and value,
  and long ones are reduced per column without losing a peak
- `src/ui/Scene3dRenderer.mjs`: ECAD Forge interactive 3D tab shell markup
- `src/ui/PcbScene3d*.mjs`: interactive Three.js controller, runtime, STEP importer, and local 3D interaction helpers
- `src/workers/ecad-parser.worker.mjs`: parser offload worker
- `src/workers/spice-simulation.worker.mjs`: local SPICE simulation offload worker
- `src/server.mjs`: local static server and metadata endpoints
- `src/StaticDeployBuilder.mjs`: Apache/shared-hosting artifact builder that rewrites static assets before FTP upload
- `src/StaticReleaseRewriter.mjs`: binds the assets of a static build to the directory of its release and derives the release id
- `scripts/build-static-deploy.mjs`: CLI wrapper that writes `.deploy-src/`
- `scripts/deploy-static-release.mjs`: CLI wrapper that uploads, switches, rolls back, and cleans up releases
- `scripts/lib/StaticReleaseDeployer.mjs`: order of upload, checks, switch, history, and cleanup
- `scripts/lib/FtpReleaseTransport.mjs`: file operations over a pool of FTP connections with retries
- `scripts/lib/ReleaseSiteProbe.mjs`: checks which release the public site serves
- `api/app-meta.php`: PHP metadata endpoint for FTP/shared-hosting deployments
- `api/.htaccess`: extensionless route rewrite for `/api/app-meta`

## Parse Strategy

The current parser is intentionally pragmatic:

1. Load native Altium files, KiCad files, Gerber/Excellon fabrication data, CircuitJSON documents, or project bundles in the browser
2. Pass intact source/project entries to the owning toolkit; source libraries
   decode Altium containers, KiCad projects, Gerber packages, ZIP archives with
   files of these formats, and standalone CircuitJSON
3. Parse pipe-delimited Altium-style key/value records, KiCad 9 S-expressions, Gerber/Excellon commands, or CircuitJSON objects from those sources
4. Normalize shared data as CircuitJSON, accepting canonical document
   envelopes with `source.format` and retained native compatibility arrays with
   `sourceFormat`
5. Keep normal app state canonical while explicitly retaining source-native
   extensions for fidelity-sensitive operations. The Altium and KiCad
   extension resolvers select their native schematic renderer before the
   canonical fallback. KiCad native PCB rendering, hit testing, and interaction
   layers follow the same rule. No native rows are copied onto the document
   envelope, and the app does not clone or rewrite source renderer models.
6. Build additive BOM and connectivity metadata where supported. The BOM tab
   renders these rows through `EcadLocalizedBomRenderer`:
   `EcadBomRowSorter` orders them by the chosen column,
   `EcadBomValueClassifier` reads value text such as `4k7`, `100n` or `10uF`
   into an electrical type and a magnitude so values sort by type first, and
   `EcadBomRowSearchIndex` collects the searchable text of a row from its own
   cells and from `EcadPartSearchIndex`, which gathers every parameter of a
   part from the canonical source components, the placement rows, and the parts
   of retained native models. `AppViewBomPanelRenderer` filters the rendered
   rows while the user types and keeps search and sort order per document.
   The footprint and symbol list of the sidebar searches the same part
   parameters, so a supplier number such as the `LCSC` property of a KiCad
   footprint leads to the parts on the board, and the same field of a schematic
   symbol to the parts on the sheet. `EcadPartSearchText` reduces
   links, file paths, and CircuitJSON type names to the part that tells one
   component from another: a folder such as `Diode_SMD.3dshapes` or the
   address of a shop stands on every part and would match all of them. Query
   terms are reduced the same way, so a pasted link still finds its part.
   `EcadPartSearchMatcher` decides for both lists which rows a query keeps.
   Part numbers and package names are full of digits, so a term of up to three
   characters that starts with a number, such as `10` or `4.7`, is looked up in
   the designators and the value only, where a number begins with it. If that
   leaves no row, the terms count anywhere, so `104` still finds a part number.
   The row value is resolved in `circuitjson-toolkit`: a typed electrical field
   first, then the display value, which holds the comment of an Altium part.
   The BOM and the component list name a part by what the document states: its
   footprint, its part number, or else its library entry (`library_reference` of
   the `source_component` or `symbol_name` of the `schematic_component`). The entry
   is no part number: `manufacturer_part_number`, and with it that column of a
   placement file, stays empty for a part that states none. The kind of a part (`ftype`) is
   shared by many parts and fills none of these columns, neither here nor in
   placement files. Both hold parts only. Altium sheet symbols and KiCad power
   symbols stand for another sheet or for a net, and the toolkits do not list them
   as components.
   Parts of a board that share a reference are found in the BOM by the id of
   their source component (`EcadDocumentBom.componentValue`).
   `ViewerSidebarNetRenderer` shows how many pins a schematic net connects. It
   reads them from the shared connectivity of the document
   (`EcadDocumentConnectivity`) and counts every pin once, also where several
   nets share a name. A net row without pin metadata shows no number, and so
   do the nets of a board.
   The list shows nets by the names of the file and sorts them by these. Its
   search finds the names of the document as well (see the keys of nets below).
7. Feed schematic, PCB, BOM, interactive 3D, and diagnostics views from the
   common document envelope. BOM and shared services consume CircuitJSON.
   Fidelity-sensitive Altium/KiCad 2D views use the retained native extension;
   documents without a native extension use the canonical renderer. The KiCad
   3D path intentionally remains canonical for its smaller preparation graph
   and faster worker transfer. Schematic net diagnostics stay read-only and can emit staged geometry checks, restricted centerline crossings, supplemental island connection candidates, guideline-snapped elbow candidates, endpoint-preserving jog candidates, whole-island lane-shift candidates with obstacle-aware offsets, label relocation candidates, congested L-turn reroutes, merged-label trace detours, long-distance connection candidates, section-boundary connection candidates, balanced path-cleanup candidates, label placement rejection reasons, constrained label-orientation and power-label corner candidates, symbol body and pin-fit candidates, per-advisor candidate budgets, candidate decision timelines with score and collision-source metadata, stage health rows, and semantic same-side label groups. The PCB tab uses deterministic SVG renderers for normalized native boards, Gerber fabrication data, and standards-shaped element-array boards, including rich detail artwork, routed silkscreen and fabrication paths, aligned and knockout PCB text, shape-specific courtyard rows, in-board diagnostics, source-connectivity rats-nest overlays, source-net group metadata, trace-length budget labels, solder-mask/paste inspection layers, group outlines, and anchor-offset overlays, then applies app-local layer visibility, in-board object and component-side visibility settings, object opacity, component highlight, net hover/selection highlight, persistent diagnostic focus with related primitive previews, animated diagnostic viewport focus, reset/fit and opt-in hover-focus toolbar actions, sidebar candidate previews, and measurement overlays with bounds copy, zoom, selection, and clipped SVG/PNG export.

This is still not full binary reconstruction. It is a browser-first recovery strategy that mixes printable record parsing with targeted OLE stream access where the format clearly requires it, such as embedded schematic images, embedded PCB STEP payloads, and richer PCB stream recovery.

## Data Flow

File intake and parsing share one overall progress bar, and scene preparation through final model placement share a second. Each bar sits beside its panel’s loading message. The landing page hides this panel, so there the bar moves into `.start-notice` below the opening controls, where it takes the place of the loading message: a frame spreads out twice and a ring keeps turning. While no step can tell how far it is, for example during a download, `data-waiting` lets a stripe pass through the bar instead of showing 0 %. All of this animates transforms and opacities only, and calms down with `prefers-reduced-motion`. On phones the opening controls can fill the whole window, so `LoadActivityIndicator.follow()` scrolls to the bar when a load starts there, then to the opened document or to the message of a failed load. It scrolls once per load and never while a document is already open. While files are read, the toolkits tell how far they are inside of each document (`documentProgress`). `EcadProjectProgress` joins this with the first drawing and with the time until the finished view. Every step counts with the time that it usually takes (`EcadLoadEstimate`), so the share of the work that is done is the share of the loading time that is over. For a scene, `pcb-scene3d-viewer` estimates which share of its loading time is over, from the lines, pads, and drills of the board and from the size and format of the models, and `SceneRenderProgress` gives the steps before it a fixed part of the bar. Between two reports `ProgressGlide` leads the bar on at the expected speed, and ever more slowly beyond the end of the running step. The bar never goes back and is full only with the finished view. `ProgressFill` hands this way to the browser as an animation that runs outside of the page, so the bar also moves while the page builds a large drawing and can neither draw nor listen. Measured object counts are shown separately. The active document, native record counts, and geometry batches come from the corresponding parser or renderer. Once the board becomes interactive, outstanding model placement counts move into its toolbar. The import worker reports how much of a STEP model it has read, so the bar keeps moving during one large model and names its file. The search for missing models reports its parts in the same bar, because the scene stays as it is until the first model has arrived, and says so when it finds none. A 3D board can already accept input while its external model placements finish loading, and every component appears as soon as its model is loaded. Changing documents or leaving the 3D tab ends the old viewport’s activity.

![A load on the landing page while nothing can tell how far it is](images/landing-load-waiting.jpg)

![The same notice with a share of the loading time, a file name, and a count](images/landing-load-share.png)

Both pictures show the local app at 1440 x 900 on 2026-12-27; the texts of the second one are set by hand.

1. User selects or drops Altium files, KiCad files, Gerber/Excellon files, CircuitJSON JSON, a project folder, ZIP archives with files of any of these formats, or STEP/STP, WRL/VRML, GLB/GLTF, STL, OBJ, and 3MF companion model files

    Files can be dropped anywhere on the page, on the landing page and over an
    open document. The whole page takes them, because a browser opens a file
    that nobody takes by itself, leaves the app, and closes the open documents.
    Dragged text and links keep the behavior of the browser.
    `LocalFileSelectionCollector.collectDrop()` reads a dropped folder like a
    chosen one. 3D models and libraries that are opened before any design file
    are kept, and the message says to open the board or sheet they belong to.

    "Open folder" uses the directory picker where the browser has one and reads
    only files whose names belong to a supported format.
    `LocalFileSelectionCollector.collectFolderInputSelection()` resolves to
    `null` when no folder was chosen, to an empty list for a folder without
    supported files, and rejects when the folder fails while it is searched.
    `AppViewLocalFileBinder` passes the files on, or hands the message key
    `status.folderNoSupportedFiles` or `status.folderUnreadable` to
    `AppController`, which sets `parseStatus` to `error` with the translated
    message. The message therefore appears on the landing page and over an open
    document like any failed load. A closed picker changes nothing. Browsers
    without directory handles pass the whole folder to the file input, which is
    narrowed to the same supported files.

2. `AppController` classifies every supported companion format, including 3MF
   and the distinct `.vrml` format, stores the unchanged 3D asset in session
   state with the number of the step that opened it (see
   [Several Projects in One Session](#several-projects-in-one-session)), and
   posts supported design or fabrication files to the parser worker
3. `ecad-parser.worker.mjs` runs `EcadParserService`, which dispatches through
   each toolkit's identical common `Parser` or `ProjectLoader` contract.
   `EcadProjectRouter` assigns loose files by their format and ZIP archives by
   their content, and generic model companions are routed with each active
   project owner. Independent format groups run concurrently and
   are folded back into stable toolkit order. Local Altium, KiCad, and
   CircuitJSON groups use bounded full asset decoding so viewer/export
   consumers receive real bytes. The app owns this single outer parser worker
   and disables toolkit worker nesting only inside
   `ecad-parser.worker.mjs`; direct service and hero-preview callers retain the
   common toolkit `worker: 'auto'` behavior. KiCad and Altium requests include
   the public `kicad.view-model` and `altium.view-model` extensions, so the same
   returned document supports both common services and exact native rendering.
   These models lack the reports of the toolkits, which nothing in the app
   reads. A feature that needs one of them has to select the native model.

    The worker asks for `transferResult: true`, so the toolkits validate and
    freeze the canonical model but leave the native data open. The page seals its
    copy with `ownership: 'received'` when the message arrives. Each document is
    sealed once that way instead of twice.

    An archive has no format of its own. `EcadProjectRouter` hands it unopened to
    every toolkit whose `ProjectLoader.supports()` finds a file of its format
    inside, so the Altium, KiCad, and Gerber toolkits each read their part of a
    mixed archive. `circuitjson-toolkit` has no ZIP reader and leaves the
    unpacking to its host. `EcadArchiveFiles` therefore unpacks the CircuitJSON
    files of an archive, which are the `.json` files that begin as an element
    array, together with the 3D models of the archive. It relies on the archive
    directory, limits, and checksums of the inspector that all toolkits share.
    An archive that holds 3D models but no design belongs to the design files
    chosen beside it. Members are named `<archive>/<file>` without the `.zip`
    suffix, and every toolkit finds a 3D model by the last part of that name.
    Hidden files are left out, and a file that also lies unpacked beside the
    archive opens once. An archive inside an archive stays closed.

    While the files are still being read, the worker draws the board or the sheet
    that the page will show first and sends it ahead (`parser:drawing`). The page
    passes along what it knows about that view (`firstDrawing`), and
    `EarlyDrawingBuilder` chooses the document by the rules of the page
    (`AppControllerDocumentSelection`) from the names of the files alone. The
    toolkits read this file before all others and hand over its native model as
    soon as it is complete (`firstDocument`). The drawing is the one that the page
    would build from the finished document, down to the last character, so
    `EarlyDrawing.finish()` gives it to that document and nothing is drawn twice.
    The worker does not know the language of the page. `LateTexts` marks the keys
    of its texts, which the page fills in. Gerber files, CircuitJSON files, and
    libraries have no early drawing, nor do Altium and KiCad files that are opened
    together. The page does not show it when somebody has chosen another view
    meanwhile. A drawing beside open documents waits for its document.

4. The document model, including diagnostics and additive connectivity
   metadata, is posted back to the main thread; canonical envelopes keep
   CircuitJSON in `model`. After the browser completes this structured-clone
   boundary, `AppControllerParserData` adopts only canonical documents through
   `CircuitJsonDocumentContext.prepareStructuredCloneAsync`. Large native
   extension traversal and sealing, successive documents, and the first
   consumer render have cooperative scheduling boundaries so a large completed
   worker result does not become one multi-second main-thread task. The app
   explicitly transfers exclusive ownership of the already isolated browser
   clone, which is adopted and deeply frozen without another full extension
   copy. Concurrent consumers share preparation. Cancellation stops
   only that caller's wait; progressively sealed shared work completes so a
   later consumer can never inherit a partially adopted graph. A rejected host
   scheduler falls back to a zero-delay browser task, while a terminal
   structural failure remains cached for that document identity so partially
   sealed data is never restarted. Synchronous context entry points reject a
   document while its asynchronous adoption is in progress. Parser-worker
   terminal replies must carry the exact active request id, so stale or id-less
   messages cannot settle a newer request. Controller disposal advances a
   lifecycle generation before rejecting pending requests, preventing queued
   success and error continuations from publishing state afterward.
   Direct service calls, main-thread fallback results, and retained native
   compatibility documents continue through the exact defensive context
   preparation path. For a KiCad board the parser reads the mask color
   from the physical stackup. CircuitJSON carries it in the board's
   `solder_mask_color` field. The viewer applies that color to the board
   and its contours before generating the surface and covered copper.
   The scene uses one color for both sides, preferring the front mask and
   falling back to the back mask if needed. Exported assemblies take the same
   color for the board body in every format and for the pictures of its faces
   in GLTF and GLB files. Copper under the mask has the tint of the 3D view, as
   bodies and in the pictures, while pads and everything in an opening of the
   mask stay metal. The library splits the copper at these openings, so bodies
   of two colors never share a place. What a board draws and writes on its mask
   layers opens the mask as well: KiCad boards bring it as notes on `F.Mask` and
   `B.Mask`, Altium scenes as `detail.maskOpenings` and `detail.maskTexts`. Without a color in the file the pictures
   and the plain board have different greens, and the copper follows the one
   that the export shows. Outlines of Altium pours are no copper, so the pictures
   leave them out. For components with several loaded
   models, the 3D inspector exposes each placement independently. The
   viewer keeps visibility in the current scene by component and placement
   index so repeated filenames remain independent. Hiding the component
   preserves each model's setting. KiCad `${KIPRJMOD}`
   model references resolve from
   the owning `.kicad_pro` directory (or board directory when project metadata
   is absent) and link canonical `cad_component` rows to the exact project
   asset name. Canonical schematic image elements similarly resolve exact
   document asset bytes through `asset_id`. Each visible native model stays separate, parsed board thickness
   sets its top/bottom surface height, and model-local transforms remain
   independent from footprint board placement. On CircuitJSON boards of other
   programs `cad_component.rotation` states the whole position of a model on the
   board, its side included; the viewer turns the model around all three axes.
   A text whose row does not state `is_mirrored` can be read from its own side.
   The 3D view, the board drawing, and the pictures of exported boards share
   this rule, so a text looks the same in all three.
5. The last schematic or board of a batch decides which tab opens first.
   `DocumentPreferredViewResolver` turns to part libraries, project files, and
   other documents without a drawing only when the batch holds no design.
   A view the user chooses while the load runs comes first, if a loaded
   document has it; `AppControllerViewChoice` tells such choices from earlier
   ones. For local files this starts when files or a folder were chosen or
   dropped, so it covers the search of a folder too: `AppViewLocalFileBinder`
   calls `onChosen` at that moment and hands its result on with the files.
   `AppState` stores parse status, recovered document models, selected
   components, selected nets, and session companion assets. Its mutators
   publish a conservative set of changed snapshot roots, including derived
   active-document roots when document membership or selection changes.
6. `AppController` forwards each snapshot and change set to `AppView`.
   `AppViewRenderGraph` starts with reverse readers of the changed roots,
   validates their exact dynamic dependencies, and re-executes only affected
   status, locale, viewer-mode, tab, sidebar, or content stages. Successful
   re-execution replaces the old trace and abandoned control-flow edges;
   unaffected DOM work remains mounted. Parsed documents and document scopes
   remain raw identity dependencies rather than traversed proxy graphs.

    While a document is open, status messages do not depend on the graph.
    `AppViewStatusMessageController` shows `statusMessage` in a box over the
    viewer whenever a change set names it. A failure with the same text as the
    one before is therefore reported again, and another tab or document does not
    bring back a message that was closed. Exports report to the same box through
    `AppView.setStatus()`. Errors and loading messages stay until they are closed
    or replaced, all others close after eight seconds. The text of the box is a
    polite live region and stays in the page while it is empty, because screen
    readers only announce changes of a region they know. `#viewContent` is a live
    region as well, so an open view does not depend on the parse status:
    rendering it again while another file loads would announce the whole drawing
    along with the message.

    No chosen file is dropped silently. `EcadParserService` names every file
    that did not open as a parse diagnostic with `opened: false`,
    `severity: 'error'`, its `fileName`, the toolkit error `code`, and the
    message `Failed to parse <file>: <reason>`. `EcadParseFailures` builds these
    rows from the error of a loader that opened nothing, whose
    `details.diagnostics` list the entries, and from the error diagnostics of a
    loaded project that name an entry without a document of its own. When
    nothing opened, the thrown error names the first three failures and counts
    the others. An archive can open in part: its unreadable files are named one
    by one, and a toolkit that fails for the whole archive adds its part to the
    name, as in `Failed to parse <archive> (KiCad project): <reason>`. Otherwise
    `AppControllerParseStatus` shows the documents with an
    error message that names the failures, so it stays until it is closed. The
    project files that a Git address loads after its first document report the
    same way over that document, also when they add no document, and a batch of
    them that fails as a whole shows its error over it. The toolkits decide
    what a file holds: altium-toolkit rejects a `.SchDoc` or `.PcbDoc` of which
    no Altium record can be read, such as a Git LFS pointer, instead of
    returning an empty sheet.

7. `AppView` renders the active tab from the normalized model, applies selected
   symbol/footprint/net highlights, mounts the 2D PCB interaction controller for
   board selection, view settings, reset/fit, opt-in hover focus,
   visibility-aware hover/bounds candidate previews, persistent diagnostic
   focus, measurement actions, and clipped bounds exports, which
   `PcbMeasurementSnapshotExporter` writes as files of their own, without the marks of
   the tool and with the rules and colors of the page (`PcbDrawingPageStyles`), and mounts the
   interactive 3D controller when needed. The marks of a measurement lie in the
   drawing, the buttons for a measured area in the page above it.
   `PcbMeasurementLayout` keeps both at one size on the screen whenever the zoom
   or the panel changes. A clipping that cannot be saved is reported in the
   status over the document. A PCB render performs no up-front
   interaction primitive preparation when the controls beside the measuring
   tool are hidden and neither measurement nor diagnostic focus is active. The common resolved-key path
   therefore builds no primitive model. When a consumer is active, the renderer
   prepares one model and shares it with the toolbar, measurement overlay,
   diagnostic focus, and compatibility fallback. Component-side attributes use
   already resolved document component rows in the common single-pass path;
   only unresolved native renderer keys can request interaction data and a
   second compatibility pass.
   `PcbHoveredNetHighlighter` marks the tracks, arcs, pads, and vias of the
   hovered or selected net, and `PcbNetHighlightCssRenderer` colors them. Tracks
   take the color as stroke, pads and vias as fill, also where a renderer draws
   them as a group around a copper shape. Drill holes keep their color.
   A net under the pointer only changes color. For a selected net,
   `PcbNetSpotlight` lays a veil over the drawing and copies the copper above
   it in opaque cyan. An eight-pixel blue stroke behind the copper makes thin
   tracks stand out at any zoom. So a net shows on the far side and
   below areas and parts too. The copies stand in copies of their groups, so that
   hidden layers and faded objects stay so. They take no clicks, and exported
   clippings leave out the glow.
   The 3D panel passes the board's original net name to
   `PcbScene3dController.setSelectedNet` when mounting or reusing the scene.
   The lazy controller keeps the latest selection until the viewer is ready.
   The viewer resolves net names before sending copper to the scene worker.
   Like the board drawing, it marks tracks, arcs, pads and vias. Copper pours
   stay in the background so that a ground plane leaves the routes visible.
   Its depth test keeps visible components and pins in front of the selected
   copper and the screen-width outline. The canvas color and veil opacity
   follow the drawing theme. Picking, framing and exported meshes stay unchanged.
   The same connection appears in [light mode](images/net-3d-light-v1.17.63.png)
   and [dark mode](images/net-3d-dark-v1.17.63.png).
   A net is selected by its key, the `name` of its `source_net`. The document
   keeps these names unique, and links hold them. A name of the file with
   characters that CircuitJSON does not allow, such as `/GPIO0` or `+3V3`, stands
   beside it as `raw_name`.
   `NetNameIndex` holds both names of every net. It finds the net that a link asks
   for by either of them, the key first, and the same net in another open document
   by the names of the file: two documents may give one key to different nets.
   A net that nobody named has a number on the sheet, such as `UnknownNet19`, and
   a name made from one of its pins on the board, such as `NetR13_2`.
   `EcadNetMatch` finds these, and nets with another label on the board, by the
   pins that both documents connect (`EcadNetPins`): the net with the most common
   pins counts, unless the net has its namesake already. Among equally many, only
   the label tells which one it is, since KiCad puts the path of the sheet before
   it.
   Parts that only share a reference with another design do not count.
   Every sheet may use a name for a net of its own. If all pins of a net lead to
   one other net than its namesake, the pins count. A single pin does so only
   against a name that is spelled differently, such as `CC` and `/CC`.
   `EcadSessionNets` finds a net in all open documents. The connections decide,
   and names only help where these tell nothing:
   1. `EcadSheetLinks` follows the sheet symbols from sheet to sheet. An entry of
      a symbol and the port or hierarchical label with its name belong together,
      whatever the nets are called (`EcadSheetNets`). `EcadSheetFiles` finds the
      open file that a symbol names, within one opening. The project list of
      KiCad sheets uses it too.
   2. The nearest boards are asked for the net by the pins on any of these
      sheets. So a wire between two sheet symbols, which touches no pin, has its
      place on the board as well.
   3. Sheets that show pins of the net on the board join in, with all sheets that
      their symbols reach.
   4. For the rest, a net with the same name counts, unless its own connections
      prove that it is another one.

   A sheet that a design uses several times is open once and shows the parts of
   its first use. A net that comes from above is marked there for every use, but
   the pins then say nothing about it, and the way up counts only where all uses
   lead to one net. KiCad files state the references of the further uses, so that
   the board finds its nets there too (`EcadNetPins.furtherUsesOf`). They
   count only where the parts of the first use tell nothing. A net of such a sheet
   stands for one net of the board in every use, so that its namesake may belong
   to another use.

   KiCad deletes only the symbol of a sheet and leaves its file in the folder,
   where the parts keep references that other parts may have by now.
   `EcadSheetUses` follows the paths that a KiCad file states for itself from the
   open root sheet through the sheet symbols. Where none of them leads to the file
   any more, its parts prove nothing and its symbols lead nowhere, so that only
   names count. Paths that the open files cannot disprove count as before, and so
   do files older than KiCad 7, which state none.

   Further documents of a project that arrive later take over the selected net and
   part (`AppControllerPcbStateHandlers.selectionsWithLaterDocuments`).
   The drawing and the hit tests of a native KiCad board state the names of the
   file. `EcadPcbNetIdentity` is the one place that turns them into keys.
   `PcbViewRenderer` writes the key to every shape as `data-pcb-net-name`, and a
   hit-test candidate holds it as `netKey` where it differs from the name, which
   the inspector shows.
   A part is selected by its key. The key is the reference as long as one part of
   the board uses it, otherwise the `pcb_component_id`, by the rule that
   `circuitjson-toolkit` and `pcb-scene3d-viewer` share. Rows state a
   `componentKey` only where it is not the reference, and everything the app
   shows, searches, or puts into the BOM is the reference.
   `PcbComponentSelectionModel` answers all questions about keys: it finds the row
   of a key, takes a reference from an older link for the first part that carries
   it, and finds the counterpart of a part in another document. Board and sheet
   are linked by the reference, unless both hold several parts with it.
   A change of the view keeps the open document whenever it can show the view.
   Otherwise `AppControllerDocumentSelection` opens the one that was opened or
   shown last, in the order that `AppControllerRecentDocuments` records: first
   what was opened behind the current view, then what holds the selected part,
   then any other. Documents opened together count alike, so among them
   `DocumentViewCompatibility` still picks designs before libraries and the
   project root before its subfolders. A file the current view cannot show
   leaves the open document in place.
   `EcadPcbPartIdentity` connects the rows with the parts of the native KiCad or
   Altium model, which stand in the same order: it names the part behind a click
   and tells `PcbViewRenderer` and `PcbComponentSelectionMarkerRenderer` which
   footprint of the drawing to light up and to frame.
   `PcbRenderedFootprintBoundsResolver` computes that frame from the drawing: it
   goes through all groups with their transforms and joins the areas of the
   shapes that belong to the part, by a mark of their own or of a group around
   them. Texts do not count. `SvgShapeBoundsResolver` returns the area of one
   shape, and `SvgTagAttributes` reads attributes by their whole name.
   `EcadScene3dComponentKeys` writes the keys into 3D scenes of native Altium
   boards; KiCad and CircuitJSON scenes get them from the viewer.
   On a schematic, `SchematicComponentAreaModel` finds the area of every placed
   symbol. Native files store no size for a symbol, and its stated center is its
   origin, which can lie beside the drawing. The area therefore joins the
   extents of the canonical rows that name the symbol: shapes, images, and pins
   with the length the document states for them. Texts count only for a symbol
   that draws nothing else, and a symbol without any row keeps a small area at
   its origin. A pin that names no symbol counts for the only one of its
   component; a row that could belong to several symbols counts for none, so no
   area spans the sheet. `SchematicComponentHighlightRenderer` stacks the click
   areas from bottom to top: the margins of all symbols, then their drawings,
   each with the smaller symbol on top, and finally the nets. The selection
   frame lies behind the lines of its symbol where the picture draws a
   rectangle for it.
   `SchematicNetHighlightRenderer` places one veil behind all the wires of
   the selected net, in the coordinates of the original sheet. The veil
   leaves clicks to the drawing and disappears with the selection. A
   three-pixel cyan line runs down the center of a six-pixel blue stroke.
   `NetHighlightStyle` supplies both views with the same colors. The veil
   uses the canvas color at 40% opacity in light mode and 58% in dark mode.
8. The app reuses one `CircuitJsonDocumentContext` for canonical or
   source-neutral documents across 2D rendering, interaction, and 3D scene
   preparation. `EcadScene3dService` routes canonical envelopes directly
   through the CircuitJSON adapter; the viewer retains the source format and
   resolves document and session CAD assets. Missing CircuitJSON
   solder-mask-opening flags mean covered copper, while explicit openings are
   exposed. Gerber documents render as fabrication-derived bare
   boards without component bodies. Routed plated slots retain their canonical
   polygon pad extents, pill drill dimensions, and one board-space rotation
   through the shared CircuitJSON hole primitive model. Disjoint Gerber profile
   loops remain separate viewer and export substrates. The edge of a board is
   found in strokes of any order and direction. Ambiguous dark inner
   mechanical geometry becomes a cutout only when it is authored as a region
   or a source-order-continuous closed path. Files that state the profile, as an
   X2 attribute or in a comment, also cut unordered contours and windows that take
   most of the board, and explicit clear geometry remains authoritative. Parser-owned draw-run identifiers preserve move,
   polarity, region, and step-repeat boundaries; non-cutout contours remain
   transparent while the indexed containment tree searches their descendants.
   This topology is resolved by Gerber Toolkit before
   the app passes the canonical CircuitJSON document to the viewer. The local 3D runtime resolves embedded
   STEP payloads from the normalized PCB model first, then accepts companion
   STEP/STP, WRL/VRML, GLB/GLTF, STL, OBJ, or 3MF assets from the canonical
   document, active session, or hosted Git project folder. The viewer attaches
   safe project-relative GLTF BIN, OBJ MTL, and WRL texture resources directly,
   finds the `.mtl` file of an OBJ model by its `mtllib` line for boards of every
   format,
   and keys model/group/request caches by exact source identity, so equal
   basenames in different folders cannot collide. If several model entries of a
   part lead to one file, the one that agrees best with its place counts, and an
   entry found by its file name only does not count beside one found in its
   folder. Session assets hold their file name and their path apart, also for
   files of archives, so models are found alike however a project was opened.
   Trislate resolves surface colors during STEP import. Each body in a compound
   keeps its own color even if a later record sets a shared color. The viewer
   applies face colors over that base color.
   Downloaded format substitutes
   keep the exact authored model path as an explicit asset alias, and
   missing-model lookup caches are scoped to one parsed document so equal model
   names cannot leak across projects. Downloaded assets carry an opaque
   document identity through state snapshots; project and local assets belong to
   the boards that they were opened with (see
   [Several Projects in One Session](#several-projects-in-one-session)). URL
   paths remain case-sensitive, and same-path assets
   with conflicting source or payload provenance remain separate. Failed or
   empty lookups are evicted for a later retry. No URL-backed model is loaded
   unless missing-model search or an export caller supplies an explicit fetch
   policy. Before each lookup the app checks embedded, project and user files.
   An unambiguous library folder or loose file also takes precedence over a
   previous download. This prevents a search alias from hiding an original
   supplied later. Each distinct model on a footprint is checked separately.
   Unplated drill footprints without contacts or models are skipped.
   For standard KiCad paths the app queries the official GitLab repository
   for the latest stable tag matching the referenced major version. It tries
   the authored filename at that revision and on master before another
   format or a close match from the paginated directory. Legacy VRML paths
   can also use the last library series with WRL files. A transport failure
   does not establish that the original file is absent. Generic component
   searches use the same-origin `/api/component-source/*` proxy. Whole-board assembly export reuses the same
   scene-description and model-resolution path, then writes mesh-derived STEP
   B-rep, WRL, GLTF, or GLB geometry for the board substrate, copper,
   silkscreen, pads, vias, resolved component models, bodies that the board file
   describes itself, and fallback bodies for unresolved models; mesh imports preserve translucent material alpha, vertex
   colors, colors, pictures, and units of 3MF files, and OBJ sidecar materials, and GLTF/GLB exports attach pictures of the top
   and bottom of the board as board-face textures.
   Copper of both outer sides has bodies, and so have the shapes that KiCad boards and
   parts draw on copper, which arrive as traces and copper areas: `kicad-toolkit` splits
   dashed lines, dimensions, and barcodes on copper and on the silkscreen into their lines and
   bars. The board is one solid body, so copper of inner
   layers is left out, and the pictures of the board hide it as well.
   Bodies may have faces with notches. The writers split them where a format holds triangles or
   expects convex faces (GLTF, GLB, WRL, large STEP files), STEP solids keep them whole.
   Lines whose ends meet are one body, on copper and on the silkscreen, with the name of
   their first piece. GLTF and GLB files hold equal corners of a body once.
   Only GLB requests `separateCopperSurfaces` from the assembly builder. Outward
   from the pours, tracks, arcs and copper text rise by 6.35 µm and pads by
   12.7 µm. Via plating moves up to 6.35 µm towards its drill axis. STEP, WRL
   and JSON glTF keep the original copper dimensions.
   Texts have the strokes of the 3D view as bodies. GLTF and GLB exports leave them out on
   sides with a picture, which shows them already. Texts on the copper of Altium boards
   belong to the copper in the board view, so the pictures show them in its color.
   Inverted texts of Altium boards state their filled area and the place of every line in
   the scene as `invertedArea`. `altium-toolkit` calculates it as for the board view, and
   the 3D view and the exports use it as it is, so all of them show the same.
   Assembly meshes hold linear colors, whatever their source states, and the WRL and
   STEP writers turn them into display colors.
   `PcbAssemblyBoardTextureRenderer` takes the drawing of the PCB view,
   `EcadPcbPictureFrame` tells where the board lies in it for each source,
   `PcbBoardArtworkMarkup` cuts it to the area of the board, and
   `PcbBoardArtworkRasterizer` draws it as PNG in the browser, because glTF knows
   neither SVG nor HTML. The page reads drawings as HTML, so `SvgXmlWriter` writes them as
   well-formed XML first. `SvgMarkupScanner` finds the elements of a drawing by walking
   forward, because drawings of large boards exceed what a regular expression can hold.
   The colors come from `PcbBoardArtworkStyles`, not from the
   theme of the page. Without a canvas the board stays plain and the export reports
   `board_artwork_unavailable`. The viewer's raw-model ZIP path preserves all
   source formats, including 3MF, without converting them.
9. `WebMcpRuntimeLoader` preserves a usable native `document.modelContext` directly, importing `@mcp-b/global` with same-origin tab and iframe transports only when native registration is unavailable; `WebMcpAdapter` then registers read-only tools, awaits registration completion, and counts registration failures before startup continues; those tools query the current `AppState` snapshot, dispatch loaded documents to the matching toolkit query service, produce review/audit/search/diagnostic/cross-reference summaries, emit privacy-safe method-usage analytics, and never read local paths directly
10. SPICE simulation callers use `SpiceSimulationWorkerClient`, which posts netlist text to `spice-simulation.worker.mjs`; the worker delegates compatibility preprocessing, compatibility diagnostics, requested-plot diagnostics, and CircuitJSON transient graph shaping to `circuitjson-toolkit`, then returns complete simulation CircuitJSON, graph-only elements, graph summaries, and diagnostics without network access
11. The static build resolves `three` and `three/addons/` through the same
    import map as the local server. `StaticDeployBuilder` stages the renderer,
    controls, model loaders and their dependencies, including the geometry
    utilities used by the 3MF loader. The bundled add-ons share the renderer's
    Three.js classes.
    Altium overlay stroke text carries a board-relative rotation. The viewer
    mirrors glyphs around their insertion point before applying that rotation
    on either board face. Single-line stroke strings can also supply their native
    glyph span for placement along that baseline.

## Drawing sheets in the schematic viewer

The viewer stores the drawing sheet preference locally under
`ecadforge.drawingSheet`. In automatic mode an Altium import uses a blank
drawing sheet, as in the KiCad schematic editor. A KiCad schematic uses the
worksheet selected by its project or the standard KiCad sheet. Source mode
honours the Altium border and title block flags independently. Empty mode
suppresses the generated layout for either format. All three modes keep the
source drawing, page size, selection and viewport.

The parser worker receives the same preference as the mounted viewer. The
prepared drawing, hit targets and rendered SVG are cached by document and
resolved layout. Switching modes needs no second file read. The toolkit
renders the layout before selection overlays are attached.

A project can select a relative or relocated worksheet, or a worksheet
embedded in the root schematic. The project loader resolves the root even
when a child opens first. KiCad's Zstandard data is verified and decoded
by the toolkit with an 8 MiB uncompressed limit. Blank worksheets stay
blank. Missing or invalid references produce a warning and the standard sheet.

For a hosted Git project, a relative worksheet may live above the selected
project directory within the same repository and revision. The normal Git
file fetcher also handles Git LFS. A standalone schematic link never fetches
other project files. External paths and URLs in documents do not give
permission to access the host filesystem or contact another site.

Settings lets the user explicitly choose a local file or load a direct HTTPS
link. This browser request needs CORS permission from the source, omits
credentials and referrer, rejects redirects and is limited to 16 MiB and
30 seconds. The browser does not proxy the request through the application
server. A failed replacement retains the previous layout. Changing or
resetting the choice cancels a pending download.

The manual choice belongs to the current opening and project, or to the
standalone sheet. Closing the project clears it. Neither the file nor its
address is written to persistent storage. The parsed worksheet is a separate
render option. The drawing cache distinguishes templates by object identity
so reloading an edited file with the same name replaces the previous drawing.
The hidden mode takes precedence over all templates.

## Several Projects in One Session

What somebody opens stays open until the start page is shown again, and projects use
the same names for different files. KiCad projects keep their 3D models in folders of the
same name, and every Altium board calls its first embedded model `Models/0`. A name or a
path alone therefore never tells which file is meant.

- `AppController` numbers the steps in which something is opened: chosen or dropped files,
  a folder, a sample, or a Git project with all its parts that load later. A document
  keeps the number of its step as `opening`, a companion file as `openings`, because an
  equal file can come with several projects.
- `OpenedFiles` tells which companion files and which other documents belong to a
  document. What was opened together with boards belongs to these boards. What was opened
  without a board serves every board, such as a folder of 3D models, a library, or a sheet
  that is added later. A document that was opened without a board works with everything
  that is open.
- Files near the document in the folder tree come first, because one step can bring several
  projects, for example two archives. A file that was opened with the board takes the
  place of a shared one with the same path.
- The 3D view, the scene that is prepared ahead of it, the search for missing models, and
  both exports take their files from `OpenedFiles`, so they show the same models. A board
  that was opened later without its models does not get those of another project. They are
  missing then, and the export says so.
- The sidebar takes the values of the parts of a board from `OpenedFiles`, too: from the
  sheets and parts lists of its design, and then from the board. Another board states none.
- New files reach the state together with the documents of their step, with
  `AppState.stage()`. Until then they would count as files without a board.
- Both exports read their models with `ExportModelMeshLoader`. It keeps one loader for the
  whole session, so a second export of a board is fast. The loader knows a model by its
  content, so names do not matter. The start page releases it, and an export that is still
  running keeps it until the end. An export with settings for downloads has a loader of its
  own.

## Export of a Single Part

The inspector of the 3D view exports the selected part for KiCad, for Altium, or
as CircuitJSON. `SelectedPartExportService` builds the archive from the
CircuitJSON rows of all open documents of the design, because the board holds the
footprint and the sheets hold the symbol.

- `SelectedPartRows` finds the part by its reference, since a board and its
  sheets are documents of their own whose ids never match. Sheets that clearly
  draw another part under this reference are left out first. When several others
  draw it, the one nearest to the board in the folder tree decides. Units on other
  sheets of the project belong to the part when they have the same library name and
  bring pins of their own. Without a sheet, the export is that of a board that is
  open alone. The same holds the other way round: a part that is selected on a sheet
  gets no footprint from a board on which the reference names another part.
  A key can also be the id of a row. Of several footprints with one reference, the
  reference names the first and the id any of them.
- A design may show a sheet several times. Its file names only one of the uses, or none
  of them, so the parts of the others have references that no sheet draws. For these,
  `SelectedPartRows` asks for the symbol that the board names. `EcadSymbolIds` reads the
  ids: KiCad boards state them in the `path` of a footprint and Altium boards as its
  source unique id, and sheets state one for each symbol. The reference under which the
  sheet draws this symbol leads to its other units. `SelectedPartReferenceRows` then
  writes the reference of the part into the rows of the symbol. The reference always goes
  first: a copied footprint keeps the id of the part that it was copied from.
- `EcadDocumentDistance` rates how near a document is to the board: the format, the
  folders between them, and the bare name of the file. Copies of a design hold the same
  symbols, so only their place and name tell them apart.
- `EcadDesignMatch` tells whether a reference clearly names different parts on a board
  and on a sheet. Every design has a `U1`, and a sheet that was opened on its own serves
  every board, so the reference alone proves nothing. `EcadPartFacts` reads from both
  what they state about their parts: the unique ids of the symbols, which boards of
  Altium and KiCad name for each part, values, names of footprints, and the numbers of
  pins and pads. `EcadPartValue` compares values that are
  written differently, such as `100n` and `0.1uF 50V`. What a document does not state
  counts neither for nor against the sheet.
    - A part whose unique id is the same on both is always the same part.
    - On a KiCad sheet that its design shows no more, as `EcadSheetUses` tells, all other
      parts are other ones, however alike they look: the design has given their references
      away. Such a sheet draws a part of the board only while no other sheet does. Its own
      parts can still be selected and exported.
    - A part is another one when fewer than half of its pins have a pad and neither id,
      value, nor footprint agree, but at least one of them differs. This holds within one
      design, too, because a sheet can be newer than the board.
    - In all other cases the documents decide, not the part, which often proves little: a
      value may have changed, and two pins fit every resistor. Board and sheet show one
      design when at least as many of their shared parts agree in one of the three names
      as differ in all that are known. Then the sheet stays.
    - Otherwise doubts count, and two of them leave the sheet out. One doubt each: the ids,
      the values, or the footprints of most shared parts differ; parts with a pin that has
      no pad are at least as many as parts with more than two pins that all have one; the
      board lacks more than half of the parts of the sheet; both come from different
      software; the sheet lies nearer to another board that `OpenedFiles` lists with them.
      A sheet in the folder of the board has one doubt less. The doubt about the pins is
      enough on its own for a part of which fewer than half of the pins have a pad.
    - The sidebar asks the same class before it shows the value that a sheet states for a
      part of a board. `EcadValueSources` puts the documents in order, the nearest one
      first, and leaves out sheets that lie farther away than one that draws the part. So
      two versions of a design in one folder keep their own values, whichever was opened
      first.
- `SelectedPartCanonicalResolver` names the part. The files are called after the
  footprint, or else after the symbol: its entry in a library, its reference on a
  sheet. `ftype` states a kind that many parts share, so it names no file.
- `SelectedPartCircuitJson` joins the rows of footprint and symbol into one valid
  CircuitJSON document and connects pins and pads by their number.
  `SelectedPartBoardRows` prepares the footprint for that: unplated holes are no
  pins, and pins that share an id although their numbers differ get ids of their
  own.
- `SelectedPartBoard` lets the footprint state its board, as `source_board` of its
  `pcb_component`: the number of copper layers (`num_layers`), the `thickness`, and the
  numbers that Altium gives to the layers (`altium_copper_layer_ids`), as far as the
  `pcb_board` tells them. Rows name inner layers by their place, and 3D models count
  their height from the middle of the board, so a part that is opened without its board
  needs these facts. It gets no `pcb_board`, which would need an outline. A document that
  has a board uses the facts of the board.
- `SelectedPartLibraryRows` lays the footprint out as in a library: at 0/0, not
  turned, on the top side. The rows count as CircuitJSON does, or as the caller
  asks.
- `SelectedPartKicadRowsExporter` hands the rows to the project exporter of
  `kicad-toolkit`, which reads them the way the software of the document counts.
  They are laid out in the same way, also when the board and the sheet of a part
  come from different software. `SelectedPartAltiumRowsExporter` and `SelectedPartAltiumSymbol`
  bring them into the form that the library writer of `altium-toolkit` takes, which
  since 1.4.57 writes files that Altium Designer opens. Slots count their angle from
  the pad there, not from the footprint, and `SelectedPartAltiumTextAnchor` tells
  which point of a text its place states. Designator and value become places for
  those of the next placed part, so an exported library never says `U1`.
  `SelectedPartModelRows` finds the 3D models of a footprint for both exports, and
  `SelectedPartAltiumModels` converts their places: KiCad counts the angles of
  models clockwise, Altium Designer counter-clockwise. A
  symbol that is turned or mirrored on its sheet is exported as it is drawn
  there, in pieces side by side when it has several units.
- `SelectedPartModelAssets` finds the file of a 3D model by the path that agrees furthest
  from its end, since files in several folders can share a name. Files that the document
  carries come first.
- `SelectedPartLeftoverModels` leaves out model rows that remained from an earlier version
  of a footprint, before any format is written. `CircuitJsonLeftoverModelRows` of
  `pcb-scene3d-viewer` holds the rule, so a part shows the same models as in 3D.
- `SelectedPartModelMaterials` puts the `.mtl` files of an OBJ model beside every copy of it
  in the archive. The `mtllib` line only changes when it states another folder, or when two
  different files would get the same name. All other bytes of the model stay as they are.
- `SelectedPartRowConventions` knows how rows count. CircuitJSON counts `y` up.
  `kicad-toolkit` and `altium-toolkit` keep the direction, the unit, and the
  angles of their files instead, where `y` counts down, and name the source in
  `software_used_string`. Rows of any other software are read the way CircuitJSON
  defines them.
- `EcadDocumentSummary` states the size of a schematic sheet in millimeters. It takes the
  sheet row, or the native sheet of toolkits that write no such row, and converts the size
  with the unit from `SelectedPartRowConventions`.
- The drawing of a board that counts `y` up is turned over, and states in
  `data-pcb-y-sum` how to get back to the board. `PcbDrawingFrame` converts points and
  areas. Hits, measurements, and net data stay in board coordinates; clicks, the
  pictures of `EcadPcbPictureFrame`, and `PcbBoardFrame` go through it. The 3D view and the assembly export take the
  direction from the same frame of `pcb-scene3d-viewer`.
- Measured points are millimeters of the board model for every format and side.
  `PcbBoardFrame` says where they lie in the drawing: CircuitJSON drawings turn `y`
  over, Gerber and the bottom of KiCad boards turn a group of the drawing over, and
  native Altium drawings count in mils and mirror the bottom around the outline. The
  marks, snap points, zoom targets, and clippings of the measuring tool go through it,
  and so do clicks, taps, and hovering. Hit tests expect board points in the unit of the
  drawing, which `toBoardUnits` returns.
- A click on a file of a Gerber package in the project sidebar shows this file alone.
  `AppViewGerberRenderSelectionStore` keeps the chosen files of every document: a click
  replaces them, Ctrl or Cmd adds or removes a file, and a second click on the only chosen
  one leads back to the whole board. `PcbGerberFileChoice` holds the choice of the shown
  board and names the side that the files belong to, to which the board then turns. Files
  that belong to both sides keep the shown one.
- `gerber-toolkit` fits every drawing to its own shapes. `PcbGerberFileSection` widens the
  section of single files by that of the whole board, so all files show up in one size and
  at one place, and `PcbViewportPreservation` carries a zoomed section over by its place on
  the board. The layer list shows and hides layers of the whole board, so its switches and
  presets lead back from chosen files. When only layers stay visible that the drawing of the
  board leaves out, such as solder masks and paste, `PcbViewGerberLayerSelection` draws
  their files.
- The role and the side of a Gerber file come from `gerber-toolkit`, which reads the X2 file
  function first and the file name otherwise. `EcadGerberFabrication` finds these layers in
  parsed documents, where they lie under `extensions.gerber.native`. Drill files hold holes
  and slots there, no matter whether they are in the Excellon or in the Gerber format. A
  milled arc is a row of slots in both. Every hole states whether it is plated, because one
  file may hold both kinds. `GerberDrillLayerNames` gives the files the shortest names that
  tell them apart.
- `gerber-toolkit` resolves the commands with which Excellon files state holes in short, such
  as rows, moved zero points, relative places, and repeated patterns. Numbers without a decimal
  point get the digits that the file states, or else the usual ones of its unit. The app only
  gets the holes. Holes that only the machine knows, such as those of drilled texts, are missing, and
  the parser reports this among the `diagnostics` of the document, which the view
  `Diagnostics` lists.
- `gerber-toolkit` compares the exact shapes of copper and solder mask. Pads, tracks, areas,
  and vias state in the 3D scene and in the drawing whether they are bare. The app adds
  nothing to this. Rows of slots overlap, which `pcb-scene3d-viewer` cuts as one opening.
- A hole takes nothing but itself out of the copper of a Gerber file, whether the file flashes
  its pads or draws them with strokes. In 3D scenes, `gerber-toolkit` names the holes in a stroke
  that is the copper around them (`holes` of tracks and arcs), and `pcb-scene3d-viewer` cuts them
  out in the view and in exported boards. Tracks that end in a flashed pad stop in front of its
  hole instead. A plated slot in drawn copper has a pad without sizes, which says with
  `barrelOnly` that the wall of the slot is copper.
- Exported boards leave every hole open, whatever lies over it. `pcb-scene3d-viewer` cuts the
  holes and cutouts of a scene out of all copper, silkscreen, solder paste, and texts, for boards
  of every source format. The app adds nothing to this.
- `pcb-scene3d-viewer` counts the angle of a slot from the board, for all formats. Altium files
  count it from the pad, so `altium-toolkit` adds the angle of the pad in its 3D scenes. The
  native document keeps the angle of the file.
- A clear shape of a Gerber file erases what the file has drawn before it. The drawing does
  this with masks. For 3D scenes and exported boards, `gerber-toolkit` cuts every shape by the
  clear ones that come after it, on copper and on the silkscreen. Pieces of a line or an arc say
  so, and `pcb-scene3d-viewer` draws them as wide as whole lines. Flashes of the silkscreen,
  such as the dots at pin 1, are strokes and areas of the scene. Areas can get thousands of
  holes this way, which the viewer connects with their outline by an index.
- The drawing of a Gerber file has the classes that `PcbObjectOpacityCssRenderer` fades and
  hides: those of copper and holes at their shapes, and those of silkscreen, solder mask,
  paste, and fabrication at their layers. The hit test gets the hidden layers and objects as
  well, so clicks and hovering reach nothing that is hidden.
- Every shape on an Altium board states the layer that it lies on, by the number and the
  name that the board gives it, from both sides. A hidden layer takes exactly these shapes
  along, whether or not the file lists the stack of the board, and the hit test passes over
  the items of the same layer. `PcbViewRenderer` hides whole groups of copper only on boards
  whose layers have no number, because the groups of Altium drawings hold several layers.
- A text in an outline font on an Altium board states its font, size, and weight as attributes, as
  they stand in the file. Every rule of a style sheet wins over an attribute, and `.pcb-text` in
  `20-viewer.css` makes texts in stroke fonts and the captions of barcodes bold. So
  `altium-toolkit` writes the weight into the style of the text as well, which wins over rules.
  Programs that open a saved clipping understand this too, while Inkscape skips a rule with
  `:not([font-weight])`. The library finds the font that comes with a board by its name and takes
  the size of the letters from it, for the drawing as well as for the 3D scene. The field of the
  name can hold the rest of a longer name, so since 1.4.105 the name ends at the first zero
  character.
- Browsers move pairs of letters such as `AV` closer together, Altium Designer does not. The
  drawing turns this off in the style of the text. In 3D, `pcb-scene3d-viewer` does so on its
  canvas since 2.2.25 and adds up the widths of the single letters, so both views show a text in
  the same width.
- An object can follow several sliders: a line of the silkscreen that belongs to a part follows
  the one of the silkscreen and the one of the parts. `PcbObjectSelectors` knows by which marks
  and classes the drawings of all formats tell the objects of a slider apart, and
  `PcbObjectOpacityCssRenderer` writes one set of rules per slider. All of them weigh the same,
  and those of the lowest slider come last, so the lowest slider counts. A hole can lie in the
  group of its pad or via, which fades as a whole. If both are lowered, further rules leave the
  hole only what the group has not taken yet, so the lowest slider counts there as well.
- KiCad and Altium drawings mark every object with the side of its part (`data-component-side`)
  and with what its layer is for (`data-layer-role`). Only the outermost element of an object
  carries marks, so nothing fades twice. An area that KiCad fills beside the copper is a drawing
  of its layer with the class `pcb-drawing--zone`, by which the slider of the zones reaches it
  as well, as in KiCad. Shapes that a KiCad board draws on copper name their slider in
  `data-pcb-objects`: that of the zones if they are filled, that of the tracks otherwise.
- The shapes of a CircuitJSON drawing name all of their sliders in `data-pcb-objects`. Those with
  a single slider that their class tells go without it: pads and tracks without a part, the
  board, and the rats nest. The group of a drilled pad has the marks of the pad, so the pad fades
  together with its hole.
  `PcbObjectCategories` of `circuitjson-toolkit` finds the categories. Clicks on these boards and
  the measured areas of all formats use the same class, so they agree with the drawing.
- A slider leaves an object a share of the strength that it has without sliders. Many shapes are
  translucent on their own, so the style sheet repeats this opacity in `--pcb-own-opacity`, and
  the rules of `SvgFadeCss` multiply by it. The plain share stands in front, for programs that
  know no variables. `PcbDrawingPageStyles` replaces all variables of an exported drawing except
  this one, which differs from shape to shape. A rule of the style sheet that makes shapes of a
  board translucent has to state the variable as well.
- While a slider moves, `PcbObjectOpacityPreviewScheduler` lays rules of
  `PcbObjectOpacityCssRenderer.renderPreview` over the stored ones. They know the values of
  the other sliders, and they show what a stored value of 0 % has hidden.
- `PcbObjectVisibilityModel.resolveInvisibleKeys` names the objects whose slider stands at
  0 %. `PcbViewController` hands them to hit tests and to the measured area, for boards of
  every format. The sliders for parts name a side, which the hit tests of KiCad and Altium
  boards do not know: `EcadPcbHiddenParts` leaves the parts of a hidden side out, together with
  their pads, since the drawing hides a part with all that belongs to it. Only drawings of
  Gerber files keep showing it, because their shapes do not tell the side of a part, so clicks
  and measured areas keep it there as well.
- Every pad of a Gerber drawing is one element, also when its file puts it together from
  several shapes. So a pad needs no rules for its parts, and it is as translucent as a pad
  in one piece. The block of a panel is no pad, but the shapes in it are pads and tracks.
- The drawing of a schematic that counts `y` up states `data-schematic-y-sum` in the
  same way. `SchematicDrawingFrame` hands the click areas, the selection frame, and the
  nets the rows at their drawn places, which `circuitjson-toolkit` computes with the
  code that also draws the sheet. Links name components and nets, and zoom follows the
  drawn frame, so both need no conversion.
- `SchematicSelectionScale` derives the margins of selection frames and click areas
  from the sheet: its text height, the distance between pins, and the size of its
  symbols. CircuitJSON fixes no scale for schematics, so a margin in fixed units would
  cover the neighbors of a part on sheets with small units. Sheets with texts of
  1.25 units or more, as KiCad and Altium write them, keep the full margins.
- `EcadEmbeddedModelAssets` lists the STEP files that an Altium board carries,
  under the names that the 3D model rows of `altium-toolkit` state. They come
  before the companion files of the session, and `EcadMissingModelSearchService`
  asks no online source for them. Altium turns a footprint over around the other
  axis than KiCad, so models on the bottom side are turned by half a turn to stay
  on their pads.
- `SelectedPartResolver` and `SelectedPartKicadExportAdapter` serve parsed
  documents without CircuitJSON rows, which the app itself no longer opens.

`SelectedPartDiagnostics` lists what the open documents do not state. The
warnings are part of `manifest.json` in the archive. The status message names the
first four of them, because the files look complete without that, and counts all
others.

| Code                                       | Meaning                                                                           |
| ------------------------------------------ | --------------------------------------------------------------------------------- |
| `selected_part_pads_unavailable`           | No pads were read from the open board, as from Altium boards in the ASCII format. |
| `selected_part_symbol_generated`           | No open sheet shows the part. Its symbol is a box with the pins of the footprint. |
| `selected_part_symbol_unavailable`         | The same for CircuitJSON, which gets no symbol then.                              |
| `selected_part_pads_without_number`        | The sheet draws pins, but the board names none of the pads.                       |
| `selected_part_pins_without_number`        | The sheet states no number for the named pins. They stay without one.             |
| `selected_part_pins_without_pad`           | The footprint has no pads with the numbers of the listed pins.                    |
| `selected_part_symbol_picture_unavailable` | The symbol shows pictures, which stay behind.                                     |

Since 1.4.53 `altium-toolkit` states the names of pads and the side they lie on,
so parts from Altium boards need no rules of their own. Since 1.4.54 its rows also
state the net of every pad and via, all texts, and the embedded 3D models.

## Self-Adjusting Render Propagation

The render path applies the dynamic-dependence and change-propagation model
from the self-adjusting-computation literature at an app-owned granularity.
`AppState` is the mutator and `AppViewRenderGraph` consumes the shared
`circuitjson-toolkit` self-adjusting core.
The first render builds traces from actual snapshot reads. Later state events
use changed-root reader lists to skip unrelated stages without scanning their
dependencies. Potentially affected stages compare only previously observed
values, structure, presence, and atomic identities before deciding whether to
re-execute.

Stage order is fixed because DOM writes are observable. Within each stage,
dynamic branching determines the current trace: a successful re-execution
removes the previous reverse edges and installs the new ones. Failed or async
computations cannot replace a successful trace. Named traces replace rather
than accumulate history, and can be forgotten or cleared explicitly, bounding
runtime storage by the active render graph.

The selective boundary deliberately treats prepared ECAD documents and opaque
document scopes as atomic. They are immutable identity-bearing inputs owned by
the parser/toolkit layer, where proxy traversal would break native receivers
or `WeakMap` caches and would add first-run work disproportionate to UI state
changes. Tests compare propagated outputs with fresh runtime execution across
value, structural, deletion, and control-flow changes.

The persistent `pcb-scene3d-viewer` runtime applies the same shared core to
ordered render-group and per-component visibility effects. Toggle fields are
fine-grained modifiables; revision roots conservatively represent structural
changes inside atomic maps and sets. Copper-only changes can therefore reuse
component visibility, while selection or hidden-component changes can reuse
render-group visibility. Parser toolkits retain format-owned one-shot parsing
and expose the canonical runtime by identity for future editable input models.

The viewer distinguishes metal connector shells from their contacts using
connected faces around an insulating insert. It can assign the satin finish
of a shield to just part of a draw group. The app passes model colors and
placement data through unchanged for both Altium and KiCad.

The same runtime finds the component under the mouse, at most once per frame,
and marks the canvas with `is-over-component` while a click would select one.
The app only owns the matching cursor rule in `src/styles/30-scene3d.css`.

`AppViewScene3dPanelController` passes the selected component with
`{ center: true }` to a scene that is already mounted. The package moves the
view only when that component was not selected yet, so repeated renders and
clicks in the scene leave the camera alone.

## WebMCP

The WebMCP layer is loaded by `src/main.mjs` after the controller is created.
`WebMcpRuntimeLoader` first checks for a callable
`document.modelContext.registerTool` and leaves that context untouched. Only
when registration is unavailable does it configure and import `@mcp-b/global`,
with tab and iframe transports restricted to the current page origin. Native
browsers use native WebMCP clients; MCP-B transports are installed only on the
fallback path. This prevents the packaged bridge from replacing newer browser
schema, execution, annotation, and cancellation contracts. If the package fails
to load, the viewer continues normally and WebMCP tool registration is skipped.

The app shell provides the production WebMCP origin-trial token for
`https://ecadforge.app/`. Local server responses and generated Apache deploys
set `Origin-Agent-Cluster: ?1` and `Permissions-Policy: tools=(self)`, matching
Chrome's document-scoped WebMCP and default same-origin tools policy.

Registered tools operate only on loaded session documents. `design` arguments
can target `active`, a loaded document id, an exact loaded file name, or an
unambiguous loaded file base name. Current WebMCP browsers receive object-form
tool descriptors with `execute` handlers, `readOnlyHint: true`,
`consequentialHint: false`, and `untrustedContentHint: true` annotations.
The adapter awaits registration promises returned by the
browser/runtime so cross-document publication errors are reported through
registration analytics. Older positional browser APIs remain supported with
MCP-style JSON text results.

Object-form execution options are a separate call context: the adapter forwards
`execute(input, { signal })` through the registry to the app service. Genuine
pre-aborted signals fail at that synchronous boundary before app inspection or
selected-toolkit dispatch starts; JSON input, frozen toolkit contracts, and
existing return shapes remain unchanged.

The app WebMCP service owns session selection, source-format dispatch, bounded
list response shaping, design review, audit issue generation, BOM/component
search, compact net and pin summaries, focused diagnostics, BOM-to-PCB
comparison, schematic-to-PCB net cross-reference summaries, PCB placement/net
inspection, design-rule summaries, and fabrication-readiness checks. The
toolkit query services derive compact netlists from normalized schematic nets,
schematic/PCB component records, and BOM rows. PCB-only documents can still
provide component metadata, board summaries, design rules, and fabrication
signals when present, but schematic connectivity tools return a clear error if
schematic connectivity is unavailable.

## Names of Clicked Objects

- KiCad and Altium boards state what an object is as `type`, CircuitJSON boards as `kind`, and
  Gerber files only name its shape. `src/ui/PcbCandidateKind.mjs` turns all of them into one word,
  such as `pad`, `track`, or `hole`. CircuitJSON boards treat every element with a hole like a via:
  a plated hole with copper around it is a pad, and all other holes are drill holes.
- `PcbInteractionCandidatePolicy` decides with this word what a click can reach,
  `PcbViewportToolbarController` whether the pointer has moved to another object, and
  `ViewerSidebarInteractionInspectorRenderer` how the sidebar calls it. Kinds without a text in the
  catalogs keep their own words.
- A line of an Altium board is a track if the number of its layer is one of copper. The names of the
  layers do not count, because a board can choose them freely.
- The sidebar gets copies of the clicked objects when it is drawn again. It finds the row to mark by
  the kind, part, and net of the chosen object, which is always the first with these three.

## Interface Text

- `src/i18n/<locale>.json` holds every interface text in English, German,
  Spanish, French, Brazilian Portuguese, Vietnamese, and Simplified Chinese.
  `src/I18n.mjs` loads the catalog of the chosen language.
- `src/ui/UiText.mjs` and `src/AppControllerMessages.mjs` keep the English
  texts as fallback for the time before a catalog has loaded and for tests.
  Every fallback key is in every catalog with the same `{name}` placeholders,
  and `en.json` has the same English text.
- Renderers and controllers get a `translate(key)` function for every text the
  app writes itself. `UiText.format` fills placeholders, and
  `UiText.formatCount` chooses the `One` key for a count of one and the `Other`
  key for any other count.
- An open 3D scene stays mounted when the language changes. Its shell names the
  key of every text in the attribute `data-scene-3d-i18n`, and
  `src/ui/AppViewScene3dPanelController.mjs` calls `refreshTexts()` of
  `pcb-scene3d-viewer` when the page has another language than at the last
  rendering. Texts that the app adds to the shell use
  `PcbScene3dTextBinding.attribute()` instead of `data-i18n`, because a scene
  behind another tab is not part of the page.
- Export services describe their progress with a `phase` and, for the 3D
  geometry, a `stage` with `completed` and `total` counts.
  `src/ui/PcbAssemblyExportProgressText.mjs` turns this into text of the chosen
  language and keeps the English text of the service for a phase or stage it
  does not know.
- Names from design files, layer names from the file format, and technical
  messages of parsers and exporters stay as they are.

## Styling

- `src/style.css` is the stylesheet entrypoint
- `src/styles/00-core.css` defines theme tokens
- `src/styles/10-layout.css` defines shell/layout primitives
- `src/styles/20-viewer.css` defines viewer-specific presentation
- `src/styles/24-viewer-sidebar-resize.css` defines the handle that sets the
  sidebar width
- `src/styles/25-kicad-pcb.css` colors the board drawings of the toolkits, also the
  keepouts. A keepout is one element for all of its layers, so
  `PcbKeepoutLayerSelectors` hides it only when none of them is shown. The type of
  a pad decides where it lies, not the element that draws it: drilled pads go
  through the board, all others belong to one side.
  `PcbLayerVisibilityCssRenderer` writes the rules for hidden layers
- `src/styles/28-viewer-fullscreen.css` defines the fullscreen button and layout
- `src/styles/30-scene3d.css` defines interactive 3D viewer presentation
- `src/styles/31-scene3d-controls-toggle.css` defines the buttons for the 3D
  sidebar and the layout without it
- `src/styles/32-viewer-small-windows.css` keeps the drawing usable in low
  windows: where the page around it leaves less room than the drawing needs, the
  page becomes longer than the window and scrolls
- `src/styles/66-focus.css` marks keyboard focus on text with an underline
  and on controls with a bottom line. Hidden inputs pass that indication to
  the visible labels for opening files and switching themes.
- Layer rows use the color swatch and name alongside an eye button. Both the
  name and the eye toggle the same visibility state.
- `src/styles/60-foundations.css` defines the light and dark colors, shared controls and page chrome.
- `src/styles/61-workspace.css`, `62-inspector.css` and `63-drawing.css` arrange
  the tabs, inspector and document views. Small screens stack the inspector
  below the drawing. The current file appears beside the tabs when space allows.
- `src/styles/64-start.css` keeps the project controls and preview switcher
  in place. `65-preview.css` gives the cover and live views the same uncluttered
  drawing area. Small screens place it below the project controls.
  `LoadActivityIndicator` shows folder discovery in the intake area until
  the loading panel or viewer takes over.
- `HeroPreviewDemoLoader` supplies the same KiCad project to all five previews.
  The first 3D selection loads the sample's local model archive. The controller
  caches the models and passes them to the scene alongside the original board.
  Only this controller requests a dark board and copper tracks via
  `boardColors`. The library applies those colors to the generated materials
  on both faces, including separate board contours. The rest of the app
  uses the original board materials. Version 2.1.9 of `pcb-scene3d-viewer`
  adds this option without changing the model data used for export.
  Leaving 3D cancels pending work and disposes the scene. The full demo opens
  the archive through the project parser. User projects keep their own assets.
- The empty viewer takes no space while the home page is visible.
  `npm run sync:structured-data` also refreshes the initial labels in
  `src/index.html` from the locale files. Both the initial page and the full
  app use `LocalePreference` to select the language. Run the sync after editing
  a landing page translation.

### Interface icons

The home page includes the SVG symbols directly in `src/index.html`. The
browser can draw the icons before the application modules load. Each icon
uses a 24-unit view box, rounded strokes and the foreground color of the
surrounding control. Static controls and `UiIcon.render(name, classes, size)`
use local `#ui-icon-…` references. The control provides the accessible name,
focus handling and state such as `aria-sort`. The view tabs use an underline
for keyboard focus and the same type weight in all states.

Choose an outline from [Tabler Icons](https://tabler.io/icons), add its name
to `scripts/UiIconSprite.mjs`, run `npm run sync:icons` and commit the updated
`src/index.html` and generated masks in `src/styles/01-icon-masks.css` and
`src/styles/51-legal-dialog.css`. The masks reuse the paths for native
controls, the 3D inspector and the legal dialog on standalone pages.
The generator includes the upstream MIT notice. The PCB and German flag
are custom artwork on the same grid. Only the flag keeps fixed colors.
The Tabler package is a development dependency.

## Server Endpoints

- `GET /`, `/demo/kicad`, `/demo/altium`, and supported query variants return the app shell and are resolved by browser startup logic; `view=`, `document=`, `component=`, and `net=` restore the active tab, loaded file path, selected component, and selected net when present. `net=` holds the key of the net, and the name in the file works as well
- `GET /altium-pcbdoc-viewer`, `/altium-schdoc-viewer`, `/kicad-viewer-online`, `/kicad-project-viewer`, `/ecad-viewer-no-upload`, `/altium-kicad-browser-viewer`, `/pcb-3d-viewer-browser`, and `/bom-viewer-kicad-altium`: crawlable SEO landing pages
- `GET /api/health`: liveness check
- `GET /api/app-meta`: app metadata (version)
- `GET /api/app-meta.php`: PHP/shared-hosting alias when extensionless rewrites are unavailable
- `GET /api/component-source/search`: same-origin component-source search proxy for optional 3D model lookup
- `GET /api/component-source/components/:id`: same-origin component-source detail proxy
- `GET /api/component-source/models/:id.step`: same-origin component-source STEP download proxy
- `GET /api/component-source.php?path=...`: PHP/shared-hosting alias for the same component-source proxy paths; the upstream timeout defaults to 5 seconds and can be tuned with `ECAD_FORGE_COMPONENT_SOURCE_TIMEOUT_SECONDS`
- `GET /robots.txt`: crawler policy that allows public app crawling and points to the production sitemap
- `GET /sitemap.xml`: production sitemap for the app shell and crawlable view URLs
- `GET /node_modules/*`: localhost alias for the browser dependency tree that FTP deployment publishes directly. Toolkit `.mjs` files and browser `.js` dependencies are rewritten by the local server so module workers receive versioned absolute browser dependency URLs without relying on the page import map. `/node_modules/trislate/src/*` is served first from the installed package: the STEP importer and its worker run from these plain modules, which the browser keeps and asks for again.

## Static Deployment

The LIVE FTP workflow runs `npm run build:static` and then `npm run deploy:static`. The build copies `src/`, `package.json`, and the required browser dependency modules, including the bundled `@mcp-b/global` runtime and the STEP importer `trislate` with its license files, into `.deploy-src/releases/<id>/`. It rewrites `index.html`, local `.mjs` imports, and known worker-safe package imports with the version key `?v=<package version>`, and `StaticReleaseRewriter` moves the root path of every asset below `/releases/<id>/`. `StaticModuleBundler` then joins the modules and styles into a few files and removes the single ones. The generated root `.htaccess` maps the landing pages, `/favicon.svg`, `/og/`, and the text files to the active release, sends app routes such as `/demo/kicad`, `/demo/altium`, `/pcb`, and `/diagnostics` to its app shell, lets browsers keep the files of a release, and applies no-store cache headers to everything else. `StaticReleaseDeployer` uploads the release next to the active one, checks it, and switches by renaming the new `.htaccess` into place. See [deployment](deployment.md) for the layout on the server, rollback, and cleanup.

### WebMCP observability and feedback

`WebMcpTelemetry` observes provider starts/completions, classifies returned errors
and cancellations, and derives bounded query/result metadata.
`WebMcpAnalyticsProperties` enforces the automatic event field contract before
`PrivacySafeAnalytics` queues startup events or calls the host tracker.
`WebMcpFeedback` owns the separate explicit outbound submission tool and waits
for collector acknowledgement. The native loader result is forwarded to the
adapter for accurate native/fallback attribution. See [WebMCP](webmcp.md) for
fields, privacy boundaries, dashboard interpretation and historical limitations.
