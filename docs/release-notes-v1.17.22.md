# ECAD Forge 1.17.22

A connection could drop after the viewer had started and the server had
already accepted a request for a large example file. The example or the
home page preview then failed to open.

- The viewer now retries interrupted downloads and temporary server errors
  for bundled projects, including preview files and their model archives.
- When the server supports byte ranges and identifies the file with a strong
  ETag, the viewer requests the remaining bytes. It checks the file revision,
  offset and total length before joining the two parts.
- A full response replaces the partial file. Downloads without safe range
  support start over. Retries are limited and respect cancellation.
