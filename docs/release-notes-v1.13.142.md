# ECAD Forge 1.13.142

Exported parts keep their keepouts, the areas that other copper has to leave free.

![A made-up part of an Altium board, exported before, and exported now](images/part-keepouts-v1.13.142.png)

A made-up part of a made-up Altium board, exported as a KiCad footprint: with 1.13.141 and
with this version. Drawn from the pads, silkscreen, and keepouts in the exported files.
Taken on 2026-12-22.

## Export of a single part

- Parts of Altium boards keep their keepouts in KiCad and Altium footprints. They were
  missing without a note.
- Parts of KiCad and CircuitJSON boards keep them in Altium footprints as well. KiCad
  footprints of KiCad parts had them before.
- Every keepout keeps its area, its layers, and what it keeps away: tracks, vias, pads, and
  copper areas. One that counts for all copper layers goes to the keepout layer of Altium.
- Keepouts are never exported as copper.

## Known limits

- Altium knows no keepouts for whole footprints. A keepout that keeps nothing else away is
  left out of Altium footprints.
- Marked arcs on mechanical layers keep no copper away and are not exported.
- Keepouts of an Altium board that belong to no part are shown in the board view only.

## Dependencies and scope

- `altium-toolkit` updates from 1.4.75 to 1.4.79. It also brings texts on the outer copper
  layers of Altium boards to the board view, in the color of copper. The 3D view does not
  show all of them yet, and exported boards may place those in a text frame beside their
  place.
- App metadata and generated structured data advance to 1.13.142.
