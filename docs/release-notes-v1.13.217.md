# ECAD Forge 1.13.217

The 3D view of very large boards opens without running out of memory, also after many clicks.

## Very large boards

- A page may use about four gigabytes for all of its threads together. A KiCad board of 70 MB with
  millions of copper corners could go beyond that when its 3D view was opened after some clicks,
  and the browser ended the page. The view now opens.
- Each click and move of the mouse copied the corners of every visible zone. The distance to a zone
  is now measured in place, which takes no memory and about 15 instead of 200 milliseconds on such
  a board.
- The worker that prepares the 3D scene ends before the copper is built, so its copy of the board no
  longer takes room at the same time.
- The copper of a side is built from one fill after another instead of from all of them at once.
- The progress of the copper moves while it is built.

## Checked

- A made-up board of 70 MB with 2.6 million copper corners: turned over twice, clicked 20 times, then
  opened in 3D at once. 1.13.210 ended the page both times, this version showed the board every time.
- Clicks meet the same parts and nets as before.

## Dependencies and scope

- `kicad-toolkit` advances to 1.3.61 and `pcb-scene3d-viewer` to 2.0.8.
- App metadata and generated structured data advance to 1.13.217.
