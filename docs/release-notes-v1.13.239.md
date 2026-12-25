# ECAD Forge 1.13.239

Clicks on Gerber boards reach pads and holes only where they are drawn.

## Clicks

- Turned and round pads, rings, and thermal pads were hit in the whole rectangle around them, also in
  the opening of a ring. Now a click has to lie on the copper. The same holds for the pointer.
- Round holes are hit on their circle, and the boards of a panel on their shapes, not between them.
- A click up to 0.2 mm beside a shape still counts, so small pads stay easy to hit.
- The notes of 1.13.237 stated this for all pads, but it only held for flat ones.

## Checked

- Five made-up boards in the browser, each with a grid of 2,301 points: every hit lies on a shape or
  closely beside it.
- Boards with 36,000 pads react as fast as before.

## Dependencies and scope

- `gerber-toolkit` advances to 0.4.16.
- App metadata and generated structured data advance to 1.13.239.
