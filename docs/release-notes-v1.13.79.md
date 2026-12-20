# ECAD Forge 1.13.79

The interface uses the chosen language everywhere. In German and the other
languages, the sidebar, the PCB tools, and the export messages still showed
English text. 109 of the 242 English fallback texts were missing from all seven
language files, and the export messages were written in English in the code.

## Sidebar and PCB tools

- All sidebar panels are translated: open documents, layers, objects,
  components, nets, properties, board overview, 3D models, preferences, and
  help. This includes their search fields, buttons, tooltips, and labels for
  screen readers.
- The format coverage, the Gerber files, the manufacturing exports, the PCB
  interaction list, and the pin counts of nets are translated, also where a
  count needs the singular, as in `1 Pin`.
- The PCB view's tools are translated: reset, hover focus, measuring a distance
  or an area, clearing the measurement, and trace lengths.
- The counts of the format coverage go to a second line where the sidebar is
  too narrow for longer texts, as on a phone.

![Objects panel of a board in German, before and after](images/sidebar-german-v1.13.79.png)

The bundled KiCad demo (`?demo=kicad&view=pcb`) in German, objects panel, taken
on 2026-12-20 from ECAD Forge 1.13.75 (left) and from a local build of this
version (right), light appearance.

## Exports

- The progress of an assembly export shows each step in the chosen language,
  with its count, for example `Leiterbahnen aufbauen 232/349`.
- Finished exports name the file and the number of warnings, for example
  `RP2040_minimal-assembly.glb mit 34 Warnungen exportiert`.
- Failed assembly, manufacturing, and single-part exports are reported in the
  chosen language. The technical reason that the exporter gives stays as it
  is.

![A GLB export in German, and the format coverage on a phone](images/export-german-v1.13.79.png)

The same demo in German during a GLB export (left, 1200 pixels wide) and the
format coverage of its board overview in a window of 375 pixels width, as on a
phone (right). Both taken on 2026-12-20 from the same local build.

## Kept translated

- A test compares the English fallback texts with all seven language files. It
  fails when a text is missing from one of them, when a placeholder differs
  from the English text, or when the code uses a key that no language file
  has.
- A second test renders every sidebar panel, the format coverage, the Gerber
  files, and the PCB measurement tools in a marked test language. It fails as
  soon as English text of the app shows up.

## Dependencies and scope

- `pcb-scene3d-viewer` updates from 1.3.9 to 1.3.10. It reports which part of
  the 3D geometry an export builds, with its count, so the app can name it in
  any language.
- App metadata and generated structured data advance to 1.13.79.
- Names from design files, layer names that come from the file format, and
  technical messages of parsers and exporters stay as they are.
