# ECAD Forge 1.13.233

Round parts of STEP models keep their walls, and boards with a very large STEP model appear in half
the time.

![3D view before: the domes of three round LEDs float above their feet because the walls between them are missing](images/round-parts-before-v1.13.233.png)

![3D view now: all three LEDs are complete](images/round-parts-now-v1.13.233.png)

A made-up board with three round LEDs, first with the earlier version and then as it is now. The half
balls at their ends lie on their side in the STEP files. Made on 2026-12-25.

## 3D models

- Where a round wall ends in a ball, the wall or a part of the ball could be missing. This depended on
  the notation of the STEP file and not on the shape. Such parts are complete now, in the 3D view and
  in exported files.
- Eight models of the KiCad library had gaps between their surfaces, for example power inductors and
  an oval LED. They are closed now.
- The 3D view of a board with a STEP model of 17 MB is complete after 6 instead of 12 seconds. Boards
  with smaller models take as long as before.

## Checked

- All 7,237 STEP models of the KiCad library with the settings of the 3D view. 26 of them differ from
  the version before, and none has more gaps than before.
- Ten boards of Altium Designer and one of KiCad in the browser. The exported GLB files of nine of
  them hold the same triangles, colors, and parts as before. The other two contain the STEP model of
  17 MB. It has 694 more triangles now and looks the same.

## Dependencies and scope

- `trislate` advances to 1.3.2.
- App metadata and generated structured data advance to 1.13.233.
