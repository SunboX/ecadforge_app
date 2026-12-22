# ECAD Forge 1.13.176

"Open local files" offers all design files in Safari on the iPad and the iPhone.

- Altium, KiCad, Gerber, and Excellon files and 3D models were greyed out in the file
  dialog. Only ZIP archives and `.json` files could be chosen.
- All of them can now be chosen directly, also several at once.

![The file dialog on the iPad, before and now](images/ios-file-picker-v1.13.176.png)

Left before, right with this version. Made-up files, Safari on a simulated iPad (A16) with
iOS 27.3. Taken on 2026-12-23.

## Cause

- The file field lists the endings that ECAD Forge opens. iOS translates each ending into
  a file type it knows and greys out everything else. It knows hardly any of the design
  formats.
- The list now ends with the general type for files of unknown content,
  `application/octet-stream`.

## Checked

- In Safari on a simulated iPad (A16) and iPhone 17: 18 files of different kinds can be chosen. An Altium
  board, a KiCad board, and two Gerber layers chosen together open directly.
- A text file is turned down with the known message, and open documents stay open.

## Known limits

- The file dialog now offers other files too, such as texts. ECAD Forge names the reason
  when it cannot open one.
- Real devices and the file dialogs of desktop systems were not checked.

## Dependencies and scope

- No library changes.
- App metadata and generated structured data advance to 1.13.176.
