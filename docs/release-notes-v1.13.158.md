# ECAD Forge 1.13.158

Texts on the copper of Altium boards reach KiCad.

![A made-up Altium part with texts on four copper layers, exported for KiCad before and now](images/part-copper-texts-kicad-v1.13.158.png)

A made-up part of a made-up Altium board with four copper layers, exported as a KiCad
footprint with 1.13.157 and with this version, and drawn by KiCad 10. The texts on the right
are inverted in the Altium file. The reference and the value are hidden for the picture. Taken
on 2026-12-22.

## Export of a single part

- KiCad footprints keep the texts that parts of Altium boards have on copper, on the outer and
  on the inner layers. Until now they were missing. The same holds for texts on copper of
  CircuitJSON parts.
- Inverted texts of Altium boards, whose letters are holes in a filled frame, stay inverted in
  KiCad footprints on every layer. Until now they became plain letters.
- Texts keep their size, angle, and direction, also for parts on the bottom.

## Checked against KiCad

- 192 made-up texts on four copper layers, a quarter of them inverted, in six parts on both
  sides of a made-up Altium board, compared with the Altium import of KiCad 10: layer, angle,
  direction, frame, and size are equal.
- 65 local Altium boards: apart from the frames of inverted texts, nothing changes.

## Known limits

- Texts of Altium boards lie about 12 % of their height higher than KiCad's own import of the
  same board puts them. This holds for texts on all layers and has not changed.
- Altium footprints lose the frame of inverted texts and show plain letters.

## Dependencies and scope

- `kicad-toolkit` advances to 1.3.35.
- The board view, the 3D view, and Altium footprints are unchanged.
- App metadata and generated structured data advance to 1.13.158.
