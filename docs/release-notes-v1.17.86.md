# ECAD Forge 1.17.86

Exported KiCad parts no longer hold a 3D model twice. Footprints from part
libraries often name their model without a folder, and authors add a second
entry with the right path. KiCad skips the old entry, and the 3D view and
exported boards do so since 1.17.79. The export of a single part still packed
both, so the part showed a second, often turned model in KiCad and Altium
Designer.

- The export leaves out the same entries as the 3D view, in KiCad, Altium, and
  CircuitJSON files.
- A part with only an old entry keeps its model.
- Parts that show one model several times, or several different models, keep all
  of them.

## Dependencies and scope

- PCB Scene3D Viewer advances from 2.2.30 to 2.2.31, which makes its rule for
  such entries available to the export. The 3D view stays the same.
- The other toolkit versions stay unchanged.
- Regression tests cover all three target formats.
