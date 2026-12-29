# ECAD Forge 1.17.72

Texts in TrueType fonts on Altium boards are as wide in 3D as in the board view.

![A made-up board in 3D: before, the letters of "TAVO LAVA" stood too close together, now the line is 6 % wider](images/altium-text-widths-3d-v1.17.72.png)

The top of a made-up board with two fonts that come with it. Made on 2026-12-29.

- Browsers move pairs of letters such as "AV" closer together. Altium Designer does not, and neither
  does the board view of ECAD Forge. The 3D view did, so many texts were a little too narrow there.
- This goes for the silkscreen and for texts on copper, on both sides of the board. Texts that are
  centered or aligned to the right keep their alignment.
- Texts in stroke fonts, inverted texts, and boards of other formats look the same as before.

## Checked

- On 58 Altium boards, the width of all 1,151 texts in 3D differs from the board view by less than
  0.04 %. Before, 20 of them were more than 1 % off, and the widest difference was 4.4 %.
- Drawing 562 texts in 3D takes as long as before.

## Limits

- Letters in exported STEP and WRL files are written in strokes, as before.
- Texts start at the origin of their first letter. In Altium Designer they start at what is visible
  of it, which is up to 3 mil away.

## Dependencies and scope

- `pcb-scene3d-viewer` advances to 2.2.25, which adds up the widths of the single letters.
- The app itself has only a new test.
- App metadata and generated structured data advance to 1.17.72.
