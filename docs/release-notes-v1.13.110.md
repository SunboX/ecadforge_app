# ECAD Forge 1.13.110

Altium boards show all their copper areas.

## Altium boards

- Every copper area of a board is drawn. When the outline of an area had exactly
  256, 512, and so on corners, this area and all areas behind it in the file were
  missing.
- A damaged area no longer hides the areas behind it. The `Diagnostics` tab says
  how many areas could not be read.

![The same board before and after](images/altium-copper-areas-v1.13.110.png)

A generated board whose first area has 256 corners, before and after. Taken in ECAD
Forge on 2026-12-22.

## Known limits

- Footprint libraries of earlier Altium versions can still lack areas, vias, and
  fills.
- The CircuitJSON export of an Altium board does not contain these areas.

## Dependencies and scope

- `altium-toolkit` updates from 1.4.57 to 1.4.58.
- App metadata and generated structured data advance to 1.13.110.
