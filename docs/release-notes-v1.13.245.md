# ECAD Forge 1.13.245

The 3D view and PCB Scene3D Viewer 2.1.8 share a single installation of Three.js 0.188.0.
Metal and solder mask can reflect more ambient light.

- The walls of drill holes face into the hole, including on boards with many holes and
  clockwise outlines.
- The static build includes the geometry utilities the updated 3MF loader uses.
- The release tests check that the viewer and the app resolve the same copy of Three.js
  and that the bundled controls and model loaders use the renderer's classes.
