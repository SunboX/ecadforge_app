# ECAD Forge 1.13.164

Clicks on Altium boards whose layers have names of their own meet the shown side only.

- Where two parts lie on top of each other, a click selects the one on the shown side.
  Before, a click on the bottom could select the part on the top and turn the view over.
- Pads, tracks, texts, and areas of the other side no longer react either, as on boards
  with the usual layer names and as with KiCad and CircuitJSON.

![A click on a part on the bottom of an Altium board, before and now](images/altium-layer-sides-v1.13.164.png)

Made-up board with the layers `Component Side` and `Solder Side`, clicked at the marked
place in Chrome with 1.13.159 and with this version. Taken on 2026-12-22.

## Cause

- The side of an object was read from the name of its layer, which had to contain `Top` or
  `Bottom`. Other names counted for both sides. The number of the layer tells the side now,
  as in the drawing.

## Checked

- 48 local Altium boards, read only: on 12 of them objects had the wrong side. Of 1,439
  clicks on pads 18 also met a pad on the other side, now none does. Nothing else changes.

## Known limits

- The number of a mechanical layer tells no side. Its objects follow the name of the layer,
  and otherwise react on both sides.

## Dependencies and scope

- `altium-toolkit` advances to 1.4.85.
- App metadata and generated structured data advance to 1.13.164.
