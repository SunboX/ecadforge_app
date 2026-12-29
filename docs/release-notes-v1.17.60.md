# ECAD Forge 1.17.60

The silver shells of USB sockets now have the satin finish of a metal shield.
Their mounting tabs used to give the sheet the same bright reflections as the
contacts inside. Silver and gold pins keep their shine, even when a model draws
a pin and part of the shell in one group.

## NodeMCU ESP12

| Before | After |
| --- | --- |
| ![NodeMCU socket before](images/usb-shell-node-before-v1.17.60.png) | ![NodeMCU socket after](images/usb-shell-node-after-v1.17.60.png) |

## RP2040

| Before | After |
| --- | --- |
| ![RP2040 socket before](images/usb-shell-rp-before-v1.17.60.png) | ![RP2040 socket after](images/usb-shell-rp-after-v1.17.60.png) |

Both pairs use the same camera and lighting. See the [sample sources and licenses](../src/demo/NOTICE.md).

## Checked

- Compared all 66 placements of the Altium sample and all 29 of the KiCad sample.
  Only the two shells changed finish. The base colors, contact surfaces, model
  geometry and solder joints matched across both boards.
- A viewer regression test checks separate pins in the same draw group as a mounting tab.

## Dependencies and scope

- Updated pcb-scene3d-viewer from 2.2.22 to 2.2.23. Other dependencies and both demo files are unchanged.
- Updated the 3D view specification, architecture notes and structured data for 1.17.60.
