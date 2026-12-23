# ECAD Forge 1.13.202

A view chosen while a file is still loading stays open.

## Opening files

- Whoever pressed "3D", "BOM", or another view while the first file was loading ended up in the
  schematic or on the board: when the load was done, the app always showed the view that fits
  the file. It now keeps the view that was chosen in the meantime. This holds for local files,
  samples, Git URLs, and opened links.
- If the file does not have the chosen view, such as 3D for a schematic, the fitting view opens
  as before.

## Checked

- In the browser with a made-up board of 1,500 parts: "3D" pressed 0 to 0.7 seconds after the
  start of the load stays open, before only from the end of the load on. "BOM" and "Diagnostics"
  stay open too, and "Schematic" gives way to the board.

## Dependencies and scope

- No library changes.
- App metadata and generated structured data advance to 1.13.202.
