# ECAD Forge 1.17.6

The hole of a pad or a via fades evenly when its slider and that of the pad are lowered together.

![Four drilled pads with lowered sliders, before on the left and now on the right](images/holes-in-faded-pads-v1.17.6.jpg)

A made-up CircuitJSON board with the sliders for pads and for holes at 50 %, on the left with version 1.17.4
and on the right as it is now. Made on 2026-12-27.

## Sliders of the object list

- Of several lowered sliders the lowest counts, now also for holes that lie in a pad or a via. On Altium and
  CircuitJSON boards they lost both shares: with pads and holes at 50 %, a hole kept only 25 %, and the copper
  of the pad was seen in it. This also happened with the sliders for the parts and for the vias.
- One slider alone works as before, and so do KiCad and Gerber boards.

## Checked

- Every pair of sliders that reach the same objects, at 50/50, 70/40, and 40/70 % and in both orders, on both
  sides of made-up boards of all four formats: 505 cases in Firefox, and the 380 of the Altium and the
  CircuitJSON board in Chromium as well. Each object keeps exactly the share of the lowest slider.
- Every slider alone at 90 %, 70 %, 50 %, and 0 %, and measured areas in Firefox, as before.
- Drawings that leave the app as a file, with lowered sliders, look like the view.
- Made-up boards with 8,000 holes and with 63,000 shapes take no longer for a step of a slider.

## Dependencies and scope

- The libraries stay as they are.
- App metadata and generated structured data advance to 1.17.6.
