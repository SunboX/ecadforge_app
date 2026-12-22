# ECAD Forge 1.13.112

Altium boards of earlier versions show their vias and fills.

## Altium boards

- Earlier versions of Altium store vias and fills in shorter records. One such record
  was enough to hide all vias or all fills of a board. The board view and the 3D view
  show them now.
- Footprint libraries of these versions keep their areas, vias, and fills.

![The same board before and after](images/altium-older-vias-v1.13.112.png)

A generated board with vias and fills in the records of an earlier version, before and
after. Taken in ECAD Forge on 2026-12-22.

## Known limits

- Rotated fills are drawn without their angle.

## Dependencies and scope

- `altium-toolkit` updates from 1.4.58 to 1.4.59.
- App metadata and generated structured data advance to 1.13.112.
