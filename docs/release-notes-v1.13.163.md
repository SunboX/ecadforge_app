# ECAD Forge 1.13.163

Inverted texts reach Altium footprints.

![A made-up Altium part with inverted texts, exported for Altium before and now](images/part-inverted-texts-altium-v1.13.163.png)

A made-up part of a made-up Altium board, exported as an Altium footprint with 1.13.158 and
with this version, and shown by Altium Designer 25.8.1. The red text lies on copper. Taken on
2026-12-22.

## Export of a single part

- Altium footprints keep inverted texts, whose letters are holes in a filled area, on
  silkscreen, copper, and all other layers. Until now they became plain letters that were
  often larger than their area. This holds for parts of Altium, KiCad, and CircuitJSON boards.
- An area with a size of its own keeps this size, and the text keeps its place in it. Any
  other area keeps its margin around the letters. Texts of KiCad parts get the margin that
  KiCad draws.
- KiCad footprints keep inverted texts of KiCad parts too. Inverted texts of Altium parts with
  an area of its own size now stand there where the text is, not at the corner of the area.
- Texts in a stroke font are never inverted, as in Altium Designer, also if the file marks
  them so.

## Checked against Altium Designer

- Altium Designer 25.8.1 shows how it inverts texts: only in TrueType fonts, with the place at
  the corner of an area of its own size, and with nine places for the text in it. The exported
  footprints of made-up parts show the same for all nine places, turned, and mirrored.
- 60 inverted texts of parts on 11 local Altium boards: place, height, size of the area,
  margin, and place in the area are equal to the board for all of them.
- 714 parts of 81 local Altium boards: the Altium footprints of 706 are the same as before,
  byte for byte. The other 8 have inverted texts.

## Known limits

- Inverted texts are written in Arial, whichever font the source file names.
- KiCad has no size for the area of an inverted text and draws it around the letters.

## Dependencies and scope

- `altium-toolkit` advances to 1.4.84 and `kicad-toolkit` to 1.3.37.
- The board view and the 3D view are unchanged.
- App metadata and generated structured data advance to 1.13.163.
