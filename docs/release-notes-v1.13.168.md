# ECAD Forge 1.13.168

The frame around the selected part in the board view surrounds all of its pads.

- KiCad parts: the frame no longer ends in the middle of the right pad, and it follows
  turned parts and pads with a shape of their own.
- Altium parts: pads count for the frame. Before, only lines and areas did, and a part
  without them got a frame of a fixed size at its origin.
- CircuitJSON parts: turned pads and drilled pads count as they are drawn.
- All of this holds for both sides of a board.

![The frame around selected parts, before and now](images/selection-frame-v1.13.168.png)

Made-up boards, parts selected with a click in Chrome with 1.13.160 and with this version.
Taken on 2026-12-22.

## Cause

- The frame is computed from the drawing. The search for the attribute `width` found
  `stroke-width` first, so a pad of 3 mm counted as 0.16 mm wide.
- Turns of single pads were left out.
- Only elements that name the part themselves counted. Altium pads, drilled CircuitJSON
  pads, and KiCad pads of own shape are groups that name the part around shapes that do
  not.
- The frame now goes through the drawing with all groups and transforms, and counts the
  drawn width of lines. The same fault in reading attributes is gone from the code that
  finds the frame of a selected part again.

## Checked

- In Chrome, on 33 local KiCad and Altium boards, all pads of 803 parts with pads on the
  shown side lie inside the frame.

## Known limits

- Texts do not count, since a reference may lie far beside its part.
- Gerber files hold no parts, so there is nothing to frame.

## Dependencies and scope

- No library changes. This version uses those of 1.13.166.
- App metadata and generated structured data advance to 1.13.168.
