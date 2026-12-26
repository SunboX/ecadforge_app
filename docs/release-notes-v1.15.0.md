# ECAD Forge 1.15.0

The 3D view uses PCB Scene3D Viewer 2.2.0. Studio lighting and shadows make
matte IC packages, recessed pin markers, metal leads and solder easier to
distinguish. Existing color settings still apply.

- Solder joints on surface-mount pads, through-hole leads and castellated
  modules vary slightly in shape and share the same alloy finish.
- Traces blend into copper pours. Plated holes meet the copper without a
  gap and curve gently into the wall of the hole.
- Raised silkscreen follows the surface underneath it. Cut board edges
  show the laminate texture and take on a hint of the nearby solder mask.

These effects run locally and leave design files and exported assembly
geometry unchanged. When the lead shape is unavailable, the viewer estimates
the joint from the pad. Without placement data, a position left unpopulated
in a particular assembly can still appear soldered.
