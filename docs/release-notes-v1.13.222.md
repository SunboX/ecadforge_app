# ECAD Forge 1.13.222

A click on a Gerber file in the project sidebar shows this file.

![A made-up board as a whole and with its bottom copper chosen](images/gerber-file-choice-v1.13.222.jpg)

## Choosing files

- Every file of a Gerber package can be shown alone: copper, solder mask, paste, silkscreen, outline,
  and drill files. Until now the row was marked, but the drawing did not change.
- The board turns to the side that the file belongs to. Files that belong to both sides, such as the
  outline and the drill files, keep the shown side.
- Size and place stay the same as on the whole board, also in a zoomed section. So files can be
  compared by switching between them.
- Each file has the color of its layer in the layer list. Drill holes and mask openings are easy to see
  as well.
- A click replaces the file that was shown before. Hold Ctrl or Cmd to add further files or to take
  them out again.
- `Composite` or a second click on the same file leads back to the whole board. So does every switch of
  the layer list, which shows and hides the layers of the whole board.

## Layer list

- `Only` for a solder mask or a paste layer shows this layer. Until now the board stayed empty, because
  the drawing of the whole board leaves these layers out.

## File names

- Files whose names tell nothing about their layers, such as `copper_top.gbr`, get their layer and side
  from what the file states about itself. Until now such a board stayed empty.
- Paste files with the plain suffix, such as `board-F_Paste.gbr`, belong to their side.

## Speed

- Large Gerber boards are drawn many times faster. An invented board with 47,500 copper shapes and
  7,500 mask openings took about 11 seconds for every drawing, now it takes 0.3. Its files show up
  after 0.01 to 0.2 seconds.

## Dependencies and scope

- `gerber-toolkit` advances to 0.4.9.
- App metadata and generated structured data advance to 1.13.222.
