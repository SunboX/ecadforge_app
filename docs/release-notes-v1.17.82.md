# ECAD Forge 1.17.82

STEP models with several bodies keep the colors of their individual parts. For example, an LED matrix can show its
dots, housing and pins in different colors again.

Some files list a shared surface style after the colors of the individual bodies. Trislate used to apply that style
to every body when a presentation record referred to it in advance. The importer now keeps each body's own color.
The geometry, face colors and source files stay the same.

## Dependencies and scope

- Trislate advances from 1.3.3 to 1.3.4.
- The release test imports a two-color STEP model through the same worker as the website.
- App metadata and generated structured data advance to 1.17.82.
