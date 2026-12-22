# ECAD Forge 1.13.174

Altium boards from a ZIP archive show the 3D models that lie beside them.

## 3D models of Altium boards

- An Altium part without a model of its own takes the 3D file that is named like its
  footprint. In a ZIP archive such files were not found: the 3D view and the exported
  assemblies held stand-in bodies, and the export reported a warning for every such part.
- The models are now found in every folder of the archive, as they already were for files
  and folders that are opened directly.
- KiCad, Gerber, and CircuitJSON files are unchanged.

## Known limits

- When several open archives hold a model of the same name, all boards take the first one.
  This was already so for files and folders that are opened directly.

## Dependencies and scope

- `altium-toolkit` advances to 1.4.86.
- App metadata and generated structured data advance to 1.13.174.
