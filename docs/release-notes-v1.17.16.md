# ECAD Forge 1.17.16

This release updates `altium-toolkit` from 1.4.103 to 1.4.104.

## Altium schematics

- Sheet frames, title blocks and symbols keep square corners when the drawing specifies a radius of zero.
  Rounded corners can have different horizontal and vertical radii.
- Pin names and numbers use the fonts and colours selected for each in the sheet. Small numbers sit closer
  to the symbol so they fit on short pins.
- Net labels stay at the positions saved in the drawing. A label placed on a pin can still overlap its text.

The new integration test loads a generated SchDoc through the app and checks the symbol outline and
both pin fonts in the resulting SVG.
