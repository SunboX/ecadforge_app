# ECAD Forge 1.17.38

Plain texts on Altium boards have the weight and the size that their file states.

![A made-up Altium board, before on the left and now on the right](images/altium-text-weight-v1.17.38.png)

The top of a made-up board with two fonts that come with it. "MOTOR" is the only bold text in the
file, and "STROKE" is in a stroke font. Made on 2026-12-27.

- The board view drew every text in a TrueType font bold. Now only those are bold that are so in
  the file.
- Many texts were too large, those in the first font of the picture by 9 %. In an Altium file, the
  rest of a longer name can stand behind the name of a font. ECAD Forge did not find the font that
  comes with the board then and took the usual size of letters. The 3D view had the same fault.
- Letters follow each other by their widths alone, as in Altium Designer. Browsers move pairs such
  as "AV" together, which made some texts too short in the board view.
- The filled areas of inverted texts have square corners. On drawing layers, one such text could
  show the letters of another one.
- Texts in stroke fonts and the captions of barcodes look as before, and so do KiCad, CircuitJSON,
  and Gerber boards.
- Clippings as SVG and PNG and the pictures of the board in GLB files show the same.

## Checked

- The widths of 346 texts of a board match a print from Altium Designer to less than 1 mil.
- The drawings of nine Altium boards differ from those of the last version in their texts only.
- Opening a board and drawing it take as long as before.
- A saved SVG clipping looks right in Inkscape as well.

## Limits

- A text starts at the origin of its first letter, up to 3 mil further to the right than in Altium
  Designer for letters of 39 mil.
- The 3D view still moves pairs of letters together.

## Dependencies and scope

- `altium-toolkit` advances to 1.4.105.
- App metadata and generated structured data advance to 1.17.38.
