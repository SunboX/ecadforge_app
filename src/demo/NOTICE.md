# Bundled ECAD Forge demo projects

The app uses these sample projects for local browser parsing.

## Altium sample

- Source: https://github.com/nodemcu/nodemcu-devkit
- Files: `altium/NODEMCU_ESP12.SchDoc`, `altium/NODEMCU_ESP12.PcbDoc`
- License: MIT, preserved in `altium/LICENSE-MIT.txt`
- Changed for ECAD Forge on 2026-12-28: the 3D models inside the board file follow photos
  of the real board. The USB socket has a metal shell, a black insulator, and gold contacts.
  The ESP-12 module has gold pads, a gold antenna, a metal shield with its marking, and an LED
  with solder joints. Resistors, capacitors, the diode, the transistors, the voltage regulator,
  the crystal, the USB chip, and the push buttons have the colors and markings of real parts.
  Only the pin headers are as in the source. Positions, layout, and electrical data are unchanged.

## KiCad sample

- Source: https://github.com/tommy-gilligan/RP2040-minimal-design
- Files: `kicad/RP2040_minimal.kicad_pro`, `kicad/RP2040_minimal.kicad_sch`, `kicad/RP2040_minimal.kicad_pcb`
- License: BSD-3-Clause, preserved in `kicad/LICENSE-BSD-3-Clause.txt`

The social preview in `../og/ecad-forge-3d.png` uses this board layout and a selection of the component models below.

### Component models

The sample board now references project-local VRML models in `kicad/models.zip`.
These ten original, simplified models were drawn for ECAD Forge from the package
dimensions and pad positions. They illustrate the assembly and are unsuitable
for mechanical clearance checks. The board layout and electrical data are
unchanged. R1 is marked DNF in the design and has no body. Mounting holes are
left clear. The archive is part of the demo and can be unpacked to a directory
named `models` next to the board.
