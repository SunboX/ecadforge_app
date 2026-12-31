# ECAD Forge 1.17.83

Select a component with multiple loaded 3D models. Use the eye beside
a model's name to hide or show just that model. For example, you can
remove a cell from view while leaving its holder in place. Hiding and
showing the entire component preserves your choice in the current scene.
Reloading the board resets visibility. CAD exports are unchanged.

The 3D view now reads the solder mask color stored in a KiCad board.
Named colors such as Black and custom RGB colors reach both the board
surface and the copper relief beneath the mask. Boards without a recognized
color keep the existing default. You can still override the display color.

The view uses a single mask color on both sides. If the front and back
have different colors, the front takes precedence. If only the back has
a recognized color, the view uses that color.

## Dependencies and scope

- KiCad Toolkit advances from 1.3.90 to 1.3.91.
- PCB Scene3D Viewer advances from 2.2.26 to 2.2.28.
- The other toolkit versions stay unchanged.
- Regression tests cover the immediate and asynchronous scene builders.
