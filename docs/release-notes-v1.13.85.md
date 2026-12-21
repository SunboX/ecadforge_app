# ECAD Forge 1.13.85

The 3D view shows the value of the selected component.

## Component inspector

- "Value" stands directly below the designator, for example `100n`, `4k7`, or
  the type of a chip. It is the value that the BOM and the footprint list show.
- KiCad boards take it from the value of the footprint, Altium boards from the
  comment of the component, and CircuitJSON files from the source component.
- A component without a value has no such row.
- The label is translated in every language of the app.

![The bundled Altium demo with a selected capacitor](images/inspector-value-v1.13.85.png)

The bundled Altium demo (`src/demo/altium/NODEMCU_ESP12.PcbDoc`) in a window of
1440 by 1000 pixels, taken on 2026-12-21 from a local build of this version,
light appearance. The list on the right is scrolled down to the inspector.

## Dependencies and scope

- `pcb-scene3d-viewer` updates from 1.3.10 to 1.3.11 and shows the value.
- `altium-toolkit` updates from 1.4.50 to 1.4.51 and passes the comment of each
  component on to the 3D scene.
- App metadata and generated structured data advance to 1.13.85.
