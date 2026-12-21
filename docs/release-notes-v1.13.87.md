# ECAD Forge 1.13.87

The footprint list narrows down again while you type.

Since 1.13.83 the list searches every parameter of a part. That included the
path of its 3D model, and KiCad keeps models in folders such as
`Diode_SMD.3dshapes`. Typing `pes` therefore found nearly every part with a 3D
model instead of the four `PESD5V0S1BA` diodes, and the list looked as if it
did not react.

- Of links and file paths only the name at the end counts: `D_SOD-323` for
  `${KIPRJMOD}/3dmodels/Diode_SMD.3dshapes/D_SOD-323.step`, `C15850` for the
  shop page `.../product-detail/C15850.html`. Folders, addresses, and file
  extensions no longer match.
- A pasted link or path still finds its part, because the search reduces it the
  same way.
- The prefix `simple_` of internal part types is left out, so `sim` finds a SIM
  card holder and not every part.
- Part names with slashes, such as `RES/0603/4.7K/1%`, stay complete.
- The search of the BOM tab uses the same parameters and gains the same way.

## Scope

- No dependency changes.
- App metadata and generated structured data advance to 1.13.87.
