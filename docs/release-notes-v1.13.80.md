# ECAD Forge 1.13.80

ZIP archives open by their content. An archive with Altium files did not open at
all, and of an archive with a KiCad design and its fabrication data only the
fabrication data opened.

## What an archive opens

- The Altium, KiCad, Gerber, and CircuitJSON files of an archive open, also when
  it mixes these formats. The names of the archive and of its folders do not
  matter.
- Its files are listed as `<archive>/<file>`. Hidden files are left out, and a
  file that also lies unpacked beside the archive opens once.
- 3D models of an archive are used by its designs. An archive that holds nothing
  but 3D models joins the design files that are chosen together with it.
- An archive inside an archive stays closed.

![A ZIP archive with a made-up Altium sheet, opened in 1.13.75 and in this version](images/zip-archives-v1.13.80.png)

A ZIP archive with a made-up Altium sheet and its project file, opened on
2026-12-21 with ECAD Forge 1.13.75 (left) and with a local build of this version
(right), light appearance.

## What does not open

- Files of an archive that cannot be read are named one by one with their
  reason, and the others open. This covers Git LFS pointers, which take the
  place of Altium files when a repository is downloaded as a ZIP archive, and
  files that are damaged in the archive.
- When one format of an archive fails as a whole, the message names this part,
  for example `Failed to parse project.zip (Gerber fabrication package)`.
- An archive without a design says so, and names an archive inside it that has
  to be unpacked first.

![A mixed archive with a Git LFS pointer, light and on a phone in the dark appearance](images/zip-archives-mixed-v1.13.80.png)

A made-up archive with an Altium sheet, a Git LFS pointer, a KiCad board, a
Gerber layer, and a CircuitJSON file, taken on 2026-12-21 from the same local
build in a window of 1000 pixels width (left) and of 375 pixels width in the
dark appearance, as on a phone (right).

## Which tab opens first

- A project opens with a schematic or a board. Until now the last file of a
  selection, a folder, or an archive decided, so a KiCad archive that ends with
  a library table opened in the `Diagnostics` tab without a drawing.

## Fewer false matches

- A `go.mod` file, a `.lib` file of another program, and a part number such as
  `74XX1G04` in a text no longer count as KiCad or Gerber files. Archives with
  source code or web pages could open as an empty board.

## Dependencies and scope

- altium-toolkit advances from 1.4.48 to 1.4.50 and reads ZIP archives itself.
- gerber-toolkit advances from 0.4.4 to 0.4.5 and kicad-toolkit from 1.3.10 to
  1.3.12. Both open the readable files of an archive that holds a damaged one.
  kicad-toolkit 1.3.11 is included, so the click areas of KiCad symbols enclose
  their pins.
- circuitjson-toolkit stays at 1.4.10. It leaves the unpacking to the app.
- A chosen ZIP archive no longer asks for a folder with KiCad libraries.
- Archives with a password are not supported.
- All formats of an archive open together, so a large fabrication package can
  delay the design beside it.
- With permission for usage statistics, a ZIP file counts as `archive` instead
  of `kicad`.
- App metadata and generated structured data advance to 1.13.80.
