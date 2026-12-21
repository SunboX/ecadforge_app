# ECAD Forge 1.13.99

Large archives open faster, most of all those with an Altium project, and very
large sheets no longer end in an error.

- ZIP archives that hold an Altium project beside its Gerber files open about a
  third sooner. Among 13 such archives the time fell from 6.9 to 4.8 seconds in
  the median, and from 24.8 to 15.5 seconds for the slowest one.
- An archive of 56 MB with 101 documents opens in 30 seconds. Until now it ended
  in an error after 43 seconds, because one of its sheets has more than 16,384
  records.
- Gerber and KiCad archives gain as well. Twenty of them open in 68 instead of
  92 seconds altogether, and none became slower.
- Drawings, parts, nets, and messages are the same as before.

The times are measured in Chrome on one computer, from the start of the parser
worker to the document that is ready on the page.

## Dependencies and scope

- `altium-toolkit` updates from 1.4.51 to 1.4.52 and reads every native document
  once instead of several times.
- `circuitjson-toolkit` updates from 1.4.10 to 1.4.11. The app takes a result
  over twice, once in the parser worker and once on the page, and both take a
  fraction of the time.
- App metadata and generated structured data advance to 1.13.99.
