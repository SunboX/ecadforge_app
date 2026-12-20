# ECAD Forge 1.13.78

Files that are no Altium documents are reported instead of opening as empty
sheets. A `.SchDoc` or `.PcbDoc` that held a Git LFS pointer, a web page, or
nothing at all opened as an empty sheet, and the app said that the design had
loaded.

## Files that cannot be opened

- A file of which not one Altium record can be read fails to load, whatever its
  name says. This covers schematics, boards, libraries, and projects.
- The message names the file and the reason. For a Git LFS pointer it says how
  large the stored file is and that `git lfs pull` fetches it.
- Altium sheets without parts, and empty libraries and projects, still open.
- Files opened through a GitHub or GitLab address follow the same rules, also
  the files of a project that load after its first document.

## Some files of a selection

- When some chosen files open and others do not, the readable files open and
  an error message names every file that did not open, with its reason. This
  holds for several files, a folder, and a project, and for KiCad files as
  well.
- The message names the first three failures and counts the others. It stays
  until it is closed, also over an open document.

![A Git LFS pointer saved as sheet.SchDoc, opened in 1.13.75 and in this version](images/unreadable-files-v1.13.78.png)

A made-up Git LFS pointer saved as `sheet.SchDoc`, opened on 2026-12-20 with
ECAD Forge 1.13.75 (left) and with a local build of this version (right), light
appearance.

![A made-up sheet opened together with the pointer, light and on a phone in the dark appearance](images/unreadable-files-mixed-v1.13.78.png)

The made-up sheet `made-up.SchDoc` and the same pointer, chosen together, taken
on 2026-12-20 from the same local build in a window of 1000 pixels width (left)
and of 375 pixels width in the dark appearance, as on a phone (right).

## Dependencies and scope

- altium-toolkit advances from 1.4.47 to 1.4.48, which rejects such files with
  the error code `ERR_FORMAT_UNRECOGNIZED`.
- App metadata and generated structured data advance to 1.13.78.
- The reasons come from the toolkits and are in English, also on pages in other
  languages.
- Altium files inside a ZIP archive are still not opened.
