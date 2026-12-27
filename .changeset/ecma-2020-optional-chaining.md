---
"minimizer-webpack-plugin": patch
---

Hand minimizers `ecma: 2020` only when `output.environment.optionalChaining` is set, so a target with dynamic import but no optional chaining no longer receives `?.` or `??`.
