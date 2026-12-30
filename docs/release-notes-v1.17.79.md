# ECAD Forge 1.17.79

KiCad parts whose footprint still names an old model file are no longer drawn twice in 3D.

- Footprints from part libraries often name their 3D model without a folder. Authors then add a second entry with the
  right path and turn the model until it fits. KiCad skips the first entry, as no file lies there. ECAD Forge also finds
  files by their name alone, so it drew both models, for example two pin headers that crossed each other.
- If several entries of a part lead to the same file, the one that agrees best with the place of the file counts. An
  entry that is found by its file name only does not count if another entry of the part leads to a file in its folder.
- Parts with a single entry keep their model, also if its path is out of date. Parts that show one model several times on
  purpose keep all of them.
- Exported boards have the same models as the 3D view.

## Checked

- An open-source KiCad board showed 25 models for 14 parts. It now shows 14, and the pin header that stood out has the
  place and the turn that KiCad 10 gives it.
- On 13 further boards with their model files, no part lost its model. One of them had the same fault, with 34 models
  instead of 17.

## Limits

- Files of a single exported part still hold all models that its footprint names.

## Dependencies and scope

- `pcb-scene3d-viewer` advances to 2.2.26, which chooses the entries.
- The app itself has only a new test.
- App metadata and generated structured data advance to 1.17.79.
