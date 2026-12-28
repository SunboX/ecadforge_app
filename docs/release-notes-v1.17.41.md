# ECAD Forge 1.17.41

Gold-plated pin headers and contacts shine like metal in 3D. They looked matte before.

![Two pin headers of a made-up board in a pale and a saturated gold: before on the left, now on the right](images/gold-pin-headers-v1.17.41.png)

The top of a made-up board with the pin header of the KiCad library in its own tone and in a
saturated gold. Made on 2026-12-28.

- KiCad draws gold-plated pins in a pale tone, and all pins of a header are one shape of the model.
  The 3D view took such a row for a wide body of plastic. It now recognizes the pins by the plated
  holes they stand in.
- Contacts in a pale gold are gold. Before, only saturated tones were, and the others got the finish
  of tin.
- Gold on parts is smoother and has a reflection of its own. The flat sides of a pin show gradients
  and visible edges from every direction.
- Pads, tinned contacts, solder joints, plastic bodies, and exported files are the same as before.

## Checked

- Both headers of the picture from two directions and from the bottom.
- Pegs in holes without copper stay plastic.

## Limits

- Pins of one shape need plated holes to be recognized. Surface-mounted parts whose contacts are one
  shape look as before.
- Models that bring their own maps for metal keep their look.

## Dependencies and scope

- `pcb-scene3d-viewer` advances to 2.2.14. It holds the whole change.
- The app itself has only a new test.
- App metadata and generated structured data advance to 1.17.41.
