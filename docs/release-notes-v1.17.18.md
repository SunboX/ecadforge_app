# ECAD Forge 1.17.18

On a slow connection several parallel downloads could fail together, even
when the viewer retried a missing STEP model.

- The 3D viewer now loads the large shared parts of the STEP, IGES and BREP
  readers one at a time. A retry can reuse the files already in the browser cache.
- If the page itself fails to start, it gives the large startup files up to
  25 seconds to finish in sequence before the single automatic reload.
  A normal start makes no additional requests.
- In Chrome, interrupting the reader download twice in succession still left
  all twelve external models visible on the test board. A separate interrupted
  page start recovered with one automatic reload.
