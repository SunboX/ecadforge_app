# ECAD Forge 1.17.26

Large STEP models in public GitHub projects can now download with HTTP
compression, even when the original file address sends the full file.
The repository needs no changes.

- The viewer shares a lookup across models in each folder. It uses GitHub's
  raw Git Blobs API for STEP files between 2 MiB and 100 MB. Smaller files
  and Git LFS pointers keep their usual download path.
- If the API quota runs out, the viewer continues from the original file
  addresses. It also retries a model there if metadata is missing or the
  API transfer fails or delivers too few bytes.
- The model source address, original data for export and placements stay
  the same. GitLab projects continue to use GitLab's raw file API.

Actual savings depend on the encoding selected by GitHub and the connection.
