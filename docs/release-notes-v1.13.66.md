# ECAD Forge 1.13.66

The BOM tab can be searched and sorted. A search field above the table filters
the rows while you type. It looks at every parameter the loaded design knows
about the parts of a row, not only at the visible cells: designators, value,
footprint, library source, description, manufacturer and supplier part
numbers, board side, and the properties KiCad and Altium keep on a part.
Several terms narrow the result, so `0402 100n` lists the 100 nF parts in an
0402 package.

Every column header sorts the table, ascending on the first click and
descending on the second. Designators sort naturally (`R2` before `R10`) and
are the default order.

The value column sorts by electrical type first and by size second: all
resistances from 0 Ω upward, then all capacitances, then inductances, followed
by frequencies, voltages, currents and powers, and finally unitless numbers,
text and empty values. Values are read the way they are written on schematics
(`470`, `4k7`, `4R7`, `100n`, `0.1uF`, `10 kΩ`, `3V3`), and a value without a
unit takes its type from the part (`100n` on `C5` is a capacitance). A value
that cannot be read, such as `DNF` on a resistor, stays at the end of its
type. Sorting descending reverses the order inside each type and keeps the
types in place.

Search text and sort order are kept per document while the session lasts.

![BOM tab with the search "smd 0402" and the value column sorted ascending](images/bom-search-sort-v1.13.66.png)

Screenshot of the BOM tab in the dark appearance, taken on 2026-12-19 from a
local build of this version with the bundled KiCad demo project
(`src/demo/kicad/RP2040_minimal.kicad_pcb`): the search `smd 0402` leaves 6 of
15 rows, sorted by value with resistances before capacitances.

## Dependencies and scope

- No dependency changes.
- App metadata and generated structured data advance from 1.13.65 to 1.13.66.
- Altium documents currently carry no electrical value in their BOM rows, so
  their value column stays empty and its sort has nothing to group yet.
