# ECAD Forge 1.13.227

Boards and schematics show their first picture after about half of the time, 3D views open sooner, and
browsers draw boards with much less work.

## Opening files

- The first board or sheet of Altium and KiCad files appears before everything in them has been read.
  It is the finished drawing and can be moved and zoomed at once. Layers, lists, clicks on parts and
  nets, and the other views follow after another 0.02 to 0.35 seconds. The picture stays as it is.
- The complete document is there sooner as well, and the page stands still for a much shorter time.

| File                    | First picture | Complete      | Longest pause |
| ----------------------- | ------------- | ------------- | ------------- |
| Altium board, 10 MB     | 2.51 → 1.30 s | 2.51 → 1.62 s | 1.24 → 0.61 s |
| Altium board, 8 MB      | 2.04 → 0.93 s | 2.04 → 1.14 s | 1.10 → 0.20 s |
| Altium board, 14 MB     | 1.36 → 0.85 s | 1.36 → 0.99 s | 0.43 → 0.14 s |
| KiCad board, 9 MB       | 1.16 → 0.45 s | 1.16 → 0.80 s | 0.57 → 0.19 s |
| KiCad board, 13 MB      | 0.71 → 0.36 s | 0.71 → 0.56 s | 0.27 → 0.10 s |
| Altium schematic, 3 MB  | 1.22 → 0.60 s | 1.22 → 0.66 s | 0.17 → 0.06 s |
| KiCad schematic, 0.6 MB | 0.16 → 0.10 s | 0.16 → 0.12 s | 0.08 → 0.03 s |

## Boards

- Browsers draw KiCad and Gerber boards many times faster. Every new picture of a large KiCad board
  keeps the graphics process of the browser busy for 20 instead of 374 milliseconds, one of a Gerber
  board for 6 instead of 102. New pictures are needed at the start, at the end of every zoom, and when a
  net or a part is chosen.
- The same goes for the sliders for opacity on all boards. One step takes 20 instead of 452
  milliseconds on that KiCad board and 28 to 38 instead of 64 to 134 on Altium boards.
- Neighboring tracks and arcs of one net share an element. The drawings of large boards have a quarter
  to three fifths fewer elements. Clicks, chosen nets, and saved clippings are as before.

## 3D view

- The first picture comes after 0.3 to 0.5 instead of 0.5 to 1.0 seconds. It shows the board without
  its drills, which follow up to 0.2 seconds later. The copper is there after 0.9 to 1.2 instead of 1.0
  to 2.0 seconds.
- While the pointer or the keyboard focus rests on the 3D tab, the scene is being prepared. With this
  head start the first picture comes 0.1 to 0.4 seconds after the click.
- Boards with many texts in TrueType fonts need far fewer textures and draw calls.

## What looks different

- Tracks are a little translucent. Where two of the same net meet, there is no darker dot any more.
- Inverted texts in stroke fonts on Altium boards are lines without a filled area, as in Altium
  Designer.
- Letters on the copper of CircuitJSON boards lie above the lines there.
- In 3D, letters of TrueType fonts can differ by a shade at their edges.
- Exported GLB boards show pictures of both faces, which are made from the same drawings and change with
  them. Areas made of many lines have no fine stripes there any more.

## Limits

- Gerber files, CircuitJSON files, and libraries have no early picture, nor have Altium and KiCad files
  that are opened together. Gerber and CircuitJSON files open hardly faster than before.
- Boards with more than 150,000 elements wait for the click on the 3D tab, because their scene needs a
  lot of memory.
- STEP models are read as before.

## Checked

- 147 files show the same page with and without the early picture, down to the last character. For 131
  Altium and KiCad files the early drawing was also compared with the one of the finished document.
- Joined tracks and arcs were compared with the single ones for both sides of 19 Altium and 10 KiCad
  boards. Every line is there, in the same place, order, and color.
- Boards, sheets, and 3D views of 1.13.226 and this version were compared as pictures: open, zoomed,
  with a chosen net and part, and with other opacities. They differ only in the points named above.
  Sheets and three of five 3D views are the same in every pixel.
- More than 500 files of exported parts and boards are the same as in 1.13.226, apart from the pictures
  in GLB files. 5,688 clicks on seven boards choose the same part or net.
- Times are medians of a static build in one browser on one computer, 1.13.220 and 1.13.227 in turns.
  Those of the first picture end when the drawing is in the page, and the browser paints it right after.

## Dependencies and scope

- `circuitjson-toolkit` advances to 1.4.31, `kicad-toolkit` to 1.3.63, `altium-toolkit` to 1.4.98,
  `gerber-toolkit` to 0.4.10, and `pcb-scene3d-viewer` to 2.1.1.
- See [Large-project rendering performance](performance.md) for the way this works.
- App metadata and generated structured data advance to 1.13.227.
