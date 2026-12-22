# ECAD Forge 1.13.149

Notes and texts on copper of KiCad parts reach Altium.

![A made-up KiCad part with a text on each of twelve layers, opened in Altium Designer](images/part-notes-altium-v1.13.149.png)

A made-up part of a made-up KiCad board with four copper layers, exported as an Altium
footprint and opened in Altium Designer 25.8.1. Each text names its KiCad layer and has the
color of its layer in Altium Designer. Before this version, all twelve texts were missing.
The same part placed on the bottom gives the same texts. Taken on 2026-12-22.

## Export of a single part

- Altium footprints keep the texts of KiCad parts on copper, also on inner layers, on the
  masks, and on the courtyard.
- Notes on `Dwgs.User`, `Cmts.User`, `Eco1.User`, and `Eco2.User` go to the mechanical
  layers 12, 11, 10, and 9. Notes on other layers that Altium Designer does not have go to
  mechanical layer 12.
- Notes and texts on copper of CircuitJSON parts reach Altium too.
- Texts that are hidden on the board no longer appear in Altium footprints, which have no
  hidden texts.
- KiCad counts the inner layers of a part on the bottom from the other side. Texts, pads,
  and copper lines on inner layers now return to the layer they have in the library, in
  KiCad and in Altium footprints.

## Known limits

- `User.9` to `User.12` of a KiCad part share their mechanical layers with these notes.
- Lines and areas of KiCad parts on `Dwgs.User` and similar layers, and arcs and areas on
  copper, are still missing in both exports.

## Dependencies and scope

- All libraries stay at their versions.
- The board view and the 3D view are unchanged.
- App metadata and generated structured data advance to 1.13.149.
