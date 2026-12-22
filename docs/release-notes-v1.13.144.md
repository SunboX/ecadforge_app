# ECAD Forge 1.13.144

Exported parts keep the colors of their OBJ models.

- The ZIP archive of a single part contains the `.mtl` files that its OBJ models name, for
  KiCad, Altium, and CircuitJSON. Until now other programs showed the model without colors.
- The files lie beside the model. Its `mtllib` line changes only when it stated another
  folder, or when two different files share a name.
- Of several models with the same file name in different folders, the part gets the one that
  its footprint states. Until now it could get the model of another part.
- The manifest of the archive lists material files that are not open.

![Exported parts opened again, before and now](images/part-export-materials-v1.13.144.png)

A made-up KiCad board with two OBJ models called `body.obj` in different folders, and its
parts U1 and U2, exported for KiCad and opened again in the 3D view, with 1.13.137 and with
this version, taken on 2026-12-22.

## Known limits

- Pictures that a material file names (`map_Kd`) are not exported.
