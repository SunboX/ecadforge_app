# ECAD Forge 1.13.237

Pads of Gerber boards have the shape that their file states.

![Pads before: rounded pads with blotches, bars with round ends, four full discs, and closed holes](images/pad-shapes-before-v1.13.237.jpg)

![Pads now: rounded pads in one color, straight bars, thermal pads, target marks, and open holes](images/pad-shapes-now-v1.13.237.jpg)

A made-up Gerber board, first with the earlier version and then as it is now. From top to bottom:
rounded pads, a chip beside pads that are made of lines, thermal pads with target marks and rings, and
pads with holes above a track. The last pad of the track is mirrored. Until now it lay outside of the
board. Made on 2026-12-25.

## Drawings

- Rounded pads, as KiCad writes them, have one color. Until now their parts overlapped and left
  blotches.
- Pads made of lines end straight. Until now round ends made them longer than their file states.
- Thermal pads have their gaps, and target marks have their rings and their cross. Until now both were
  full discs.
- Holes in pads are open and show the board or the track below them. Until now they were closed, or
  they had the color of the page.
- Mirrored and scaled pads lie at their place. Until now some lay outside of the board.
- A click selects a pad only where it is drawn. Until now flat pads also reacted to clicks beside them.
- The switch for pads leaves the tracks of a panel. Until now it hid a panel as a whole when its file
  repeats a block.

## 3D view and exports

- The boards of such a panel are turned and mirrored as their file states. Until now the 3D view only
  moved them.
- Pictures of exported GLB boards show the pads as the drawing does.

## Speed

- A board with 5,000 rounded pads on each side opens in 3.4 s instead of 4.3 s, and a step of zooming
  takes 50 ms instead of 186 ms. Both were measured in Firefox on a Mac.

## Dependencies and scope

- `gerber-toolkit` advances to 0.4.15.
- App metadata and generated structured data advance to 1.13.237.
