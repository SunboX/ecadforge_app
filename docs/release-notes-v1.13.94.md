# ECAD Forge 1.13.94

The sidebar of the 3D view can be hidden.

- A button at the right end of the 3D toolbar hides the sidebar with the detail
  toggles and the component inspector. The board then uses the whole width. The
  button in the same place shows the sidebar again.
- The browser keeps the choice for later visits and for every board. It is stored
  in the local storage of the browser under `ecadforge.scene3dControlsCollapsed`
  and is not sent anywhere.
- The view of the board, the detail toggles, and the selected component stay as
  they are.
- The button works with the keyboard, in fullscreen, in both appearances, and on
  a phone, and has a name in every language of the app.

![The bundled KiCad demo with and without the sidebar of the 3D view](images/scene3d-sidebar-v1.13.94.jpg)

The bundled KiCad demo (`src/demo/kicad/RP2040_minimal.kicad_pcb`) in a window of
1280 by 800 pixels, taken on 2026-12-21 from a local build of this version, light
appearance.

## Scope

- App metadata and generated structured data advance to 1.13.94.
