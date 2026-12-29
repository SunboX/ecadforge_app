# ECAD Forge 1.17.65

A selected net is found on all sheets of a project, also where the sheets call it differently.

![The board of an open-source Altium project after selecting a wire between two sheet symbols: without any mark in 1.17.64, with the marked track in 1.17.65](images/net-between-sheets-v1.17.65.jpg)

The board of an open-source Altium project after selecting `UnknownNet0` on its top sheet, a wire between two sheet
symbols. Made on 2026-12-29.

- Two sheets may use one name for different nets, such as `RED` before and behind a crossed cable. The app
  marked the net with the same name. It now follows the sheet symbols, the ports, and the pins on the board,
  and marks the net that is really connected.
- A net with another name on the next sheet, or without a name, is marked there too.
- Wires between two sheet symbols of the top sheet touch no pin. They now have their counterpart on the board
  and in the sheets below.
- A name on a lower sheet, such as `CC1`, is no longer mixed up with a net `/CC1` of the top sheet.
- All of this works in both directions, for KiCad and Altium, and without a board as well.

## Checked

- All 13,439 nets of twelve open-source projects, two from Altium and ten from KiCad, with up to 37 sheets. Every
  selection was compared with the pads of the board as KiCad reads them. Between sheets that belong to the
  project, no selection joins different nets any more.

## Known limits

- A KiCad sheet that a design uses twice shows the parts of its first use. Nets inside of the second use are
  still not marked on this sheet when they are selected on the board.

## Dependencies and scope

- No dependency changes. App metadata and generated structured data advance to 1.17.65.
