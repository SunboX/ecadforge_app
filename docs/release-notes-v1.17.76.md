# ECAD Forge 1.17.76

KiCad boards with teardrops from the release candidates 9.0.0-rc2 and 9.0.0-rc3 open again.

- These builds of KiCad left out a parenthesis when they saved the teardrop settings of pads and vias. KiCad reads such
  files, but ECAD Forge stopped with "Unexpected closing parenthesis". The same holds for footprint files.
- KiCad 9.0.0 and later write the parenthesis. Files that were saved before and never since still lack it.

## Checked

- A demo board of KiCad that was saved this way has the same 71 parts, 428 pads, 943 tracks, and 183 vias as in KiCad.
- Of 997 demo and test files of KiCad, 959 read exactly as before. Two open now that did not, and 36 are refused as before.

## Dependencies and scope

- `kicad-toolkit` advances to 1.3.90, which reads these settings as KiCad does.
- App metadata and generated structured data advance to 1.17.76.
