# ECAD Forge 1.17.51

Silver pins and contacts of parts shine like metal in 3D. They looked like flat gray plastic before.

![Pin headers of a development board in 3D: before on the left, now on the right](images/silver-pins-v1.17.51.png)

The NodeMCU development kit board of the Altium sample, seen from the front corner onto the top.
Made on 2026-12-28.

- Gold contacts have had a reflection of their own since 1.17.41. Contacts in neutral light grays,
  such as the pins of headers and the leads of packages, now have one as well. Their flat sides show
  gradients, and the edges between them are visible from every direction.
- Pins that a model draws in several parts shine over their whole length.
- Black and colored housings stay dull, also when they rest on a pad. Shields and cans in the color
  of their pins keep their satin look.
- Exported files are the same as before.

## Checked

- Of 426 parts from the KiCad library, only silver contacts have a new finish. No dark or colored
  part changed.
- The sample board looks right from the top, from the bottom, and at an angle.

## Limits

- Contacts in a very pale gray look almost white where they reflect light.

## Dependencies and scope

- `pcb-scene3d-viewer` advances from 2.2.21 to 2.2.22. It holds the whole change.
- The app itself has only a new test.
- App metadata and generated structured data advance to 1.17.51.
