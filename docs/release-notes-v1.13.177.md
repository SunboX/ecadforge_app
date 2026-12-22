# ECAD Forge 1.13.177

Texts of parts stand sideways at the right place in exported Altium footprints.

## Export of a single part

- Centered and right-aligned texts are placed by the width that Altium Designer draws. Its
  default stroke font lies on a grid of a sixth of the text height: most letters are four
  steps wide and follow each other after six steps, narrow ones like `1` and `I` after five.
  Until now every letter counted as 0.95 of the height, which moved centered texts by about
  a seventh of their size and right-aligned single letters by up to a third.
- Texts of KiCad parts keep the room that KiCad leaves between the place of a text and its
  first or last letter. Until now texts that are aligned on the left stood about 0.3 of their
  size too far to the left.
- This holds on both sides, mirrored, and at every angle, and for KiCad and CircuitJSON parts.
- Parts of Altium boards and all KiCad footprints are unchanged.

## Checked against Altium Designer and KiCad

- 667 different texts in Gerber files that Altium Designer wrote beside local boards: the width
  is exact for 654 of them.
- 577 texts of 201 parts of local KiCad boards against KiCad's own drawing: 562 are within
  5 percent of their size, and all are within 10 percent. Until now 26 were within 5 percent,
  and the largest offset was 37 percent.
- 388 parts of 43 local Altium boards: the footprints are the same as before, byte for byte.

## Known limits

- The room beside a letter differs a little from letter to letter. The export takes the usual
  one, so a text can still be off by up to 10 percent of its size.
- The widths of small letters and signs are derived from the few boards that have them. Signs
  that no board had count as wide as a capital letter.
- The exported footprints were not opened in Altium Designer for this version.

## Dependencies and scope

- altium-toolkit 1.4.87 knows the widths of the letters.
- The board view and the 3D view are unchanged.
- App metadata and generated structured data advance to 1.13.177.
