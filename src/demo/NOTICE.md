# Bundled ECAD Forge demo projects

The app uses these sample projects for local browser parsing.

## Altium sample

- Source: https://github.com/nodemcu/nodemcu-devkit
- Files: `altium/NODEMCU_ESP12.SchDoc`, `altium/NODEMCU_ESP12.PcbDoc`
- License: MIT, preserved in `altium/LICENSE-MIT.txt`
- Changed for ECAD Forge on 2026-12-28: the 3D models inside the board file follow photos
  of the real board. The USB socket has a metal shell, a black insulator, and gold contacts.
  The ESP-12 module has gold pads, a gold antenna, a metal shield with its marking, and an LED
  with solder joints. Parts beneath its closed shield, which nobody can see, were removed so
  that the board opens faster. Resistors, capacitors, the diode, the transistors, the voltage regulator,
  the crystal, the USB chip, and the push buttons have the colors and markings of real parts.
  Only the pin headers are as in the source. Positions, layout, and electrical data are unchanged.

## KiCad sample

- Source: https://github.com/tommy-gilligan/RP2040-minimal-design
- Files: `kicad/RP2040_minimal.kicad_pro`, `kicad/RP2040_minimal.kicad_sch`, `kicad/RP2040_minimal.kicad_pcb`
- License: BSD-3-Clause, preserved in `kicad/LICENSE-BSD-3-Clause.txt`

- Changed for ECAD Forge: the paths of the 3D models. Layout and electrical data are unchanged.

### Component models

The board reads its 3D models from `kicad/models.zip`. They have the colors and
markings of real parts, drawn after photos of the assembled design. The archive
is part of the demo and can be unpacked to a directory named `models` next to
the board. R1 is marked DNF in the design and has no body. Mounting holes are
left clear.

- `USB_Micro-B.step` comes from the board file of the Altium sample above, under the
  same MIT license. Its front flange was removed, and two legs without a slot in this
  board end at its surface.
- All other models come from the KiCad packages3D library:
  https://gitlab.com/kicad/libraries/kicad-packages3D. Copyright (C) KiCad. License:
  Creative Commons CC-BY-SA 4.0 with the design exception of the KiCad libraries. The
  terms are stated at the top of every model file. Changed on 2026-12-28: colors,
  and markings on the RP2040, the flash memory, the voltage regulator, and the crystal.
  The changed models are available under the same license.

Names and logos on the parts belong to their owners and show what the real parts look like.
The models are unsuitable for mechanical clearance checks.

The social preview in `../og/ecad-forge-3d.png` uses this board layout and earlier,
simplified models that were drawn for ECAD Forge.
