# ECAD Forge 1.13.173

KiCad pads with a form of their own appear in that form in the 3D view and in exported boards.

![Made-up KiCad pads with a form of their own in 3D, before and now](images/kicad-own-pad-shapes-3d-v1.13.173.png)

A made-up KiCad board in the 3D view, with the state before this version and with it, seen from
the top. Taken on 2026-12-23.

## 3D view and exported boards

- Pads with a form of their own were squares of 0.025 mm in 3D, and those with a hole filled the
  whole box around them. Now their copper has its form, on both sides and on turned parts, in the
  3D view and in exported STEP, WRL, GLTF, and GLB files.
- Free areas inside a pad stay free, and areas apart from each other become bodies of their own.
- Silkscreen is kept off the copper of such a pad only, not off the whole box around it.
- The same holds for pads with an outline in CircuitJSON files.

## 3D view

- Holes beside the middle of their pad are drilled where they belong, for all forms of pads.
- Slots have the width that the file states. Before, those of KiCad boards were as wide as the
  shorter side of their pad, also in exported boards.

## Checked against KiCad

- Nine made-up pads on both sides, turned and not, with round holes and a slot beside the middle,
  compared with the areas of `pcbnew` of KiCad 10: the copper in the 3D view and in the export
  differs by less than 1 %, since round edges are drawn with corners.

## Known limits

- The board view still draws a hole beside the middle of its pad in the wrong place.

## Dependencies and scope

- `pcb-scene3d-viewer` advances to 1.3.38.
- App metadata and generated structured data advance to 1.13.173.
