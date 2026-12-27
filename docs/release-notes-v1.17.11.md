# ECAD Forge 1.17.11

The start page shows the real board from the start.

## Start page

- The preview opens with the live `PCB` view of the sample, as if its tab had been pressed. The
  picture of the copper layers that stood there before is gone.
- The board has the size and position of that picture on every screen. The live view was larger
  before, on phones by about a tenth.
- The × button is gone, since there is no picture to return to. The tabs now use the full width of
  their bar.
- The sample loads earlier, ahead of the services that do not belong to the picture of the page.
  Opening a project still takes precedence.
- Opening a project from the `3D` tab ends its 3D view. The start page then shows the board again.

![The start page on a phone with the picture before and the live board now](images/start-live-board-v1.17.11.png)

## Dependencies and scope

- No library changes. Three pictures with 456 kB in total are no longer part of the app.
- App metadata and generated structured data advance to 1.17.11.
