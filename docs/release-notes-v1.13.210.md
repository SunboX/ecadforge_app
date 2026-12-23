# ECAD Forge 1.13.210

Very large KiCad boards open.

## Large boards

- KiCad boards of about 70 MB and more, or with a similar amount of filled copper, did not open. The
  page only said `Canonical extension data is too large.` They now open and are drawn, take clicks,
  and appear in 3D.
- Clicks no longer fail when a filled zone has more than about 100,000 corners.
- The outer contour of a zone is held once instead of twice, so large boards take less memory.

## Checked with real boards

- Three boards of 48, 70, and 85 MB that come with KiCad are read. The one with 70 MB is open in the
  browser after about 20 seconds. Building its 3D scene takes several minutes, mostly for the
  silkscreen.
- 340 smaller boards give the same models, drawings, 3D scenes, and hits as before.

## Dependencies and scope

- `circuitjson-toolkit` advances to 1.4.26 and `kicad-toolkit` to 1.3.58.
- App metadata and generated structured data advance to 1.13.210.
