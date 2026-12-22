# ECAD Forge 1.13.180

Texts of KiCad parts stand sideways in exported Altium footprints where KiCad draws them.

## Export of a single part

- KiCad leaves room between the place of a text and its first or last letter, and this room
  differs from letter to letter: a `T` has much less than an `N`. The export now
  takes the room of the letter itself. Version 1.13.177 took the usual one for all letters,
  so texts could still be off by up to 10 percent of their size.
- This holds for the stroke font of KiCad and for Arial, on both sides, mirrored, and at
  every angle. Inverted texts, which Altium Designer draws in Arial, follow the same rule.
- Texts that end in `i`, `l`, `t`, or a dot are as wide as Altium Designer draws them.
- Parts of Altium and CircuitJSON boards keep their places, apart from centered and
  right-aligned texts of CircuitJSON boards that end in one of these letters.

## Checked against KiCad and Altium Designer

- 577 texts of 201 parts of local KiCad boards against KiCad's own drawing: all are within
  1.5 percent of their size, and 95 of 100 within 0.2 percent. With 1.13.177 it was up to
  10 percent, before that up to 37 percent.
- 94 letters, digits, and signs in both fonts: the room is within 0.05 percent of the size of
  KiCad's own drawing, apart from the backslash of the stroke font, which is 10 percent off.
- 18,586 texts in Gerber files that Altium Designer wrote beside local boards, letter by letter:
  capital letters and digits are as wide as the export assumes.
- 388 parts of 43 local Altium boards: the footprints are the same as before, byte for byte.

## Known limits

- Fonts other than the stroke font and Arial are placed with the room of Arial.
- The width of an `f`, an `r`, commas, and brackets at the end of a text is not proven. It matters
  for centered and right-aligned texts only.
- The exported footprints were not opened in Altium Designer for this version.

## Dependencies and scope

- altium-toolkit 1.4.88 knows where narrow letters end.
- The board view and the 3D view are unchanged.
- App metadata and generated structured data advance to 1.13.180.
