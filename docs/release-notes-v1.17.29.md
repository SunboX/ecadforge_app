# ECAD Forge 1.17.29

On a first visit the viewer used to download startup files in groups of
three. One slow file held up the whole next group. The browser now starts
another file as soon as a download finishes. This can shorten the wait
before a linked project starts loading.

- At most three startup files download at once.
- If a transfer breaks, the browser lets active requests finish and retries
  interrupted files one at a time. Completed files stay available in the cache.
- The viewer still waits for all required files before starting the app.
  The existing deadlines and reload controls remain in place.
