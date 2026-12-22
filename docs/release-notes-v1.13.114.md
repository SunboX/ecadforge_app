# ECAD Forge 1.13.114

WRL models of KiCad boards appear in their true size.

WRL files state no unit, and KiCad counts them in tenths of an inch. ECAD Forge took
the numbers as thousandths, so these models were 100 times too small and could not be
seen.

## 3D models

- WRL models of KiCad boards have the size, the place, and the turn that KiCad shows.
- The export of the whole board as STEP, WRL, GLTF, or GLB holds them in this size
  too.
- The CircuitJSON export of a single part states the unit of its WRL model. The
  export for KiCad had the right scale before.
- WRL models that the search for missing models finds in place of a STEP model, or the
  other way round, have their true size as well.
- STEP, GLB, GLTF, OBJ, STL, and 3MF models look the same as before.

![The same board before, now, and in KiCad](images/wrl-model-size-v1.13.114.png)

A made-up board from above: the red bodies are WRL models, the green ones the same
body as STEP. Left the version before, in the middle this version, on the right
`kicad-cli pcb render` of KiCad 10. Taken on 2026-12-22.

## Known limits

- CircuitJSON files that an earlier version exported from a KiCad board state the
  wrong unit for WRL models. Export them again to see these models in their true
  size.

## Dependencies and scope

- `pcb-scene3d-viewer` updates from 1.3.18 to 1.3.19.
- `kicad-toolkit` updates from 1.3.22 to 1.3.23.
- App metadata and generated structured data advance to 1.13.114.
