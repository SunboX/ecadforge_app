# ECAD Forge 1.17.20

A single broken connection could interrupt many JavaScript downloads together.
The opening page looked complete but its controls did not respond.

- The viewer now loads up to three startup modules at once. After a transfer
  fails, it retries that file and finishes the remaining downloads one at a time.
- The viewer waits for the full response, even if the server already returned
  status 200. Each attempt has a deadline. After three unsuccessful retries
  the page offers a manual reload.
- The largest startup module has dropped from 594,078 to 356,856 bytes before
  compression. The 3D readers still load on demand.
- In a browser test four interrupted responses and a temporary server error
  were recovered in a single page visit. The schematic opened without a reload.
