# ECAD Forge 1.16.0

## Open a project or explore a sample

The start page keeps file, folder and repository controls beside a large
interactive preview. Switch between the schematic, PCB, 3D assembly, parts
list and diagnostics without moving the project controls. On narrow screens
the preview sits below them.

PCB and 3D show the same board. In the 3D preview, copper traces stand out
against a dark surface. The sample loads its local component models on
the first visit to 3D. Opened projects keep their own board colors.

## Work in the viewer

Light and dark modes share the same layout. Tab icons and labels stay in
place as the view changes. Keyboard focus uses an underline or a bottom
line. In the layer list, the eye and the layer name control visibility.
The parts list shows the direction of the current sort.

The optional analytics dialog uses a green button for consent. Its behavior
and the stored preference are unchanged.

## Local icons

ECAD Forge serves its interface icons in the HTML and CSS. The SVG symbols
are present on the first paint. No icon service, external font or separate
sprite request is needed. The build uses Tabler Icons 3.62.0 with its MIT
notice and includes matching custom symbols for ECAD tools.

## Renderer

The app retains PCB Scene3D Viewer 2.2.0 and Three.js 0.188.0 from 1.15.0. The viewer
supports a palette specific to the current view, including independent
colors for traces and copper pours on both faces.
