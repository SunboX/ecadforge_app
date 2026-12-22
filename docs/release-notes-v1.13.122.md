# ECAD Forge 1.13.122

Keepouts on the copper layers of Altium boards no longer look like copper.

Altium draws keepouts with the tools for copper and marks them with a flag. The board
view showed such tracks, arcs, fills, and regions like copper, and the 3D view held
them as copper.

![A made-up Altium board, before and now](images/altium-keepouts-v1.13.122.png)

A made-up Altium board, drawn by altium-toolkit 1.4.66 and 1.4.68. Taken on 2026-12-22.

## Altium boards

- Keepouts are lightly filled areas with a dashed edge, on the layer they belong to.
- The entry for keepouts in the list of objects shows and hides them, as on KiCad
  boards.
- They belong to no net and to no part, and they take no clicks.
- The 3D view leaves them out.

## Unchanged

- Boards without such keepouts look as before.

## Known limits

- Arcs of more than 180 degrees on layers without copper are still drawn as the shorter
  arc.

## Dependencies and scope

- `altium-toolkit` updates from 1.4.67 to 1.4.68.
- App metadata and generated structured data advance to 1.13.122.
