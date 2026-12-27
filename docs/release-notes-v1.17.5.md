# ECAD Forge 1.17.5

## Embedded KiCad drawing sheets

Opening a KiCad project now displays the drawing sheet stored in its root
schematic. This also works when a child sheet opens first. Without a project
selection KiCad schematics keep the standard drawing sheet.

## External templates

- Under **Settings → Schematic drawing sheet**, choose a local `.kicad_wks`
  or load a direct HTTPS link. The source must allow browser access from
  ECAD Forge. Downloads start only on request.
- The choice applies to the current project in this session. Reset restores
  the original drawing sheet. If a replacement fails, the previous drawing
  remains available. Hide still hides the drawing sheet.
- Include a relocated template with your project to resolve references to
  template directories from another computer. Git projects can also use
  layouts in parent folders within the same repository and revision, including
  files stored with Git LFS.

## Dependencies and documentation

This release builds on 1.17.4 and integrates the embedded and external worksheet
branch. KiCad Toolkit advances from 1.3.71 to 1.3.72. The browser and its workers
use fzstd 0.1.1 to read compressed templates. The architecture guide, test guide
and web app specification describe template selection and project isolation.
