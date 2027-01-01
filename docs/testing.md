# Testing

## Strategy

- Unit-test normalized viewer state behavior
- Open a nested KiCad drawing directly and from Project. Collapse its branch,
  switch panels and follow a symbol to reveal it again. Choose the same sheet
  under a second parent and use Back to reach that parent and then the root.
  Check cyclic links, duplicate basenames and separate openings of a project.
- Verify integration with the converged Altium, KiCad, Gerber, CircuitJSON,
  and PCB Scene3D package family
- Parse horizontal, diagonal, and vertical plated Gerber routed slots through
  the real project loader and assert canonical dimensions and board-space angle
  at viewer intake
- Preserve disjoint Gerber profiles as separate runtime/export substrates
- Open generated ZIP archives of every format and of all formats together, with
  a Git LFS pointer, a damaged file, or a foreign `.json` file inside, with only
  3D models beside a loose design, and beside their unpacked files: every
  readable document opens once, and every file that did not open is named once
- Choose a view while a local file, a sample, or a Git URL is loading: it stays
  open if the loaded documents have it, also when two loads overlap
- Choose a view while a chosen or dropped folder is still searched: it stays
  open as well, but a view chosen before the folder does not
- Pin the registry Gerber Toolkit release that rejects pen-separated mechanical
  frame strokes as canonical cutouts; detailed draw-run, transparent
  containment, step-repeat, region, profile, concave-intersection, scale, and
  quantized-arc regressions stay in the toolkit-owned suite
- Retain exact STEP bytes for both KiCad ZIP and directory-upload companions
  under bounded `decodeAssets: 'full'` project loading
- Load the bundled multi-entry KiCad demo through the published browser worker
  protocol and verify public project entries, binary assets, and caller-buffer
  ownership without app-private transport fields
- Resolve KiCad `${KIPRJMOD}` to the canonical asset name and verify the real
  viewer receives exact bytes, board placement, and independent local model
  transforms without an app resolver
- Prove independent mixed-format project groups start concurrently while
  canonical results remain in deterministic toolkit order
- When overlapping project groups report the same canonical asset, retain the
  payload-bearing record instead of an earlier metadata-only duplicate
- Take over a worker result whose native extension holds a record with 20,000
  properties and verify the page gets its pauses, shared objects stay one
  object, and the whole document is locked afterwards
- Verify canonical envelope routing, context/index reuse, and retained native
  `/extensions` imports. Fidelity-sensitive Altium/KiCad schematic and KiCad
  PCB interaction paths must resolve the native extension before the canonical
  fallback; BOM and KiCad 3D must remain canonical.
- Verify the view models of Altium and KiCad documents preserve theme
  colors, symbol bodies, wiring, text placement, free graphics, packed images,
  hidden labels, and canonical document identity.
- Verify canonical KiCad 3D preserves `source.format`, keeps omitted trace,
  pour, and via mask-opening values covered, and leaves explicit openings
  exposed with the correct material groups.
- Open made-up Git LFS pointers, web pages, and empty files named `.SchDoc` or
  `.PcbDoc` alone, beside a readable sheet, over an open document, behind a
  GitHub address, and among the project files that a GitHub folder loads after
  its first sheet: the readable sheet opens, and the error message names every
  file that did not open with its reason, the first three in full and the rest
  counted, also in the language of the page
- Load a generated native Altium sheet with many placed parts through the
  project loader and verify the project reports no diagnostics and the sheet
  renders its first and last part; owner-number resolution details stay in the
  toolkit-owned suite
- Load a generated native Altium sheet with two sheet symbols through the
  project loader and verify every sheet entry is drawn on the outline of the
  sheet symbol that owns it, with field names in mixed case and in upper
  case; numbering and net-membership details stay in the toolkit-owned suite
- Load a generated native Altium sheet whose sheet symbols draw, hide, or
  lack the text that names them and verify the sheet and its CircuitJSON form,
  opened as a document of its own, both draw every stored name once and no
  hidden name, with field names in mixed case and in upper case, and that a
  symbol without such a text keeps its generated label
- Load a generated native Altium sheet with two harness connectors in the
  auxiliary record stream through the project loader and verify every harness
  entry and type label is drawn on the connector that owns it, with field
  names in mixed case and in upper case
- Resolve the paints of a rendered harness connector and its entry labels
  against the light and the dark viewer stylesheet and verify the labels keep
  a contrast of at least 3:1 on the connector body
- Resolve the colors a CircuitJSON schematic states against the dark viewer
  stylesheet and verify texts and lines keep a contrast of at least 3:1, and
  that the rail and landing previews carry the same colors
- Load a generated KiCad 6 sheet, which stores `(color 0 0 0 0)` for every
  stroke without a chosen color, through the project loader and verify it draws
  the same lines as a sheet that leaves the color out
- Load a generated KiCad symbol library with two symbols through the project
  loader and verify they lie side by side with readable names, stand upright,
  and leave a shape without a fill empty
- Verify real project loading resolves native project strings and the
  toolkit-owned renderer suppresses hidden fallback labels without an app
  rewrite helper
- Verify direct files, folder trees, project companions, and session assets
  preserve 3MF format and exact source path through viewer intake
- Validate required project structure and source/test file line limits

## Commands

```bash
npm ci
npm test
npm run check:structured-data
npm run build:static
```

## Current Coverage

- In a 1280 × 500 Safari viewport, open the sidebar and enter the viewer's
  fullscreen layout. Scroll the tab strip down to Help. The button must be
  reachable without moving the top toolbar. Repeat with the PCB, schematic,
  BOM, diagnostics and 3D views. Check that Escape restores the normal layout.
- `tests/ui/app-view-scene3d-net-selection.test.mjs` follows a net from a
  deep link, the schematic and the board into a reused 3D view. In a browser,
  rotate the board and hide the models. The cyan line and blue rim should
  appear where a pin or package previously covered them. Hide copper, restore
  it and clear the selection. The camera should remain in place.
- `tests/app-state.test.mjs`: state defaults, patching, subscriptions
- `tests/ui/renderers.test.mjs`: ECAD Forge 3D shell renderer coverage
- `tests/app-meta-loader.test.mjs`: browser metadata endpoint fallback behavior
- `tests/php-app-meta-endpoint.test.mjs`: deployable PHP metadata endpoint payloads
- `tests/static-deploy-builder.test.mjs`: static Apache artifact cache-busting coverage; browsers keep release files but no page
- `tests/static-module-bundler.test.mjs` checks that worker and module URLs stay
  valid, error classes keep their names and missing modules stop the build. It
  runs the split lazy reader and checks its exports and import order.
- `tests/demo-file-download.test.mjs` checks recovery from a connection reset
  during a response body or a temporary HTTP error, replacement by a full
  response, rejection of mismatched ranges and file revisions, and cancellation.
  `tests/hero-preview-demo-lifecycle.test.mjs` covers a sustained outage followed
  by a return to the landing page.
- `tests/startup-guard.test.mjs` checks the limit of three parallel startup downloads,
  immediate reuse of each free slot and the switch to serial retries after
  an interruption. It covers stalled bodies, native entry order,
  the single fallback reload, its deadline, offline use and blocked storage.
- `tests/git-project-startup.test.mjs` covers the early GitHub download,
  source selection, URL changes, delayed error handling and reuse of the
  preferred board. The startup guard tests hold a dependency open and
  check that a retry finishes before the first entry runs.
- `tests/static-release-build.test.mjs` checks that every page, import and worker
  stays inside its release. The startup list covers the static graph exactly once,
  excludes lazy imports and keeps each startup module below or at 384 KiB.
  The list through the early entry must contain all its static dependencies.
  The app starts with at most 40 distinct modules. The STEP importer loads
  at most 20 modules of at most 1 MiB each across all readers and reports a reader
  that does not arrive. Public URLs keep their root path.
- `tests/static-release-deployer.test.mjs`: upload, switch, rollback, and cleanup against a small FTP server; the served release is complete at every stored file
- `tests/server-startup.test.mjs`: the local server states the address under which it
  answers, a port in use ends its start with an error, and it delivers pages, modules, and
  component searches
- `tests/server-startup.test.mjs` and `tests/static-deploy-builder.test.mjs`:
  the local server delivers the STEP importer as the plain modules of its package, and
  the website holds its worker, which reads a STEP file, and its license files
- `tests/static-release-build.test.mjs` also sends a two-color STEP compound
  to the deployed worker. A forward reference sets a common surface color.
  Both bodies must retain their individual colors.
- `tests/deploy-ftp-workflow.test.mjs`: FTP workflow publishes complete releases only and offers a rollback
- `tests/seo-pages.test.mjs`: canonical SEO page metadata, JSON-LD graph shape, and structured-data drift tooling
- `tests/project-structure.test.mjs`: required file presence
- `tests/mjs-line-limit.test.mjs`: source and test file length guard
- `tests/toolkit-api-convergence.test.mjs`: converged dependency versions and
  extension-entrypoint enforcement, plus schema-valid KiCad parser and project
  output for legacy values and transformed artwork
- `tests/core/ecad-format-registry-canonical.test.mjs`: canonical source
  identity, viewer compatibility, shared context reuse, render reuse, and BOM
  derivation
- `tests/core/ecad-project-archives.test.mjs`: ZIP archives go to the toolkits
  of the files inside, CircuitJSON files and 3D models of an archive are
  unpacked, and archives without a design, with an archive inside, or with a
  damaged directory say why they do not open
- `tests/core/ecad-malformed-archive.test.mjs`: loading archives whose ZIP64
  fields are missing comes to an end for every format
- `tests/core/ecad-bom-value-classifier.test.mjs`,
  `tests/core/ecad-bom-row-sorter.test.mjs`, and
  `tests/core/ecad-bom-row-search-index.test.mjs`: electrical value parsing
  and type-grouped ordering, per-column BOM sorting, and the search text built
  from every part parameter
- `tests/ui/viewer-sidebar-component-search.test.mjs`: the footprint and symbol
  list finds parts by any property they carry, in any letter case and with
  several terms, and text that every part shares does not defeat the search
- `tests/core/ecad-part-search-text.test.mjs`: links and file paths count with
  the name at their end only, while part names with slashes stay complete
- `tests/core/ecad-part-search-matcher.test.mjs`: short numbers are looked up in
  designators and values first and anywhere only when no part has them there,
  while longer terms and names match anywhere
- `tests/ui/pcb-view-kicad-keepouts.test.mjs`: keepouts of a made-up KiCad board
  in the board view, hidden with their last layer and through the list of
  objects, and without part or net
- `tests/ui/altium-single-layers.test.mjs`: every copper layer of a made-up Altium
  board hides on its own, two of them hide together, and one of them stays alone, on
  both sides and with every kind of shape. The board names its layers as usual, on its
  own, or with the words of the other side, with and without a list of its stack.
  Clicks reach only the copper that is shown
- `tests/core/kicad-solder-mask-color.test.mjs` covers the named and custom
  KiCad mask colors in direct and asynchronous 3D builds, and the board body
  and pictures of exported files.
  `tests/core/pcb-covered-copper-in-exports.test.mjs` covers the color of copper
  below the mask in these pictures and in the bodies above them.
  `tests/core/pcb-drawn-mask-openings.test.mjs` covers bare copper where KiCad and
  Altium boards draw into their solder mask, `tests/core/pcb-mask-texts.test.mjs`
  where they write into it. To check model
  visibility, select a footprint with two loaded models, hide one, then
  hide and restore the whole component. Only the other model should be
  visible until the first is shown again. Test long filenames in a narrow
  inspector, with keyboard focus on the visibility button.
- `tests/core/ecad-scene3d-component-values.test.mjs`: the 3D components of a
  generated KiCad and a generated Altium board carry the value that the 3D
  inspector shows, and the KiCad ones their footprint
- `tests/core/altium-bom-values.test.mjs`: BOM rows of a generated native
  Altium sheet and board carry the comment of each part as value, split by
  value within one footprint, sort by electrical type, and stay without a value
  where a board part has no comment; schematic parts whose pins are on no net
  add no rows named after those pins
- `tests/core/selected-part-export-direction.test.mjs`: the board of an exported
  KiCad project holds the footprint of the library with its fields, a pad without
  a number stays without one, and a footprint stands upright when the board and
  the sheet come from different software
- `tests/core/selected-part-repeated-reference.test.mjs`: a part that shares its
  reference with others is exported with its own pads, and the keepout of a
  footprint is exported with it
- `tests/core/selected-part-foreign-sheets.test.mjs`: a sheet of another design with the
  same references lends an exported part nothing in any format, and a part of a sheet gets
  no footprint of another design, while sheets and boards that were opened one by one, with
  values written differently or left out, changed parts, and units on further sheets still
  belong together
- `tests/core/ecad-part-value.test.mjs`: values that mean the same however sheets and
  boards write them, and texts that state no value
- `tests/core/circuitjson-rows-without-part.test.mjs`: texts, notes, and 3D models of a
  board that name no part are drawn, exported, and kept out of the parts list and of
  the parts around them
- `tests/ui/viewer-sidebar-component-canonical.test.mjs`: footprints of canonical
  documents in the sidebar and their selection, own values for parts that share a
  reference, and symbols instead of kinds on sheets
- `tests/core/selected-part-dropped-sheets.test.mjs`: files of sheets that a KiCad design
  shows no more lend its parts no symbol and get no footprint, unless the board still
  names the same symbol. A sheet in use goes first, and files whose place nothing
  disproves stay as they are
- `tests/core/selected-part-repeated-sheets.test.mjs`: parts of every use of a repeated
  sheet are exported with the symbol that the board names and with their own reference, in
  all formats, from KiCad and Altium, with several units, and from sheets that state no
  numbers. The reference goes before the id, and a sheet in use before one left behind
- `tests/ui/viewer-sidebar-foreign-values.test.mjs`: the sidebar shows the values of a
  board and of its own sheets, never those of another design that is open, also of two
  versions in one folder and in any order of opening
- `tests/ui/pcb-net-highlight-css-renderer.test.mjs`: pads and vias of a
  highlighted net take the color of its tracks, also as grouped shapes, and drill
  holes keep theirs
- `tests/ui/pcb-net-spotlight.test.mjs`: a selected net lies above the dimmed board on
  both sides and below the marks of parts and measurements, its copies keep the groups
  that move and hide them, and the pointer alone only changes colors
- `tests/ui/net-highlight.test.mjs` checks the contrast of selected nets on both
  drawings and the order, extent and removal of the veil on a schematic when
  switching nets, zooming and clearing the selection.
- `tests/core/net-selection-pins.test.mjs`: nets without a label, or with another one on
  the board, are found by their pins in a generated KiCad design, are cleared in both
  documents, stay apart where pins are unclear, and reach files that load later
- `tests/core/net-selection-sheets.test.mjs`: nets of generated KiCad designs with several
  sheets. Sheets that swap their names between them, wires between two sheet symbols, a
  missing upper sheet or board, a name that belongs to another net of the board, a sheet
  used twice, also with parts of other projects, the same names in both of its uses, and
  sheets that contain each other
- `tests/core/net-selection-dropped-sheets.test.mjs`: files of sheets that a KiCad design
  shows no more, because their symbol is deleted or names another file. Their parts and
  symbols do not count, their names do. Files whose place nothing disproves stay as they
  are, also in copies of a design
- `tests/core/net-selection-altium-sheets.test.mjs`: the same for sheet entries and ports of
  Altium, whose names may differ in capitals and in the bar above them, and for a symbol
  that repeats a sheet
- `tests/ui/board-net-names.test.mjs`: a generated KiCad board with 27 nets, whose
  names hold slashes, signs, brackets, quotes, or letters outside of English or
  become alike in CircuitJSON. Rows light the copper of their net on both sides,
  clicks, the pointer, and measured areas mark its row, search and copy button know
  the names of the file, and the board saved as CircuitJSON keeps its nets apart
- `tests/core/net-name-index.test.mjs`, `tests/core/net-selection-names.test.mjs`,
  and `tests/core/ecad-pcb-net-identity.test.mjs`: keys and names of the file, which
  net a link opens, which nets of two documents are the same, and boards of other
  formats, whose nets keep their names
- `tests/ui/schematic-component-areas.test.mjs`: click areas and selection
  frames of symbols with a rectangle, of lines only, turned, in several parts,
  without graphics, and of sheet symbols, the visible extent of every shape,
  and which area lies on top where several overlap
- `tests/ui/altium-schematic-component-areas.test.mjs` and
  `tests/ui/kicad-schematic-component-areas.test.mjs`: the same cases on
  generated native Altium and KiCad sheets, read and drawn like an opened file,
  with the pins of every symbol, also of every unit of a KiCad component that
  is placed in several units or shown in the preview of a symbol library
- `tests/core/altium-schematic-symbol-layout.test.mjs` loads a generated Altium sheet through the app
  and checks that a square symbol keeps its corners and that its pin name and number use separate fonts.
- `tests/core/altium-schematic-connections.test.mjs`: generated native Altium
  sheets connect objects that touch without a wire, keep wires apart that
  differ in their decimals only, count a component drawn in several parts once
  in the BOM and in the net list, join the nets of both names where a wire has
  two, leave sheet symbols out of both lists, and have the size of their
  standard format or their custom size. A generated sheet that means its stored
  size has to set `UseCustomSheet=T`
- `tests/core/kicad-schematic-connections.test.mjs`: generated KiCad sheets
  count every pin of a part for its net, also where pins share a name, name
  nets after their power symbols, and leave these out of the BOM and the
  component list
- `tests/core/schematic-sheet-size.test.mjs`: the overview states the size of generated
  KiCad and native Altium sheets in millimeters, named and custom, lying and upright, and
  leaves the size of CircuitJSON sheets as stated
- `tests/core/kicad-sheet-title-blocks.test.mjs`: the title block of every sheet of a
  generated KiCad project states its own path and page, in the first and in the final drawing
- `tests/core/kicad-schematic-part-properties.test.mjs`: generated KiCad sheets
  find their parts by hidden symbol properties, keep leading zeros, list parts
  with other manufacturer part numbers in rows of their own, and count a part of
  several units once
- `tests/core/kicad-symbol-drawings.test.mjs`: generated KiCad sheets show the
  texts inside of symbols, also of turned ones, and generated symbol libraries
  show the units of a symbol side by side in their first body style, list the
  symbol once, and mark an inverted pin with a circle
- `tests/core/kicad-derived-symbols.test.mjs`: symbols of a generated library
  that extend another one, also over two steps, are drawn and exported with the
  pins and the body of their base, and a missing base brings a warning
- `tests/core/selected-part-symbol-export.test.mjs`,
  `tests/core/selected-part-footprint-export.test.mjs`, and
  `tests/core/selected-part-source-conventions.test.mjs`: a part of generated
  boards and sheets is exported with its symbol, all units, and its footprint
  from every angle and side, keeps the connections of pins and pads, comes from
  KiCad, Altium, and other CircuitJSON alike, and reports what is missing
- `tests/core/altium-pcb-copper-areas.test.mjs`: a generated native Altium board
  draws every copper area, also behind an outline with 256 or 512 corners
- `tests/core/altium-pcb-older-records.test.mjs`: a generated native Altium board
  draws its vias and fills in the record lengths of earlier and current versions
- `tests/core/altium-pcb-keepout-tracks.test.mjs`: tracks of a generated native Altium
  board that are keepouts do not count as tracks in the overview
- `tests/core/altium-pcb-arc-ways.test.mjs`: short, half, and long arcs of a generated
  native Altium board follow their stored way in the board view from both sides
- `tests/core/altium-pcb-inverted-text-frames.test.mjs`: the filled areas of inverted texts
  of a generated native Altium board, whose font comes with it, fit their letters from the
  first drawing on, on both sides, whatever widths the browser measures before it has
  loaded the font
- `tests/core/altium-text-places.test.mjs`: plain texts in the outline font of a generated native
  Altium board start with the visible edge of their first letter in the board view and in 3D,
  turned and turned over too, on the silkscreen and on copper of both sides
- `tests/core/altium-stroke-text-drawing.test.mjs`: the board view draws the letters of a generated
  Altium board with the strokes, the pen, and the place of Altium Designer on both sides
- `tests/core/altium-stroke-text-places.test.mjs`: silkscreen texts in the stroke font of a generated
  Altium board stand on their place and have the width of Altium Designer as bodies of an exported
  board, turned and on the bottom too
- `tests/core/altium-scene3d-text-widths.test.mjs`: letters in the outline font of a generated
  native Altium board keep their distances in 3D when the browser moves pairs of letters closer
  together, on the silkscreen and on copper of both sides
- `tests/core/altium-scene3d-inverted-text-areas.test.mjs`: the filled areas of inverted
  texts of a generated native Altium board and the letters in them lie at the same places
  in the board view, in the 3D view, and in exported GLB, GLTF, WRL, and STEP files. It has
  areas at all nine points, turned, turned over, with two lines, too small for their
  letters, and without a size of their own, on the silkscreen and on copper of both sides
- `tests/core/altium-pcb-outline-size.test.mjs`: the overview and the 3D view of generated
  round and half round Altium boards use the size with the arcs of the outline; boards
  keep the narrow slots of their stored outline, and an arc counts as one segment
- `tests/core/selected-part-keepouts.test.mjs`: exported Altium and KiCad footprints keep
  the keepouts of a part of a generated native Altium board from both sides, with their
  area, layers, and what they keep away; Altium footprints keep round and turned ones and
  use the keepout layer for those on all copper layers
- `tests/core/kicad-text-boxes.test.mjs`: texts of KiCad boxes lie within their margins in
  3D and in exported parts, and each line of a text is a text of its own in Altium Designer
- `tests/ui/altium-copper-text-style.test.mjs`: the board view draws texts on the copper
  of a made-up Altium board in the color of copper
- `tests/ui/altium-text-fonts.test.mjs`: with the rules of the page, texts in the outline font of
  a made-up Altium board have the font, size, and weight of the file on every layer and both
  sides, also when the field of the font name holds the rest of a longer name. Texts in stroke
  fonts and the captions of barcodes stay bold
- `tests/core/selected-part-names.test.mjs`: exported library symbols keep their own
  names, parts without a footprint take their reference, and file names suit every
  system
- `tests/core/selected-part-pad-layers.test.mjs`: exported Altium and KiCad footprints
  keep the copper layers and oval shapes of pads without a hole, and a pad on all
  layers counts once
- `tests/core/kicad-large-boards.test.mjs`: a made-up KiCad board whose filled zones have a
  million corners together opens, is drawn, takes clicks, and builds its 3D scene
- `tests/core/ecad-parser-worker-transfer.test.mjs` and
  `tests/core/scene3d-worker-document.test.mjs`: a document that comes from the parser
  worker is sealed once, and the scene worker gets only what a scene needs
- `tests/frozen-document-cache.test.mjs`, `tests/core/ecad-pcb-primitives.test.mjs`,
  `tests/core/ecad-renderer-cache.test.mjs`, and
  `tests/ui/viewer-sidebar-frozen-documents.test.mjs`: results are kept for opened
  documents, which are frozen, and never for documents that may still change
- `tests/ui/pcb-view-mount.test.mjs`, `tests/ui/pcb-view-renderer-parts.test.mjs`,
  `tests/ui/schematic-sheet-drawing.test.mjs`, and
  `tests/ui/schematic-view-controller.test.mjs`: another state of a board or sheet
  exchanges styles and marks, and the drawing stays in the page
- `tests/ui/app-view-state-changes.test.mjs`, `tests/ui/app-view-board-tools.test.mjs`,
  `tests/ui/app-view-sidebar-rail.test.mjs`, and `tests/ui/markup-updater.test.mjs`:
  clicks in a fake page, rows of the sidebar that keep their elements, place, and focus,
  and a measurement that stays
- `tests/ui/heavy-drawing-gestures.test.mjs`, `tests/ui/svg-viewport-geometry.test.mjs`,
  `tests/ui/svg-viewport-presenter.test.mjs`, and `tests/ui/svg-paint-cover.test.mjs`:
  large drawings are moved as a finished picture and painted when the gesture rests
- `tests/ui/pcb-side-with-selected-part.test.mjs`: a newly selected part turns the board to
  its side once; after that the side chosen by hand stays with hidden layers and objects,
  sliders, nets, sidebar tabs, and languages
- `tests/ui/pcb-opposite-side-pad-palette.test.mjs`: pads of the other side have the color
  and strength of the tracks there, and keep them while a part is chosen, also as groups
- `tests/ui/kicad-pad-paint.test.mjs`: every shape of a KiCad pad in every place on a board has the
  color and strength of its place, from both sides and while another part is chosen
- `tests/core/svg-fade-css.test.mjs` and `tests/ui/pcb-joined-tracks.test.mjs`: shapes are
  translucent through their colors, and neighboring tracks of one net share an element
- `tests/ui/pcb-drawn-part-index.test.mjs`, `tests/ui/svg-element-cursor.test.mjs`, and
  `tests/ui/svg-element-editor.test.mjs`: places of parts in the markup of a board, and
  changes to it that also hold for names with `$`, `&`, and `<`
- `tests/ui/scene3d-preload-scheduler.test.mjs`: the 3D view loads ahead in idle time
  while a board is shown, or as soon as somebody is about to open it, and not when the
  browser saves data
- `tests/ui/view-tab-intent.test.mjs`, `tests/app-controller-view-intent.test.mjs`,
  `tests/scene3d-view-ahead.test.mjs`, and `tests/scene3d-controller-factory.test.mjs`: the
  scene of a board is prepared while the pointer or the focus rests on the 3D tab, and the
  view of the same board and files takes it once; both get the files of their own project
- `tests/core/scene3d-worker-document.test.mjs`: the documents and scenes that threads
  send each other contain what the other side needs, and no more; the worker builds the same
  scene from the rows and layers it gets as from the whole document, and does not check them
  a second time
- `tests/browser-address.test.mjs`: the address follows the view after a pause, and at
  once before the page is left
- `tests/core/selected-part-inner-layers.test.mjs`: KiCad puts texts, lines, and pads on
  inner layers of Altium and CircuitJSON parts back on their layer, on both sides of
  boards with 4, 6, 12, and 32 layers, also after saving as CircuitJSON and from the
  CircuitJSON file of the part alone; Altium
  footprints keep them too; arcs, areas, and keepouts of Altium parts on 12 layers
- `tests/core/selected-part-altium-layer-numbers.test.mjs`: Altium parts keep the numbers
  of their inner layers in Altium footprints on boards with planes, with layers out of turn,
  and with more than eight inner layers, on both sides, also after saving as CircuitJSON
  and from the CircuitJSON file of the part alone;
  pads stay off planes, and drilled pads of own shape have copper on signal layers only;
  texts on planes stay there in Altium footprints and become comments in KiCad
- `tests/core/selected-part-board-facts.test.mjs`: the CircuitJSON file of a part states
  the layers and the thickness of its board, also after a second export; 3D models keep
  their height above the board on both sides
- `tests/core/selected-part-text-heights.test.mjs`: texts of KiCad parts stand in Altium
  footprints where KiCad 10 draws them, in both fonts, every vertical alignment, and
  several sizes, pens, and angles, plain and inverted, on both sides
- `tests/core/selected-part-text-sides.test.mjs`: left-aligned, centered, and right-aligned
  texts of KiCad parts stand in Altium footprints sideways where KiCad 10 draws them, with
  the widths that Altium Designer draws and the room that KiCad leaves beside each letter,
  in the stroke font and in Arial, mirrored, inverted, and on both sides
- `tests/core/selected-part-altium-pads.test.mjs`: a part of a generated native
  Altium board and sheet has the same numbers on pins and pads, such as `1` and
  `A1`, on both sides of the board, and pads without a name are reported
- `tests/core/selected-part-drawings.test.mjs`: lines, arcs, circles, fills, and areas
  of a part of a generated native Altium board keep their place, layer, and shape in
  the exported KiCad and Altium footprint, on both sides of the board and at every angle
- `tests/core/selected-part-shapes.test.mjs`: round pads on layers without copper, printed
  paste, round corners, and copper lines of a part in the exported KiCad and Altium
  footprint, and holes without copper
- `tests/core/selected-part-texts.test.mjs`: texts of a part on both sides of the board,
  readable and mirrored, keep their side, angle, and direction in the exported KiCad and
  Altium footprint, for parts of generated KiCad, native Altium, and CircuitJSON boards;
  notes and texts on copper keep their layer in both, inverted texts keep their filled
  area with its size and alignment, and hidden texts stay out of Altium files
- `tests/core/selected-part-note-drawings.test.mjs`: lines, circles, and areas on layers
  for notes, masks, and paste of a generated KiCad part keep their layer, place, and
  filling in the exported KiCad and Altium footprint, for both sides of the board
- `tests/core/selected-part-copper.test.mjs`: lines, arcs, circles, and areas that a
  generated KiCad part draws on four copper layers, and arcs, fills, and regions of a
  generated native Altium part, in the exported KiCad and Altium footprint, for both sides
  of the board; dashes, a QR code with its holes, and copper without solder mask as well
- `tests/core/selected-part-silkscreen-details.test.mjs`: dashes and a QR code on the
  silkscreen of a made-up KiCad part in the exported KiCad and Altium footprint, for both
  sides of the board
- `tests/core/embedded-model-assets.test.mjs`: a part of an Altium board is
  exported with the 3D model that the board file carries, which lies on its pads on
  both sides, a missing model is still reported, and the online search leaves out
  models that the file holds
- `tests/core/kicad-sheet-shapes.test.mjs`: generated KiCad sheets show rule
  areas as a closed dashed frame, keep open polylines open, and hatch a shape
  instead of filling it
- `tests/core/ecad-gerber-layer-areas.test.mjs`: a generated fabrication package
  opens with all layers although the edges of one area almost meet, a stroke
  of a composed layer covers the round ends of its pen, and equal macros and
  equal layers keep their own places and sides
- `tests/ui/viewer-sidebar-net-canonical.test.mjs` and
  `tests/ui/viewer-sidebar-net-metadata.test.mjs`: pin counts of schematic nets
  in the sidebar, pins counted once for nets of one name, no number without
  pin metadata or on a board, and net colors
- `tests/ui/app-view-bom-panel.test.mjs` and
  `tests/ui/app-view-bom-panel-interaction.test.mjs`: BOM panel markup,
  translated search and sort controls, filtering while typing, header sorting,
  and search and sort state kept across re-renders per document
- `tests/ui/app-view-status-message.test.mjs`: the running app with a fake
  document, parser, and export services reports failed loads, unsupported files,
  companion files, and exports over the open document, leaves the document and
  its rendered view untouched, closes notes but not errors by itself, and
  reports the same failure twice; without an open document, messages stay on
  the landing page
- `tests/ui/app-view-status-message.test.mjs` also chooses folders: a folder
  without supported files and one that cannot be read are reported on the
  landing page and over the open document, which stays open, and closing the
  folder picker changes nothing
- `tests/ui/app-view-file-drop.test.mjs`: files and folders dropped anywhere on the
  page open there, text and links keep the behavior of the browser, and a folder
  that opens nothing says why
- `tests/ui/app-view-icon-clicks.test.mjs`: a click on the icon of a button counts as
  a click on the button
- `tests/ui/rendered-focus-keeper.test.mjs`: a control that is drawn again keeps the
  keyboard focus and the caret, also when its state changed; a focus that moved
  elsewhere stays there
- `tests/ui/focus-ring-styles.test.mjs`: every control shows the keyboard focus in full
  color, the open buttons show that of their hidden file inputs, and rings in
  scrolling areas are drawn inside
- `tests/ui/small-window-layout.test.mjs`: the drawing keeps a usable height in low
  windows and stands beside a strip of the page that scrolls
- `tests/ui/landing-preview-layout.test.mjs` and `tests/ui/sidebar-list-icons.test.mjs`:
  the landing preview and the icons of the sidebar lists keep their shape
- `tests/ui/app-view-landing-preview.test.mjs`: the start page shows the live board without
  a click, a tab chosen while the demo loads stays selected, and opening a project ends
  the 3D runtime of the preview
- `tests/core/simulation-document-rows.test.mjs`,
  `tests/ui/simulation-graph-geometry.test.mjs`, and
  `tests/ui/simulation-result-panel-renderer.test.mjs`: simulations stored in an opened
  CircuitJSON document are listed with the names of their parts, pins, and nets, and
  graphs keep their real range and their peaks
- `tests/core/ecad-kicad-model-library-client.test.mjs` checks official GitLab
  file, tag and tree requests, revision selection, retries and fallback order.
- `tests/core/ecad-model-original-priority.test.mjs` verifies the model files
  that reach 3D placements before and after a search, including ambiguous
  filenames, footprints with several models and bare mounting holes.
- `tests/core/ecad-model-search-progress.test.mjs`: the search for missing models counts
  the parts it has looked up
- `tests/core/ecad-localized-bom-renderer.test.mjs`: the parts list in other languages
- `tests/git-companion-downloads.test.mjs` covers the three concurrent model
  downloads, shared paths across project documents, partial failures and stable
  results even when a later file finishes first.
- `tests/github-step-download.test.mjs` checks that STEP models share a folder
  lookup, use the original file address in the project and keep their bytes.
  It also checks the last available API call, quota errors at either endpoint,
  missing metadata and incomplete transfers.
- `tests/step-reader-preload.test.mjs` and `tests/static-release-build.test.mjs`
  check the optional reader downloads, the release paths and the fallback
  when a transfer breaks. Data saver and offline mode skip these requests.
- `tests/git-lfs-source-loader.test.mjs`: models and design files that GitHub or GitLab
  keeps in Git LFS are loaded, and a pointer stays when its content is not delivered
- `tests/git-source-error.test.mjs`: problems with a Git address are reported in the
  language of the page
- `tests/core/ecad-project-progress.test.mjs` and
  `tests/core/ecad-parser-progress.test.mjs`: the steps of a load count with the time
  that they usually take, with files of one and of several formats, archives, and a first
  drawing. Large made-up boards, sheets, and Gerber packages report their way through
  every toolkit without a long pause
- `tests/ui/import-activity-progress.test.mjs`,
  `tests/load-activity-indicator.test.mjs`, `tests/ui/progress-glide.test.mjs`, and
  `tests/ui/progress-fill.test.mjs`: the bar of a load moves on between two reports, also
  while the page is blocked, never goes back, and is full only with the finished view
- `tests/aggregate-load-progress.test.mjs`: the progress bar of a 3D view follows the
  loading time that the view estimates, never goes back, and is full only at the end
- `tests/ui/load-activity-layout.test.mjs`: the progress bar keeps its height while its
  text changes, stands right below the opening controls of the landing page, and moves
  there without the page and with respect for `prefers-reduced-motion`
- `tests/ui/load-activity-scroll.test.mjs`: a load started on the landing page
  scrolls to the progress indicator once if it is not visible, then to the opened
  document, or to the message of a failed load; loading over an open document does
  not move the page
- `tests/ui/local-file-selection-collector.test.mjs` and
  `tests/ui/app-view-local-file-binder.test.mjs`: folder picking tells a closed
  picker, a folder without supported files, and a folder that cannot be read
  apart, reads only supported files, and reports through the binder; the file
  input of browsers without directory handles opens and reports the same way
- `tests/ui/local-file-picker.test.mjs`: the file dialog names the design files by
  their endings and offers files whose endings the system does not know. How iOS shows
  them can only be seen in Safari on a device or in the iOS Simulator, with files copied
  to "On My iPad"
- `tests/ui/viewer-status-layout.test.mjs`: the message box over the document is
  a live region that exists before its first message, has a labelled close
  button, fits on narrow screens, stays above the viewer and clear of the
  consent request, and keeps a text contrast of at least 4.5:1 in both themes
- `tests/ui/viewer-sidebar-resize-controller.test.mjs` and
  `tests/ui/viewer-sidebar-resize-layout.test.mjs`: the sidebar width follows
  the dragged handle and the keyboard within its limits, comes back on the next
  visit, survives a smaller window, returns to the default with a double-click,
  and works without browser storage; the handle stands in the middle between
  sidebar and drawing and only beside an open sidebar
- `tests/ui/scene3d-controls-toggle-controller.test.mjs` and
  `tests/ui/scene3d-controls-toggle-layout.test.mjs`: the sidebar of the 3D view
  is hidden and shown with its buttons, the choice comes back on the next visit
  and works without browser storage, the focus moves to the button that takes the
  place of the pressed one, and the board gets the room
- `tests/ui/app-view-scene3d-text-binding.test.mjs`,
  `tests/ui/app-view-scene3d-panel-controller.test.mjs`, and
  `tests/ui/lazy-scene3d-controller.test.mjs`: every text of the 3D shell names
  its key, a mounted scene gets its texts again once per change of the
  language, also while its runtime is still loading, and the progress names the model
  that is being read
- `tests/ui/app-view-content-reuse.test.mjs`: an open board or schematic stays
  mounted while another file loads or fails to load
- `tests/i18n-catalog.test.mjs`: every language file has every English
  fallback key and every key that the source names, all files share one key
  set of non-empty texts with the placeholders of the English text, and
  `en.json` equals the English fallback
- `tests/ui/viewer-sidebar-pseudo-locale.test.mjs`: every sidebar panel, the
  format coverage, the Gerber files, and the PCB measurement tools, rendered
  in a marked test language, show no English text of the app in their text or
  in their `aria-label`, `title`, `placeholder`, and `alt` attributes
- `tests/ui/pcb-assembly-export-progress-text.test.mjs`,
  `tests/app-controller-export-messages.test.mjs`, and
  `tests/core/pcb-assembly-export-service.test.mjs`: export progress, results,
  and failures in German, a stage for every step of a real GLB export, and the
  English service text for a phase without its own text
- `tests/core/ecad-native-fidelity-routing.test.mjs`: native-first Altium/KiCad
  schematic routing, native KiCad PCB/hit/layer routing, canonical fallback,
  and canonical BOM behavior
- `tests/core/ecad-scene3d-model-units.test.mjs`: size of WRL, OBJ, GLTF, and GLB models
  of the same body on a KiCad board in the 3D view and in the exported assembly, and
  beside an Altium board in the 3D view
- `tests/core/altium-models-from-archives.test.mjs`: 3D models that lie beside an Altium
  board in the folders of a ZIP archive, in the 3D view and in the exported assembly
- `tests/core/obj-material-files.test.mjs`: colors of OBJ models with material files of the
  same name in several folders, in the 3D view and in the exported GLB, WRL, and STEP
  files of KiCad, Altium, and CircuitJSON boards, and without their material file
- `tests/core/selected-part-model-materials.test.mjs`: material files beside the OBJ models
  of an exported part, their names in the archive, missing files, and models of the same
  name in several folders
- `tests/core/pcb-assembly-export-orientation.test.mjs`: place, turn, and size of parts
  and copper in the exported GLB file of a KiCad, an Altium, a Gerber, and another
  CircuitJSON board, read with the loader of Three.js, models of CircuitJSON boards turned
  around all axes on both sides, of 3MF models beside WRL models, and
  colors of WRL and OBJ models, and of pictures of 3MF models in the GLTF file
- `tests/core/pcb-assembly-export-step-models.test.mjs`: made-up parts with a round end and with
  a turned tip are complete and have no gap in the exported GLB file of a KiCad board, whatever
  direction their STEP files give to the ball and to the turned line. The tip needs only a few
  triangles
- `tests/core/export-model-reuse.test.mjs`: two made-up boards whose different models share a
  stream name, exported one after the other as STEP, WRL, GLTF, and GLB files and as a single
  part. Every file holds the model of its own board, and an export reads or downloads a model
  once. `tests/helpers/FakeStepWorker.mjs` reads made-up models that state their height
- `tests/core/opened-files.test.mjs`: which companion files and sheets belong to a board, and
  their order
- `tests/app-controller-opened-files.test.mjs`: sessions with several made-up projects whose
  models and sheets have the same names, opened one after the other, in one step, as archives,
  and from Git, and the exports of their boards and parts. Files without a board serve every
  board, and the start page ends the workers. `tests/helpers/FakeProjectSession.mjs` opens and
  exports like a user who does not reload the page
- `tests/core/pcb-copper-sides.test.mjs`: side and angle of copper on the top, on the
  bottom, and on inner layers in the exported GLB file of a KiCad board, and angles of
  pads in the scene of an Altium board
- `tests/core/kicad-board-copper-drawings.test.mjs`: place, size, and filling of the lines,
  arcs, curves, rectangles, circles, and polygons that a made-up KiCad board and its parts
  draw on copper, on both faces of exported GLB, GLTF, WRL, and STEP files, without those
  of inner layers
- `tests/core/inner-copper-faces.test.mjs`: zones and pads of a made-up KiCad board with four
  copper layers; the scene of the 3D view and exported GLB, GLTF, WRL, and STEP files show those
  of the outer layers only, each on its face
- `tests/core/pcb-export-open-holes.test.mjs`: holes in copper areas, beside them, and at the end
  of a track are open on both faces of exported GLB, GLTF, WRL, and STEP files, with the copper
  around them. `tests/helpers/FakePouredBoards.mjs` writes the same made-up board as a KiCad, an
  Altium, a CircuitJSON, and a Gerber file. STEP files of small boards hold solids
- `tests/core/pcb-export-board-shapes.test.mjs`: the board of a made-up Gerber file that draws
  its edge, cutouts, and round corners stroke by stroke in no order, and one with a window, and
  slots in turned pads of a made-up Altium board on both sides; the 3D view and exported GLB,
  GLTF, WRL, and STEP files
- `tests/core/pcb-export-silkscreen-contours.test.mjs` reads back STEP, WRL, GLB and
  GLTF files without textures. The print reaches both edges, the line ends stop
  on the board and a label outside it contributes no geometry.
- `tests/core/pcb-export-lines.test.mjs`: connected lines of a made-up KiCad board as one body on
  copper and on the silkscreen, equal corners once in GLTF files, and the places that lines cover
  in exported GLB, GLTF, WRL, and STEP files
- `tests/core/gold-pin-headers.test.mjs`: pins of a generated header whose model holds them in
  one shape or in several parts are metal in plated holes, in gold and in silver, its body and
  pegs in holes without copper are not
- `tests/core/kicad-own-pad-shapes.test.mjs`: clicks on the whole form of KiCad pads with
  shapes of their own, on both sides and on turned parts, and lines in the width of the file
- `tests/core/pcb-hole-offsets.test.mjs`: place of holes beside the middle of their pad in the
  board view and clicks on the copper beside them, on both sides and on turned parts of KiCad
  boards, and on CircuitJSON boards
- `tests/core/pcb-pad-outline-origin.test.mjs`: drawing of and clicks on drilled pads with an
  outline of their own on CircuitJSON boards of other programs, and of earlier and current
  KiCad boards, and their place in exported KiCad and Altium footprints, on turned parts and
  both sides
- `tests/core/pcb-reopened-board-texts.test.mjs`: texts that belong to no part on KiCad boards
  reopened from CircuitJSON, compared with the strokes of the file itself on both sides, hidden
  texts, and the color of notes
- `tests/core/pcb-reopened-turns.test.mjs`: turned pads, slots, and texts of KiCad boards that were
  saved as CircuitJSON, in the board view and for clicks on both sides, and the same for the pads
  of an Altium board
- `tests/core/trapezoid-pads.test.mjs`: trapezoid pads of KiCad boards in the board view, clicks
  on both sides, and their outline in the 3D view
- `tests/core/chamfered-pads.test.mjs`: KiCad pads with cut corners in the board view, clicks on
  both sides, and their outline in the 3D view
- `tests/core/rounded-pads.test.mjs`: KiCad pads with round corners in the board view, clicks on both
  sides, and the unchanged rectangles of the 3D view and of KiCad footprints
- `tests/core/selected-part-altium-pads.test.mjs`: copper of any shape, holes and slots beside the
  middle, solder mask, and paste of pads in exported Altium footprints, on turned parts, on both
  sides, and on all layers of boards with up to 32
- `tests/core/deep-inner-copper-layers.test.mjs`: made-up KiCad boards with 4, 12, and 32 copper
  layers: size of pads on every layer, faces of the 3D view, and layers in exported KiCad and
  Altium footprints, also of parts on the bottom and after saving as CircuitJSON
- `tests/core/kicad-text-turns.test.mjs`: slanted texts of boards, parts, and dimensions of KiCad
  boards, mirrored and not, on both sides, in the board view, the 3D view, and exported boards,
  also after saving as CircuitJSON
- `tests/ui/pcb-inner-copper-palette.test.mjs`: color of copper on inner layers of KiCad boards
- `tests/core/kicad-own-pad-shapes-3d.test.mjs`: the form of KiCad pads with shapes of their
  own on both faces of exported GLB, GLTF, WRL, and STEP files, on turned parts and with a
  hole, and the place and width of holes in the 3D view
- `tests/core/kicad-drawing-details-export.test.mjs`: gaps of dashed lines, bars of a QR code,
  lines of a dimension, and a filled shape with its line that a made-up KiCad board and its
  parts have on copper and on the silkscreen, on both faces of exported GLB, GLTF, WRL, and STEP files; copper on the mask layer is bare in the
  scene of the 3D view. `tests/helpers/AssemblyExportTriangles.mjs` reads the files
- `tests/core/pcb-assembly-pad-corners.test.mjs`: round corners, ovals, and a round pad with its
  hole beside the middle on made-up KiCad and Altium boards, turned and on both faces, in
  exported GLB, GLTF, WRL, and STEP files
- `tests/core/selected-part-dimension-texts.test.mjs`: the text at an arrow of a turned KiCad
  part has the angle that KiCad draws, on the board and in the exported footprint, on both sides
- `tests/core/selected-part-unlocked-texts.test.mjs`: KiCad texts with the mark `unlocked` keep
  it and their angle in exported footprints, on turned parts and both sides
- `tests/core/selected-part-text-fonts.test.mjs`: font face, bold, italic, line distance, and pen
  of KiCad texts and fields in exported footprints of both sides, and of texts in exported symbols
- `tests/core/selected-part-symbol-fields.test.mjs`: place, font, alignment, color, and visibility
  of reference and value in exported KiCad symbols, on turned and mirrored parts, in every unit,
  and with the same words in both; fields and numbers of the units of a part
- `tests/ui/pcb-silkscreen-outline.test.mjs` checks that the 2D PCB drawing still
  shows a label outside the board and a stroke crossing its edge after the 3D
  scene is prepared. In the interactive 3D view, verify that only the portion
  of the stroke on the board is visible and the outside label disappears.
- `tests/ui/pcb-footprint-region-style.test.mjs`: shapes on the silkscreen of the board
  view keep their colors, and drawings on silkscreen and copper are filled only where the
  board fills them; barcodes have the color of their layer
- `tests/core/pcb-export-notched-areas.test.mjs`: area of boards and copper with notches in exported
  WRL, GLB, and STEP files, and pictures of the board on both of its sides
- `tests/core/pcb-export-texts.test.mjs`: place, size, and side of the letters in exported
  boards, exports with pictures of the board, and wide letters in the board view
- `tests/core/altium-copper-texts.test.mjs`: texts on the copper of both sides of an Altium
  board in the board view, in the 3D scene, and in the exported GLB file, and the color of
  texts in outline fonts up to their edges
- `tests/core/pcb-assembly-board-texture-renderer.test.mjs` and
  `tests/core/pcb-board-artwork-styles.test.mjs`: place of the pads and texts in the pictures of
  both faces of a KiCad, an Altium, a Gerber, and a CircuitJSON board away from the
  origin, direction of texts, size, and colors, the face of every kind of KiCad pad, and
  pictures of drawings with megabytes of metadata
- `tests/core/svg-markup-scanner.test.mjs`: tags and elements in SVG markup of any size
- `tests/ui/pcb-view-board-orientation.test.mjs`: clicks, markers, measurements, and
  exported clippings on the drawing of CircuitJSON boards that count `y` up or down, and
  clippings of very large drawings
- `tests/ui/pcb-measurement-clipping.test.mjs`, `tests/core/svg-xml-writer.test.mjs`, and
  `tests/core/pcb-drawing-page-styles.test.mjs`: clippings of made-up boards of every
  format, read as strictly as an SVG file, without the buttons of the measuring tool and
  with the colors of the page
- `tests/core/pcb-board-frame.test.mjs`, `tests/ui/pcb-measurement-layout.test.mjs`, and
  `tests/ui/pcb-measurement-formats.test.mjs`: way between board and drawing for every
  format and side, fixed size and place of the marks and buttons at any zoom, clicks that
  snap to a pad on both sides, and the message when a clipping cannot be saved
- `tests/ui/gerber-file-choice.test.mjs`: the files of a parsed Gerber package, chosen with
  clicks in the project sidebar of the running view: layer, side, size, and place of copper,
  solder mask, paste, silkscreen, outline, and drill files, several files, the way back, a
  zoomed section, and files whose names tell nothing
- `tests/ui/gerber-layer-list.test.mjs`: layer list, presets, number keys, and opacities of
  such a package, also while single files are chosen; the packages come from
  `tests/helpers/FakeGerberPackage.mjs`, which writes invented files for the real parser
- `tests/ui/gerber-drawing-paint.test.mjs`: filling, line, width, and opacity of the shapes of
  opened Gerber packages: bends, rings, areas, holes, slots, pads that a file puts together
  from several shapes, and pads of a panel, and the switches and sliders of silkscreen,
  solder mask, and paste.
  `tests/helpers/SvgPaint.mjs` decides between the
  rules of the page and those of the drawing like a browser
- `tests/ui/gerber-clicks.test.mjs`: clicks go through hidden files and objects of a Gerber
  package, hit bends, slots, milled arcs, and repeated holes where they are drawn, and find
  nothing beside flat, round, and turned pads and in the opening of a ring
- `tests/ui/clicked-bent-tracks.test.mjs`: a click on the arc of a KiCad track lists the track and its
  net, on both sides, and one beside the arc or beyond its ends lists nothing
- `tests/ui/clicked-object-names.test.mjs`: what the sidebar calls the clicked objects of opened
  KiCad, Altium, CircuitJSON, and Gerber boards, also in another language, the one marked row, the
  view that follows the pointer from a pad without a net to its part, and lines of Altium boards,
  which are tracks on copper only, whatever their layers are called
- `tests/ui/invisible-object-clicks.test.mjs`: every slider of the objects at 0 %, on both
  sides of opened KiCad, Altium, CircuitJSON, and Gerber boards: clicks, the pointer, and a
  measured area reach what is visible, and nothing else. `tests/helpers/FakeBoardApp.mjs`
  runs the view and decides with the rules of the page what is visible
- `tests/ui/object-sliders.test.mjs`: every slider of the objects on both sides of opened KiCad,
  Altium, CircuitJSON, and Gerber boards leaves its own objects the stated share of their
  strength, and all others stay as they are. Of two lowered sliders the lower one counts, in
  whatever order they were moved, a moving slider looks like it will after its release, and a
  measured area leaves out what a slider hides. The boards come from
  `tests/helpers/FakeSliderBoards.mjs` and `tests/helpers/FakeObjectRows.mjs` and hold every
  kind of object
- `tests/core/pcb-object-opacity-css.test.mjs`: the rules of all sliders weigh the same, the one
  of the lowest slider comes last, a hole has further rules only while its slider and that of its
  pad are lowered, and programs that do not know a condition still know a rule
- `tests/core/kicad-board-cutouts.test.mjs`: a notch, a slot, and the slot of a turned part stay
  empty in the board view of a KiCad board, on both sides, and the overview states a round board
  with a flat side in its full size; a slot across two boards leaves the gap between them empty, and
  slots of a part beside the board or in a file without an edge are no boards
- `tests/core/kicad-round-stand-in-bodies.test.mjs`: round KiCad parts without a 3D model have a
  stand-in body of their full size on both faces, in 3D and in all exported files
- `tests/core/kicad-leftover-model-entries.test.mjs`: a KiCad part whose footprint still names an old
  model file is drawn once in 3D and in exported boards, a part with only such an entry keeps its
  model, and parts that show one model several times keep all of them
- `tests/core/selected-part-leftover-models.test.mjs`: the same holds for exported parts in the
  KiCad, Altium, and CircuitJSON format, and different models of a part all stay
- `tests/core/kicad-models-from-archives.test.mjs`: KiCad parts have the same 3D models from an
  archive as from a folder, also where only the file name of their entry is still right
- `tests/ui/viewer-sidebar-asset-paths.test.mjs`: the project panel states the folder of files that
  share a name
- `tests/core/kicad-bare-teardrop-settings.test.mjs`: boards of KiCad 9.0.0-rc2 and 9.0.0-rc3 open
  although their teardrop settings lack a parenthesis
- `tests/core/kicad-stand-in-board.test.mjs`: a KiCad file without a board edge has the same board in
  2D on both sides, in 3D, and in exported files, with open slots at its border and the size stated
- `tests/core/kicad-board-pieces.test.mjs`: a KiCad file with two boards and an island in a cutout has
  all three in 3D and in exported files, each with its own holes, and the overview states the size
  of all boards together, also for CircuitJSON
- `tests/core/kicad-round-rectangles.test.mjs`: the edge, a cutout, and a pad of a KiCad 10 board and
  the body of a symbol have round corners in the board view, for clicks, in schematics, in symbol
  libraries, and in an exported part, also in the symbol library for Altium Designer
- `tests/core/ecad-model-view-sides.test.mjs`: models of a KiCad board, on both sides and turned, stand
  on their pads in the top, isometric, and bottom view, whichever is open while they load
- `tests/ui/kicad-zone-layers.test.mjs`: areas that KiCad fills on the silkscreen and the
  solder mask of an opened board look like polygons drawn there, on both sides, disappear
  with their layer, and are listed as drawings and not as copper in a measured area
- `tests/ui/gerber-drill-layer-names.test.mjs`: names of the drill files in the layer list,
  for packages with one file, with several, and with files that hold both kinds of holes
- `tests/core/ecad-gerber-covered-copper.test.mjs`: vias below the solder mask in a plane, on its
  edge, and below teardrops: their copper is drawn once at every place in 3D, on both sides, and
  a bend has round ends in exported GLB, WRL, and STEP boards
- `tests/core/ecad-gerber-open-copper.test.mjs`: bare and covered pads and vias of an opened
  package in 3D, on both sides, the plating of every tool, a milled half circle, and an
  exported board without holes where the package has no drill file
- `tests/core/ecad-gerber-clear-shapes.test.mjs`: circles, lines, and areas that a Gerber file
  clears, in an area, a pad, a track, and the silkscreen, and dots of the silkscreen, point by
  point in the 3D scene and in an exported board
- `tests/core/ecad-gerber-drawn-pads.test.mjs`: pads that a Gerber file draws as strokes and
  bends keep their copper around round holes and slots, also with several holes in one stroke,
  and a track that ends in a flashed pad leaves its hole open. Point by point on both sides, as
  bare copper, below the solder mask, and in exported GLB, WRL, and STEP boards. All walls of
  their holes and slots are copper in 3D
- `tests/core/ecad-gerber-silkscreen-edges.test.mjs`: areas of the silkscreen whose edge a bare
  round pad crosses, also with a gap of the area, across two sides, and in a narrow area. Point
  by point, only the pads and the gap are open in 3D
- `tests/core/ecad-gerber-round-boards.test.mjs`: drill files in the Excellon and in the Gerber
  format give the same holes, drawing, and 3D scene, and a round board has a surface
- `tests/core/ecad-gerber-drill-commands.test.mjs`: a drill file that states its holes in short,
  as rows, relative places, and repeated patterns, gives the same holes, drawing, 3D scene, and
  exported board as one with every hole in full, a metric file without decimal points gives the
  same holes as with them, and the app tells which holes are missing
- `tests/ui/pcb-board-side-clicks.test.mjs`: clicks on both sides of opened KiCad, Altium,
  and Gerber boards meet what is drawn there, also in a zoomed section and with two
  Altium parts on top of each other
- `tests/app-controller-component-selection.test.mjs`: the selected part goes along when the
  view changes, and the open board or sheet stays, also if another one has a part with the
  same designator
- `tests/app-controller-recent-documents.test.mjs`: a view that cannot show the open document
  comes up with the one that was opened or shown last, also with a selected part, with
  libraries, and while the rest of a Git project arrives
- `tests/ui/pcb-selection-frame.test.mjs`: the frame of a selected part surrounds all its
  pads with an even margin on opened KiCad, Altium, and CircuitJSON boards, on both sides,
  for turned parts, drilled pads, and pads of own shape; `tests/ui/svg-shape-bounds.test.mjs`
  checks the areas of single shapes below transforms
- `tests/ui/schematic-sheet-orientation.test.mjs`: the same made-up sheet in rows that
  count `y` up and down gives one drawing with the same click areas, frames, and nets
- `tests/ui/schematic-selection-scale.test.mjs`: selection frames leave the neighbors
  free on made-up sheets of six different units, and clicks in free space select nothing
- Viewer-owned package tests cover all live model formats, safe companion
  resources, opt-in URL policy, exact cache identities, retry eviction, and raw
  ZIP format/payload parity; app integration tests verify the direct canonical
  document/session boundary without app resolver wrappers
- App intake coverage includes direct and folder-discovered 3MF assets and
  asserts the renderer service contains no native schematic rewrite path

## Visual regression check

After dependency or renderer-routing changes, load the bundled Altium and
KiCad demos in a real browser. Check the full schematic palette, symbol fills,
wire continuity, text placement, and sheet decorations. For KiCad 3D, check a
top and isometric view: solder-mask-covered traces, pours, and tented vias must
use the board mask palette, while pads and explicitly opened copper remain
exposed. Record console errors and failed network requests in addition to the
screenshots.

After changes to file intake or status messages, open a bundled demo and then a
broken ZIP file, for example one that consists of the six bytes
`50 4B 03 04 00 00`. The error has to appear over the viewer in both themes and
at phone width, and the demo has to stay open. Then choose a readable `.SchDoc`
together with a Git LFS pointer saved as `.SchDoc`: the sheet opens and the
error names the pointer. A ZIP archive with the same two files and a project
file has to open the sheet in the `Schematic` tab and to name the pointer with
the folder of the archive.
A board whose 3D model is a Git LFS pointer has to open in the `3D` tab, and the
message below the view has to name the pointer.

After changes to the landing page or the progress indicator, press a sample button
at phone size (375 x 812). The indicator has to be visible at once, and afterwards
the opened document with its tabs at the top edge. Then choose a broken ZIP file on
the landing page: its error message has to be visible.

After changes to the progress of a load, open a board of 20 megabytes or more, a sheet
with pictures, and a Gerber package. The bar has to move steadily from the start to the
finished view, also while the page is busy with the drawing and the number beside the
bar stands still, and the line below has to name the file. To see how the bar moves,
read the place of `[data-load-fill]` with `getComputedStyle()` for every picture of the
page, in the production build and in a page in the foreground.

After changes to the progress of the 3D view, open a board with a STEP model of several
megabytes. Large models load last: the bar has to keep moving until the end and to name
the file, instead of standing just below 100 percent. The components have to appear one
after the other, also when nobody moves the view.

After an update of the STEP importer, export some boards with STEP models as GLB files with
the app before and after the update. Triangles may only differ in models that the importer
reads better now. The picture of the board print has a slightly different size each time.

After changes to exports or to the files of a session, open two boards whose 3D models have
the same names, such as two Altium boards with embedded models, and export one after the other
without loading the page again. Start afresh and do the same in the other order. Apart from
the picture of the board print, both files of a board have to be equal, and the 3D view has to
show the same models.

Check changes to controls, layout, or the 3D view in Firefox as well, not only in a
browser based on Chromium. Press `Tab` through the page: every stop has to show a ring
that no edge cuts off, in both themes, and a control that was used with a key keeps the
focus. Drop a file beside the upload zone and over an open document. Move the opacity
of a layer with the arrow keys several times in a row. Take the window down to a height
of 500 pixels: the drawing has to stay usable. Hidden tabs of Firefox draw no frames,
so a 3D view only finishes loading in the tab in front.

After changes to folder intake, choose a folder that holds no design file, for
example one with a text file and a picture in a subfolder, once on the landing
page and once over an open demo. Both times an error has to name the supported
formats, the demo has to stay open, and closing the folder dialog has to show
nothing. A headless browser shows no folder dialog: replace
`window.showDirectoryPicker` with a function that returns a folder of
`navigator.storage.getDirectory()`, and delete such a folder after taking its
handle to get a folder that cannot be read.

After changes to the viewer layout, open the KiCad demo and switch fullscreen on
and off in every tab, at desktop width and at 390 pixels width. The drawing has
to fill the screen without a scroll bar, the 3D board has to keep its shape, and
Escape has to bring the page back as it was. Delete
`Element.prototype.requestFullscreen` once to check browsers without the API.

After changes to the sidebar, open the KiCad demo and drag the handle between
sidebar and drawing to both ends in every tab. Every sidebar panel has to fit
without a horizontal scroll bar at the smallest width, in German as well, and the
3D board has to keep its shape. Reload the page: the width has to be the same.
Double-click the handle to get the default width back. At 800 pixels width the
sidebar stands under the drawing and has no handle.

After changes to the selection of parts, open a KiCad board on which several
footprints carry the same reference, such as `REF**`, together with their 3D
models. Click one of them on the board, in the list, and in 3D: only this part may
be marked, framed, and highlighted, and the list and the inspector have to show
the reference. Export it, and look for its own pads in the footprint. Open the
address of the page again, and once more with `component=REF**`, which selects the
first of the parts.

For KiCad placement changes, compare two copies of a made-up board. Use
`(at x y angle)` for the footprints in one and `(transform (translate x y)
(rotate angle) (scale 1 1))` in the other. Place parts on both sides, away from
the origin. The pads, selected parts, 3D models and pick-and-place coordinates
must agree between the two files.

After changes to 3D models, open a made-up KiCad board that places the same body as
WRL and as STEP, also turned, on the bottom, and with a scale of its own. Compare it
with `kicad-cli pcb render`. Both bodies must have the same size in the 3D view and in
the exported assembly.

After changes to the export of whole boards, export a made-up KiCad board with an uneven
outline and parts on both sides as STEP, WRL, and GLB. Compare the files with
`kicad-cli pcb export glb`: neither the board nor its parts may be mirrored.

After changes to the pictures on the faces of an exported board, export a made-up KiCad,
Altium, Gerber, and CircuitJSON board with an uneven outline as GLB in the browser, and
load it with `GLTFLoader`. No picture may fail to load. On both faces the pads of the
picture have to lie under the pads of the file, and texts have to read as in the PCB view.

After changes to the direction of boards, open a made-up CircuitJSON board that names no
KiCad or Altium tool, with an uneven outline, parts on both sides, and odd angles. The
2D view, the 3D view, and the exported GLB file have to show the same board, with high
`y` at the top. Click a pad and a body on both sides, and measure around a part.

After changes to the measuring tool, open a made-up Altium, KiCad, Gerber, and
CircuitJSON board, measure an area on both sides, zoom, and resize the window. Marks and
buttons have to keep their size, and a click beside a pad has to snap to it. Press every
button with the mouse and by touch, in the light and in the dark theme.

After changes to the choice of Gerber files, open a ZIP archive with made-up Gerber files of
both sides, and one whose file names tell nothing about the layers. Click every file from
both sides of the board: layer, side, and the marked row have to match, and nothing may move
on the screen. Zoom in, switch files, and turn the board over. Repeat this with a board of
20,000 tracks, where every click has to answer at once.

After changes to the drawing of Gerber files, open two made-up packages of one round board with
bends, rings, slots, and a round cutout: one with Excellon drill files and one with drill files
in the Gerber format. `kicad-cli pcb export drill --format gerber` writes such files. Both have to
look the same in the board view, with single files, and in 3D. Compare them with
`kicad-cli pcb export svg`. Hide and fade silkscreen, solder mask, and paste, and click where
something is hidden.

After changes to the commands of drill files, open a made-up package twice: once with rows,
moved zero points, relative places, slots with one axis, milled circles, and repeated patterns,
and once with every hole in full. The board view, the 3D view, clicks, and exported files have to
be the same. Add a drilled text: the view `Diagnostics` has to name its command, and no hole may
appear for it.

After changes to the solder mask or to drill files, plot a made-up KiCad board with pads of
every shape, turned and straight, with and without holes, some of them without an opening in
the solder mask. Export it once with one and once with several drill files. The pictures of
`kicad-cli pcb render` show which copper is bare on each side, and the 3D view has to show the
same. Open a package with milled arcs and a milled ring: both have to be open along their
whole way.

After changes to clear shapes, open a made-up package that clears circles, lines, and arcs out of
areas, pads, and tracks, and a text out of a field of the silkscreen. The 3D view has to have the
gaps of the board view, and lines that are cut have to be as wide as whole ones. Export the board
as GLB and as STEP, and look at both faces. Open a board with an area of copper on each side and
5,000 cleared circles in each. Its 3D view should take about ten seconds.

After changes to holes in copper, open a made-up package twice: once with flashed pads, and once
with the same pads drawn as strokes, straight and slanted, with round holes, with slots, and with
several holes in one stroke. The board view and the 3D view have to show the same copper on both
sides, with and without solder-mask files. Tilt the 3D view: the walls of all holes and slots are
copper. Export both as GLB and as STEP. Then open a board with 5,000 drawn pads on each side: its
3D view should take about as long as with flashed ones. Open one more with 1,000 covered vias in a
ground plane on each side: its 3D view should be ready after about five seconds.

After changes to the silkscreen in 3D, open a made-up package with bare round pads on the edges of
silkscreen areas: beside a gap of the area, across a corner, and wider than a narrow area. The gap,
the pads, and both ends of the narrow area have to be seen, and no area may reach beyond its edge.

Check a dark board with a pale substrate and white silkscreen reaching the edge of its back.
View the front at an angle and zoom in on a rounded corner. Neither rim of the cut wall should
have a bright line. Turn the board over and check that the white print reaches its original edge.

After changes to the sliders of objects, move every slider to 50 % and to 0 % on a KiCad, an
Altium, a CircuitJSON, and a Gerber board, on both sides. Its objects have to become pale and
disappear, and nothing else may change. Point at and click on what has disappeared: the pointer
has to stay as it is, and nothing may be selected. At 5 % clicks have to work again. Move a slider
up from 0 % without letting go: its objects have to appear at once. At 90 % no object may be
stronger than at 100 %. Lower the sliders of the parts and of the silkscreen in both orders: lines
that belong to a part have to follow the lower one. Draw a frame around the board with the
measuring tool: the sidebar may list nothing that a slider hides, and has to list all the rest.

After changes to the direction of schematics, open a made-up CircuitJSON sheet that names
no KiCad or Altium tool, with parts, nets, a table, and an arc. High `y` has to be at the
top, and texts have to read normally. Click every part and a net, and open links with
`component` and `net`. Drawings of KiCad and Altium files have to stay the same.

After changes to the 3D view, hide its sidebar with the button at the right end
of the toolbar. The board has to keep its shape and use the whole width. Reload
the page and open a board again: the sidebar has to be hidden still. Check the
button at 390 pixels width as well, where the sidebar stands under the board.

After changes to the export of a single part, open a KiCad board together with
its sheet, select a part in the 3D view, and export it for KiCad. Let KiCad draw
the files with `kicad-cli sym export svg` and `kicad-cli fp export svg` and
compare them with the sheet and the library footprint: every pin has to stand at
its place, and a part that is turned or on the bottom side has to come back
upright. Export the same part with the board alone. The message has to say that
the symbol is only a box. Repeat this with an Altium board and sheet: the pads
must have the numbers of the pins, also those such as `A1`.

After changes to interface text, open the KiCad demo in German at desktop
width and at 390 and 768 pixels width. Go through every sidebar tab, the PCB
measurement tools, and a GLB assembly export. No English text of the app may
remain, and no text may reach beyond its panel.

After changes to the way boards and sheets are drawn or kept in the page, go through the
same steps in the released and the new version: choose a net and a part, turn the board
over, hide a layer, lower an opacity, measure, zoom, move, and reset. Pictures of both
have to match in every step, for Altium, KiCad, and Gerber boards and for sheets.

After changes to clicks on boards, to the scene worker, or to the copper of the 3D view, open a
made-up KiCad board of about 70 MB whose zones have more than two million corners. Turn it over
twice, click 20 different places, and open the 3D view at once. The page has to stay, and the
board has to appear.

After changes to the list of clicked objects, click a pad, a track, a via, and the body of a part on
a KiCad, an Altium, a CircuitJSON, and a Gerber board, and select an area with the measuring tool.
Every row has to say what the object is, in English and in another language, and one row has to be
marked.

## Rules

- Add/update app tests for ECAD Forge interaction, server, state, and package integration behavior
- Add parser, deterministic renderer, and non-interactive scene-data tests in the relevant toolkit repository
- Keep fixture expectations in the toolkit repository and preserve the existing obfuscation rules
- Start the server of a test with `tests/helpers/ServerProcess.mjs`. It listens on 127.0.0.1 on a
  port that the system picks in that moment. Do not look up a free port beforehand: a connection of
  another program can hold it on another address of the computer. A failed request names its cause
  and the output of the server

## Schematic drawing sheets

`tests/drawing-sheet.test.mjs` covers the default for each format, stored
preferences, renderer caches, worker handoff, selection and zoom.
`tests/ui/drawing-sheet-preferences.test.mjs` exercises the translated selector
and keyboard focus. `tests/core/kicad-drawing-sheet-intake.test.mjs` checks
local, archive and Git project intake with and without a worksheet.

For a visual check, open a schematic with symbols near the lower right,
zoom in, select one symbol and switch between all three modes in Settings.
Check that the view stays put, that a source frame obeys the file's flags,
and that the same mode is selected again after reloading. Repeat with a
KiCad project referencing a custom worksheet and one referencing a blank
worksheet.

For embedded layouts exercise both checksum formats, root and child order,
blank and invalid templates, and an isolated standalone sheet. For Git projects
verify same-revision paths, parent directories and worksheets stored in Git LFS.
The additional checks live in `tests/core/kicad-git-drawing-sheets.test.mjs`,
`tests/app-controller-worksheet.test.mjs` and `tests/ui/external-worksheet.test.mjs`.

In a browser, choose a local worksheet and then change the contents under the
same filename. Try Hide and Automatic. Load another worksheet from a direct,
CORS-enabled HTTPS address. Select a malformed file and verify the previous
worksheet survives. Reset to the project template and verify the viewport
and schematic graphics are unchanged. Repeat at a narrow viewport.
