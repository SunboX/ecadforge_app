# ECAD Forge 1.17.55

The parts of the KiCad sample look like the real ones in 3D, with their markings. Before, they had simplified shapes and made-up lettering.

![KiCad sample in 3D: before on the left, now on the right](images/sample-board-rp2040-v1.17.55.png)

The RP2040 minimal design board of the KiCad sample, seen from above.
Made on 2026-12-28.

- The RP2040 carries the raspberry and `RP2-B2 22/23` / `PMN731.00`, the flash memory `winbond 25Q128JVSQ 2411`.
  Both have a dot at their first pin.
- The voltage regulator is marked `AMS1117 3.3 2405`, the crystal `YXC 12.000` on its steel can.
- The USB socket has a metal shell with its cutouts, a black insulator, and five contacts.
- Resistors have a dark coat on white ceramics. Capacitors are brown, the two 27 pF ones are lighter.
- Leads are tinned, the pin headers have gold pins.
- The 3D preview on the landing page shows the same models.

## Checked

- All eleven models are closed and valid solids. The ten from KiCad's library kept their size exactly.
- KiCad finds every model of the changed board and draws all parts in their places.
- Only the model lines of the board file differ from the version before.

## Limits

- The markings are drawn after photos and use a different typeface. Date and lot codes are those of the photos.
- The photos show the second revision of the design, the sample is the first one. So the sample keeps its long crystal,
  and its regulator carries the marking of the photo although the design names another maker.
- The archive with the models grew from 66 to 650 KB. It is loaded only when a 3D view needs it.

## Dependencies and scope

- Only the sample and its notices changed. The viewer and the libraries are the same, and other boards look as before.
- Ten models come from KiCad's library and stay under CC-BY-SA 4.0. The USB socket comes from the NodeMCU sample (MIT).
- New tests check that the sample carries every model it refers to, with its marking and license.
- App metadata and generated structured data advance to 1.17.55.
