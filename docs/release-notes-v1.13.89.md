# ECAD Forge 1.13.89

Parts of a KiCad schematic can be found by every field of their symbol, such as
`LCSC` or `MPN`.

- The search of the `BOM` tab and of the footprint and symbol list covers the
  own fields of schematic symbols, also hidden ones. Until now a supplier number
  led to the part on the board only, because the fields of a `.kicad_sch` were
  lost while the file was read.
- The `Source` column of the BOM shows the manufacturer part number of a
  schematic part that has one. Parts with the same value but different
  manufacturer part numbers have rows of their own, as on boards.
- A part drawn in several units counts once. The lowest unit that fills a field
  decides. Fields marked as private are left out, as in the netlist and the BOM
  of KiCad.
- Texts in quotes stay as they are written in all KiCad files. A number such as
  `0012345678` lost its zeros, `1.0` was read as `1`, and a pad or value named
  `0` was empty.
- A KiCad file with a text that is only a bracket opens. It used to fail.

![The BOM search finds a part of a made-up KiCad schematic by its supplier number](images/kicad-schematic-part-search-v1.13.89.png)

Made-up KiCad schematic in a window of 1200 pixels width, taken on 2026-12-21
from a local build of this version, light appearance.

## Dependencies and scope

- `kicad-toolkit` updates from 1.3.15 to 1.3.16.
- App metadata and generated structured data advance to 1.13.89.
