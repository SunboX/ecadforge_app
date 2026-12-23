# ECAD Forge 1.13.218

Texts on planes of Altium boards no longer become copper in KiCad.

## Texts on planes

- Altium Designer stores planes inverted, so the letters of a text on a plane are gaps in its copper.
  Exports to KiCad wrote them as copper letters on the inner layer of the plane, where they could touch
  other copper. KiCad has no text that cuts its letters out of a copper zone, so they are now texts on
  the layer `User.Comments`. This goes for exported parts and for the texts of a whole board.
- Altium footprints keep such a text on its plane, as before, also after a board was saved as
  CircuitJSON and opened again.
- Boards that are saved as CircuitJSON show these texts as notes instead of copper letters. The view
  of Altium files does not change.

## Libraries

- `altium-toolkit` 1.4.95 states the layer for comments for texts on planes and the number of the plane
  beside it.

## Checked

- KiCad 10 opened the export of a made-up board with a text on every layer, in a part and on the board.
  All texts on signal layers stay on their layer.

## Limits

- Boards that an earlier version saved as CircuitJSON do not state which texts were on a plane. Open the
  Altium file again to correct them.
