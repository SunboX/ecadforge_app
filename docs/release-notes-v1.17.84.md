# ECAD Forge 1.17.84

Exported 3D boards now have the solder mask color of the board file. The 3D
view has shown it since 1.17.83, but the board in the downloaded file stayed
green. A blue or black KiCad board is now blue or black in GLB, GLTF, STEP,
and WRL files too. In GLB and GLTF files this includes the pictures of both
faces.

Altium boards and CircuitJSON files that state a mask color get it in their
exports as well. Boards without a recognized color stay green as before.

As in the 3D view, one color applies to both sides. If the front and back
have different colors, the front takes precedence.

## Dependencies and scope

- PCB Scene3D Viewer advances from 2.2.28 to 2.2.29.
- The other toolkit versions stay unchanged.
- Regression tests cover the board body and the pictures of both faces.
