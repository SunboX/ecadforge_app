# ECAD Forge 1.17.75

Symbols keep their round corners when a part is exported for Altium Designer.

- KiCad 10 can round the corners of rectangles. ECAD Forge has shown them since version 1.17.12, but the symbol
  library for Altium Designer had sharp corners. It now uses the round rectangles of Altium Designer, with the same
  radius, line, and fill.
- Altium Designer has no slanted rectangles. Such a body becomes an area whose round corners consist of short lines.
- Rectangles without round corners are written as before.

## Checked

- The new entries have the same fields in the same order as those in symbols that Altium Designer wrote.
- KiCad 10 opens the exported library and finds every rectangle in its place.

## Limits

- The Altium import of KiCad 10.0.1 does not read the radius, so round corners look sharp there. This also holds for
  libraries that Altium Designer wrote.
- The export was not opened in Altium Designer itself this time.

## Dependencies and scope

- `altium-toolkit` advances to 1.4.108, which writes the round rectangles.
- App metadata and generated structured data advance to 1.17.75.
