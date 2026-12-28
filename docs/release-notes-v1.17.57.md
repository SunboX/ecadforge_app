# ECAD Forge 1.17.57

The Altium sample opens faster in 3D and looks exactly as before.

- The model of the ESP-12 module carried 37 bodies beneath its closed metal shield, such as two chips, a crystal,
  resistors, and capacitors. Nobody could see them, but they were three quarters of the triangles of the module.
  They are gone.
- Reading all models of the board takes about a third less time. The board file shrank from 3.7 to 3.0 MB.

## Checked

- 139,000 lines of sight from the removed parts in 90 directions all end at the shield or at the module board.
- Pictures of the 3D view before and after are equal in every pixel.
- The remaining eight bodies of the module are closed and valid. Their triangles and colors did not change.
- KiCad reads the same 38 parts, 66 models, and 815 tracks from the changed file, all in the same places.
- Exported boards in STEP and GLB still contain all 66 models.

## Limits

- The file was not opened in Altium Designer.

## Dependencies and scope

- Only the Altium sample and its notice changed. The viewer and the libraries are the same.
- A new test checks that no body of the module lies hidden beneath its shield.
- App metadata and generated structured data advance to 1.17.57.
