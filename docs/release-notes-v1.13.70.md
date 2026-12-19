# ECAD Forge 1.13.70

The BOM of an Altium schematic no longer lists parts that the sheet does not
have. A part whose pins are all off the nets left its pins without an owner.
They appeared as parts named after their pin numbers, for example a row `1, 2`
without a value.

- Every pin of an Altium schematic belongs to the component that owns it,
  whether or not a wire reaches the pin.
- A pin whose owner cannot be determined stays visible on the sheet and adds no
  part.
- The rows of the real parts, their values, and the drawing stay as they are.

## Dependencies and scope

- `altium-toolkit` updates from 1.4.29 to 1.4.32. The versions 1.4.30 and
  1.4.31 were not released.
- App metadata and generated structured data advance from 1.13.69 to 1.13.70.
