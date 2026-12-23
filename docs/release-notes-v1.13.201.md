# ECAD Forge 1.13.201

Every feature was tested in Firefox, and what was wrong is fixed. Most of it was wrong in other
browsers as well.

![Start page, low window, and parts without a model, before and now](images/firefox-findings-v1.13.201.png)

Pictures of 2026-12-23 in Firefox 160.0, with the bundled KiCad sample.

## Start page

- The 3D preview shows the board again. It was empty.
- The preview follows the language of the page, including the headings of the parts list.
- A click exactly on the icon of a sample button opens the sample.
- Files can be dropped anywhere on the page, also over an open document. A file that missed the
  upload zone was opened by the browser itself, which closed the open documents. A dropped
  project folder opens like a chosen one.
- 3D models and libraries that are opened first say that they need a board or schematic. Before,
  nothing seemed to happen.
- Problems with a GitHub or GitLab address are reported in the language of the page.

## Board and schematic

- Number keys choose board layers also after a click on the board or a button, and while a slider
  or checkbox has the focus. A search field gives the keyboard back after a click on the drawing.
- In low windows the drawing shrank, on a phone in landscape to nothing. It now keeps a usable
  height, and the page scrolls.
- The tab bar and the toolbar of the 3D view keep their height while something loads.
- The arrows of the layer groups are visible in the dark theme.

## 3D view

- Small and narrow views show round parts round and the whole board.
- Parts without a model were drawn as thin needles on KiCad boards. Their fallback bodies now
  cover the pads of the part, and the inspector no longer calls them external models. Exported
  boards do not contain them, because pads do not tell whether a part has a body.
- The search for missing models shows its progress and says when it finds none.
- The folders in the archive of 3D models have the names of the footprints.
- The inspector shows the board side in the language of the page.

## Simulation

- CircuitJSON files with a simulation show its experiments, sources, probes, graphs, and results
  in the "Info" panel, with the names of parts, pins, and nets. Before, the panel never showed
  them.

## Keyboard

- A control that was used with a key keeps the focus when its panel is drawn anew. Before, the
  focus went back to the start of the page after every step of a slider.
- Every control shows the keyboard focus in full color in both themes. "Open local files" and
  "Open folder" showed none.

## Page layout

- The eight search pages fit into every window width. Below 1200 pixels their text was cut off.
- The buttons of the header stand in one row from 1280 pixels on, in German from 1366 pixels.
- Numbers of one use the singular, for example "1 message".

## Checked

- Firefox 160.0: all bundled samples, all file formats, broken files, folders, drops, Git
  addresses, every tab, panel, and export, 21 window sizes, touch, keyboard, both themes. Then
  the finished website again, with the same checks.
- In a browser based on Chromium: the start page, drops, and the keyboard.

## Known limits

- Other versions of Firefox were not tested, nor Firefox on phones.
- Firefox gives hidden tabs no time to draw, so a 3D view finishes loading only in the tab in
  front.
- Technical messages of parsers stay in English.

## Dependencies and scope

- Uses pcb-scene3d-viewer 2.0.3.
- App metadata and generated structured data advance to 1.13.201.
