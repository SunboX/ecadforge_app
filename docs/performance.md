# Large-project rendering performance

Large Altium projects exercise shared parser, worker-validation, scene-building,
and 3D geometry paths. The performance changes in the local sibling libraries
address these paths for all inputs:

- `circuitjson-toolkit` checks array and view brands before attempting binary
  buffer accessors. Short UTF-8 strings are counted without allocating encoded
  byte buffers; byte limits, Unicode handling, and binary ownership stay intact.
  Dependency tracking interns property paths within each computation, retaining
  symbol identity, alias paths, and invalidation when input values change.
  Privately created native parser workers can prove structured-clone provenance
  for received results, avoiding exception-driven buffer probes over ordinary
  records. Custom worker factories retain the generic ownership checks; callers
  cannot opt out of validation with a flag.
  Adopting a result reads every property of its native extensions once, and only
  the records of one slice are kept for comparison. A record may have any number
  of properties. The parser worker leaves the native data of a document open
  (`transferResult`), and the page seals the copy that it receives in place
  (`ownership: 'received'`), so each document is sealed once.
- `altium-toolkit` builds pad ownership indexes once per scene operation and
  limits body identity scoring to spatially eligible candidates. Source order,
  surface preferences, fallback ownership, and mutable-input behavior remain
  part of the lookup contract.
  PCB layer summaries read source layer metadata without constructing selectable
  geometry. Hit-test visibility filters are normalized once per query.
  Every native document goes straight to the reader of its kind and is read once.
  Records that store the same field names share one index of their spellings, and
  wire ends that touch another wire are looked up by their place on the sheet.
  The app asks for the view model of a document, which is its native model
  without the reports that no view reads. Less data goes to the page that way.
- `kicad-toolkit` reads files token by token without copying their text, and has
  a view model as well. Its drawings leave out the data sidecar on request.
- `pcb-scene3d-viewer` clips covered copper at occlusion boundaries instead of
  repeatedly subdividing triangles. It also indexes repeated-package ownership
  and avoids temporary arrays while filtering visible relief surfaces.
  Silkscreen batches share detached cutout preparation and spatial indexes for
  each side of one build, while retaining their existing yields and cancellation.
  Pads and vias of one shape are drawn as instances, silkscreen bodies and the
  meshes of a model are joined, and see-through texts are drawn in one pass. Pads
  with equal outlines have one shape, however they are turned, and GLB files hold it
  once. Its `docs/rendering.md` tells more.
- Boards have thousands of pads and holes, but only few of them lie near the
  silkscreen. `pcb-scene3d-viewer` and `gerber-toolkit` cut only those out of it.
  Whether the solder mask leaves a Gerber pad free is clear from the edges of one
  opening in most cases, and only the others need an exact comparison.
- Copper areas of a Gerber file may overlap. Below the solder mask, `pcb-scene3d-viewer`
  draws each of them without what earlier ones cover. It compares an area only with those
  whose sides it can meet, so the time grows with the number of areas and not with its
  square. A covered via that lies completely in a plane needs no comparison.

The app keeps session-asset snapshots outside render-tracking proxies. These
assets are replaced through app state and passed to asynchronous model loading
and the scene-preparation worker. Wrapping them in tracking proxies makes
`postMessage` fail structured cloning and triggers synchronous scene preparation.
The render graph observes replacement of the complete asset snapshot instead.

Generated board and copper geometry use a separate module worker. It runs the
same geometry factories and transfers vertex buffers, normals, UVs, material
groups, colors, and object transforms to the runtime. It transfers only newly
generated buffers; the original scene remains available for model placement and
other detail stages. Disposing the runtime stops outstanding geometry work.
Hosts that cannot create the worker retain the existing geometry factories as
a fallback, which may still block the main thread on large boards.

## The first picture

Reading a file takes longer than drawing it, and only a part of the reading is
needed for the first picture. The parser worker therefore draws the board or the
sheet that comes first as soon as its native model is complete, before it builds
the CircuitJSON model, validates it, and reads the other files.
`docs/architecture.md` describes the way of this drawing. What to look out for:

- A drawing must come out the same in a worker and in a page. Code that draws may
  ask neither the document nor the window for anything. Letters are measured with
  the canvas of the worker (`OffscreenCanvas`).
- The view can be moved and zoomed at once. Everything else follows with the
  document: clicks on parts and nets, layers, the sidebar, and the other tabs. Until
  then the buttons of the toolbar are `inert`.
- The page keeps the elements of the early drawing when the document arrives. It adds
  the click targets and leaves the visible part, the scroll position, and the focus
  alone.

## The progress of a load

A bar that follows the loading time must not cost any. What to look out for:

- Loops over many small things read the clock at 256 places at most, and rows about the
  same step follow every 50 milliseconds at most. Without a listener the same code only
  counts.
- `EcadLoadEstimate` holds how long the steps take in relation to each other. A step that
  becomes much faster or slower needs new numbers there or in the estimate of its toolkit
  (`KicadLoadEstimate`, `AltiumLoadEstimate`, `GerberLoadEstimate`). The speed of a
  computer is worked out during the load.
- An animation of `transform: scaleX()` runs outside of the page. A changed width or a
  native `progress` element stands still while the page is busy. So the native element is
  hidden and only keeps the meaning for screen readers. The bar moves without steps,
  because Safari leaves animations with `steps()` to the page.
- A browser without a graphics card spends processor time on every picture of the moving
  bar. Compare loading times in one that has a graphics card, or set `layout.frame_rate`
  to 30 in a Firefox without a window.

## Loading the 3D view ahead

The 3D view needs about 2.5 MB of scripts and two workers. While somebody looks
at a board, `Scene3dPreloadScheduler` fetches them in idle time, so a click on
`3D` starts with the scene itself. This happens once per page, at the earliest
1.5 seconds after the board was drawn, and never when the browser asks to save
data. Many browsers remember a module that could not be loaded until the page is
loaded anew, so the server first has to answer a small request (`HEAD`).

Before a click the pointer rests on the tab for a moment, and that moment is enough to
prepare the scene of the board. `ViewTabIntent` notices it, also for the keyboard, and
`AppControllerViewIntent` finds out which board the click would show.
`Scene3dViewAhead` keeps the scene for 30 seconds and hands it to the view of the same
board and files. Boards with more than 150,000 elements wait for the click, because
their scene needs a lot of memory. So do all boards while the app searches for missing
models, since only an opened view may ask the network.

Every message between threads is written and read as a whole, and the page stands still
meanwhile. So messages contain only what the other side uses:

- The preparation worker receives only what a scene is built from
  (`EcadScene3dService.workerDocument`). `PcbScene3dCircuitJsonAdapter.sceneRows()` of the
  viewer selects the rows of a model, and `PcbScene3dScenePreparator.sceneDocument()` of
  `gerber-toolkit` the layers of a Gerber package. The worker does not check rows again
  that the page has checked (`ownership: 'received'`).
- The scene comes back without notes of the reader that the view never looks at
  (`EcadScene3dService.viewScene`). Rows keep these fields without a value, since rows
  without a field are slower.

## Drawings that stay in the page

Parsing the markup of a large board into elements takes longer than any change
of the view should. So a view consists of a drawing that depends on the document
alone and of small parts that follow the state:

- `PcbViewRenderer.prepare()` returns a `PcbViewMarkup`: the shared
  `PcbBaseDrawing` of a board side, style rules for hidden layers, objects,
  opacities, and the chosen net, and the marks of parts and measurements.
  `PcbViewMount` keeps the drawing in the page and exchanges only the parts that
  differ. It builds the drawing anew for another document, side, or language.
- `SchematicViewRenderer.prepare()` and `SchematicViewMount` do the same for
  sheets with `SchematicSheetDrawing`.
- `MarkupUpdater` updates the sidebar in place. Rows that stay the same keep
  their elements, their place, and the focus.
- Results that depend on a document alone, such as sorted rows and layer lists,
  are kept in a `FrozenDocumentCache`. Opened documents are frozen, so these
  results stay valid. Documents that may still change are read again every time.

One click may change several fields of the app state. They are staged and shown
together, so a click causes one render. Nets and parts change their look at once:
each step of a fade would paint the whole board again.

## Moving and zooming

With every new `viewBox` the browser lays out and paints a whole drawing. While
a drawing with more than 2,000 elements is dragged or zoomed,
`SvgViewportPresenter` moves and scales its finished picture on a layer of its
own. The drawing is painted anew when the gesture rests, or when the picture
would be enlarged or reduced more than twice. Smaller drawings are drawn at every
step. Marks of a measurement keep their size, so the picture is not moved while
the measuring tool is in use.

Some costs of the browser grow with the page and not with the change:

- An element whose `opacity` is below 1 is painted on a surface of its own in the
  graphics process of the browser. With thousands of tracks this took more than ten
  times as long as all the rest. A single shape is therefore translucent through
  `fill-opacity` and `stroke-opacity`. Groups and texts keep `opacity`, because their
  parts lie on top of each other. `SvgFadeCss` writes such rules for the sliders and
  for highlighted parts and nets, and `PcbObjectOpacityCssRenderer` decides which objects
  of a slider fade as a whole. The texts of KiCad boards are groups of lines that lie side
  by side, and those of Altium boards have no line around their letters, so they fade
  through the colors, too. Those of CircuitJSON boards have one and fade as a whole. A rule
  of a stylesheet that is meant to win over them states all three properties, as the one
  for pads of the other side does.
- Every element takes time and memory when the page builds and lays out a drawing.
  `EcadRendererService` asks the toolkits to join neighboring tracks of one net, and
  in Altium boards also neighboring arcs, up to 16 in one element (`joinTracks`).
  More would not save much, and the browser would paint far parts of the board for
  each small part of the picture.
- An element with its own `transform` becomes a separate piece of paint. Thousands
  of pads are sorted into layers one by one, unless something that is painted
  before them covers all of them. `SvgPaintCover` puts an invisible shape first
  into each group of such elements. It exists in the page only, never in saved
  drawings.
- Writing the address of the page restyles all elements. `BrowserAddress` lets
  the address follow after a pause, at the latest when the window loses the focus
  or the page is left. Code that needs the current address asks
  `BrowserAddress.read()`.
- A `cursor` on the drawing is inherited by all of its elements. `SvgElementCursor`
  sets it on the element below the pointer.

To measure any of this, use the production build (`npm run build:static`), a page
in the foreground, and a file with tens of thousands of elements. A page in the
background is drawn about once per second. The page cannot see the work of the
graphics process. Compare the processor time of that process before and after a
number of redraws.

The start page uses a local WebP of the copper layers for the initial PCB view.
When the preview has a `data-preview-cover`, receiving the demo documents
keeps the illustration in place. Selecting any preview tab replaces it
with the selected live view. Only the live 3D view starts WebGL. Closing the preview disposes of its scene and restores the original image nodes.

Landing-preview work follows app state. Opening a design cancels queued preview
callbacks and pending fetches. Parsing already in progress completes and caches
its result; delivery waits until the landing page is visible again. Completed
previews are reused, including after returning from a startup project.

Tests use synthetic geometry and ownership records. Real local design files and
browser performance traces are used only for temporary verification, outside
tracked fixtures. Changes in unpublished sibling libraries require local npm
links during development; the application dependency ranges still reference
registry releases until those libraries are published through their release
workflows.

The Altium benchmark verifies the unchanged historical source manifest over
the dependency graph actually used by its parser and schematic baselines. Its
`check:features` release gate preserves historical export signatures and public
asset targets while allowing tested implementation and rendering fixes. The
immutable historical baselines remain provenance evidence. Every current source
file, including new helpers, styles, and workers, is checked against an independent
checkout snapshot before and after the packed contract tests.

When linking the edited libraries locally, link `circuitjson-toolkit` into
`altium-toolkit`, `kicad-toolkit`, and `pcb-scene3d-viewer`, as well as the application. All
consumers must resolve the same shared module instance; separate installations
produce incompatible prepared-context and validation-proof identities in Node.
The browser and static artifact already resolve these imports to one shared URL.

The static artifact includes Earcut's ESM source at the URL emitted by the import
rewriter, so assembly exports work on static hosting without a development server
dependency fallback. The board, its copper, and its silkscreen are triangulated by
the viewer itself.
