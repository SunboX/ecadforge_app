# ECAD Forge 1.13.224

A net of a KiCad board lights up when it is chosen in the net list, and a click on the board marks its
row there.

## Nets of KiCad boards

- The list named a net `GPIO0` that the board draws as `/GPIO0`, so the two never met. In the KiCad
  demo only 2 of 52 rows lit anything. Now each row lights the tracks, pads, and vias of its net on
  both sides, and clicks, the pointer, and measured areas mark the row of the net that they meet.
- This is so for every name, also with slashes, plus signs, tildes, brackets, quotes, or letters
  outside of English.
- Nets whose names differ in such signs only stay apart, `/A-B` and `/A_B` for example.
- The list shows the names that KiCad shows: `/GPIO0` instead of `GPIO0`, `+3V3` instead of `P3V3`.
  The nets of KiCad schematics have these names as well. The search finds the simplified names too,
  and the copy button copies the name that the list shows.

![The same row chosen in the KiCad demo, in 1.13.218 above and in this version below](images/kicad-net-list-v1.13.224.jpg)

## Several files

- A net that is chosen on a schematic selects the same net on the board, and the other way round. Nets
  such as `A-B` and `A_B` were mixed up there when the two files list them in another order.

## Links

- Links with a simplified name, such as `net=GPIO0`, open the same net as before.
- A link may also state the name of the file: `net=%2FGPIO0` for `/GPIO0` or `net=%2B3V3` for `+3V3`.

## KiCad boards saved as CircuitJSON

- Copper areas belong to their own net, also where another net has got the same simplified name.

## Checked

- KiCad demo in the browser: all 52 rows light the copper of their own net on both sides. Clicks on
  tracks and vias of 49 nets on the top and on all 44 tracks and vias of the bottom mark the right row.
  Search, old and new links, the way through the 3D view, and the way to the schematic and back mean
  the same net.
- A made-up board with 27 difficult names, as KiCad file beside a schematic and saved as CircuitJSON.
- Drawings, lists, and clicks of the Altium demo and of 39 made-up Gerber and CircuitJSON files are the
  same as in 1.13.218.

## Dependencies and scope

- `circuitjson-toolkit` advances to 1.4.30.
- Nets of Altium, Gerber, and other CircuitJSON files keep their names.
- App metadata and generated structured data advance to 1.13.224.
