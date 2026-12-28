# ECAD Forge 1.17.43

Gold-plated contacts that a model draws in several parts shine over their whole length in 3D.

![Shrouded headers of a made-up board: before at the top, now at the bottom](images/split-gold-pins-v1.17.43.png)

Shrouded headers of the KiCad library on a made-up board. Made on 2026-12-28.

- Many models draw a pin in several parts, and only one of them meets the board. Since 1.17.41 that
  part shone, but the visible shaft still looked like plastic. Shrouded headers, pin sockets, coaxial
  connectors, and radio modules were among them.
- Parts of a model now count as contacts if they have exactly the color of a contact found on the
  board and are not thicker than it. Bodies in the color of their pins and locating pegs stay plastic.
- Dense copper areas are built faster when a board opens in 3D for the first time.
- Exported files are the same as before.

## Checked

- Of 45 kinds of connectors and modules from the KiCad library with gold contacts, 39 now shine over
  their whole length, before it was 21. Four more do so in part.
- The bodies of 121 other parts are the same as before.

## Limits

- Gold parts that are thicker than the contacts on the board keep their matte look, and so do models
  without any gold at the board, such as some USB sockets.

## Dependencies and scope

- `pcb-scene3d-viewer` advances from 2.2.14 to 2.2.17. It holds the whole change.
  Its cut edges follow the color of the solder mask when that changes. The app always draws the mask in
  green, so edges look as before here.
- The app itself has only a new test.
- App metadata and generated structured data advance to 1.17.43.
