# ECAD Forge 1.16.10

A load that starts on the landing page is noticed at once.

![A load on the landing page while its files are being downloaded](images/landing-load-waiting.jpg)

The landing page while a project is loaded from GitHub. Made on 2026-12-27 with the local app at
1440 x 900.

## Landing page

- A running load has a notice of its own below the opening controls. Its frame spreads out twice at the
  start, and a ring keeps turning until the project opens. Until now there was only a still line of text.
- The progress bar is back. Since version 1.16.0 it was placed in a part of the page that the landing page
  hides. It shows the share of the loading time, the running step, and the file that is being read.
- On a narrow window the page scrolls to the notice again when it is out of sight.

## Progress

- While nothing can tell how far a load is, for example during a download, a stripe passes through the
  bar. Until now the bar stood still at 0 %. This also applies to the bars of the open viewer.
- Visitors who prefer reduced motion get a calm version that fades slowly.

## Checked

- Loads from GitHub, of a sample project, and of a missing file, in the light and in the dark theme, and at
  the width of a phone.

## Dependencies and scope

- No library changes.
- App metadata and generated structured data advance to 1.16.10.
