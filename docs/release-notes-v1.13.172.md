# ECAD Forge 1.13.172

Texts of dimensions in turned KiCad parts no longer stand on their head.

## Board view, 3D view, and exports

- KiCad keeps the texts of parts readable from below or from the right. The texts of leaders,
  radii, and linear dimensions in parts now follow this rule as other texts do. Until now
  they stood on their head at angles above 90 and up to 270 degrees, on both sides of the board.
- This holds for the board view, the 3D view, exported boards, and exported parts.
- Texts that a file unlocks from the rule keep their angle, as in KiCad.

## Checked against KiCad

- Made-up boards and parts with four kinds of dimensions at ten angles on both sides, compared with
  the Gerber files of KiCad 10: every text covers the same place. Before, half of the texts in
  parts were wrong.
- Six exported parts of a made-up board, put back on their places: they cover the copper that KiCad
  draws there.
- 347 local KiCad boards, read only: all have the same content as before.

## Dependencies and scope

- `kicad-toolkit` advances to 1.3.43.
- App metadata and generated structured data advance to 1.13.172.
