# ECAD Forge 1.13.82

KiCad symbol libraries stand upright, KiCad sheets show rule areas, open lines,
and hatches as KiCad draws them, and Gerber packages open that used to fail
because of a single copper area.

## KiCad symbol libraries

- The preview of a `.kicad_sym` file has the direction of KiCad. Every library
  was shown upside down.
- Shapes are filled as in KiCad: nothing without a fill or with a hatch, the
  color of the line for `outline`, and the own color for `color`. Filled arcs
  are filled up to their center, and the line of an open shape stays open.
- Lines are dark, or light gray in the dark appearance, instead of teal.

![A made-up symbol library, before and after](images/kicad-library-preview-v1.13.82.png)

## KiCad sheets

- Rule areas appear as a red dashed frame. They were missing. Parts and wires
  inside a rule area can be selected as before.
- Polylines are closed only where their last point meets the first. A line used
  to run back to the start.
- A fill without a chosen color takes the color of its layer. It was
  transparent.
- Hatches are thin lines on rectangles and circles, as in KiCad 10, and all
  other shapes with a hatch stay empty. They were filled.

![Shapes of a made-up KiCad sheet, before and after](images/kicad-sheet-shapes-v1.13.82.png)

Made-up KiCad files in a window of 1000 pixels width, taken on 2026-12-21 from
local builds of ECAD Forge 1.13.81 and of this version, light appearance.

## Gerber packages

- A package opens although the edges of an area almost lie on each other. One
  such area made the whole package fail with `Unable to complete output ring`,
  `Unable to find segment`, or `Maximum call stack size exceeded`.
- Packages that opened before are read much faster, because a track or pad only
  meets the mask openings near it. Their drawing is unchanged.
- An area that still cannot be computed is left out of the CircuitJSON model.
  The `Diagnostics` tab names its file and the reason as a warning.

## Dependencies and scope

- `kicad-toolkit` updates from 1.3.13 to 1.3.15 and `gerber-toolkit` from 0.4.5
  to 0.4.6. `gerber-toolkit` no longer needs `polygon-clipping`; the app keeps
  the package for `pcb-scene3d-viewer`.
- App metadata and generated structured data advance to 1.13.82.
