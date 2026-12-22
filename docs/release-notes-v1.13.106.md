# ECAD Forge 1.13.106

Altium boards give their nets, texts, and 3D models to every part of the app.

## Export of a single part

- A part from an Altium board is exported with the 3D model that the board file
  carries. The model lies on its pads, on the top and on the bottom side. The
  export used to leave it out.
- The designator of the exported footprint stands where the board shows it, with its
  angle.
- The online search for missing models no longer asks for models that are in the
  file.

## Nets and texts

- Every pad and via of an Altium board names its net, also where no track reaches
  it. The board queries for browser agents (WebMCP) list the pads and vias of a net,
  which used to be missing.
- Texts of the board and of its parts are kept in the CircuitJSON data with their
  place, angle, side, and layer.
- Letters outside ASCII, such as `©`, `µ`, or Chinese signs, are shown in board texts
  and comments. Some texts showed a stray sign at their start or lost their last
  letters.

## Known limits

- Some Altium boards keep the designators of their parts only as texts. These parts
  are not listed yet and cannot be exported.
- A footprint from the bottom side lies as in the library of Altium, half a turn
  from the one that KiCad makes of the same file.
- 3D models in other formats than STEP stay in the file.

## Dependencies and scope

- `altium-toolkit` updates from 1.4.53 to 1.4.54.
- App metadata and generated structured data advance to 1.13.106.
