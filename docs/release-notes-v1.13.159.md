# ECAD Forge 1.13.159

Clicks in the board view meet what is drawn below the pointer, on both sides of a board.

- On the bottom of KiCad and Altium boards a click selects the part or the net that is
  drawn there. Before, it selected nothing, or something at the mirrored place.
- Gerber boards name the pad or the trace below the pointer again, on both sides and at
  every zoom.
- The hand cursor and the details in the sidebar follow the same points, and so do taps
  on a touch screen.

![A click on a part on the bottom of a KiCad board, before and now](images/bottom-side-clicks-v1.13.159.png)

Made-up board, clicked at the marked place in Chrome with 1.13.156 and with this version.
Taken on 2026-12-22.

## Cause

- The bottom of a board is drawn mirrored. For KiCad boards the clicked point was never
  turned back.
- Altium and Gerber boards had a conversion, but opened files no longer reached it: since
  they are kept as CircuitJSON with the native board beside it, they took the way of
  CircuitJSON drawings, which are not mirrored.
- Clicks now use `PcbBoardFrame`, which the measuring tool already uses. The separate
  conversion for clicks is gone.

## Known limits

- KiCad and CircuitJSON boards select only parts with a pad on the shown side, as on the
  top. Gerber files hold no parts, so a click there selects none.
- The view shows the side a selected part is mounted on, as with a choice in the list. A
  click on a through-hole part from the other side therefore changes the side.
- On Altium boards without usual layer names, pads count for both sides. Where two parts
  lie on top of each other, a click on the bottom may select the one on the top.

## Dependencies and scope

- No library changes. This version uses those of 1.13.158.
- App metadata and generated structured data advance to 1.13.159.
