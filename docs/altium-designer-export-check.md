# Exported parts in Altium Designer

Checked on 2026-12-22 with Altium Designer 25.8.1 and its Viewer licence: part libraries
exported by ECAD Forge 1.13.134 with altium-toolkit 1.4.71.

![Two made-up footprints in Altium Designer](images/altium-designer-export-check-v1.13.134.png)

Two made-up footprints in the 2D view of Altium Designer, taken on 2026-12-22.

- 11 footprint and 2 symbol libraries opened one after the other without a message. Three
  footprints and both symbols are made up, eight footprints come from local boards.
- Round pads on layers without copper, printed paste, round corners, copper lines on the
  top and an inner layer, and a hole without copper are where they belong.
- A part from the bottom of a board looks the same as one from the top.

## Limits

- Placing a part in a project was not tried, and the 3D view was not looked at again.
- Text on the side opposite to its part is not mirrored in the export. This was so before
  1.13.134. One of 952 texts of parts on the measured local boards is concerned.
