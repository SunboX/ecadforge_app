# ECAD Forge 1.13.126

The website starts more reliably and much faster.

## Loading

- The app consisted of more than 1,400 single modules, and none of them stayed in the
  browser. The host resets connections when one address asks for that many files, and
  the app did not start when a single one was missing.
- Modules and styles are now joined into a few files. A first visit needs about 40
  requests instead of more than 2,300, and a third of the data.
- Browsers keep the files of a release. A further visit needs fewer than ten requests.
- Pages are still loaded fresh, so a new release and a rollback appear at once.

See [deployment](deployment.md).

## Dependencies and scope

- `esbuild` 0.28.2 is a new development dependency for the build. The browser app does
  not load it, and `npm start` serves the single modules as before.
- The viewer itself is unchanged.
- App metadata and generated structured data advance to 1.13.126.
