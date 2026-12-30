# ECAD Forge 1.17.81

KiCad projects opened from a ZIP archive show the same 3D models as when they are opened as a folder.

- Some KiCad parts name a model at a place that no longer exists, and only its file name is still right. Opened as a
  folder, as single files, or from a repository, such parts were drawn with the model of that name. From a ZIP archive
  they had none.
- The app kept the whole path of a file from an archive as its name. It now keeps name and path apart, as it does for all
  other files.
- If several files of an archive have the name, none is guessed, as before with folders.
- The project panel lists files from archives by their file name. Their folder is shown when the pointer rests on a row,
  now for files of every origin.

## Dependencies and scope

- No library changed.
- App metadata and generated structured data advance to 1.17.81.
