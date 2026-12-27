# ECAD Forge 1.17.0

## Schematic drawing sheets

A new setting controls the border and title block around a schematic. The browser remembers the choice.
Changing it keeps the current sheet, zoom and selected part.

- **Automatic (KiCad)** opens Altium imports on a blank drawing sheet, as KiCad does. Native KiCad
  schematics use the project's drawing sheet or the standard layout.
- **From file** respects the Altium document settings. Standard title blocks now have the correct size
  and stay in the lower right corner. KiCad uses the project's layout.
- **Hide** removes the generated frame and title block. Symbols, wires and graphics drawn in the schematic
  stay in place.

## KiCad project templates

Open the project and its drawing sheet together, from local files, a folder, a ZIP archive or a Git project.
ECAD Forge uses the referenced `.kicad_wks` layout, including an intentionally empty one. The template is
part of the project and does not open as an extra document.

If the referenced layout is missing or unreadable, a diagnostic explains why the standard layout appears.
A link to a single schematic does not fetch other project files. External and embedded worksheet references
are not resolved.

## Dependencies

- `altium-toolkit` 1.4.101 → 1.4.102
- `kicad-toolkit` 1.3.68 → 1.3.71

The schematic drawing sheet branch is integrated with the current app. The architecture guide, test guide
and web app specification cover the new setting and project handling.
