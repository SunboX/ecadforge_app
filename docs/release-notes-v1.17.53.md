# ECAD Forge 1.17.53

The small parts of the Altium sample look like the real ones in 3D, with their markings. Most of them were plain blocks before, and resistors and capacitors had `0402` written on them.

![Altium sample in 3D: before on the left, now on the right](images/sample-board-markings-v1.17.53.png)

The NodeMCU development kit board of the Altium sample, seen from the front corner onto the top.
Made on 2026-12-28.

- The USB chip is marked with the maker's logo and `CH340G`. Its first pin has a dark dot.
- The diode is black with `M7` and lines at its cathode. The transistors read `J3Y`, the voltage
  regulator `L342`. Their white dots are gone, because the real parts have none.
- The tantalum capacitor has a brown stripe at its positive end and a brown marking.
- The crystal has a metal lid with `12.000 MHz` in a gold frame.
- Resistors have a dark coat on white ceramics, capacitors are tan. Both have silver ends and no lettering.
- The push buttons have a steel frame, silver contacts, and a dark gray plunger.

## Checked

- All new models are closed and valid solids of the same size as before. Resistors and capacitors
  lost their raised lettering of 0.0025 mm.
- KiCad reads the same 38 parts, 66 models, and 815 tracks from the changed file, all in the same places.
- Exported boards in STEP and GLB contain all 66 models.
- The board file shrank from 4.6 to 3.7 MB, because the old lettering took more room than the new one.

## Limits

- The markings are drawn after photos and use a different typeface. Date and lot codes are those of the photos.
- The file was not opened in Altium Designer.

## Dependencies and scope

- Only the sample file and its notice changed. The viewer and the libraries are the same, and
  other boards look as before.
- The names of parts inside the ESP-12 model are as in the source again. Version 1.17.52 had garbled them.
- New tests check the markings of the small parts.
- App metadata and generated structured data advance to 1.17.53.
