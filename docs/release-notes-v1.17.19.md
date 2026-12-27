# ECAD Forge 1.17.19

The sidebar says what was clicked on a board: a pad, a track, a via, a drill hole, or a component.

![The list for a click on a pad, before on the left and now on the right](images/clicked-object-names-v1.17.19.jpg)

A click on a pad of the KiCad demo board, on the left with version 1.17.13 and on the right as it is now.
Made on 2026-12-27.

## Names of clicked objects

- On KiCad and Altium boards every row of the list said `item`. Gerber boards showed words from their files,
  such as `flash` and `line`, and CircuitJSON boards called a pad with a hole `via`. All formats now have
  the same names.
- The names are in the language of the app, also for an area that was selected with the measuring tool.
- Only the object that the click has chosen is marked. Until now a pad without a net was marked together
  with its part, and two pads of a Gerber board on top of each other were both marked.
- The view that follows the pointer moves on from a pad without a net to its part.

## Altium boards

- Lines on the keepout layer and on drawing layers with names of their own were listed like tracks. Clicks
  now go through them, as through all other drawings.
- Tracks take clicks whatever their copper layer is called. On a layer with a name such as `Solder Side`
  they could not be clicked.

## Known limits

- For a selected area, the side of an object is still written in English, such as `top`.

## Checked

- 7,200 places each on both sides of a KiCad, an Altium, a Gerber, and a CircuitJSON board: clicks find the
  same objects as before, except for the lines on the keepout layer of the Altium board.
- 60 clicks and one selected area on each of these boards in Firefox, in English and in German: as many
  objects as in version 1.17.13, every one with its name, and one marked row for every click.

## Dependencies and scope

- No library changes.
- App metadata and generated structured data advance to 1.17.19.
