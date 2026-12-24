# ECAD Forge 1.13.226

The progress bar of the 3D view moves in step with the loading time, and every component appears as
soon as its model is loaded.

![3D view before: the bar stands at 98.9 percent, and only the pin headers are in the picture](images/model-progress-before-v1.13.226.png)

![3D view now: the bar shows 70.8 percent and names the last model, and all loaded components are in the picture](images/model-progress-now-v1.13.226.png)

An open hardware board when 65 of its 66 models are loaded, first with the earlier version and then
as it is now. Made on 2026-12-24.

## Progress of the 3D view

- The bar stood just below 100 percent for most of the time. A line of the board print counted as
  much as a component model, and the largest models load last. The bar now follows the time that
  each part of the view takes.
- It also moves while a single large STEP model is being read, and the line below names the file.
- Every component appears in the picture as soon as its model is loaded. Until now the loaded models
  stayed hidden until the last one was there, unless somebody moved the view.
- Models that a board only names, without their files, take no share of the bar.

## Checked

- In the browser with boards of Altium Designer and KiCad. On a board with 66 models the bar stood
  at 98.8 percent for 2.1 of 2.5 seconds, and its longest pause is now 0.15 seconds. On a board with
  a model of 28 MB it stood there for 12 of 15 seconds, and its longest pause is now 0.8 seconds.
- Drawing the components one after the other does not make the loading time longer: 13.8 seconds
  with it and 14.3 seconds without it for a board with 188 models.

## Dependencies and scope

- `pcb-scene3d-viewer` advances to 2.1.0 and `trislate` to 1.3.0.
- App metadata and generated structured data advance to 1.13.226.
