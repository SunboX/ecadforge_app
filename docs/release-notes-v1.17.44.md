# ECAD Forge 1.17.44

The arcs of tracks on KiCad boards can be clicked.

![A click on the arc of a made-up track names the track and lights up its net](images/clickable-arc-tracks-v1.17.44.jpg)

- A click on an arc hit nothing, or whatever lies below it. Only straight tracks could be clicked.
- Arcs are now hit in their full width along their way, on both sides of the board. The sidebar names
  the track and its net, and the net lights up.
- Arcs that are only drawn on a copper layer are still no tracks.
- Clicks on large boards are found faster. With 20,000 straight tracks and 20,000 arcs it takes 0.4 ms.
  Before, the straight tracks alone took 9 ms.

## Checked

- 31,800 random places on and beside eight arcs: every hit is right. Before, 6,000 were wrong.
- 331 other boards: apart from the arcs, all hits and their order are as before.

## Dependencies and scope

- `kicad-toolkit` advances to 1.3.77. The app itself has only a new test.
- App metadata and generated structured data advance to 1.17.44.
