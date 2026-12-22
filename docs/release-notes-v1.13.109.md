# ECAD Forge 1.13.109

A highlighted net on a board includes its pads and vias.

## Net highlighting on boards

- Pads and vias of the hovered or selected net take the color of its tracks. On
  Altium boards and for vias of CircuitJSON boards only a thin outline changed; on
  KiCad boards the color was so faint that pads looked switched off.
- Drill holes keep their color, so that through-hole pads and vias stay
  recognizable as such.

![The same net before and after](images/pcb-net-highlight-pads-v1.13.109.png)

The net `VDD3V3` of the Altium example under the pointer, before and after. Taken
in ECAD Forge on 2026-12-22.

## Known limits

- Copper areas of the net are not highlighted.
- Gerber files are shown without net highlighting.

## Dependencies and scope

- No dependency changes.
- App metadata and generated structured data advance to 1.13.109.
