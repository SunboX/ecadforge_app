# ECAD Forge 1.13.118

The app stays usable while a new release is being uploaded.

## Deployment

- Until now a release was written file by file over the running one. For 8 to 14
  minutes visitors could get modules of two releases, and the app or its 3D view did not
  start. Each release now has a directory of its own, and one renamed file switches the
  site when everything has arrived.
- A page that was opened before the switch keeps loading the files of its own release.
- A release that the site does not serve correctly is switched back by itself. A
  rollback to an earlier release takes seconds.
- Every response names the active release in the header `X-App-Release`.

See [deployment](deployment.md).

## Dependencies and scope

- `basic-ftp` 6.2.6 is a new development dependency for the upload. The browser app
  does not load it.
- The viewer itself is unchanged.
- App metadata and generated structured data advance to 1.13.118.
