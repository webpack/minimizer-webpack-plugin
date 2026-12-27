---
"minimizer-webpack-plugin": patch
---

Hand minimizers an `ecma` only where `output.environment` supports all of its syntax, so a target missing one feature, such as optional chaining or destructuring, gets the edition below.
