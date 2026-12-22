# ECAD Forge 1.13.146

Texts of exported parts read the right way on both sides of the board.

![A made-up part with a text on each side, exported before, and exported now](images/part-text-sides-v1.13.146.png)

A made-up part of a made-up Altium board, exported as an Altium footprint and drawn by
KiCad 10 as seen from the top: with 1.13.134 and with this version. The text `BACK` is on
the bottom, so it is mirrored in this view. Taken on 2026-12-22. Altium Designer 25.8.1
shows the new footprint the same way.

## Export of a single part

- A text on the side opposite to its part is mirrored as on the board. In Altium
  footprints no text was mirrored, so such a text also lay beside its place.
- Texts of KiCad parts on the bottom no longer stand upside down.
- Turned texts on the side opposite to a KiCad part keep their angle.
- Mirrored texts on the side of their part stay mirrored if the part is on the bottom.
- Notes in Altium footprints keep the alignment of their source file.

## Known limits

- Notes of KiCad parts on layers such as `Dwgs.User` and texts on copper come with KiCad
  footprints, not with Altium footprints.

## Dependencies and scope

- All libraries stay at their versions.
- The board view and the 3D view are unchanged.
- App metadata and generated structured data advance to 1.13.146.
