# Getting Started

## Prerequisites

- Node.js 20+
- npm

## Install

```bash
npm install
```

## Start

```bash
npm start
```

Open [http://localhost:3000/](http://localhost:3000/).

`PORT` sets another port, and with `PORT=0` the system picks a free one. The
server answers on all addresses of the computer; `ECAD_FORGE_HOST=127.0.0.1`
limits it to the computer itself. It prints its address once it answers. If it
cannot start, for instance on a port in use, it says why and ends with exit
code 1.

## Sound

Open the speaker next to the theme switch on the start page or above a
drawing. Use **All sounds** to mute everything without losing your settings.

- **Interface sounds** starts at 35%. Press the play button to preview the
  project opening sound. Set the slider to zero to silence controls, loading
  sounds and notifications while leaving the background audible.
- **Ambience** starts off. Switch it on for a soft stereo hum.
  Its volume starts at 30% and changes independently of interface sounds.

After your first click or key press, move the mouse over a button or link
to hear a soft tick. Nets have a bright electronic sound. Hovering over
a component plays a softer glassy tone. Selecting either plays a longer
confirmation. Try it on a drawing or in the sidebar. In 3D, the hover cue
plays when the pointer enters a clickable area. Moving inside one target
or dragging the drawing stays quiet.

Listen to the progress bar as it fills. The sound rises in pitch and speeds
up, with a short tick at five percentage point intervals. A jump across
several intervals produces one tick. A spinner with no percentage has a
steady rhythm. Overlapping indicators share one sound. A rising double
tone confirms that the project is ready.

The browser remembers your choices across projects and tabs. If it blocks
storage, the settings last for the current page. Playback requires an
interaction with the page. A hidden tab goes quiet. Press Escape to close
the sound settings and return focus to the speaker.

## Search Indexing

The production origin is [https://ecadforge.app/](https://ecadforge.app/).
The app publishes canonical URLs and OpenGraph metadata in the HTML shell and
SEO landing pages, allows crawling through `/robots.txt`, and exposes
`/sitemap.xml` for the app shell, public view URLs, and ECAD-specific landing
pages.

Static deployments route extensionless browser URLs to the app shell even when
the URL also matches an asset directory. This keeps direct demo routes such as
`/demo/kicad` and `/demo/altium` crawlable while their nested files continue to
be served as static assets.

Search Console setup is manual: verify `ecadforge.app`, submit
`https://ecadforge.app/sitemap.xml`, inspect the main URLs, and request
indexing after deployment.

Before deployment, run `npm run check:structured-data` to verify the generated
JSON-LD blocks match the current page titles, descriptions, canonical URLs, and
app version. After deployment, validate the live homepage and SEO landing pages
with Google's Rich Results Test and the Schema.org Validator, because local
tests only prove the committed markup shape and deployed validation proves the
pages are crawlable.

## Analytics

Production Apache deployments count viewer document GET deliveries on the server independently of the optional browser tracker. Only daily app totals are stored, without visitor attributes or identifiers. See [minimal server counts](legal-disclosures.md#minimal-server-counts-11352) for coverage and deployment requirements. Local development sends neither baseline counts nor production tracker events.

- The browser entrypoint loads the centralized cookieless tracker from `https://analytics.andrefiedler.de/tracker.js` only after explicit permission on deployed HTTP(S) origins. Localhost, file URLs, and private-network dev origins do not load the production tracker.
- The public site key is `ecadforge_app`.
- Register each deployed browser origin in the Analytics `analytics_sites` table or dashboard before expecting events. The production row should use the deployed app origin and public key `ecadforge_app`.
- Activation events are privacy-safe and only send coarse properties such as source type, format family, active view, and error bucket. The format family of a ZIP file is `archive`, because the file is not opened for this.

```sql
INSERT INTO analytics_sites (name, allowed_origin, public_key, active, created_at)
VALUES ('ECAD Forge', 'https://your-ecad-forge-origin.example', 'ecadforge_app', 1, UTC_TIMESTAMP());
```

## Test

```bash
npm test
```

## First Workflow

1. Open the app in the browser. The start page shows the board of a live sample.
   Select another preview tab for its schematic, 3D view, BOM, or diagnostics. Select
   the KiCad or Altium example to open the full workspace.
2. Open a bundled sample from `/demo/kicad`, `/demo/altium`, `/?demo=kicad`, or `/?demo=altium`; paste a public GitHub or GitLab project homepage, blob/raw file URL, or tree folder URL; or drop a standalone native Altium `.SchDoc`/`.PcbDoc` file, a KiCad `.kicad_pro` project with its `.kicad_sch`/`.kicad_pcb` files, a standalone KiCad schematic or PCB file, Gerber/Excellon files, a CircuitJSON `.json` file, or a ZIP archive with files of any of these formats into the upload zone. KiCad project folders can also be opened from the header, and hosted project folders can include project-local STEP/STP, WRL/VRML, GLB/GLTF, STL, OBJ, and 3MF models for the `3D` view.
3. Wait for the worker-backed parser to finish.
4. Switch between `Schematic`, `PCB`, `3D`, `BOM`, and `Diagnostics`.
   In a KiCad schematic, click or tap a sheet rectangle to open its drawing.
   Use **Project** to return to the overview or switch between open sheets.
   For local projects, open the folder or ZIP so the browser can read the
   linked files. If you choose a single file, you can grant the browser access
   to its companion folder when prompted.
5. In the `PCB` view, use the view settings menu to toggle trace lengths, connectivity guides, manufacturing overlays, grouping overlays, and top/bottom components. Hidden component sides are also excluded from hover and bounds candidate previews. Click a file of a Gerber package in the project sidebar to see it alone, from its side of the board. Hold Ctrl or Cmd to add further files, and click `Composite` for the whole board.
6. Use `Diagnostics` to inspect parser recovery details when a document is only partially understood. PCB diagnostic focus remains visible while you inspect related primitives and moves the viewport to the focused issue.
7. In the `3D` view, Gerber/Excellon packages render as bare-board fabrication scenes. Enable missing-model search to look up missing files online. For KiCad library references, the app requests the original file from KiCad’s GitLab project before trying alternatives. You can also open the referenced file or its library folder yourself, even after a search. A single loose file must identify one unambiguous model path. When different libraries share a filename, open the matching library folders.
8. The `3D` view accepts local STEP/STP, WRL/VRML, GLB/GLTF, STL, OBJ, and
   3MF models. GLTF BIN, OBJ MTL, and WRL texture companions resolve from safe
   project-relative document/session assets. Open the `.mtl` file together with
   its OBJ model, best with the whole folder: the `mtllib` line of the model names
   the file. Without it the model stays gray. Files that you open together with a
   board belong to this board, so open each project with its models, for example as
   a folder or a ZIP archive. Models that you open on their own serve every open
   board. Use the `Info` sidebar actions to
   export the whole PCB as one STEP, WRL, GLTF, or GLB assembly. The export
   includes board geometry, copper, silkscreen, pads, vias, supported resolved
   component meshes, bodies the board file describes, fallback bodies,
   material/vertex colors, and alpha; GLTF/GLB downloads also include PNG
   pictures of the top and bottom of the board and
   default camera/light metadata. Mesh-derived exports preserve tessellated
   surfaces, not recovered analytic CAD surfaces. STEP and WRL files count in
   millimeters, GLTF and GLB files in meters.
9. When a board view is available, use the PCB Styler crosslink to continue with board styling in the companion app.

## Sample Corpus

Parser, deterministic renderer, and non-interactive scene-data tests are
validated in the shared toolkit repositories against repo-owned fake fixture
pieces. Update those packages when parser fixture shards or scene-data
expectations change.

The public bundled demos in `src/demo/` are separate from parser test fixtures.
They retain upstream license/source notices and are used only for product
activation and manual exploration.

### Optional analytics consent

ECAD Forge loads the production tracker only after explicit consent in the
optional analytics panel. Declining leaves the viewer available. Reopen the
choice with **Analytics settings** in the footer. The necessary preference is
`ecadforge.analytics-consent.v1`; restricted storage uses a tab-only choice.
Local/private development origins still never load the production tracker.
The Analytics 1.3.11 companion provides synchronous `stop()`/`start()` controls;
publish that tracker before the app when deployment is authorized. See
[Legal disclosures](legal-disclosures.md) for the public policy and review scope.

### Expanded server statistics (1.13.53)

Production PHP also derives coarse statistical categories from ordinary request metadata. The app server stores separate daily counters in protected local storage and sends thresholded, hourly batches to Analytics 1.3.14. No visitor identifiers or raw request logs are sent. The dashboard's **Aggregated server statistics** section and JSON export show these independent marginals separately from detailed analytics. [Scope, retention, objections and deployment requirements](server-statistics.md).
