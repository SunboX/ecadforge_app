# ECAD Forge 1.13.105

Gerber packages open faster.

- Packages whose layers have to be composed take about a quarter less time, for
  example those with clear exposures, many strokes, or aperture macros. In a
  sample of 28 packages, those that took more than one second open in 77 % of
  the time, and all of them together in 37 instead of 46 seconds. The longest
  took 6.2 instead of 8.2 seconds.
- Packages that open in less than half a second take as long as before.
- The views, the layers, and the CircuitJSON model stay the same. 121 packages
  gave the same rows and messages as with 1.13.104.

The times were taken in Chrome with both versions in direct turns.

## Dependencies and scope

- `gerber-toolkit` updates from 0.4.7 to 0.4.8.
- App metadata and generated structured data advance to 1.13.105.
