# ECAD Forge 1.13.171

KiCad pads with a form of their own are drawn as in KiCad, and a click anywhere on them selects
their part.

![Made-up KiCad pads with a form of their own, before and now](images/kicad-own-pad-shapes-v1.13.171.png)

A made-up KiCad board in the board view, with the state before this version and with it, seen
from the top. Taken on 2026-12-22.

## Board view

- Lines of such pads have the width that the file states. Before, they were much too thin.
- Clicks meet the whole pad: areas, lines, arcs, curves, and the anchor, on both sides and on
  turned parts. Free areas inside a pad stay free. Before, only a click on the anchor met it.
- An anchor that sticks out is drawn, and marks for spokes and for the number, which are no
  copper, are no longer drawn.

## Exports

- KiCad files that the app writes, and pictures of the board on exported boards, show these pads
  in their full size.

## Checked against KiCad

- 25 made-up pads on both sides, turned and not, compared point by point with `pcbnew` of
  KiCad 10: clicks and outlines cover the same places. Only a pad whose hole
  lies beside its middle differs.
- 1146 pads of KiCad's own footprint library: 840 outlines were off by more than 1 % before, now
  one is, by 1.1 %.

## Known limits

- The 3D view and exported 3D boards still do not show the copper of these pads in its form.
- A hole beside the middle of its pad is drawn in the wrong place, for all forms of pads.

## Dependencies and scope

- `kicad-toolkit` advances to 1.3.42.
- App metadata and generated structured data advance to 1.13.171.
