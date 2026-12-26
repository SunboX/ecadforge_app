# ECAD Forge 1.13.242

Every slider in the list of objects does its work on KiCad and Altium boards.

![Two boards with a lowered slider, before on the left and now on the right](images/object-sliders-v1.13.242.jpg)

A made-up board, on the left with version 1.13.240 and on the right as it is now. Above, a KiCad file with
the slider for the parts on the top at 25 %. Below, an Altium file with the slider for the silkscreen at
0 %. Made on 2026-12-26.

## Sliders

- The sliders for the parts of the top and the bottom make these parts paler and hide them, with all that
  belongs to them: pads and their holes, silkscreen, texts, copper drawings, and openings of the solder
  mask. On KiCad boards they had no effect until now, and on Altium boards only on the boxes that stand
  for parts without a drawing.
- The slider for the silkscreen works on both formats. Until now it had no effect.
- The slider for footprint texts works on KiCad boards. As on Altium boards, it takes all texts, also
  those that belong to no part.
- The slider for the solder mask works on both formats, and those for solder paste and fabrication on
  Altium boards.
- An object can follow several sliders, for example a line of the silkscreen that belongs to a part. The
  lowest slider counts, in whatever order they were moved.
- On both formats an object keeps the share of its strength that the slider states: at 50 % it is half as
  strong as without a slider. Until now, pads, vias, and texts of Altium boards faded twice and kept a
  quarter. Tracks and pads of KiCad boards got a little stronger before they got paler, those of the
  other side by a quarter, and keepouts of the other side got twice as strong, on both formats.
- Objects appear at once when their slider moves up from 0 %. Until now they stayed hidden until it was
  released, on boards of every format.

## Clicks

- Hidden parts of KiCad and Altium boards take no clicks, also not on their pads, and they do not count
  in a measured area. Since 1.13.236 a click on such a pad selected the part, because the pads stayed
  visible. Boards from CircuitJSON files have worked this way before.

## Checked

- Every slider at 90 %, 70 %, 50 %, and 0 %, on both sides of made-up KiCad and Altium boards in Firefox,
  shape by shape: each slider reaches its own objects and no others, and leaves them the stated share.
  Every pair of sliders in both orders as well, and while one of them is held.
- CircuitJSON and Gerber boards look the same as before for every slider and every pair of them. So their
  tracks and pads still are a little stronger than without a slider between about 80 % and 100 %.
- Drawings that leave the app as a file, with lowered sliders, look like the view. The rules were also
  tried in WebKit, the engine of Safari.
- Drawing a made-up Altium board with 24,000 pads anew takes 0.21 s instead of 0.20 s, and with five
  lowered sliders 0.23 s instead of 0.22 s, measured in Firefox on a Mac. A made-up KiCad board with
  3,000 parts and 20,000 tracks takes 0.08 s, with and without lowered sliders.

## Dependencies and scope

- `kicad-toolkit` advances to 1.3.65 and `altium-toolkit` to 1.4.100.
- App metadata and generated structured data advance to 1.13.242.
