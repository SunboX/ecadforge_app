# ECAD Forge 1.17.17

A connection failure while loading the STEP reader could leave components missing
from the 3D view, even when their model files were available.

- The viewer now lets the same model try again in a fresh worker, up to twice.
  All components using that model keep their place. An error in the model itself
  still appears immediately.
- The web build splits large downloads at module boundaries. The largest file
  needed by the STEP reader drops from 2,030,562 to 875,191 bytes before compression.
  A restart can reuse the files the browser already has.
- Browser tests with one and two interrupted transfers recovered all twelve
  external model placements on the test board.
- This release uses pcb-scene3d-viewer 2.2.7 and the same Trislate 1.3.3 reader.
