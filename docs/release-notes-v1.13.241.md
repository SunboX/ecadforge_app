# ECAD Forge 1.13.241

Boards with thousands of pads open up to three times faster in 3D, and their exported GLB files are much
smaller.

## 3D view

| Board                                         | First picture | Complete      |
| --------------------------------------------- | ------------- | ------------- |
| Gerber, 16,200 pads, 4,900 vias, 14,000 lines | 2.76 → 0.92 s | 8.04 → 2.58 s |
| KiCad, 6,900 pads, 7,200 vias, 18,600 lines   | 1.57 → 0.47 s | 3.48 → 1.34 s |
| Gerber, 4,600 pads, 1,700 vias, 7,300 lines   | 0.80 → 0.36 s | 2.46 → 0.81 s |
| Gerber, 5,000 rounded pads on each side       | 0.83 → 0.39 s | 1.25 → 0.62 s |
| KiCad, 5,000 rounded pads on each side        | 0.39 → 0.27 s | 0.77 → 0.45 s |
| CircuitJSON, 5,000 rounded pads on each side  | 0.31 → 0.24 s | 0.71 → 0.41 s |

- Pads of equal shape are built once, however they are turned. Until now every pad that is neither
  round nor rectangular was built, sent, and drawn on its own.
- Only the pads and holes near the silkscreen are cut out of it. On most boards these are few.
- Pads, drills, and tracks that lie at the same place are found much faster.
- The view no longer waits for the next frame after every short piece of work on the silkscreen.
- Less data goes from the page to the 3D view and back. The page stands still for a shorter time while
  the view opens, 0.6 instead of 1.7 seconds in all on the largest of these boards.
- The bar that shows the progress also moves while the copper is built, and follows the loading time of
  boards with many pads more closely.

## Exports

- GLB files hold each shape once, and every pad, via, and letter refers to it. All of them keep their
  name, color, and place.

| Board                                       | GLB file    | Time        |
| ------------------------------------------- | ----------- | ----------- |
| Gerber, 5,000 rounded pads on each side     | 181 → 3 MB  | 5.5 → 2.0 s |
| KiCad, 5,000 rounded pads on each side      | 119 → 3 MB  | 5.1 → 3.5 s |
| Gerber, 4,600 pads, 1,700 vias, 7,300 lines | 220 → 35 MB | 5.2 → 2.2 s |
| Altium example of the website               | 101 → 28 MB | 2.6 → 1.5 s |

- Vias that lie on a track of a KiCad board are in exported boards once. Until now they were there twice,
  in every format.

## What looks different

- Tracks of Altium boards no longer have a gap beside a turned pad whose copper lies beside its hole.

## Checked

- Pictures of 14 boards from above, from below, and at an angle, each also zoomed in twice, with
  1.13.240 and this version. At most 0.5 % of the pixels differ noticeably, all of them at edges.
- STEP and WRL files of six boards have the same content. In GLB files every mesh has the same name,
  color, and corners as before, within a thousandth of a millimeter.
- Turning a board takes 8 milliseconds per picture as before.
- Times are medians of a static build in Firefox on a Mac, 1.13.240 and 1.13.241 in turns.

## Dependencies and scope

- `gerber-toolkit` advances to 0.4.18 and `pcb-scene3d-viewer` to 2.1.5.
- See [Large-project rendering performance](performance.md) for the way this works.
- App metadata and generated structured data advance to 1.13.241.
