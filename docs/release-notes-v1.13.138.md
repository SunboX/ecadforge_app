# ECAD Forge 1.13.138

Round Altium boards have their true size.

The size of a board was taken from the corners of its outline. Where an arc reached beyond
them, a part of the board was not counted. A round board of two arcs had no height, so the
overview left its size out.

![A made-up half round Altium board in the 3D view, before and now](images/altium-outline-size-v1.13.138.png)

A made-up board of 2000 by 1000 mil in the 3D view, seen from the top, without
and with the correction of altium-toolkit 1.4.75. Taken on 2026-12-22.

## Altium boards

- The overview, the list of documents, and the tools for assistants state the size
  with the arcs of the outline.
- The 3D view looks at the middle of the board. Before, boards with an arc on one side
  lay off the center.

Boards whose arcs stay between the corners, such as round corners and notches, had the right
size before. Files do not have to change. Opening them again is enough.

## Dependencies and scope

- `altium-toolkit` updates to 1.4.75.
- App metadata and generated structured data advance to 1.13.138.
