# ECAD Forge 1.13.152

Lines and areas on the note layers of KiCad parts reach both exports.

![A made-up KiCad part with drawings on nine layers, opened in Altium Designer](images/part-note-drawings-altium-v1.13.152.png)

A made-up part of a made-up KiCad board, exported as an Altium footprint and opened in
Altium Designer 25.8.1. Each row shows one KiCad layer: its name, a line, an open and a
filled circle, an arc, an open and a filled polygon, and a curve. Before this version, only
the names were there. The same part placed on the bottom gives the same drawing. Taken on
2026-12-22.

## Export of a single part

- KiCad and Altium footprints keep the lines, arcs, circles, and areas of KiCad parts on
  `Dwgs.User`, `Cmts.User`, `Eco1.User`, `Eco2.User`, `User.1` and following, `Margin`, and
  on the layers for masks, paste, and glue. In Altium they go to the layers of the notes.
- Curves are curves now, on all layers. Until now they came out as a line through their
  control points.
- Areas of parts from earlier KiCad versions, whose files state no filling, are filled as in
  KiCad.
- Filled circles keep the width of their line in Altium footprints. Until now they were
  smaller by half of it.

## Board view and 3D view

- Curves on the silkscreen are curves in the 3D view, and areas of parts from earlier KiCad
  versions are filled in both views.
- Drawings on the note layers do not appear in the 3D view, as before.

## Known limits

- Arcs and areas of KiCad parts on copper are still missing in both exports.
- `User.9` to `User.12` of a KiCad part share their mechanical layers with these notes.

## Dependencies and scope

- `kicad-toolkit` advances to 1.3.32.
- App metadata and generated structured data advance to 1.13.152.
