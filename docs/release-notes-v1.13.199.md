# ECAD Forge 1.13.199

STEP models are read with Trislate 1.2.1, which starts faster and loads only the reader that a file
needs.

## 3D models

- When the browser already has the files of the website, the importer reads its first STEP model in
  about half the time. With 40 starts each in Chrome 159, in turns, the middle value is 0.27 instead
  of 0.53 seconds for a small model.
- A first visit takes as long as before at the speed of our web host. The browser now asks for the
  importer in four steps instead of two, so a slow connection waits for two more answers, once.
- Shapes, places, names, and colors of the models stay as they were.
- With `npm start` the browser asks for 280 instead of 791 modules before it reads the first STEP
  model.

## Checked against 1.13.196 with Trislate 1.1.1

- 604 STEP models of the KiCad library, every twelfth of 7,237: all give the same shapes, triangles,
  names, and colors, and take as long to read.
- A KiCad board with 30 STEP models: the exported GLB file with 860 bodies holds the same data, and
  all 28 files of an exported part are the same.
- A connection that breaks while the importer loads: the model that waited is missing with a
  message, all others load, and a later export is complete, as before.

## Dependencies and scope

- `trislate` advances to 1.2.1.
- App metadata and generated structured data advance to 1.13.199.
