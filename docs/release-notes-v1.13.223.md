# ECAD Forge 1.13.223

Filled areas of inverted texts on Altium boards fit their letters from the first drawing on.

![Five inverted texts before: cut off, with too much room, and in the wrong place; now all of them fit](images/inverted-text-areas-v1.13.223.png)

The top of a made-up board with texts in two fonts that come with it, as it looks right after opening:
version 1.13.219 on the left, this version on the right. The area of "FUSE" has a size of its own. Made
on 2026-12-24.

## Inverted texts

- Altium Designer draws an inverted text as a filled area with the letters cut out of it, as
  large as the letters demand. ECAD Forge measured them before the browser had loaded the font
  that comes with the board, so with the letters of another font. Areas were too narrow or too
  wide, and they changed with the next drawing, for example after a look at the other side.
- The widths now come from the font in the board file. The first drawing is right, and later ones
  show the same.
- The room around the letters is the same on all four sides, as in Altium Designer. Before, it
  differed from text to text, and even with the right font there was more of it on the left and
  right.
- An area with a size of its own has its lower left corner at the place of the text, and the
  letters lie at the point of it that the board states. Before, the letters started at this
  place, and the area lay around them.
- The same goes for clippings as SVG and PNG and for the pictures of the board in GLB files.

## Limits

- Letters of fonts that do not come with the board are measured by the browser, as before.
- The 3D view still puts areas with a size of their own in another place.
- ECAD Forge shows special strings such as `.Copyright_Year` by their name. Where the name is longer
  than its value, the area grows to the right.

## Dependencies and scope

- `altium-toolkit` advances to 1.4.97.
- A second drawing that waited for the fonts of a board is gone. It never ran for opened files.
- App metadata and generated structured data advance to 1.13.223.
