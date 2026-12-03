# ECAD Forge 1.13.57

KiCad project folders that also contain backup archives open on their root
design again. When several loaded documents fit a view, the app now prefers
design documents over symbol/footprint libraries and shallower project paths
over nested copies, both on load and when switching views. Symbol and
footprint libraries render their parts through CircuitJSON instead of an empty
sheet.

Schematic title blocks show all four KiCad comment lines in KiCad's order and
draw the company and revision bold and the title bold italic. Boards opened
from a backup archive inside the project find their 3D models in the enclosing
project directory, and repeated model failures are reported once.

## Dependencies and scope

- `kicad-toolkit`: `^1.3.7` → `^1.3.8`, locked to registry version 1.3.8.
- `pcb-scene3d-viewer`: `^1.3.6` → `^1.3.7`, locked to registry version 1.3.7.
- App metadata and generated structured data advance from 1.13.56 to 1.13.57.
- Pending account, login, registration, payment and subscription work remains
  excluded. No private-plugin/PDF feature branch was merged.
