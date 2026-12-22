# ECAD Forge 1.13.154

Clippings of a measured area are real files again, as PNG and as SVG, for every format.

- The PNG clipping is written. Before, no file came and only the browser console said why.
- The SVG clipping opens in other programs. Before, browsers and Inkscape refused it.
- Both show the area as the view does, with its colors, its background, and its light or
  dark theme. Without these colors the board would be black.
- The marks and buttons of the measuring tool are no longer part of the clipping.

![Clippings of a measured area, before and now](images/measured-area-clippings-v1.13.154.png)

Made-up Altium and KiCad boards. The areas were measured and exported in Chrome with
1.13.150 and with this version. The SVG files are shown as Chrome opens them. Taken on
2026-12-22.

## Cause

- Altium drawings held a stray quote in their first tag, on every board. A page forgives
  that, a program that opens the file does not. altium-toolkit 1.4.82 writes it correctly.
- The buttons of the measuring tool are small drawings inside the drawing. The clipping
  ended with the first of them, in the middle of a button, for every format.
- Names of fonts in Altium files could carry the rest of their text field along, with
  characters that no SVG file can hold. Such texts now also show in their own font.

## Known limits

- The toolbar with the measuring tool stays hidden, as it has been since 1.8.102. So this
  version changes nothing that visitors can reach.
- Inkscape opens the SVG clippings, but shows half-transparent copper black or gray,
  because it does not read such colors from a stylesheet.

## Dependencies and scope

- altium-toolkit 1.4.82, the other libraries are those of 1.13.150.
- App metadata and generated structured data advance to 1.13.154.
