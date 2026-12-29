# ECAD Forge 1.17.70

Corrections for the board queries that agents use through WebMCP.

- Plated pads of parts count as pads. They were counted as vias, so a board with through-hole parts reported almost
  no pads, and queries for a part or a net left these pads out.
- A via counts once. Boards state many vias twice, in a row of their own and in the route of a trace.
- Holes without copper are neither pads nor vias. `summarize_pcb` and `review_fabrication_readiness` list them as
  `unplated_holes`, and `total_holes` still includes them.
- `query_pcb_component` no longer returns empty rows for mounting pads that have neither a number nor a net.

## Checked

- 15 open-source KiCad boards against KiCad itself: the numbers of pads, vias, and holes agree on every board, and so
  do the pads and vias of 1,926 nets and the pads of 1,310 parts. In 1.17.69, the vias of 607 nets agreed.
- 24 Altium files: pads and vias agree with the overview that the app shows.

## Limits

- KiCad calls holes without copper pads as well. Its own statistics can therefore state more pads.
- Pads that reach through the board state no layer in `query_pcb_net`, as before.

## Dependencies and scope

- No new libraries. The views, exports, and clicks of the app do not change.
- App metadata and generated structured data advance to 1.17.70.
