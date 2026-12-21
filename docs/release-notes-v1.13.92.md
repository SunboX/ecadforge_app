# ECAD Forge 1.13.92

Two corrections in the component inspector of the 3D view.

- "Pattern" shows the footprint of a KiCad part, such as
  `Capacitor_SMD:C_0603_1608Metric`. Until now it showed the internal part type
  such as `simple_capacitor`. The row is left out when a design names no
  footprint. Altium boards showed their footprint before and still do.
- A long title such as the German "Komponenteninspektor" wraps in the narrow
  column. Until now its end ran below the button with the eye.

![The bundled KiCad demo with a selected capacitor](images/inspector-footprint-v1.13.92.jpg)

## Dependencies and scope

- `pcb-scene3d-viewer` updates from 1.3.14 to 1.3.15, which reads the
  footprint. 3D models keep their place.
- App metadata and generated structured data advance to 1.13.92.
