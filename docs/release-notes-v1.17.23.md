# ECAD Forge 1.17.23

Opening a hosted PCB in 3D used to put the next model on hold until the
previous file had arrived. A single slow download could delay all of them.

- GitHub and GitLab projects now download up to three companion models at a
  time. Each free slot takes the next file. The board keeps its original
  model order and placements even when the files arrive out of order.
- When a link opens the board first, model downloads can begin while the
  remaining project documents are loading. A shared path is fetched once.
- For a 3D view with STEP references, the browser can read the large parts of
  the STEP reader into its cache during those downloads. These low-priority
  requests run one at a time and are skipped in data saver mode.

The full model set still depends on the slowest transfer. The app preserves
the original model bytes for export.
