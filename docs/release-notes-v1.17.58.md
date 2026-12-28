# ECAD Forge 1.17.58

A net selected in the schematic stays selected on the board, and a selected net is easy to see there.

![The Altium sample after selecting UnknownNet19 in the schematic and opening the board: before without any mark on the left, now on the right](images/selected-net-on-board-v1.17.58.jpg)

The Altium sample after selecting `UnknownNet19` in the schematic and opening the board. Made on 2026-12-28.

- Nets without a label lost their selection between schematic and board. The sheet numbers them, such as
  `UnknownNet19`, and the board names them after a pin, such as `NetR13_2`. They are now matched by the pins
  they connect, in both directions. The same goes for nets with another label on the board.
- Unnamed nets of two sheets that happen to have the same number are no longer selected together.
- A selected net now lies on top of the dimmed board with a glow around it. Before, its tracks on the far
  side and below parts were pale. Hidden layers stay hidden, clicks reach the board as before, and a net
  under the pointer only changes its color.
- A net or part that is selected while the rest of a project still loads, or by a link, is also selected in
  the files that arrive later.
- Clippings of a measured area show the selected net the same way, without the glow.

## Checked

- All 35 nets of the Altium sample board and all 51 nets of the KiCad sample sheet find their counterpart.

## Dependencies and scope

- No dependency changes. App metadata and generated structured data advance to 1.17.58.
