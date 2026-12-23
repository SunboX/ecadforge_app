# ECAD Forge 1.13.216

Schematics, boards, and 3D views appear, react, and move many times faster. They look the same as
before.

## Opening

- Large boards appear in about half of the time. An Altium board with 60,000 drawn shapes is there
  after 2.3 instead of 4.1 seconds, a KiCad board of 9 MB after 1.7 instead of 3.4.
- One kind of large Altium board blocked the page for six seconds. It is there after 2.3 instead of
  7.4 seconds.
- Opening a further file no longer waits for the large board that is still on screen.

## Boards and schematics

- A click on a net or a part, a hidden layer, or another opacity no longer builds the whole drawing
  again. A click on a net of the largest board takes 0.16 instead of 1.0 seconds, one on a large
  sheet 0.06 instead of 0.27.
- Moving and zooming a large drawing takes 6 to 15 instead of 70 to 80 milliseconds per step. Its
  finished picture is moved, and it is painted sharp again as soon as the gesture rests.
- Chosen nets and parts light up at once instead of fading in. Each step of the fade painted the
  whole board again.
- Lists in the sidebar keep their place and stay as they are when only the selection changes.
- A measurement stays when a layer is hidden or a part is chosen.
- Nets with a dollar sign, an ampersand, or an angle bracket in their name light up when they are
  clicked in the drawing.
- Zoom limits and the reset of the view refer to the whole sheet, also after a view was restored
  from a link.
- Clippings saved as SVG are up to a third smaller. They leave out data that only programs read.

## 3D view

- The first picture of large boards is there after 0.7 to 1.6 seconds. Until now it took 3.3 to 13.5.
- Large boards turn smoothly. For one of them, 97 instead of 10,056 parts are sent to the graphics
  card for each picture.
- A board needs up to nine times less graphics memory. Very large KiCad boards of about 70 MB show
  their 3D view after about ten seconds. When such a board was clicked often before, the page can
  still run out of memory while the 3D view opens. A later version takes care of that.
- While a board is on screen, the scripts of the 3D view, about 2.5 MB, are loaded in idle time. The
  browser setting to save data turns this off.
- Copper and silkscreen beside pads with small round corners and beside long bare tracks are
  complete. Until now a wide circle around them was cut away.
- When the scripts of the 3D view could not be loaded, opening it again tries once more. Some
  browsers remember the failure until the page is loaded anew.

## Checked

- 26 states of boards and 21 of sheets and Gerber files were compared with 1.13.210 as pictures:
  open, other side, chosen net and part, hidden layer, opacities, measurement, zoomed, and moved. All
  look the same.
- The drawings of nine boards and eight sheets and the 3D scenes of these boards are the same as in
  1.13.210. Pictures of the 3D view differ only at the edges of drills in the silkscreen, which are
  clean now, and beside the pads and tracks named above.
- Times are those of a static build in one browser on one computer, 1.13.210 and 1.13.216 in turns.

## Dependencies and scope

- `circuitjson-toolkit` advances to 1.4.29, `kicad-toolkit` to 1.3.60, `altium-toolkit` to 1.4.94, and
  `pcb-scene3d-viewer` to 2.0.7.
- See [Large-project rendering performance](performance.md) for the way this works.
- App metadata and generated structured data advance to 1.13.216.
