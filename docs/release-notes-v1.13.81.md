# ECAD Forge 1.13.81

The open document can fill the screen. A new "Fullscreen" button stands at the
right end of the viewer tabs.

## Fullscreen

- The button puts ECAD Forge into the fullscreen mode of the browser and takes
  away the header, the footer, and the margins. Schematic, PCB, 3D, BOM, and
  diagnostics use the room, and drawings and the 3D board grow with it.
- The tabs, the sidebar, messages, and dialogs stay. The sidebar can be
  collapsed as before to leave more room to the drawing.
- The same button, now "Exit fullscreen", and the Escape key bring the page
  back.
- In windows up to 860 pixels width, where the sidebar stands under the drawing,
  fullscreen shows the drawing without it. On phones the button shows its icon
  only.
- Browsers without a fullscreen mode for pages, such as Safari on the iPhone,
  fill their window with the document instead.
- The button is there while a document is open, in every language of the app.

![The bundled KiCad demo as a page and in fullscreen](images/fullscreen-v1.13.81.png)

The bundled KiCad demo (`src/demo/kicad/RP2040_minimal.kicad_pcb`) in a window
of 1440 by 900 pixels, taken on 2026-12-21 from a local build of this version,
light appearance.

## KiCad and Altium drawings

- KiCad sheets with a Bézier curve in a symbol open. The whole sheet failed
  before. Curves are filled as in KiCad.
- Placed Altium parts show the part and the display mode that the file stores
  for them, together with the pins of that part.

## Dependencies and scope

- `kicad-toolkit` updates from 1.3.12 to 1.3.13. The Altium change is part of
  `altium-toolkit` 1.4.49 and came in with 1.4.50 in ECAD Forge 1.13.80.
- App metadata and generated structured data advance to 1.13.81.
