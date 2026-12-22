# ECAD Forge 1.13.107

The board view draws the keepouts of KiCad boards.

## Keepouts

- Areas that forbid tracks, vias, pads, copper, or footprints on a copper layer
  appear as tinted areas with a dashed red edge, also those inside of footprints. They
  used to appear only for CircuitJSON files.
- Areas of the other side are drawn weaker. Those on inner layers only appear in
  the top and in the bottom view.
- The list of objects has a slider for keepouts, named in every language of the app.
- Hiding a layer hides the keepouts on it. An area on several layers stays until
  all of them are hidden.
- Keepouts are no copper and belong to no net. A click goes to the part below.
- The edge of keepouts in CircuitJSON files is visible now. It was thinner than a
  tenth of a screen pixel.

![The keepouts of a made-up board from the top and from the bottom](images/kicad-keepouts-v1.13.107.png)

A made-up KiCad board from the top, with the list of objects, and from the bottom.
Taken in ECAD Forge on 2026-12-22.

![Keepouts of a made-up board drawn by the toolkit and by KiCad](images/kicad-keepouts-truth-v1.13.107.png)

The same board as `kicad-toolkit` draws it, as `kicad-cli` 10 exports it, and both on
top of each other, on 2026-12-22. `kicad-cli` leaves keepouts out, so their outlines
were taken from KiCad's own board reader and added to the export as lines.

## Known limits

- The picture ends shortly beyond the edge of the board, and so does a keepout that
  reaches further.
- Keepouts of CircuitJSON files state no holes.
- The 3D view shows no keepouts.

## Dependencies and scope

- `kicad-toolkit` updates from 1.3.21 to 1.3.22.
- App metadata and generated structured data advance to 1.13.107.
