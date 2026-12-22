# ECAD Forge 1.13.121

CircuitJSON boards of other programs are shown the right way round.

CircuitJSON counts `y` up. The 3D view showed boards of tscircuit and other programs as
their mirror image, and the PCB view showed them upside down. Only the export of the
whole board was right. All three show the same board now.

## 3D view

- Boards, copper, print, and parts of such files are no longer mirrored, from above and
  from below. Parts lie on their pads at every angle.
- Models keep the direction, the origin, the size, and the height that their
  `cad_component` rows state, as in the exported files.
- Generated bodies turn the right way on CircuitJSON files that KiCad tools wrote.

![A CircuitJSON board in the 3D view, before and now](images/foreign-circuitjson-3d-v1.13.121.png)

## PCB view

- The north of the board is at the top, and turned pads lean the right way.
- Clicks, markers, links, measurements, zoom, and exported clippings follow the drawing.
  Measured values are still those of the file.
- The pictures on the faces of exported GLTF and GLB boards stay in place.

![The same board in the PCB view, before and now](images/foreign-circuitjson-2d-v1.13.121.png)

A made-up board with parts on both sides, opened in Chrome with 1.13.117 and with this
change. U1 or U2 is selected. Taken on 2026-12-22.

## Unchanged

- KiCad, Altium, and Gerber boards look as before.
- Component links keep their keys, so links that were shared before still work.

## Known limits

- Schematics of other programs in CircuitJSON are still drawn upside down.
- Texts on the bottom that do not state `is_mirrored` read backwards in the 3D view.

## Dependencies and scope

- `pcb-scene3d-viewer` updates from 1.3.21 to 1.3.22, `circuitjson-toolkit` from 1.4.12
  to 1.4.13.
- App metadata and generated structured data advance to 1.13.121.
