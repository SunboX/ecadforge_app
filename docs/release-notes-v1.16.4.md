# ECAD Forge 1.16.4

KiCad sheets have the size that their file states, and the texts of mirrored symbols stand where KiCad
draws them.

## Sheets

- A KiCad sheet with a paper of its own is drawn in that size. Until now, it got the frame of A4: a
  larger drawing ran over the frame, and the title block lay in the middle of the circuit.
- Upright papers and the inch papers A to E, USLetter, USLegal, and USLedger have their own size, too.

## Texts of symbols

- References and values of symbols that are mirrored and turned by 90 or 270 degrees stand on the
  right side of the symbol. Until now, they could cover it.

## Checked

- 33 made-up sheets with every named paper, upright and across, and with papers of their own: the
  sheet is as large as in KiCad 7.0.11.

## Dependencies and scope

- `kicad-toolkit` advances to 1.3.67.
- App metadata and generated structured data advance to 1.16.4.
