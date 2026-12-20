# Altium Schematic Parser Spec

## Purpose

This document describes the `ECAD Forge` schematic parser surface that is intentionally supported by the application today.

It is informed by these open source references:

- [a3ng7n/Altium-Schematic-Parser](https://github.com/a3ng7n/Altium-Schematic-Parser)
- [esophagoose/python-schdoc](https://github.com/esophagoose/python-schdoc)
- [vadmium/python-altium](https://github.com/vadmium/python-altium)

Those projects are reference material, not compatibility targets. `ECAD Forge` documents only the record families and semantics that it currently implements or intentionally defers.

## Parser Pipeline

1. Recover printable byte runs from the native file.
2. Parse Altium-style pipe-delimited key/value records.
3. Normalize supported schematic record families into a shared model.
4. Apply post-processing for ownership, label anchoring, and layout heuristics.
5. Build additive connectivity and diagnostic metadata.

For schematic embedded images, the parser also attempts OLE stream lookup when an image record declares an embedded payload.

## Supported Schematic Record Families

### Core document and metadata

- `HEADER`: file sniffing and schematic detection
- `31`: sheet metadata, fonts, grid, page sizing, title-block context
- `41`: hidden metadata and visible parameter text
- `4`: visible text and title-block footer hints

### Symbol and drawing primitives

- `6`: polyline and symbol outline segments
- `7`: filled polygons
- `8`: ellipses and circles
- `11`: elliptical arcs
- `12`: circular arcs
- `13`: straight lines
- `14`: rectangles
- `211`: rectangular regions
- `225`: listed rectangle fallback treated as a rectangle primitive

### Component and connectivity primitives

- `1`: component placement and library reference
- `2`: schematic pins
- `17`: power ports
- `18`: off-sheet ports
- `22`: non-connect crosses
- `25`: net labels
- `26`: buses
- `27`: wires
- `29`: explicit junctions
- `37`: bus entries
- `43`: directives and warning markers

### Hierarchy and image primitives

- `15`: sheet symbols
- `16`: sheet entries
- `30`: schematic image placements with embedded-stream recovery when available

### Auxiliary ownership records used by normalization

- `34`: designator labels
- `44`, `45`, `46`, `48`: multipart implementation ownership support
- `OwnerIndex` is resolved by the toolkit as a native object number: objects count from the record after the stream header and continue through the auxiliary record stream. The ownership hierarchy therefore stays a few levels deep however many parts a sheet places.
- A record flagged with `OwnerIndexAdditionalList` counts the objects of its own stream instead. Such a record without a stored `OwnerIndex` belongs to the first object of its stream, because a field whose value is zero is not written.
- Native field names are read without regard to letter case, so a stream that spells them in upper case resolves the same way.
- The toolkit links the other owned records by the same numbering: parameter sets and their parameters, template-owned records, code symbol entries and texts, and the model list, models, map definers and parameters of a part. Each of these read models changes only where the records of its family all address an earlier record of the kind that owns them; any other document keeps the historical lookup.
- Hidden owner designator records remain available as component metadata but must not create synthesized schematic fallback labels.

## Implemented Semantics

The rules below name what the app relies on. The toolkit describes them in full in its [schematic model format](https://github.com/SunboX/altium-toolkit/blob/main/docs/schematic-model-format.md).

### Coordinates and sheet size

- A native record stores a number as whole units and the remainder in a companion field whose name ends in `_Frac`. The toolkit joins both parts for every number of a sheet. Objects that are drawn off the grid of whole units stay at their stored place, and wires that lie less than one unit apart stay separate nets.
- `RECORD=31` stores a custom size with every sheet, but that size counts only when the record sets `UseCustomSheet`. Every other sheet has the size, the border, and the zones of the standard format that `SheetStyle` names, upright when `WorkspaceOrientation` says so. A record without `SheetStyle` names the first format, A4.
- A sheet whose size the record does not tell, such as one whose `SheetStyle` names no standard format, keeps the size that is estimated from its content.

### Components drawn in several parts

- The parts of one component share its `source_component`, so the BOM, the component list, and the net list count the component and each of its pins once. Its value is the one of its first part.
- Parts whose designator still holds a `?` stay components of their own.

### Sheet symbols and entries

- `RECORD=15` is normalized as a sheet symbol with top-left origin, width, height, fill, stroke, and authored render order.
- `RECORD=16` is normalized relative to its parent sheet symbol using `OwnerIndex`, `Side`, `DistanceFromTop`, `IOType`, `Style`, and text color fields.
- The toolkit reads the `OwnerIndex` of a sheet entry as the native object number of its sheet symbol when every sheet entry of the document addresses an earlier sheet symbol that way. A document that links its entries through other values keeps the historical lookup by record position and `IndexInSheet`.
- `DistanceFromTop` is interpreted using the same `x10` whole-unit convention documented in the reference material, plus the optional fractional part `DistanceFromTop_Frac1`, which is read without regard to letter case.
- A sheet entry is drawn inside its sheet symbol, with its connection point on the outline of the symbol. The wire and the net label that end there stay readable.
- Every net lists the sheet entries that end on its wires.
- Wires that share a name are one net, and a wire with several names joins the nets of all of them. Names come from power ports, off-sheet connectors, and net labels. The net list, the net highlighting, and the pin counts use the joined net.
- A sheet symbol stands for another sheet and is no component. The BOM and the component list leave it out, and its entries do not count as pins of a net.
- The name and the child file name of a sheet symbol come from the `RECORD=32` and `RECORD=33` records that the symbol owns, unless the symbol record carries its own. Both records stay on the sheet as the texts that are drawn.
- A sheet symbol carries `show_label: false` in the CircuitJSON form of the sheet when the sheet presents its label itself: the `RECORD=32` record the symbol owns, or its `RECORD=33` record where the symbol has no name, is drawn as a text at its authored position or is hidden. The shared CircuitJSON renderer then generates no second label, so a sheet opened from its CircuitJSON form shows each name once, as the native drawing does. A symbol that owns no such record keeps the generated label.

### Harness connectors

- `RECORD=215` is drawn as a harness connector, `RECORD=216` as its entries and `RECORD=217` as its type label; `RECORD=218` is drawn as a signal harness.
- A harness connector opens on the side that its record stores.
- A harness entry or type label is drawn on the connector that its `OwnerIndex` addresses as a native object number. Harness records usually sit in the auxiliary record stream and count the objects of that stream.

### Explicit junctions

- `RECORD=29` is preserved as authored junction data.
- Synthesized viewer junctions still exist separately and must not be conflated with authored junction records.
- Wires that cross at an authored junction are one net. Wires that cross without one stay different nets.

### Bus entries

- `RECORD=37` is normalized as a dedicated diagonal bus-entry marker.
- It is not allowed to leak through the generic `Location` to `Corner` line fallback.

### Embedded images

- `RECORD=30` preserves placement bounds, file name, keep-aspect flag, and embedded/external intent.
- If `EmbedImage` is set and the file is an OLE container, the parser attempts to resolve a stream whose leaf name matches the declared image file name.
- If the direct stream lookup is unavailable, the app also checks same-container packed storage for a declared local image path.
- If the embedded payload is found, the parser stores a MIME type and base64 payload.
- If the embedded payload is missing or unreadable, the parser preserves the placement record and emits a warning diagnostic instead of failing the schematic parse.

### Net labels and other texts

- `RECORD=25` labels are preserved as visible text nodes and are also used for net naming.
- Orientation `1` and `3` are normalized to a visible vertical rotation.
- Net labels, designators, and parameters lie at the point their record stores, with the part of the text on it that the justification names. The drawing stands the text on that point, so no wire runs through it.

### Connectivity model

The parser builds a single-sheet normalized net model from:

- non-owner, non-bus wire segments
- net-label positions
- power-port positions
- pin connection points
- off-sheet port connection points
- explicit junctions
- bus-entry endpoints
- sheet-entry connection points

Objects are connected by their place, with or without a wire. A power port on a pin end, two pin ends that meet, and a port on a sheet entry each form a net, and a port connects at both of its ends. Two points are one place when they differ by at most 0.16 units on each axis, which is 0.04 mm. The ends of wires meet only when they touch or at a junction.

Name precedence is:

1. explicit power-port text
2. explicit net-label text
3. stable fallback `UnknownNet<n>`

When multiple explicit names resolve onto one grouped net, the parser keeps the first stable explicit name and emits a warning diagnostic.

## Intentionally Deferred Or Partial Areas

The following record families are known from the reference projects but are not yet modeled as first-class viewer data in `ECAD Forge`:

- `3`: IEEE symbols
- `5`: beziers
- `9`: piecharts
- `10`: rounded rectangles
- `39`: template files

Deferral reasons vary:

- limited confidence in stable field semantics from the current sample corpus
- low current viewer value
- better handled after the hierarchy and connectivity surface is in regular use

## Robustness Rules

- The parser must not special-case source file names, customer identifiers, or fixture names.
- Unknown or partially malformed supported records should degrade to diagnostics where practical instead of aborting the entire parse.
- Embedded image recovery must remain local-first and must never fetch external network resources.
- Additive record-family support must not regress existing schematic normalization behavior.
