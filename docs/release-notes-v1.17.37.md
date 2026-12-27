# ECAD Forge 1.17.37

Silkscreen now stops at the board edge in STEP, WRL, GLB and GLTF files.
Labels outside the board no longer float beside the exported assembly.
A stroke or letter that crosses an edge keeps its portion on the board.

PCB Scene3D Viewer 2.2.12 cuts the print on both faces before building the
solids. Curved edges, routed openings and the gaps between separate boards
are respected. The 2D PCB view still shows the entire drawing.
