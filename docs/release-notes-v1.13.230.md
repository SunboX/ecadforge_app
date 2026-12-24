# ECAD Forge 1.13.230

Pads of own shape on the other side of a KiCad board look like all other pads there while a part is
chosen.

## Boards

- When a part is chosen, all others step back. Pads on the other side of the board keep their strength.
  Since 1.13.227 those with a shape of their own became much paler than the others. They look the same
  again.
- Only the drawing was concerned. Clicks, exports, and pictures of boards without a chosen part are
  unchanged.

## Dependencies and scope

- No library changes.
- App metadata and generated structured data advance to 1.13.230.
