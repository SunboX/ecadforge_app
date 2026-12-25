# ECAD Forge 1.13.235

Every exported file holds the 3D models of its own board, also when several projects are open.

![Exported file of the second board before: it holds the round LEDs of the first board](images/export-own-models-before-v1.13.235.png)

![The same file now: it holds the three connectors of its own board](images/export-own-models-now-v1.13.235.png)

Two made-up KiCad projects with different models of the same name, `3d/PART.step`: round LEDs in the
first, connectors in the second. The pictures show the exported GLB file of the second board, first
with the earlier version and then as it is now. Made on 2026-12-25.

## Exports

- When two Altium boards were exported one after the other, the second file could hold 3D models of
  the first board. Altium only numbers the models in a board file, and the export took equal numbers
  for equal models. It now recognizes a model by its content, in STEP, WRL, GLTF, and GLB files and
  for single parts.
- A model that several parts use is still read once, and a second export of the same board still takes
  a fraction of the time of the first.

## Several open projects

- Boards whose projects use the same names for different files keep their own 3D models and sheets, in
  the 3D view and in all exports. Until now, two such KiCad boards had no models in the 3D view while
  both were open, and the exported file of the second held those of the first.
- Files belong to the boards that they were opened with. A board that is opened later without its 3D
  models no longer gets those of another project.
- 3D models, libraries, and sheets that are opened on their own still serve every open board.

## Checked

- Two Altium boards with embedded models of up to 17 MB and two KiCad projects with equal model paths
  in the browser, every board once as the first and once after the other. The STEP, WRL, and GLB files
  and the exported parts have the same content in both orders. With the earlier version, the assembly
  files of the board that came second were wrong in each case.
- The first export after the start gives the same files as the version before.

## Dependencies and scope

- `pcb-scene3d-viewer` advances to 2.1.2.
- App metadata and generated structured data advance to 1.13.235.
