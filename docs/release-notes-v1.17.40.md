# ECAD Forge 1.17.40

The title block of a KiCad schematic names the sheet, its path, and its page as KiCad does.

- Every sheet below the root showed page 1 and the path `/`. It now has its own page and a path
  such as `/Power/Regulator/`. This matters most when you open linked sheets with a click or from
  the project tree.
- A root sheet with a name in the project, such as "Root", showed this name as its path. It is `/`.
- The number of sheets is counted along the sheets of the project. Before, it came from a list in
  the project file, which older projects do not have and which can be out of date.
- Sheets without a stored page follow the numbered ones from left to right.
- This holds for the standard drawing sheet and for templates of a project, and for folders, ZIP
  archives, and projects opened from GitHub or GitLab.

## Checked

- 211 sheets of 59 projects: KiCad 10.0.1 prints the same page, count, path, and name for 209 of
  them. Before, it was 23. The other two are part of a second project in a folder of their own.
- 61 of 63 made-up sheets with missing pages, missing files, files used twice, and old formats are
  like those of KiCad. The other two belong to a project with several top-level sheets, of which
  the command line of KiCad prints only the first.
- The time to load these 59 projects is unchanged.

## Known limit

- A file that several sheets use is one document. Its title block is that of the lowest page, also
  when you open it from another branch of the project tree.

## Dependencies and scope

- `kicad-toolkit` advances to 1.3.75. The app itself has only a new test.
- App metadata and generated structured data advance to 1.17.40.
