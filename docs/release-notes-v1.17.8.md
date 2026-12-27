# ECAD Forge 1.17.8

The 3D view tells when a model is only a Git LFS pointer.

## 3D models in ZIP archives and folders

- A ZIP archive or a folder that was made without Git LFS holds short pointers instead of the models.
  The 3D view now names the pointer, the size of the missing file, and the remedy, `git lfs pull`.
- Until now, it reported `Importer returned no mesh payloads.` for such a STEP model.
- This holds for all model formats, in the 3D view and in exports.
- Projects that are opened by their GitHub or GitLab address load the models themselves since 1.17.4.
  There, the message appears only when the host does not deliver a model.

## Checked

- A ZIP archive of a public KiCad project with three pointers in place of its STEP models, in Chromium:
  the message names Git LFS for each of them, and the board opens as before.

## Dependencies and scope

- `pcb-scene3d-viewer` advances to 2.2.5.
- App metadata and generated structured data advance to 1.17.8.
