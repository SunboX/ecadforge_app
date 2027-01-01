# ECAD Forge

[![AI-assisted PRs welcome](https://img.shields.io/badge/AI--assisted_PRs-welcome-brightgreen)](AI_POLICY.md)

Browser-based viewer for Altium, KiCad, Gerber, and CircuitJSON design files.

Open schematics, inspect PCB layouts and Gerber fabrication layers, and explore interactive 3D boards directly in your browser. Altium `.SchDoc`/`.PcbDoc` files, KiCad `.kicad_pro`, `.kicad_sch`, `.kicad_pcb`, Gerber/Excellon files, CircuitJSON `.json` files, folder selections, and ZIP archives with files of any of these formats are supported and parsed locally.

[Version 1.16.0](docs/release-notes-v1.16.0.md) introduces a new light and
dark interface, locally embedded SVG controls and a large interactive preview
of a complete sample project. Switch from its copper layout to the assembled
3D board while the project controls stay in place.

LIVE: [https://ecadforge.app/](https://ecadforge.app/)

## Features

- [Sound settings](docs/getting-started.md#sound) with short interface cues, an optional spacecraft hum and a global mute
- Client-side parsing for Altium, KiCad, Gerber/Excellon, and CircuitJSON files with no server-side preprocessing
- Bundled Altium and KiCad demo projects with preserved third-party license notices
- GitHub raw/blob URL loading for supported ECAD files, Gerber/Excellon files, CircuitJSON JSON, and KiCad project triplets
- Schematic SVG view derived from recovered record geometry, text, symbols, and highlightable nets
- PCB SVG view with recovered board outline, layer stack, fabrication layers, component placements, aligned and knockout PCB text, reset/fit viewport control, top/bottom component filters, in-board view settings, persistent diagnostic focus, optional rats-nest connectivity, trace-length budget labels, solder-mask/paste inspection layers, source-net group metadata, group/anchor-offset overlays, distance and area measurement in millimeters with zoom/selection, clipped SVG/PNG export of a measured area, and highlightable nets where available
- BOM grouping from recovered component metadata, searchable across all part parameters and sortable by every column, with values grouped by electrical type
- Interactive 3D PCB viewer with pan, orbit, zoom, bare-board Gerber
  fabrication scenes with source-continuous profile/cutout topology and
  canonical plated-slot geometry, embedded STEP extraction, and companion-model lookup for
  STEP/STP, WRL/VRML, GLB/GLTF, STL, OBJ, and 3MF assets. Safe local GLTF BIN,
  OBJ MTL, and WRL texture companions resolve directly; remote model loading
  remains opt-in. Supplied models take precedence over search results. The
  search looks up the referenced file in KiCad’s official GitLab library first.
  Single-file PCB assembly export supports STEP, WRL, GLTF, or
  GLB with board, copper, silkscreen, pads, vias, resolved or fallback 3D
  components, material alpha/colors, and pictures of both board faces.
- WebMCP runtime and read-only tools for querying designs already loaded in the current session
- Worker-backed parse flow with one app-owned outer parser worker, automatic
  toolkit workers for direct callers, main-thread fallback, and a local SPICE
  simulation worker boundary that returns CircuitJSON experiment output
- KiCad browser workers accept the same public project entries as direct
  loading, including complete multi-file projects and binary companion assets;
  queued worker requests snapshot accepted input without app-side transport
  fields or compatibility adapters
- Runtime language switching with browser detection in English, German, Spanish, French, Brazilian Portuguese, Vietnamese, and Simplified Chinese for every text the app writes itself
- Fullscreen view of the open schematic, board, 3D scene, BOM, or diagnostics
- Sidebar with a width of your choice, set by dragging its edge and kept for later visits
- Sidebar of the 3D view that can be hidden to give the board its room, kept for later visits
- Converged parser, renderer, query, interaction, and scene APIs from
  `altium-toolkit`, `kicad-toolkit`, `gerber-toolkit`, and
  `circuitjson-toolkit`, with reusable CircuitJSON document contexts
- Normal intake calls the same common `Parser` and `ProjectLoader` contracts
  for every format; ZIP expansion, project context, and validation remain in
  the source libraries rather than app compatibility shims. Only the
  CircuitJSON files of an archive are unpacked by the app, because
  `circuitjson-toolkit` leaves the unpacking to its host
- Independent toolkit project groups parse concurrently while their documents,
  diagnostics, and assets keep deterministic toolkit order
- CircuitJSON remains the shared document model for app state, BOM, query,
  diagnostics, and the fast KiCad 3D path. Altium and KiCad parsing also retains
  an explicit native extension so their source renderers can preserve exact
  schematic styling, wiring, text placement, and native PCB interaction
  fidelity without app-side conversion or copied legacy fields.
- Canonical documents returned through the parser worker's completed
  structured-clone boundary use CircuitJSON Toolkit's cooperative adoption API.
  The app explicitly transfers exclusive ownership of the browser-owned graph,
  which is validated and deeply frozen without another full extension copy,
  while large extension traversal, sealing, batch documents, and first render
  are separated by host scheduling opportunities. Direct, main-thread fallback,
  and compatibility inputs stay on the exact defensive context path, including
  altered-prototype and cross-realm binary values.
- The common default PCB path does not build interaction primitives while no
  measurement or diagnostic focus is active. Active
  toolbar, measurement, and diagnostic consumers share one prepared interaction
  model; common component-side tagging uses resolved document rows directly,
  while unresolved native renderer keys can request the compatibility fallback.
- Source-native rendering is selected through each toolkit's public extension
  resolver before the canonical fallback. Plain CircuitJSON documents continue
  to use the shared deterministic SVG renderer.
- Canonical CAD model metadata and document/session assets flow directly into
  `pcb-scene3d-viewer` without URL-promotion or resolver wrappers in the app.
  The viewer retains `source.format` and treats omitted CircuitJSON trace,
  pour, and via mask-opening flags as covered copper; explicit openings remain
  exposed.
- STEP models are read with [Trislate](https://github.com/SunboX/Trislate), an
  importer in plain JavaScript modules without WebAssembly. The 3D viewer starts
  the import worker of the installed `trislate` package; the app has neither a
  copy of the importer nor a worker of its own for it
- Local and hosted Altium, KiCad, and CircuitJSON project parsing retains
  canonical model assets in full; directory companions and ZIP members keep
  their exact bytes, project-relative paths, and source identity
- KiCad `${KIPRJMOD}` model references arrive as canonical `cad_component`
  rows linked to exact project asset paths. Multiple visible models retain
  separate rows; parsed board thickness determines top/bottom surface height,
  while board placement stays separate from model-local transforms
- A ZIP archive opens by its content: every toolkit that finds files of its
  format inside reads its part, so an archive with an Altium or KiCad design and
  a fabrication folder opens both. Files of an archive that cannot be read are
  named, and the others open
- Local, folder, project, and session intake recognizes 3MF and `.vrml` as
  first-class companion-model formats before handing exact source bytes to the
  viewer
- Exact source paths keep same-basename model assets distinct while repeated
  placements and explicitly fetched assets share viewer-owned caches
- Local Express dev server in `src/server.mjs`

## Project Structure

- `altium-toolkit`: printable-record extraction, normalized Altium parsers, schematic SVG, PCB SVG, BOM HTML, and complete non-interactive 3D scene-description utilities
- `kicad-toolkit`: KiCad 9 S-expression parsing, project loading, schematic/PCB normalization, BOM generation, renderers, and complete data-only 3D scene helpers
- `gerber-toolkit`: Gerber/Excellon project loading, ZIP expansion, fabrication-layer normalization, deterministic SVG rendering, bare-board 3D scene data, and PCB interaction helpers
- `circuitjson-toolkit`: CircuitJSON document loading plus local SPICE transient experiment helpers for standards-native board, assembly, and simulation data
- `src/ui/`: viewer shell and interaction controllers
- `src/core/ecad/`: app-owned format registry plus parser, renderer, and scene facades
- `src/core/simulation/`: app-owned simulation worker client and message handler
- `src/core/webmcp/`: loaded-session WebMCP inspection, privacy-safe usage diagnostics, and explicit agent feedback
- `src/demo/`: bundled demo project files plus source and license notices
- `src/workers/ecad-parser.worker.mjs`: off-main-thread native parsing
- `src/workers/spice-simulation.worker.mjs`: off-main-thread local SPICE transient simulation
- `scripts/build-static-deploy.mjs`: Apache/shared-hosting frontend artifact builder
- `scripts/deploy-static-release.mjs`: upload, switch, and rollback of releases, see [deployment](docs/deployment.md)
- `tests/`: app state, server, interaction, and structure tests
- `docs/`: architecture, setup, testing, security, troubleshooting
- `spec/`: product scope and acceptance criteria

## Documentation

- [Getting Started](docs/getting-started.md)
- [Architecture](docs/architecture.md)
- [Testing](docs/testing.md)
- [November 3 JavaScript error investigation](docs/javascript-error-investigation-2026-11-03.md)
- [1.13.54 release notes](docs/release-notes-v1.13.54.md)
- [Security](docs/security.md)
- [WebMCP](docs/webmcp.md)
- [1.13.45 release notes](docs/release-notes-v1.13.45.md)
- [1.13.25 release notes](docs/release-notes-v1.13.25.md)
- [1.13.24 release notes](docs/release-notes-v1.13.24.md)
- [1.13.23 release notes](docs/release-notes-v1.13.23.md)
- [Troubleshooting](docs/troubleshooting.md)
- [1.13.4 release notes](docs/release-notes-v1.13.4.md)
- [1.13.3 release notes](docs/release-notes-v1.13.3.md)
- [1.13.2 release notes](docs/release-notes-v1.13.2.md)
- [1.13.1 release notes](docs/release-notes-v1.13.1.md)
- [1.13.0 release notes](docs/release-notes-v1.13.0.md)
- [1.12.0 release notes](docs/release-notes-v1.12.0.md)
- [1.11.0 release notes](docs/release-notes-v1.11.0.md)
- [1.10.4 release notes](docs/release-notes-v1.10.4.md)
- [1.10.3 release notes](docs/release-notes-v1.10.3.md)
- [1.10.2 release notes](docs/release-notes-v1.10.2.md)
- [1.10.1 release notes](docs/release-notes-v1.10.1.md)
- [1.10.0 release notes](docs/release-notes-v1.10.0.md)
- [Specification](spec/web-app-specification.md)

## Start

```bash
npm install
npm start
```

Open `http://localhost:3000/` and load one or more native Altium
`.SchDoc`/`.PcbDoc` files, KiCad `.kicad_pro`/`.kicad_sch`/`.kicad_pcb` files,
Gerber/Excellon files, CircuitJSON `.json` files, ZIP archives with files of
these formats, or companion STEP/STP, WRL/VRML, GLB/GLTF, STL, OBJ, and 3MF
files. KiCad projects can also be selected as folders from the header.

Demo projects are available at `/demo/kicad`, `/demo/altium`, `/?demo=kicad`, and `/?demo=altium`. GitHub-hosted files can be opened with `/?url=<raw-or-github-blob-url>` or `/?github=owner/repo/path/to/file&ref=<optional-ref>` when the remote host allows browser fetching. Share links can also include `view=<tab>`, `document=<loaded-file-path>`, `component=<designator>`, and `net=<net-name>` to restore the active tab, document, selected component, and selected net. The net may have its name from the list, such as `%2FGPIO0` for `/GPIO0`, or the simplified name that the app writes into the address, such as `GPIO0`.

Production deployment is available at [https://ecadforge.app/](https://ecadforge.app/).

## WebMCP

ECAD Forge uses native `document.modelContext` registration directly when
available, preserving browser schemas, execution options, and annotations.
Otherwise it loads `@mcp-b/global` with same-origin transport options as a
fallback. MCP-B tab and iframe transports are installed only on that fallback
path. It then registers read-only
tools for the designs already loaded in the current session. Agents can list
loaded designs, components, nets, search metadata, review coverage, audit
metadata/connectivity issues, cross-reference schematic nets against PCB pads,
compare schematic/PCB parity, query BOM rows, list component pins, query
direct nets, list diagnostics, compare BOM/PCB coverage, query component pins,
inspect PCB placements, PCB net geometry, board summaries, design rules, and
fabrication-readiness signals, and trace extended connectivity without
uploading files or scanning local paths. The adapter uses the current
`document.modelContext` API. The app shell carries the production WebMCP
origin-trial token for `https://ecadforge.app/`, and served/deployed responses
apply the same-origin `tools` permissions policy. Netlist extraction, search
validation, component grouping, and traversal rules are delegated to the Altium
and KiCad toolkit query APIs; the app WebMCP layer owns session-level review,
audit, BOM/component search, cross-reference, PCB inspection, focused
inspection summaries, and pagination summaries.

Object-form WebMCP execution callbacks also forward the browser's optional
`AbortSignal` separately from tool JSON. Pre-aborted app-owned and
toolkit-backed queries stop before synchronous work begins without changing
existing tool inputs or result shapes.

All tools declare `consequentialHint: false` alongside their read-only and
untrusted-content hints. See [WebMCP compatibility](docs/webmcp.md) for current
Chrome API changes and fallback limitations.

Use the **Request support** header button for public GitHub support requests.
AI agents can discover reporting instructions in [`/llms.txt`](src/llms.txt)
or prepare a GitHub draft with the `prepare_issue_report` WebMCP tool.

See [WebMCP](docs/webmcp.md) for tool names, arguments, examples, privacy
constraints, and unsupported browser-only operations.

## Deploy

```bash
npm run build:static
```

The static build writes `.deploy-src/` with versioned browser module URLs and an Apache cache policy. The FTP workflow uploads that artifact to the LIVE document root.

## Test

```bash
npm test
```

Parser, deterministic renderer, and non-interactive scene-data tests live in the shared toolkit repositories. This app test suite covers app state, server behavior, interaction controllers, and ECAD Forge integration.

Privacy-safe activation events are emitted through the optional centralized tracker when present. Event properties intentionally exclude file names, raw URLs, file contents, and other personal data.

## Formatting

```bash
npm run format
```

## License

This project is available under two licensing options.

### 1. Open-source license

GNU Affero General Public License v3.0 or later (`AGPL-3.0-or-later`).

You may use, modify, and distribute this project under the AGPL. If you modify
the software and make it available to users over a network, the AGPL requires
that those users can access the corresponding source code of the modified
version.

### 2. Commercial/proprietary license

For use in closed-source, proprietary, or otherwise AGPL-incompatible products,
a separate commercial license is required.

Commercial licensing contact: https://github.com/SunboX

### Attribution / notices

Copyright (C) 2026 André Fiedler.

Copyright, license, attribution, and source-origin notices must be preserved as
required by the AGPL and the notice files in this repository.

Documentation and non-code media are licensed under Creative Commons
Attribution-ShareAlike 4.0 (`CC-BY-SA-4.0`) where marked in `.reuse/dep5`.
Package-manager dependencies retain their own licenses and notices. Trislate,
which reads the STEP models, is available under the GNU GPL v3.0 or later. Its
license files ship with the website as well, see `NOTICE.md`.

Public legal pages, their source-of-truth seller profile, analytics consent and
local review scope are documented in [Legal disclosures](docs/legal-disclosures.md).
