# ECAD Forge 1.13.155

Altium boards keep the outline and the size that their file states.

![A made-up Altium board with narrow slots, before and now](images/altium-stored-outline-v1.13.155.png)

A made-up board of 2400 x 1400 mil, seen from the top, with altium-toolkit 1.4.80 and with
1.4.83. Taken on 2026-12-22.

## Altium boards

- Outlines with many corners or long arcs were traced again on a grid. Narrow slots were
  filled, round edges had steps, and the board was a little too large. The stored outline
  now stays as it is.
- A frame on a mechanical layer no longer takes the place of a stored outline.
- Only boards without a usable outline still get one from their mechanical layers. The
  diagnostics say so.
- The overview counts an arc of the outline as one segment.

## Dependencies and scope

- `altium-toolkit` updates to 1.4.83. The outline in its CircuitJSON rows now follows the
  arcs, so other readers of these rows get the true shape of round boards as well.
- App metadata and generated structured data advance to 1.13.155.
