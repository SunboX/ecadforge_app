# ECAD Forge 1.13.88

Typing a value such as `10` into the footprint list finds the parts with that
value.

The list searches every parameter of a part, and part numbers are full of
digits. Typing `10` on the way to `10uF` also found every capacitor with a part
number such as `CL10B102KB8NNNC`, whatever its value. The first page of the list
stayed the same, as if the search did not react.

- A short number, up to three characters such as `10`, `4.7`, or `10u`, is now
  looked up in the designators and values. `10` finds `10uF`, `10k`, `100nF`,
  and `C10`, but no longer a `1nF` capacitor because of its part number.
- When no part has the number there, the search covers all parameters as
  before: `104` still finds `CL10B104KB8NNNC`.
- Longer terms and names, such as `0603`, `C108301`, or `pes`, match anywhere as
  before.
- The search of the BOM tab works the same way.

## Scope

- No dependency changes.
- App metadata and generated structured data advance to 1.13.88.
