# ECAD Forge 1.13.84

The sidebar beside the drawing can be made wider or narrower.

## Sidebar width

- A handle with a dotted grip stands between the sidebar and the drawing. Drag it
  with the mouse, a finger, or a pen. The drawing and the 3D board follow while
  the handle moves.
- The browser keeps the width for later visits and for every project. It is
  stored in the local storage of the browser under `ecadforge.sidebarWidth` and
  is not sent anywhere.
- A double-click on the handle brings the default width back.
- The sidebar is at least 320 pixels wide, and 340 pixels always stay for the
  drawing and the gap. A smaller window limits the width, a larger one brings the
  chosen width back.
- The handle can be reached with the Tab key. The left and right arrow keys move
  it, Home and End go to the limits.
- It works in all tabs, in fullscreen, in both appearances, and is named in every
  language of the app. In windows up to 860 pixels width the sidebar stands under
  the drawing as before and has no handle.

![The bundled KiCad demo with a narrow and with a wide sidebar](images/sidebar-width-v1.13.84.png)

The bundled KiCad demo (`src/demo/kicad/RP2040_minimal.kicad_pcb`) in a window
of 1280 by 800 pixels, taken on 2026-12-21 from a local build of this version,
light appearance.

## Narrow sidebars

- Long file names in the `Info` panel wrap. They reached beyond the panel in
  windows up to 1080 pixels width before.
- A long value in the `Info` panel goes below its label instead of pushing the
  label away, and the names in the `Preferences` panel are hyphenated.

## Scope

- App metadata and generated structured data advance to 1.13.84.
