# ECAD Forge 1.17.28

Boards saved by KiCad 10.99 can store the position and rotation of each
footprint in a `transform` block. ECAD Forge now places those parts on their
pads. Previously they could all appear at the origin, far away from the board.

The update to `kicad-toolkit` 1.3.74 applies to the PCB and 3D views and to
pick-and-place data. Older boards with `at` placements still open as before.
