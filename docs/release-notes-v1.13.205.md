# ECAD Forge 1.13.205

Reopened boards show the texts of the board, and their pads have the right corners.

![Made-up KiCad board opened directly, reopened before, and reopened now](images/reopened-board-texts-v1.13.205.png)

A made-up KiCad board with texts on the silkscreen, on outer and on inner copper, seen from the top.
Drawn on 2026-12-23 from the SVG of the board view, in the colors of the app.

## Board view

- A board that was saved as CircuitJSON and opened again showed no texts that belong to no part. They
  now stand at the same place, with the same angle, side, and size as on the board that was opened
  directly. This holds for KiCad and Altium Designer boards, and for CircuitJSON files of other
  programs.
- Texts on the silkscreen and on copper have the colors of their layer. Notes, for example on
  `Dwgs.User`, are drawn in gray.
- The dark design shows silkscreen texts and notes of CircuitJSON boards in a light color. Texts of
  parts were hard to read there as well.
- Texts of several lines are drawn line by line, and wide or narrow letters keep their width.
- Texts that are hidden on the board are no longer drawn.
- Angular pads of reopened boards have sharp corners. They were drawn with round ones.
- Clicks beside the round corner of a pad no longer select the pad.

## Checked against KiCad

- A made-up board with 80 pads, 50 holes, and 83 texts on both sides at several angles: everything
  matches what KiCad 10 states. Before, 10 pads had wrong corners and 43 texts were missing. Of 15931
  clicks 174 met something else than in KiCad, now none.
- A second board with twelve copper layers, all nine alignments, and texts of several lines: all 72
  texts stand at the height that KiCad gives them.
- Local boards of Altium Designer, read only: texts have the same place and angle in the direct and in
  the reopened file.

## Known limits

- Letters come from a common font instead of the strokes of KiCad, so words can be a little wider.
- Letters of reopened Altium boards stand about a fifth of their height above their line.

## Dependencies and scope

- `circuitjson-toolkit` advances to 1.4.24.
- The 3D view and the exported files do not change. Pictures of the board faces inside of exported GLB
  files are taken from the board view, so they show these texts and corners too.
- App metadata and generated structured data advance to 1.13.205.
