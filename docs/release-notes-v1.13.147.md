# ECAD Forge 1.13.147

Boards from current versions of tscircuit open again.

- A board with a silkscreen text that belongs to the board and not to a part was refused
  with the message that the text "does not match the pinned upstream schema". Such boards
  open now, in the PCB view, the 3D view, the parts list, and all exports.
- The same applies to fabrication notes and 3D models without a part, and to all other
  element types and fields that came with `circuit-json` 0.0.447 to 0.0.575.
- Files from older versions open as before. ECAD Forge accepts what any version from
  0.0.446 to 0.0.575 allows.
- The inner copper layers 7 and 8 of CircuitJSON boards stay layers of their own.

![A board with texts that name no part, before and now](images/rows-without-part-v1.13.147.png)

A made-up board opened in Chrome with 1.13.140 and with this version. `SENSOR BOARD` and
`REV A` name no part. Taken on 2026-12-22.

## Unchanged

- KiCad, Altium, and Gerber files look as before.
- Newer element types that ECAD Forge cannot draw yet, such as openings in the solder mask
  and stiffeners of flexible boards, no longer keep a file from opening, but they do not
  appear.

## Verification

- One sample of each of the 348 element variants of the current schema opens.
- 69 KiCad, Altium, and Gerber boards and 107 KiCad and Altium sheets before and after:
  PCB view, 3D scene, sheets, and parts lists show no difference. The pictures for exports
  are the same too; for two large boards neither version can make them.

This version uses circuitjson-toolkit 1.4.17.
