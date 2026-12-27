# ECAD Forge 1.16.7

Empty through holes stay open on both sides of the board in the 3D view.

## Solder joints

- The viewer checks each hole for a pin. A partly populated connector can now have solder around
  its fitted pins while the other holes stay open.
- Exposed SMD pads without a modeled lead still get a thin layer of solder. Where a separate drill
  crosses the pad, the solder follows the copper around the opening.
- The existing exclusions for unplaced parts, test points and mechanical features still apply.
  Board colors, design data and exports are unchanged.

## Bottom view

On boards such as KiCad layouts, models loaded from separate files now stay aligned with their pads
when viewed from below. This also applies to models that finish loading in the bottom view.

## Dependencies

- `pcb-scene3d-viewer` advances from 2.2.2 to 2.2.4.
- App metadata and structured data advance to 1.16.7.
