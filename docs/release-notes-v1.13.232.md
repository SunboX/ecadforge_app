# ECAD Forge 1.13.232

The progress bar keeps pace with the work while files open, also while a single large file is read.

![Opening a board before: the bar stands at 8 percent and counts zero of one documents](images/opening-progress-before-v1.13.232.png)

![Opening the same board now: the bar shows 44.7 percent and names the step and the file](images/opening-progress-now-v1.13.232.png)

A made-up KiCad board of 67 MB after 1.3 seconds, first with the earlier version and then as it is
now. Made on 2026-12-24.

## Progress while files open

- The bar stood at 8 or 30 percent most of the time, because it only counted finished files and their
  stages. It now follows the work inside every file: how much of the text or the records is read, how
  many parts and elements are made of them, and how far the final check is.
- Every step counts with the time that it usually takes, and a slower computer slows the bar down as a
  whole. The bar never goes back.
- The line above the bar names the step, such as `Decoding document`. The line below names the file and
  its number among all.
- The bar goes on while the page is busy with the drawing. The first drawing of a board or a sheet and
  the finished view have their share as well.
- Files of several formats share the bar by their size.

| File                                                | Loading time before | now    | Longest pause before | now          |
| --------------------------------------------------- | ------------------- | ------ | -------------------- | ------------ |
| Made-up KiCad board, 67 MB                          | 3.45 s              | 3.50 s | 2.06 s (60 %)        | 0.20 s (6 %) |
| KiCad board, 12 MB                                  | 0.59 s              | 0.59 s | 0.44 s (74 %)        | 0.02 s (4 %) |
| Altium Designer board, 14 MB                        | 0.94 s              | 0.94 s | 0.40 s (43 %)        | 0.04 s (4 %) |
| Altium Designer sheet, 3 MB                         | 0.70 s              | 0.70 s | 0.62 s (88 %)        | 0.02 s (3 %) |
| CircuitJSON board, 9 MB                             | 0.62 s              | 0.64 s | 0.55 s (89 %)        | 0.03 s (4 %) |
| Gerber package with 32 files                        | 1.18 s              | 1.17 s | 0.96 s (82 %)        | 0.07 s (6 %) |
| ZIP with three Altium Designer sheets and one board | 2.13 s              | 2.14 s | 0.65 s (31 %)        | 0.09 s (4 %) |

Medians of at least four loads each in a Chromium browser. The share is that of the loading time.

## Checked

- In Firefox with 16 files of 1 to 67 MB: boards and sheets of KiCad and Altium Designer, CircuitJSON,
  Gerber packages, and projects with several files. The longest pause of the bar was 10 to 89 percent
  of the loading time and is now 3 to 10 percent. The bar never went back.
- Loading takes as long as before. Over all files the time differs by less than one percent, which is
  less than two loads of the same file differ from each other.
- 24 files give exactly the same documents with and without the progress.

## Dependencies and scope

- `circuitjson-toolkit` advances to 1.4.32, `kicad-toolkit` to 1.3.64, `altium-toolkit` to 1.4.99, and
  `gerber-toolkit` to 0.4.12.
- See [Large-project rendering performance](performance.md) for the way this works.
- App metadata and generated structured data advance to 1.13.232.
