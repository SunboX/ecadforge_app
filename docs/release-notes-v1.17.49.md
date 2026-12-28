# ECAD Forge 1.17.49

GLB exports separate copper surfaces that previously occupied the same plane.
This prevents a 3D viewer from switching between a track and the copper pour
beneath it as the camera moves.

- On both sides, tracks, arcs and copper lettering stand 6.35 µm above pours.
  Pads stand 12.7 µm above pours. Via plating sits just inside the drilled wall.
- STEP, WRL and JSON glTF keep the original copper dimensions. Board images,
  finishes, components and scene settings retain their existing export behavior.
- ECAD Forge uses the new assembly option in PCB Scene3D Viewer 2.2.20.
  This update also includes the 2.2.19 fix for covered tracks in the 3D view.
