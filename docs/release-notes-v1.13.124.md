# ECAD Forge 1.13.124

Arcs of Altium boards follow the way that they have in Altium.

## Altium boards

- Arcs of more than half a circle showed the short rest of their circle. They are whole
  now, in the board view from both sides, on single layers, and in the 3D view.
- Half circles lay on the wrong side when the board was seen from below, and some of
  them also from the top.
- Round corners of copper areas and other filled areas bulged to the wrong side. The
  outline of the board and copper polygons follow their arcs from below as well.
- Round areas that consist of two arcs only were missing.

Files do not have to change. Opening them again is enough.

## Known limits

- The stated size of a board counts the corners of its outline only. Round ends that
  reach beyond them are drawn, but are not part of the numbers.

## Dependencies and scope

- `altium-toolkit` updates from 1.4.68 to 1.4.69.
- App metadata and generated structured data advance to 1.13.124.
