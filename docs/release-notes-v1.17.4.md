# ECAD Forge 1.17.4

Projects from GitHub and GitLab show the 3D models and design files that their repository keeps in
Git LFS.

## Files in Git LFS

- Git LFS stores large files outside of the repository and leaves a short pointer in their place. The
  hosts deliver this pointer when a page asks for the file. ECAD Forge now recognizes it and loads the
  file itself.
- This holds for 3D models as well as for schematics, boards, and all other files of a project, and for
  links to a file, a folder, or a whole project.
- Until now, the 3D view left such models out and reported `Importer returned no mesh payloads.`
- Files without Git LFS are requested once, as before.
- When a host does not deliver the file, for example because it was never uploaded, the message about
  the pointer stays as it was.

ZIP archives and folders that were made without Git LFS hold only the pointers. Their files cannot be
loaded, because the pointer does not say where the repository is.

## Checked

- Made-up projects on both hosts, with pointers in place of models and of boards, with both kinds of
  line ends, with hosts that answer with an error, with the pointer, or with a notice, and with files
  that only resemble a pointer.
- A public GitLab project with three STEP models in Git LFS, in Chromium: all three appear in the 3D
  view, and no message is left.
- A public GitHub project with an Altium sheet in Git LFS: the sheet itself is loaded instead of its
  pointer.

## Dependencies and scope

- The new requests go to `gitlab.com` as before, and for GitHub to `media.githubusercontent.com`.
- App metadata and generated structured data advance to 1.17.4.
