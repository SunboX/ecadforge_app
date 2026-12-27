# ECAD Forge 1.17.2

Every slider in the list of objects works evenly, on the boards of every format, and a measured area
follows all of them.

![Two boards with lowered sliders, before on the left and now on the right](images/object-sliders-v1.17.2.jpg)

Two made-up boards, on the left with version 1.16.2 and on the right as it is now. Above, a CircuitJSON file
with the parts on the top at 45 % and footprint texts at 0 %. Below, a KiCad file whose footprint draws an
antenna with lines on the copper, with the tracks at 0 %. Made on 2026-12-27.

## CircuitJSON and Gerber boards

- An object keeps the share of its strength that the slider states, as on KiCad and Altium boards. Until
  now, tracks, pads, and texts got stronger between about 80 % and 100 % before they got paler.
- Of several lowered sliders the lowest counts, in whatever order they were moved. On CircuitJSON boards,
  the texts of a part stayed visible with their own slider at 0 % as soon as the slider for the parts was
  lowered as well.
- On CircuitJSON boards, drilled pads follow the slider for pads and no longer the one for vias, as on
  boards of all other formats. Holes without copper follow the one for holes.
- Notes and drawings of CircuitJSON boards follow the slider of their layer, and all texts also the one for
  footprint texts.
- Drawings for the fabrication and drill maps of Gerber packages follow the slider for fabrication, and
  what it hides cannot be clicked. The outline of the board cannot be clicked either while its slider
  stands at 0 %.

## KiCad boards

- Lines, arcs, and shapes without a filling that a board or a footprint draws on copper follow the slider
  for tracks. Filled shapes and the bars of barcodes follow the one for zones. Until now, no slider but
  that for the parts reached them. Their colors have always followed the same rule.

## Measured areas

- What a slider hides is not listed in a measured area either, and everything else stays in the list, on the
  boards of every format. Until now, the sliders for silkscreen, fabrication, keepouts, courtyards, solder
  mask, solder paste, and holes had no effect on it, and the one for footprint texts also took the lines of
  the silkscreen.

## Checked

- Every slider at 90 %, 70 %, 50 %, and 0 %, on both sides of made-up boards of all four formats in Firefox,
  shape by shape: each slider reaches its own objects and no others, leaves them the stated share, and
  never makes one stronger. Every pair of sliders in both orders as well, and while one of them is held.
- Every slider at 90 %, 50 %, and 0 % once more in Chromium, with the measuring tool on boards of all four
  formats.
- With all sliders at 100 %, the pictures of all four formats are the same as before, pixel by pixel, on
  both sides, also with a selected part or net and for single files of a Gerber package.
- Drawings that leave the app as a file, with lowered sliders, look like the view.
- Large made-up boards with up to 64,000 shapes open and move as fast as before. One step of the slider for
  parts takes 0.42 s instead of 0.36 s on the largest CircuitJSON board, measured in Firefox on a Mac.

## Dependencies and scope

- `circuitjson-toolkit` advances to 1.4.33 and `gerber-toolkit` to 0.4.22. What the sliders need from
  `kicad-toolkit` came with its version 1.3.71 in ECAD Forge 1.17.0 already.
- Copper of a Gerber file that erases parts of it again counts as one area in the list of a measured area.
  There it follows the slider for zones alone, while its tracks, pads, and vias in the drawing follow their
  own.
- App metadata and generated structured data advance to 1.17.2.
