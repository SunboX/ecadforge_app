# ECAD Forge 1.17.39

Filled areas of inverted texts on Altium boards lie in the right place in 3D and in exported boards.

![A made-up board in the board view and in 3D: before, the areas lay beside their places and over the edge, now they lie as in the board view](images/inverted-text-areas-3d-v1.17.39.png)

The top of a made-up board with two fonts that come with it. All areas except the one of "v1.2" have a
size of their own. Made on 2026-12-28.

- An inverted text is a filled area with the letters cut out of it. When the area has a size of its
  own, Altium Designer puts its lower left corner at the place of the text. The 3D view started the
  letters there and laid the area around them, so it was off by up to its size. The board view does it
  right since version 1.13.223.
- The letters lie at the point of the area that the board states and keep their distance from the
  edges. Areas that are too small grow to the right and up.
- Areas without a size of their own fit what is visible of the letters. Before, most of them were a
  little too wide, and too high as well unless a letter such as "g" reaches below the line.
- All this goes for both sides of the board, for turned and mirrored texts, for several lines, and for
  texts on copper.
- STEP and WRL files of exported boards have the same areas. The pictures of the board in GLB files
  come from the board view and were right before.
- Boards without such texts look the same as before and open as fast.

## Checked

- On a made-up board with 60 areas on both sides, every area lies in 3D and in exported files within
  0.01 mil of the board view. Before, areas were off by up to 350 mil in 3D and 385 mil in the files.
- On nine boards from Altium Designer with two or three areas each, the difference is 0.05 mil at most.
- Pictures of the 3D view of three boards without such texts are the same as before, pixel by pixel,
  from the top, from the bottom, and at an angle.

## Limits

- Letters in exported boards are written in strokes, as before, because the shapes of the font are not
  available there. They keep to the room that the letters have in the view.
- ECAD Forge shows special strings such as `.Copyright_Year` by their name. Where the name is longer
  than its value, the area grows to the right, now in 3D as well.

## Dependencies and scope

- `altium-toolkit` advances to 1.4.106. It states the areas in the 3D scene with the calculation of the
  board view.
- `pcb-scene3d-viewer` advances to 2.2.13. It draws and exports the stated areas.
- The app itself has only a new test.
- App metadata and generated structured data advance to 1.17.39.
