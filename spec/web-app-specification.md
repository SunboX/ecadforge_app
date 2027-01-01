# ECAD Forge Specification

## 1. Goal

Build a browser-based viewer for Altium, KiCad, Gerber, and CircuitJSON design files with client-side parsing, normalized document models, and browser views for schematic, PCB, interactive 3D, BOM, and diagnostics.

## 2. Functional Requirements

1. The app starts via `npm start` and serves the browser app locally. A start that fails, such as on a port in use, states its reason and ends with an error code.
2. The app accepts standalone native `.SchDoc` and `.PcbDoc` files, KiCad `.kicad_pro`/`.kicad_sch`/`.kicad_pcb` files, Gerber/Excellon files, CircuitJSON `.json` files, ZIP archives with files of any of these formats, companion `.PrjPcb`/`WRL`/`STEP` assets, and project-folder selections through drag-and-drop or file selection. Files and folders can be dropped anywhere on the page, also over an open document. 3D models and libraries opened before any design file are kept, and a message says that they show nothing on their own. A ZIP archive opens by its content with the toolkit of every format inside. Files of an archive that cannot be read are named while the others open.
3. Parsing runs client-side in browser JavaScript with worker offload and main-thread fallback.
4. The app normalizes shared data as CircuitJSON, accepts canonical toolkit
   document envelopes, and retains native compatibility data when it has no
   source-neutral equivalent.
   Normal app intake uses only the common toolkit `Parser` and `ProjectLoader`
   contracts; source-specific ZIP, project-context, validation, and asset
   behavior must not be reconstructed in the app. The app unpacks an archive
   itself only for CircuitJSON files, because `circuitjson-toolkit` leaves the
   unpacking to its host.
5. The `Schematic` tab renders recovered schematic geometry, hierarchy markers, embedded-image placements, and text, also the text inside of symbols. Sheets of CircuitJSON files that count `y` up are drawn with high `y` at the top and readable texts; clicks, selection, nets, and links follow the drawing. Selection frames and click margins follow the scale of the sheet, so they keep clear of the neighbors of a part. The preview of a KiCad symbol library shows every unit of a symbol beside the others, in its first body style and with the marks of its pins, and lists the symbol once. A symbol that extends another one of the same library has the pins and the drawing of its base.
6. The `PCB` tab renders recovered board outline, layer metadata, fabrication layers, standards-shaped element-array board geometry, detail artwork, diagnostics overlays, source-connectivity rats-nest lines, trace-length budget labels, solder-mask/paste inspection layers, group/anchor-offset overlays, and component placements where available. Boards of CircuitJSON files that count `y` up are drawn with high `y` at the top, as the 3D view and the assembly export show them; clicks, markers, and measurements follow the drawing, and measured values stay those of the file. PCB viewports include an interaction gate to reduce accidental pan/zoom, fit/reset viewport control, numeric layer visibility shortcuts, in-board view settings for object and component-side visibility, and route rendering guards that avoid drawing continuous trace segments across explicit layer changes. The hidden default toolbar path must perform no up-front interaction preparation and must build zero primitive models when component keys resolve from document rows. When a toolbar, measurement, or diagnostic-focus consumer is active, all consumers in that render must share one prepared model. Common component-side tagging must resolve document component rows in one SVG pass and retain a generic interaction-model fallback for unresolved native renderer keys.
7. Clicking a PCB footprint, on either side of the board where it is drawn, or a schematic symbol selects the shared component, opens the matching `Footprints` or `Symbols` sidebar panel, and highlights and scrolls the selected row into view there. Several parts of a board may carry the same reference, such as logos or footprints without a number. Then only the part that was clicked is selected, marked, highlighted and centered in 3D, and exported, while lists and panels show its reference. A second click on it clears the selection, a click on another part with the reference moves it there. A schematic symbol selects the first of these footprints. Multipart schematic symbols share one `Symbols` row and highlight every visible part for the selected component. The click area and the selection frame of a symbol enclose everything the sheet draws for it, its pins included as far as the document states their length. Every part of a multipart symbol and every sheet symbol has an area of its own, and a symbol without graphics is found by its texts. Moving a view to a selected part or a measured area enlarges it with some room around it, but never shows the drawing smaller than fitted: a large part keeps the whole drawing in view. Where areas overlap, nets lie on top of all symbols and small symbols on top of large ones, and the margin around a symbol never covers the drawing of another one. Clicking a schematic wire, PCB trace, pad, via, or net row selects the shared net, opens the `Nets` sidebar panel, and highlights matching wires, tracks, arcs, pads, and vias in opaque cyan with a contrasting blue edge. Both views fade the surrounding drawing toward the canvas color, less in light mode than in dark mode. The selection stays bright and the drawing remains clickable. Clearing the selection restores the original contrast. Hovering over a PCB net alone only changes its color. List, drawing, search, and links mean the same net, whatever characters its name has, and nets whose names differ in such characters only stay apart. In a project, the selected net is marked in all open sheets and on the board. The connections through sheet symbols, ports, and pins decide which net that is there, so that equal names of different nets on two sheets do not mix them up, and a net with another name or without one is still found. The list shows the names of the file, and its search also finds the simplified names of the document. PCB pours, planes, zones, silkscreen, text, and other non-copper artwork are inert for hover, click, and touch selection even when format-owned records classify their geometry as tracks or carry stale component or net metadata. PCB clicks, hover, and bounds interactions honor hidden layers, hidden object families, and top/bottom component filters, and an object whose opacity stands at 0 % counts as hidden, publish candidate previews to the sidebar, and mark matching footprint/net rows, with an opt-in hover-focus toolbar mode for zooming to hovered primitive bounds. The PCB toolbar provides distance and bounds measurement tools that work in board coordinates, snap to primitive center/edge/corner anchors where geometry is available, can show snap targets while measuring, and can copy, zoom to, select contents from, or export clipped SVG/PNG snapshots for completed bounds measurements. Marks, labels, and buttons of the tool keep the same size on the screen for every format and zoom, values are millimeters of the board on both sides, and the buttons stay inside the visible drawing. A clipping that cannot be saved is reported to the user. The other controls of the PCB toolbar stay hidden. A clipping is a well-formed file of its own that shows the area as the view does, without the marks and buttons of the tool. A newly selected part turns the board to its side once. After that, the side chosen by hand stays, whatever is hidden, faded, or switched in the view. In-board diagnostic rows group related issues into collapsible sections, persist the focused issue, preview related primitives until the focus changes, animate the viewport to matching bounds, and show copied state when messages are copied.
8. The `3D` tab renders an interactive PCB scene with an interaction gate,
   orbit, pan, zoom, procedural board/package geometry, bare-board Gerber
   fabrication geometry, embedded STEP extraction, and direct canonical
   document/session resolution for STEP/STP, WRL/VRML, GLB/GLTF, STL, OBJ, and
   3MF assets. Safe project-relative GLTF BIN, OBJ MTL, and WRL texture
   companions resolve without an app wrapper or network access. URL loading is
   explicit and collision-safe caches distinguish equal basenames by source
   path. Whole-board STEP/WRL/GLTF/GLB export includes board detail, supported
   component meshes, bodies the board file describes, or fallback bodies, material
   alpha/colors, bounding-box CAD flags, and PNG pictures of both board faces in
   GLTF/GLB files. The pictures lie on the pads and the outline of the board, and
   both read the right way round. Opt-in missing-model
   search retains fetched STEP/WRL assets as session data for view/export reuse.
   In both view and export, supplied originals take precedence even when opened
   after a search. A loose file must identify a single model path. Standard
   KiCad references use the official GitLab API and try the authored filename
   before another format, a similar package or a generic component search.
   A footprint with only unplated holes and no assigned model needs no lookup.
   KiCad boards use their physical stackup's solder mask color in 3D.
   Named colors and custom RGB values, including black, survive scene
   preparation. Boards without a recognized color retain the default.
   An explicit display color takes priority over the board's color.
   For a component with multiple loaded models, users can hide and show
   individual models in the 3D inspector. The selection survives hiding
   and showing the component in the current scene. Reloading the board
   restores the original assembly. Source files and CAD exports keep every model.
   Exported GLB, GLTF, STEP, and WRL boards have the solder mask color that
   the 3D view reads from the file, or the default green without one.
   Copper under the solder mask has the tint of the mask in all of them, and
   bare copper keeps its metal color. Lines, areas, and texts that a KiCad or
   Altium board draws into its solder mask open it, in the 3D view and in these
   files.
   When a STEP compound has a shared color and individual body colors, the
   3D view keeps the individual colors and any face overrides. A presentation
   container may appear before or after its style definitions.
   If the STEP worker fails before its first message, the viewer retries the
   waiting model with a fresh worker up to twice, keeping the other models in
   order. Closing the view cancels any pending restart. A failed import result
   from the reader reaches the user immediately.
   A click selects the component drawn under the pointer; hidden components and
   components behind the board are not hit. The mouse pointer is the pointing
   hand wherever such a click would select a component, the open hand elsewhere,
   and the closed hand while the view is dragged. A component selected outside
   of the scene, such as in the `Footprints` list, moves to the middle of the
   mounted scene while the view direction and the zoom stay. A click in the scene
   does not move the view, and a newly opened scene shows the whole board.
   Switching between `Top` and `Bottom` keeps the zoom and the place of the board
   in the middle of the view.
   The 3D view follows a net selected in the sidebar, the board, the schematic
   or a shared link. Copper on either face is bright cyan with a blue outline
   beneath visible packages and pins. Only the rest of the scene fades.
   The highlight follows the board through zoom and rotation. Hiding copper
   hides the highlight. Clearing the selection restores the ordinary colors
   without moving the camera.
   A part without a model gets a simple body, which covers its pads when the file
   states no size. Test points, fiducials, and mounting holes get none. The
   inspector says whether a part is shown with a model or with a simple body, and
   an export leaves out bodies whose size was only measured at the pads. The
   progress bar follows the loading time, so one large model does not leave it
   standing just below 100 percent, and it names a model that takes longer to
   read. Every component appears as soon as its model is loaded. The search for
   missing models shows its progress and says when it finds none. The view keeps
   its proportions in small and narrow panels.
9. The `BOM` tab renders grouped component rows from recovered metadata. A part without a part number is listed with the name of its symbol, and a part without a footprint leaves that column empty; a general kind such as `simple_chip` is no name. A search field filters the rows by every parameter known for their parts (BOM cells, source component fields, placement fields, and retained native part properties); several terms must all match. Links and file paths count with the name at their end only, because their folders and addresses are the same for most parts. A term of up to three characters that starts with a number, such as `10` or `4.7`, matches where a number in a designator or value begins with it, so digits inside part numbers and package names do not bring back unrelated parts; only when no row is left that way do the terms match anywhere. The footprint and symbol list searches the same parameters. Each column header sorts the table ascending and, on the next click, descending; designators sort ascending by default. The value column always sorts by electrical type first (resistance, capacitance, inductance, frequency, voltage, current, power, then unitless numbers, text, and empty values) and by magnitude within a type, so the direction only reverses the order inside each type. Search and sort order are kept per document while the session lasts.
10. The `Diagnostics` tab exposes parser recovery, connectivity, and warning messages. PCB views with in-board diagnostics also provide grouped issue navigation, marker focus, and message copy actions.
11. The UI reads app metadata (version) from `/api/app-meta` and falls back to `/api/app-meta.php` on PHP-only hosts, with both endpoints sourcing the version from `package.json`.
12. The app test suite validates app integration, interaction behavior, server behavior, and project structure; parser, deterministic renderer, and non-interactive scene-data behavior is validated in the shared toolkit packages.
13. Runtime language switching detects supported browser locales on first load, persists manual user selection, falls back to English, and includes Brazilian Portuguese. Every text the app writes itself, including sidebar panels, PCB tools, and export progress, results, and failures, is translated into English, German, Spanish, French, Brazilian Portuguese, Vietnamese, and Simplified Chinese; every English fallback text has an entry in every language file. Names from design files and technical messages of parsers and exporters stay as they are. An open 3D view changes all its texts with the language, also when the change happens in another tab, and keeps its camera, detail toggles, and selected component.
14. The schematic parser preserves supported hierarchy records, explicit junctions, bus entries, and a normalized single-sheet net model when those records are recoverable. Altium sheets keep the decimals of their coordinates, have the size of their standard format or their stored custom size, and connect objects that touch without a wire; a component drawn in several parts counts once.
15. Embedded schematic image payloads remain local-first; the app renders embedded image data when present and falls back to visible placeholders plus diagnostics when the payload is missing.
16. Shared-hosting deployment publishes an Apache-ready static frontend artifact with versioned browser module URLs. Modules and styles are bundled, so the app starts with at most 40 distinct modules.
    The built page reads up to three startup modules at once. Each completed
    response can immediately start the next download. After an interruption,
    let active transfers finish and complete the queue serially. The first
    entry can start the selected GitHub project once all its dependencies
    have arrived. Reuse that request only for the same page URL, including
    the selected view and document. Other entries still run in document
    order after all startup files have arrived.
    Interrupted responses have bounded per-file retries, including a failure after
    the headers arrive. Exhaustion leaves a visible reload control. Browsers keep the files of a release, pages and API answers are not cached. Visitors get one complete release at every moment of a deployment, and an earlier release can be restored without a new build.
17. The app uses a callable `document.modelContext.registerTool` directly, without importing or configuring the packaged bridge. When unavailable, it loads the `@mcp-b/global` WebMCP fallback with same-origin tab and iframe transports. It registers read-only loaded-session tools for listing loaded designs, listing/searching components and nets, reviewing design coverage, auditing metadata/connectivity issues, listing diagnostics, querying direct net membership, querying BOM rows, listing pin connections, listing component type counts, listing single-pin nets, cross-referencing schematic nets against PCB pads, comparing schematic/PCB and BOM/PCB parity, summarizing loaded design state, querying component pins, inspecting PCB component placement, inspecting PCB net geometry, summarizing PCB board/routing/stackup data, listing PCB design rules, reviewing fabrication-readiness signals, and tracing extended connectivity.
18. The app shell provides the production WebMCP origin-trial token for `https://ecadforge.app/`, an import-map entry for the packaged WebMCP runtime, and the served/deployed app applies `Origin-Agent-Cluster: ?1` plus `Permissions-Policy: tools=(self)`.
19. Object-form WebMCP `execute(input, { signal })` callbacks keep execution context separate from JSON input and propagate genuine cancellation signals through the adapter and tool registry to the app-owned loaded-design execution boundary. Pre-aborted synchronous calls fail before app inspection or Altium/KiCad toolkit dispatch starts without changing existing return shapes.
20. SPICE simulation requests run through a browser worker boundary and return complete simulation CircuitJSON, graph-only transient elements, graph summaries, and diagnostics from local input data. The `Info` panel shows the experiments, sources, probes, graphs, and results stored in an opened CircuitJSON file, with the names of parts, pins, and nets.
21. Canonical documents reuse one CircuitJSON context across rendering,
    interaction, BOM derivation, and 3D preparation. Only canonical documents
    received after the parser worker's completed structured-clone boundary use
    the explicit cooperative adoption path. That path validates and freezes the
    exclusively transferred browser-owned graph without a second full extension
    copy and yields within large extension traversal and sealing and between
    successive documents and first consumer rendering. Direct, fallback, and
    compatibility inputs use exact defensive context preparation. Retained native features remain
    available through explicit toolkit `/extensions` entrypoints. Shared
    preparation isolates caller cancellation, and parser-worker terminal
    messages must match the exact active request id. Shared adoption must fall
    back when a host scheduler rejects, cache terminal structural failures by
    document identity, reject synchronous preparation while that identity is
    still being adopted, and never publish a queued parse result or error after
    controller disposal.
22. Every control can be reached and used with the keyboard and shows a focus ring
    in both themes. A control keeps the focus when the panel around it is drawn
    again. Number keys choose board layers also while a slider or a checkbox has
    the focus.
23. The drawing keeps a usable height in low windows; the page scrolls where the
    window is lower than the drawing and the bars around it.
24. Every feature works in Firefox as it does in browsers based on Chromium.

## 3. Non-Functional Requirements

The header exposes a prominent, localized Request support link to the public
GitHub issue tracker in landing and loaded-viewer modes, in both themes and on
narrow screens. It opens a new tab with opener/referrer isolation and a visible
keyboard focus indicator. Agents can discover the same destination via HTML
help links, `/llms.txt`, and a read-only `prepare_issue_report` WebMCP tool.
Preparing a report needs no loaded design and returns a bounded public draft
with the app version and GitHub submission instructions. It never claims to
submit or automatically attaches private session contents. Static guidance
remains accessible when JavaScript or WebMCP is unavailable.

1. Use modern JavaScript ESM modules.
2. Keep each source file below 1000 LOC.
3. Use 4-space formatting with single quotes and no semicolons.
4. Include JSDoc for all public and private methods.
5. Keep documentation in `docs/` and tests in `tests/`.
6. Keep file parsing local-first and avoid outbound network calls unless the user explicitly enables the 3D missing-model search option. Missing-model lookup must not upload native design or fabrication files.
7. WebMCP tools must not upload files, scan local paths, fetch remote resources, mutate app state, or expose raw file contents. Registered descriptors must mark the tools as read-only, non-consequential (`consequentialHint: false`), and untrusted-content capable, and fallback runtime transport configuration must avoid wildcard origin allowlists.
8. Production analytics may load only on deployed HTTP(S) origins; localhost, file URLs, and private-network dev origins must not send events with the production site key.

## 4. Architecture

1. `src/core/`: state and domain primitives.
2. The Altium, KiCad, Gerber, and CircuitJSON toolkit roots expose the same
   common API and canonical document behavior.
3. Each source toolkit `/extensions` entrypoint retains its native-only
   parser, renderer, query, scene, worker, and inspection functionality.
4. `circuitjson-toolkit` owns immutable shared documents, reusable contexts and
   indexes, rendering, interaction, query, manufacturing, simulation, and
   canonical scene services. The app may select its structured-clone fast path
   only where browser worker provenance proves the complete graph crossed that
   boundary.
5. `pcb-scene3d-viewer` accepts canonical documents, prepared contexts, pure
   arrays, and retained native scene descriptions, and directly resolves
   canonical CAD model metadata plus document/session assets without an app
   adapter.
6. `src/core/simulation/`: local SPICE simulation worker client and message handler.
7. `src/ui/`: app shell, local interaction controllers, and interactive 3D runtime modules.
8. `src/AppController.mjs`: orchestration and action layer.
9. `src/workers/ecad-parser.worker.mjs`: worker parser entrypoint.
10. `src/workers/spice-simulation.worker.mjs`: worker simulation entrypoint.
11. `src/main.mjs`: browser entrypoint.
12. `src/server.mjs`: local static/API server.
13. `src/StaticDeployBuilder.mjs` and `scripts/build-static-deploy.mjs`: static FTP deployment artifact builder.
14. `src/core/webmcp/`: WebMCP runtime loader, adapter, tool registry, and loaded-session dispatch to toolkit-owned netlist query APIs.

## 5. Security / Privacy

1. Keep secrets server-side only.
2. Validate supported file types before parsing.
3. Escape parser-derived text before inserting it into the DOM.
4. Document any external network call behavior.
5. Do not upload native design or fabrication files anywhere.
6. Resolve embedded schematic images from the local file container only; never fetch remote image assets during parsing.
7. Simulation workers must run from local netlist text only and must not fetch remote simulator code or upload netlists.

## 6. Acceptance Criteria

1. `npm install && npm start` serves the app without errors.
2. `npm test` passes.
3. The UI can load a native `.SchDoc` and show a populated schematic view.
   Altium rectangles preserve zero and separate horizontal and vertical corner radii.
   Pin names and numbers use their respective enabled font settings. Net labels retain their saved positions.
4. The UI can load a native `.PcbDoc` and show a populated PCB view.
5. The UI can load standalone KiCad schematic/PCB files or a KiCad project folder/ZIP and show schematic, PCB, BOM, and diagnostics views from the normalized documents.
   Both `at` and `transform` footprint placements must agree across the PCB and 3D views,
   including the positions of pads on rotated parts.
6. The UI can load Gerber/Excellon files or a fabrication ZIP and show a composite PCB fabrication view with a separated-layer option. A click on a file in the project sidebar shows this file alone, for copper, solder mask, paste, silkscreen, outline, and drill files: from the side it belongs to, in the size and at the place that it has on the board, and in the color of its layer. A zoomed section stays while files are switched. A click with Ctrl or Cmd adds or removes a file, and a second click on the only chosen file, the entry `Composite`, and every switch of the layer list lead back to the whole board. The side comes from the X2 file function where a file states one, otherwise from the file name. Arcs, rings, and slots are drawn along the way and in the width that their file states, and a round board has a surface up to its edge. Every pad is one shape in one color, also when its file puts it together from several shapes or leaves a hole in it, and holes show what lies below. Pads have the same copper around their holes, no matter whether their file flashes or draws them. Shapes that a file clears are open wherever nothing is drawn after them, and single shapes of the silkscreen, such as the dots at pin 1, appear, in the board view, in 3D, and in exported files. Drill files may be in the Excellon or in the Gerber format, and one file may hold plated and other holes. The layer list tells several drill files apart by their plating or their file name. Milled arcs run along their circle. Holes that an Excellon file states in short, as rows, relative places, slots with one axis, milled circles, or repeated patterns, all appear where the file puts them, and commands that drill nothing make no hole. Numbers without a decimal point have the digits that the file states, or else the usual ones of its unit. The `Diagnostics` view names commands whose holes only the machine knows. Copper is bare where the solder-mask file is open and covered where it is not, for pads of every shape and for vias, in the board view and in 3D. The switches and sliders of objects also reach the silkscreen, solder mask, and paste of these files, and clicks hit nothing that is hidden.
7. The UI can load standalone CircuitJSON board files and show a populated 2D PCB view with layer visibility, numeric layer shortcuts, reset/fit viewport control, in-board view settings for trace lengths, rats-nest, solder mask/paste, silkscreen, fabrication notes, courtyards, groups, anchor offsets, and top/bottom components, component/net selection with explicit PCB net highlight colors that tracks, pads, and vias of the net share while drill holes keep theirs, hover/bounds candidate previews in the sidebar that honor visibility filters, opt-in hover focus, net hover context, diagnostics overlays, persistent diagnostic focus navigation with singular or plural related-primitive previews, exact primitive-geometry copper clearance checks, rats-nest connectivity, source-net group metadata, trace-length budget labels, solder-mask/paste overlays, group and anchor-offset overlays, measurement copy, bounds zoom/selection, clipped SVG/PNG bounds export, and trace segments split safely at explicit layer changes. Its hidden-default resolved-key render builds no interaction primitives, while active toolbar, measurement, and diagnostic consumers share one prepared model. Common component-side keys are tagged in one SVG pass and unresolved native keys retain compatibility fallback behavior. Standards-shaped PCB geometry covers rounded and rotated SMT pads, route-level via geometry, legacy round hole aliases, plated holes with polygon pads, oval/rotated-rectangle solder paste, polygon board outlines, rectangular copper pours, aligned and knockout PCB text, silkscreen, fabrication, and note path artwork with stroke/dash styling, shape-specific courtyard rows, and circle/path/polygon/rect cutout and keepout variants.
8. The `BOM`, `3D`, and `Diagnostics` tabs render from compatible normalized models without crashing.
9. The `3D` tab remains usable from a lone `.PcbDoc` and from canonical
   CircuitJSON documents, renders bare-board Gerber scenes, embedded STEP, and
   matching local STEP/STP, WRL/VRML, GLB/GLTF, STL, OBJ, or 3MF models, and
   resolves canonical CAD model metadata plus document/session companions
   directly in `pcb-scene3d-viewer`. It honors material alpha, vertex/material
   colors, and bounding-box flags; whole-board STEP/WRL/GLTF/GLB export adds
   fallback bodies and optional board-face textures. Missing-model network
   search runs only after explicit user opt-in and stores results for reuse.
   The component inspector names the selected component by its designator and,
   directly below, by its value where the design has one. Its pattern is the
   footprint, never the internal part type.
   The 3D view and whole-board STEP, WRL, GLB and GLTF exports clip silkscreen
   to each board contour on both sides, including routed openings. A printable
   portion that reaches an edge ends there as a closed solid in the export.
   The PCB view keeps the complete drawing, including labels and line ends
   outside the board.
10. Docs and spec files are present and linked from `README.md`.
11. The app version shown in UI matches the single-source version in `package.json`.
12. Supported schematic hierarchy records, explicit junctions, bus entries, and embedded images render without breaking existing schematic content.
13. Supported schematic files expose a normalized `nets` model and emit diagnostics for missing embedded image payloads, missing KiCad sheet files, conflicting explicit net names, and optional schematic net geometry checks for missing, ambiguous, suspiciously shaped, disconnected, cross-net overlapping, label-colliding, anchor-preflight, simplifiable, restricted-centerline, or obstacle-crossing wire geometry with staged debug metadata, focused repro metadata, compact stage snapshots, merged and semantic label obstacle groups, spatial index metadata, routing guideline overlays, candidate rejection telemetry, candidate decision timelines with selected, score, and collision-source metadata, stage health rows, per-advisor candidate budgets with final acceptance status, and non-mutating label, sampled and port-only label-relocation with stale-collision suppression, trace-detour, snip-and-reconnect trace-detour, merged-label detour, whole-island lane-shift with obstacle-aware offsets, segment-overlap-shift, alternate congested L-turn reroute with blocker-intersection telemetry, long-distance connection, section-boundary connection, anchor-aware supplemental-connection decision, supplemental-connection, guideline-snapped-elbow, collision-aware path-cleanup, sampled constrained label-orientation with connector collision statuses, power-label corner, symbol-fit decision telemetry, symbol-fit, and endpoint-preserving jog candidate overlays.
14. The FTP workflow uploads the static build artifact rather than raw browser source.
15. In browsers with native WebMCP support or the configured `@mcp-b/global` runtime, the registered tools answer from currently loaded documents only and return clear errors for missing designs, ambiguous selectors, broad regex searches, missing schematic/PCB cross-reference data, PCB-only schematic traversal, missing components, missing nets, and blocked power/ground traversal starts. Native registration declares JSON schemas for tool results. The fallback publishes object result schemas through MCP discovery and retains JSON text for array results.
16. Share/startup URLs can restore the requested viewer tab, active loaded document, selected component, and selected net when `view=`, `document=`, `component=`, and `net=` query parameters are present. `component=` holds the reference, or the id of the part when several parts of the board share the reference. A link with such a reference selects the first of these parts. `net=` holds the name of the net in the document, which is unique there. The name in the file opens the same net, unless another net of the document has it as its name.
17. CircuitJSON parsing attaches element and variant-level schema support coverage, grouped BOM rows with source function/type/icon metadata, pick-and-place rows, routing exchange text, group/subcircuit indexes, CAD external-model scene coverage, and categorized diagnostics to the loaded document model. Schema drift checks compare known element types, ID exceptions, source component function types, PCB shape variants, simulation source/waveform variants, and solver-method variants so schema changes are reported before they silently become metadata-only.
18. CircuitJSON schematic rendering covers explicit group bounds, text sizing and rotation, debug objects, geometric shapes, probes, table grid geometry from anchors, row/column sizes, padding, borders, spans, alignment, and font sizes, ports, and diagnostics without breaking basic schematic documents.
19. The SPICE simulation worker accepts local netlist text, returns complete CircuitJSON simulation experiment output plus graph-only voltage/current elements, preserves probe, source endpoint, model/subcircuit mapping, and AC/DC source metadata when present, provides deterministic setup and graph summaries, and reports failures as diagnostics or worker errors.
20. The `Nets` panel shows how many pins each schematic net connects and counts every pin once; a net with several names appears once, and board nets show no number. The `BOM` tab and the component list contain parts only, no sheet symbols and no power symbols.
21. The UI opens the Altium, KiCad, Gerber, and CircuitJSON documents of a ZIP archive, also when it mixes these formats, and shows a schematic or board of it first, not a project file or a library. It names every file of the archive that did not open, and says why an archive without a design or with a damaged directory does not open. Boards find the 3D models of their archive in every folder of it, as with files that are opened one by one.
22. With several designs open, a viewer tab keeps the current document if it can show it, and otherwise comes up with the board or schematic that was opened or shown last. Opening a file that the current tab cannot show leaves the document on display in place.
23. Every board keeps the 3D models and sheets that were opened with it, also when files of other open projects have the same names and paths. The 3D view and all exports of boards and parts hold nothing of other projects, whatever was opened or exported before. 3D models, libraries, and sheets that were opened without a board serve every open board.
24. Bundled projects and the landing page preview retry interrupted file downloads
    within a finite request budget. A partial response may extend a file only
    when the strong ETag, byte range and total length match. A fresh full
    response replaces the previous bytes. Cancelling a preview stops retries.

## Public link previews

The home page and each search landing page declare the same 1200 × 630 PNG
and description in the initial Open Graph, large Twitter card and JSON-LD
metadata. The public image URL works independently of the release directory.

## WebMCP registration acceptance

- An explicit denial of the supported `tools` policy skips native registration
  and the fallback. An unknown policy feature leaves registration available.
- A document-wide denial produces one unavailable event. A rejected tool name
  or descriptor produces a registration failure and leaves other tools usable.
- Concurrent or repeated starts in the same model context share the app's
  object-form registrations and use the current session. A later start can
  retry failed names. Another provider's names remain under its control.
- Reinitializing the fallback preserves its MCP result envelopes. A new model
  context receives its own registrations.

## WebMCP observability acceptance

- Preserve all loaded-design tool results, thrown errors and native abort reasons.
- Count semantic error responses as failures; distinguish cancellation.
- Report callback starts/completions with page-lifetime correlation, timing and
  bounded structural options only. Never transmit input values or result contents.
- Retain at most 100 sanitized startup events; tracking failures cannot break tools.
- Expose explicit, consequential agent feedback with strict schema validation,
  local-origin exclusion, duplicate limits, a network timeout and real acknowledgement.
- Dashboard telemetry is observational; unknown historical dimensions and missing
  completions must not imply confirmed ChatGPT identity or a confirmed crash.

## Loaded net-name query acceptance

- `list_nets` and `search_nets` enumerate declared net names from the selected
  Altium or KiCad schematic or PCB, including retained native envelopes.
- Names do not require attached component pins; duplicates and blank names are
  omitted. Selecting a PCB must not substitute another loaded schematic.
- Existing sorting, pagination, regex validation, cancellation, and privacy-safe
  success/error telemetry remain intact.
- Schematic traversal and `hasConnectivity` continue to require the schematic
  pin graph. A list of PCB net names must not imply traversable schematic data.

## Public legal information and optional analytics

- Every public entry/landing page links to German/English merchant,
  terms, refund/withdrawal/cancellation and privacy pages.
- Legal links open in a native modal without navigating the app or reloading its
  design session. Document cross-links reuse the same modal. Escape, backdrop and
  the centered close control restore focus; privacy-settings links return to the
  existing viewer's consent control.
- German/English toggle buttons show exactly one language and preserve that choice
  through document cross-links. Documents remain readable without JavaScript.
- The original floating analytics popup remains available with equal consent choices.
- Legal pages use the confirmed public seller profile, remain available without
  authentication and are included in the static deployment artifact.
- Detailed browser analytics requires explicit permission. Decline and accept have equal
  presentation; settings remain accessible from the footer. Restricted storage
  defaults off, pre-consent activity is discarded, withdrawal stops current and
  pending tracker transmissions, and later consent starts a fresh activity period.
- Main remains the account-free viewer; these disclosures do not enable purchases
  or import parked account/billing features.

## Files that cannot be opened

- A chosen file of which not one record of its format can be read, such as a
  Git LFS pointer, a web page saved under the name of the file, or an empty
  file, fails to load whatever its name says. It never opens as an empty sheet,
  board, library, or project. The message names the file and the reason, and
  for a Git LFS pointer the remedy.
- When some files of a selection, a folder, or a project open and others do
  not, the readable files open and an error message names every file that did
  not open: the first three with their reason, the others counted. It stays
  until it is closed.
- Files loaded through a GitHub or GitLab address follow the same rules, also
  the project files that are loaded after the first document has opened.
- Opening a hosted KiCad project or schematic follows linked sheets recursively
  and includes each reachable file once. Relative paths start at the referring
  sheet. The project directory anchors `${KIPRJMOD}`. Shared or cyclic links
  terminate and unavailable children leave other sheets usable.
- One click or tap on a KiCad sheet rectangle opens its drawing within the
  same import and updates the document URL. Dragging pans without following a
  link. These actions also work with local folders, ZIP archives and files
  from a granted companion directory.
- In the schematic view, Project shows linked KiCad drawings as an expanded
  tree. Selecting a file opens that drawing. Folding or expanding a branch
  leaves the current drawing unchanged. The tree marks the selected occurrence
  and reveals its ancestors on navigation.
- Back on a subsheet opens its immediate parent in the selected branch, even
  with the sidebar closed. The control is hidden at a root and in other views.
  A direct link to a shared file starts at the first matching branch.
- For GitHub, GitLab and bundled projects, `view=pcb` lets users work with the
  board while sheets and their layouts download. With `view=schematic`, users
  can switch sheets while boards download. The toolbar shows background activity
  even when the user flips the board or changes its controls.
  When more files arrive, the current selection stays active. If the background
  download fails, the first drawings stay open. Returning home prevents a late
  download from reopening the project.
- A preferred board may start fetching its project-local model files while
  sibling documents load. At most three model files download at once per project.
  A repeated path is fetched once. Each placement keeps its original transform.
  Missing optional files leave other models usable in discovery order.
- For public GitHub STEP companions, the app may share one folder listing
  per directory and ref to find file sizes and blob IDs. Files from 2 MiB to
  100 MB can use the raw Git Blobs API for HTTP compression. Keep the original
  source URI and bytes. If metadata is missing, the response is incomplete or
  the API is unavailable, download from the original address. Once a quota
  limit is observed, skip further optional API calls for that project load.
- In a hosted 3D view the page may preload the shared parts of the STEP reader
  while waiting for STEP models. A preload failure must leave the normal reader
  and its recovery paths available.
- A Git LFS pointer behind a GitHub or GitLab address is replaced by the file
  that it stands for, for design files and for 3D models. Only when the host
  does not deliver that file does the pointer count as the file.
- When a 3D model is a Git LFS pointer, the message below the 3D view names the
  file, the pointer, and the remedy.

## New version while the page is open

- The page asks the server for its version at the start, every 15 seconds, and
  when the visitor returns to it.
- Without an open file, the page loads a new version by itself.
- While a file is open or is being opened, the page never reloads by itself. The
  files, the active tab, and the rendered view stay as they are, and the footer
  offers the new version next to the version number. The page reloads when the
  visitor chooses it there.
- The offer disappears when the server returns to the loaded version.

## The first picture while files are being read

- The board or the sheet that a load shows first appears before the load has ended,
  when all design files come from Altium Designer or from KiCad.
- It is the finished drawing. When the documents are ready, nothing in it moves,
  flashes, or changes, and a part of it that somebody has moved or zoomed to stays in
  view.
- Until then the progress of the load stays visible, and controls that need the
  documents cannot be used.
- A load that fails takes its picture away again and leaves the message.

## Progress while files are being read

- The progress bar follows the loading time, from the choice of the files to the finished
  view. With large files it stands still for no more than about a tenth of that time,
  also while a single document is read and while the page builds its drawing.
- The bar never goes back, and it is full only with the finished view.
- A load that starts on the landing page shows its progress right below the opening
  controls, with a movement that catches the eye at once. While nothing can tell how far
  the load is, such as during a download, the bar shows that work goes on instead of a
  share. Visitors who prefer reduced motion get a calm version.
- The line below the bar names the file that is being read and, in a load with several
  documents, its number. Steps that count something, such as the records of a board, show
  the numbers.
- A load takes no longer than without the progress, and its result is the same.

## Status messages over an open document

- While a document is open, every status message is visible over the viewer in
  all tabs: loading, failed loads, unsupported files, added companion files, a
  changed language, and finished or failed exports.
- A failed load leaves the open documents, the active tab, and the rendered view
  as they were.
- Screen readers announce each message through a polite live region. Loading
  another file does not announce the open drawing again.
- Errors and loading messages stay until they are closed or replaced. Other
  messages close after eight seconds, but not while the pointer or the keyboard
  focus is on them.
- A failure that happens again is shown and announced again. A message that was
  closed does not come back with another tab or document.
- Messages can be closed by pointer and by keyboard. Their text has a contrast of
  at least 4.5:1 in the light and the dark appearance and fits on screens from a
  width of 320 pixels without horizontal scrolling.
- Without an open document, messages keep their places on the landing page.

## Opening a folder

- "Open folder" opens the supported design and companion files of the chosen
  folder and its subfolders. Files of other kinds are not read.
- A chosen folder without supported files is reported as an error that names
  the supported formats.
- A folder that cannot be read while it is searched, for example because it was
  moved or deleted, is reported as an error, and nothing opens.
- Both messages run through the app state. They appear on the landing page and
  over an open document, which stays open, in every language of the app.
- Closing the folder dialog without choosing a folder reports nothing and
  changes nothing.
- Browsers without directory handles pass the whole folder to the file input and
  report a folder without supported files the same way.

## Fullscreen

- While a document is open, a button at the end of the viewer tabs lets it fill
  the screen in all tabs. The landing page has no such button.
- Fullscreen hides the header, the footer, and the PCB Styler tip. Viewer tabs,
  messages, and dialogs stay usable, and so does the sidebar in windows wider
  than 860 pixels.
- The button names what it does next in every language of the app. It is reached
  by keyboard and stays in view when the tabs scroll.
- The button and the Escape key return to the page, which looks as before.
  Closing the last document leaves fullscreen as well.
- Where the browser has no fullscreen mode for pages or refuses it, the document
  fills the window.

## Schematic drawing sheets

- The Settings panel offers automatic, source and hidden drawing sheets.
  A saved choice applies to later sessions. Unknown choices use automatic mode.
- Automatic mode opens Altium imports without an added frame, zone labels or
  title block. Source mode draws the enabled Altium elements at the sheet's
  native coordinates. Graphics authored in the schematic remain visible.
- In automatic and source modes the KiCad project worksheet replaces the
  standard drawing sheet, including when the selected template is blank.
  Hidden mode omits the worksheet. Missing referenced templates produce a
  warning and use the standard sheet.
- Changing the preference preserves zoom, pan, component and net selection.
  The first drawing and the final drawing agree even when other project files
  finish loading later.
- The title block of a KiCad sheet states its page, the number of sheets, its path, and its
  name as KiCad does. The path of a root sheet is `/`, also when the project names it. A file
  that several sheets use shows the values of its lowest page.
- Embedded drawing sheets come from the owning project's root schematic.
  A selected child sheet uses the same layout on its first and final drawing.
- Project-relative paths may address another folder in the same archive or
  Git repository and revision. An unambiguous relocated file supplied with
  the project can fulfill an external template reference.
- KiCad users can select a local worksheet or explicitly load a direct HTTPS
  address in Settings. Preserve the previous choice on failure. Reset restores
  the project drawing sheet. Manual choices are session-only and isolated by
  project. Never contact an external site just because a document names it.

## Sidebar width

- A handle between the sidebar and the drawing changes the width of the sidebar
  by dragging with mouse, finger, or pen, in all tabs and in fullscreen. Its grip
  is always visible, and the pointer shows that it can be moved sideways.
- The drawing follows while the handle moves. The sidebar keeps at least 320
  pixels, and 340 pixels stay for the drawing and the gap.
- The browser stores the chosen width and applies it on later visits. A smaller
  window limits the width without changing the stored one. Nothing is sent to a
  server.
- A double-click on the handle returns to the default width and removes the
  stored one. A click without movement changes nothing.
- The handle is reached by keyboard: the left and right arrow keys move it, and
  Home and End go to the limits. Its name, its position, and its limits are
  available to assistive technology, its texts in every language of the app.
- Without browser storage the width applies until the page is closed.
- There is no handle while the sidebar is collapsed, or in windows up to 860
  pixels width, where the sidebar stands under the drawing.

## Layers of Altium boards

- Each layer in the list hides and shows its own tracks, arcs, areas, texts, pads, and vias,
  and those of no other layer. This counts on both sides, for one layer and for several.
- It does not matter whether the file lists the stack of the board, or how the board names
  its layers.
- Copper on hidden layers takes no clicks.
- The bottom view shows the texts of drawing layers that name the bottom, such as
  `Bottom Assembly`, and not those that name the top.

## Clicked objects of boards

- Straight tracks and the arcs of tracks can be clicked in their full width, on boards of every format.
- The sidebar lists what lies under a click, under the pointer, or in a measured area. Every row
  says in the language of the app what the object is: a component, a pad, a via, a track, a drill
  hole, or a slot, and in a measured area also a zone, a text, a note, a keepout, or the board.
- The names are the same for KiCad, Altium, CircuitJSON, and Gerber boards.
- One row is marked, that of the object which the click has chosen.
- Lines are tracks on copper only. Lines on the keepout layer, on overlays, and on mechanical
  layers of an Altium board take no clicks, whatever the board calls these layers.

## Keepouts of boards

- The board view shows the keepouts of KiCad, Altium, and CircuitJSON boards as tinted
  areas with a dashed red edge, above the copper and below texts and pads. Those of KiCad
  footprints belong to them.
- Areas on the shown side and on inner layers are drawn in full, those of the other
  side only are weaker.
- The list of objects has an entry for keepouts, named in every language of the app.
- A keepout of a KiCad board disappears when all of its layers are hidden.
- Keepouts count as no copper, belong to no net, and take no clicks.

## Sliders of objects

- Every slider in the list of objects makes its own objects paler, on both sides of the boards
  of every format, and hides them at 0 %. Nothing else changes.
- An object keeps the share of its strength that the slider states, so it is never stronger than
  without a slider.
- The sliders for parts take all that belongs to the parts of a side: pads and their holes,
  silkscreen, texts, copper drawings, and openings of the solder mask.
- Areas that KiCad fills on the silkscreen or the solder mask follow the slider of their layer
  and the one of the zones.
- Shapes that a KiCad board or footprint draws on copper follow the slider of the zones if they are
  filled, and the one of the tracks otherwise.
- A drilled pad follows the slider of the pads together with its hole. The slider of the holes
  takes the hole alone, and holes without copper around them.
- Notes and drawings follow the slider of the layer that they lie on, and texts on every layer also
  the one of the footprint texts.
- An object that follows several sliders is as pale as the lowest one says, in whatever order
  they were moved. This is also true for the hole of a pad or a via.
- A moving slider shows at once what its release will show.
- What stands at 0 % takes no clicks, and a measured area leaves it out. That includes the pads of
  hidden parts. All that is still visible can be clicked and counts in a measured area.
- Drawings of Gerber files do not tell the side of a part, so the sliders for parts change nothing
  there.

## Shape of the board

- The board view shows a KiCad board as it is cut, on both sides: slots, holes, and other cutouts
  stay empty, also those that parts bring along, and round boards are round. A slot across several
  boards leaves nothing between them, and slots of a part are no boards, wherever the part is.
- A KiCad part without a 3D model gets a stand-in body as large as its package drawing, whatever shapes
  the drawing consists of.
- A KiCad file without a board edge gets a rectangle around everything as its board, with 4 mm of room.
  It has the same size in the board view, in 3D, in exported files, and in the overview.
- Loose lines, repeated lines, and gaps of up to 0.01 mm in the outline do not change the shape
  of the board, in the board view, in 3D, and in exported files.
- The order and direction in which a Gerber file draws the lines of an edge do not change the shape
  of the board either. Round corners are round, and cutouts and windows are open.
- A file can hold several boards, beside each other or one within a cutout of another. All of them
  are shown in the board view, in 3D, and in exported files, each with its own cutouts.
- The overview states the board in its full size, with long arcs and curves as far as they reach, and
  several boards by the room that they take up together.
- Every hole and cutout is open in exported STEP, WRL, GLTF, and GLB files, also under copper
  areas, at the ends of tracks, and under other pads and texts, for boards of every format.
- Connected lines are one body in exported files, on copper and on the silkscreen, and cover the
  same places as in the board. GLTF and GLB files hold equal corners of a body once.
- In GLB, tracks, arcs and copper lettering sit above pours on both faces.
  Pads sit above the tracks and the plating stays visible inside drilled holes.
  STEP, WRL and JSON glTF retain the original dimensions.
- A slot in a turned pad points the same way in the board view, in 3D, and in exported files.

## Round corners of rectangles

- Rectangles for which KiCad 10 states a radius have round corners: as the edge or a cutout of a
  board, on each of its layers, in pads with a shape of their own, and in symbols. This holds for
  the board view, clicks, the 3D view, schematics, symbol libraries, and exported files.
- The radius reaches at most to the middle of the shorter side, and dashes and dots follow the
  round corners.
- Exported KiCad files state lines and arcs instead of the radius, so that KiCad 8 and 9 can open
  them. Symbols that are exported for Altium Designer use its round rectangles, and slanted
  ones become areas whose corners consist of short lines.

## Areas beside the copper

- An area that KiCad fills on the silkscreen, the solder mask, or another layer beside the
  copper looks like a polygon drawn on that layer. It shows only from its side and
  disappears with its layer.
- It has no net and is no copper, also in 3D and in exported files. The way back to KiCad
  writes it as a polygon on its layer.

## Shapes on copper

- Lines, arcs, curves, rectangles, circles, and polygons that a KiCad board or its parts
  draw on `F.Cu` or `B.Cu` are copper: the board view, the 3D view, and exported boards
  (STEP, WRL, GLTF, GLB) show them on their side, in their place, and in their size.
- Shapes without a filling show their line only, in the width the board states. This holds
  for the silkscreen too.
- Dashed, dotted, and dash-dotted lines have their gaps on every layer of the board view, and
  on copper and the silkscreen also in 3D and in exported boards. As in KiCad, dashed shapes have no filling.
- Dimensions, targets, and barcodes on copper are copper. The board view shows the bars of
  barcodes. Images on copper are not made by KiCad, so 3D and exports leave them out.
- The silkscreen of 3D views and exported boards shows the lines of dimensions and targets and
  the bars of barcodes as well. A filled shape reaches up to the edge of its line.
- Copper that KiCad also puts on the mask layer of its side is bare in 3D. Exported boards
  show all copper in one color.
- Shapes and copper areas on inner layers are not visible in 3D or in exported boards.
- Gold-plated contacts of parts shine like metal in 3D, in pale tones as well, also when a model
  holds all pins of a header in one shape and they stand in plated holes, or draws a contact in
  several parts of the same color. Silver contacts in neutral light grays shine the same way, dark
  and colored housings stay dull.

## Texts in outline fonts on Altium boards

- A text in a TrueType font has the font, the weight, and the size that the file states, on
  every layer and both sides of the board view and in 3D. This goes for boards with a font of
  their own too, whatever else the field of its name holds.
- In the board view and in 3D, letters stand apart by their widths alone, as in Altium Designer,
  and every space counts.
- Such a text starts with the visible edge of its first letter at the place that the file states, in
  every direction, on both sides, in the board view and in 3D. The room beside the letter does not
  count. Exported boards have letters of their own and start them at the same place.
- Captions of barcodes are bold.

## Texts in stroke fonts on Altium boards

- The board view draws these texts with the lines of Altium Designer: the letters of its fonts
  Default and Sans Serif, as high as the file states and as wide as its pen, on the silkscreen,
  on copper, and on mechanical layers of both sides.
- The first stroke and the feet of the letters lie on the place of the text, as in 3D. Text frames
  hold them at their nine points and break lines that are too wide.
- A text with a letter whose shape is not known, such as an umlaut, is written in a font of the
  system in the same size.

## Inverted texts of Altium boards

- An inverted text in a TrueType font is a filled area with the letters cut out of it. The
  area fits the letters as in Altium Designer, with the margin that the board states on
  all four sides and with square corners. Every area shows its own letters.
- The first drawing of a board shows the same areas as later ones, also when the font comes
  with the board and the browser has not loaded it yet.
- An area with a size of its own lies at the place and holds the letters at the point that
  the board states. It grows when they do not fit.
- The 3D view and exported boards show the same areas with the letters at the same places as
  the board view, on the silkscreen and on copper of both sides, also for turned and
  mirrored texts and for several lines.

## Metal connector shells in the 3D view

- A silver shell around an insulating insert keeps the satin finish of a shield
  even when its mounting tabs are soldered to the board.
- Silver and gold contacts keep their shine, including pins in the same model
  material group as the shell. Model colors and solder joints stay the same.

## Board edges in the 3D view

- The mask and laminate define the cut edge without an extra perimeter line.
- When a board turns, only the silkscreen on the face towards the camera is
  visible. Print near a cut stays on its own side, including at rounded corners.

## Sidebar of the 3D view

- A button at the right end of the 3D toolbar hides the sidebar with the detail
  toggles and the component inspector. A button in the same place shows it again.
- Without the sidebar the board uses the whole width of the 3D view. The camera,
  the detail toggles, and the selected component stay as they are.
- The browser stores the choice and applies it to every board and on later
  visits. Nothing is sent to a server. Without browser storage the choice applies
  until the page is closed.
- The sidebar is shown by default.
- The button works with mouse, finger, pen, and keyboard, in fullscreen, and at
  every window width. It has a name in every language of the app.

## Export of a single part

- The inspector of the 3D view exports the selected part as a KiCad symbol and
  footprint with a small project, as Altium libraries, or as CircuitJSON. The part
  can come from KiCad, Altium, and CircuitJSON files.
- The symbol comes from the open sheet that belongs to the board. Its pins keep
  their place, direction, length, name, and number, and its drawing keeps its
  lines, fills, and texts. Its origin is the one it has on the sheet. Units on
  other open sheets of the project belong to it.
- Sheet files that a KiCad design no longer shows lend its parts neither symbol nor
  value. Their references may belong to other parts by now.
- A part of a sheet that a design uses several times gets the symbol of this sheet in
  every use, also if the file names only the reference of one of them or none. The
  exported symbol shows the reference of the part. This holds for KiCad and Altium.
- Two designs may be open together, also two versions in one folder. A board takes
  symbols and values from its own sheets, whichever file was opened first.
- Other symbols of the sheet can have the reference of the part. Units of the part
  are never missing because of them, also on further sheets. Such a symbol comes with
  the part to KiCad and CircuitJSON, also if it has the same pins. With one unit it has
  no letter behind the reference in KiCad. What the sheet draws twice comes once: a unit,
  or a symbol with one unit whose fields are all the same.
- Every exported symbol has the name of its own library symbol, also if others share the
  reference. Different drawings with the same name get a number behind it. Units that
  together form one symbol have one name.
- An Altium library holds one symbol, in which every pin stands once. Another symbol
  with the reference adds to it only if it brings further pins.
- While the reference still waits for its number, such as `R?`, only one of the symbols
  comes with the part.
- A sheet of another design lends the part nothing, although it has a part with the
  same reference: no symbol, no name, and no value. The export is then the same as
  without this sheet, in every format. A part that is selected on a sheet likewise gets
  no footprint of another design. The files decide this by what they state: unique ids,
  values, footprints, pins and pads, and folders.
- A board and its sheets belong together also when they were opened one after the other
  as single files, when they write values differently, and when the board states none.
- The footprint lies as in a library, whatever its place, angle, and side on the
  board, and so do its designator and value. Unplated holes stay holes and are no
  pins. Pads without a number stay without one, and openings of the paste mask are
  no copper.
- Keepouts of the footprint come with it to KiCad and Altium, with their area, their
  layers, and what they keep away. They are never copper. Altium footprints leave out
  those that only keep whole footprints away, which Altium does not know.
- The drawing of the footprint comes with it: lines, arcs, circles, and filled areas
  on silkscreen, mask, paste, and mechanical layers, also from Altium boards. Round
  shapes and round corners stay round, and copper lines of the part come with it.
- Texts of the footprint read as in its library, whichever side of the board the part
  and the text are on.
- Notes and texts on copper keep their layer in KiCad and in Altium footprints, and hidden
  texts are left out of Altium footprints. Both keep inverted texts, whose letters are
  holes in a filled area; Altium footprints also keep the size of the area and the place
  of the text in it. Inner layers count as in the library for parts on both sides. KiCad
  reverses them for parts on the bottom, so KiCad footprints of such parts hold pads, texts,
  and drawings on inner layers in the reverse order, whatever the board is made with.
- Texts of KiCad parts stand in Altium footprints at the height at which KiCad draws them,
  for every alignment and for the stroke font as well as for others.
- Texts in Altium footprints are placed by the width that Altium Designer draws, so centered
  ones have their middle and right-aligned ones their end where the source has them. The room
  that KiCad leaves beside the first and the last letter is kept, which differs from letter
  to letter.
- Lines and areas on the layers for notes, masks, paste, and glue of KiCad parts stay on
  their layer in both exports. Curves run as in KiCad, and filled circles keep their size.
- Lines, arcs, circles, and areas that a KiCad or Altium part draws on copper stay on their
  copper layer in both exports. Arcs and circles stay arcs and circles. Dashes, dimensions,
  and barcodes come as lines and areas that look the same, and bare copper stays bare.
- Texts of dimensions in KiCad parts are as readable as in KiCad, at every angle and on both
  sides, on the board, in 3D, and in all exports.
- KiCad opens every exported footprint, also one that has holes without copper.
- The files carry the name of the footprint. Without one, a symbol of a library keeps
  its own name and a part of a sheet its reference. The kind of a part, such as
  `simple_chip`, is never a name. Characters that a system refuses in file names
  become `_`.
- A part that shares its reference with others is exported with its own pads and 3D
  models only. The files carry its reference.
- An exported part has the same 3D models as in the 3D view. A model entry that remained from an
  earlier version of its footprint is left out when another entry of the part replaces it.
- A part of an Altium board is exported with the 3D model that the board file
  carries. No online source is asked for a model that is in the file.
- An OBJ model comes with the material files it names, so it keeps its colors. The manifest
  lists material files that are not open.
- Of several models with the same file name, the part gets the one in the folder that its
  footprint states.
- The exported `.SchLib` and `.PcbLib` files open in Altium Designer, and KiCad
  imports them. Symbol and footprint are linked, slots, rounded corners, and holes
  beside the middle are kept, and STEP models are embedded. Copper of any other shape is
  an area over a pad with the number and the hole, with the same solder mask and paste. Designator and value are left to the placed part.
- Pins and pads with the same number are connected, also numbers such as `A1`. The
  numbers are those of the open documents.
- What the open documents do not state is listed in the manifest of the archive.
  The status message says it in the language of the app when the symbol is only a
  box or missing, and when the footprint has no pads or no pad numbers.
- KiCad opens the exported files without changes.
