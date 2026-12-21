# ECAD Forge 1.13.93

Many Gerber packages open faster, and the CircuitJSON model behind them holds
the round ends of every stroke.

- Areas that belong together are one area now, for example the lines of a frame
  in a legend with clear exposures. The model is smaller, and a package with
  such layers opens sooner. Among 132 packages, 51 took between 0.8 and 10
  seconds. They open in 1.7 instead of 2.3 seconds in the median, and none
  became slower by more than a tenth.
- In the model, lines, arcs, and oval pads cover every place their round pen
  reaches. Until now their ends were cut in, and a line without a length was
  missing. This concerns composed layers, mask openings, and the copper below
  them.
- The PCB and 3D views look the same as before. They draw the native layers,
  which were right.

## Dependencies and scope

- `gerber-toolkit` updates from 0.4.6 to 0.4.7.
- App metadata and generated structured data advance to 1.13.93.
