# ECAD Forge 1.13.119

Parts of Altium boards keep their drawing when they are exported.

The KiCad and Altium footprints of a part of an Altium board held its pads and texts only.
The lines, arcs, and areas of silkscreen, mask, paste, and mechanical layers were missing.

![A made-up part of an Altium board, exported before, and exported now](images/altium-part-drawings-v1.13.119.png)

A made-up part of a made-up Altium board, exported as a KiCad footprint and drawn by
KiCad 10 without its free text: before, and with this version. Taken on 2026-12-22.

## Export of a single part

- Lines, arcs, circles, fills, and areas with any number of corners come with the
  footprint, whatever the place, angle, and side of the part on the board.
- Mechanical layers are courtyards or assembly drawings if the board says so.
- KiCad opens exported footprints whose drawing has an arc. It used to refuse them,
  also those from KiCad boards.
- Altium footprints keep the paste, mask, and mechanical layer of a drawing. Everything
  used to be on the assembly layer. Arcs stay arcs and do not become straight lines.

## Known limits

- KiCad footprints put drawings of the mechanical layers 10 to 16 on the layer for
  fabrication, because the file format in use has nine free layers only.
- Pads that lie on a layer without copper are drawn as rectangles there, and those on a
  paste layer are left out.
- KiCad refuses a footprint with a plated hole whose pad has the size zero.

## Dependencies and scope

- `altium-toolkit` updates from 1.4.66 to 1.4.67.
- `kicad-toolkit` updates from 1.3.24 to 1.3.25.
- The board view, the 3D view, and the time a board takes to open are unchanged.
- App metadata and generated structured data advance to 1.13.119.
