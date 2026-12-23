# ECAD Forge 1.13.207

A view chosen while a folder is still searched stays open.

## Opening files

- Since 1.13.202 the app keeps a view such as "3D" or "BOM" that was chosen while a file was
  loading. While it still searched a folder for files, that choice was lost, and the fitting view
  opened. The app now keeps it from the moment the folder is chosen. This holds for "Open
  folder", for dropped folders, and for the folder that belongs to an opened KiCad file.
- A view chosen before the folder still does not count, and a view the files do not have gives way
  to the fitting one.

## Checked

- In the browser with a made-up board and a folder search of two seconds: "3D" pressed during the
  search of a chosen and of a dropped folder, and "BOM" during the search of the folder of a KiCad
  file, stay open. Version 1.13.202 showed the board in all three cases. "Schematic" gives way to
  the board.

## Dependencies and scope

- No library changes.
- App metadata and generated structured data advance to 1.13.207.
