# ECAD Forge 1.17.52

The Altium sample looks like the real board in 3D. The USB socket was lavender, and the shield of the radio module was blank before.

![Altium sample in 3D: before on the left, now on the right](images/sample-board-parts-v1.17.52.png)

The NodeMCU development kit board of the Altium sample, seen from the front corner onto the top.
Made on 2026-12-28.

- The Micro USB socket has a silver metal shell, a black plastic insulator, and gold contacts.
- The shield of the ESP-12 module is metal and carries the laser marking of the real part. The
  marking lies in the surface and is matte and a little darker than the metal around it.
- The antenna and the pads of the module are metallic gold.
- The small LED on the module has a pale lens, a white body, and silver ends. It is soldered to two
  gold pads. The LED next to the USB socket has the same colors.

## Checked

- The new models are closed and valid solids with the same size as before.
- KiCad reads the same 38 parts, 66 models, and 815 tracks from the changed file, all in the same places.
- The checksums of the models in the board file follow the rule that fits all 20 original models.
- The models load as fast as before.

## Limits

- The marking is drawn after photos and uses a different typeface. The logos are simplified.
- The file was not opened in Altium Designer.

## Dependencies and scope

- Only the sample file and its notice changed. The viewer and the libraries are the same, and
  other boards look as before.
- A new test checks the colors of the socket and the module.
- App metadata and generated structured data advance to 1.17.52.
