---
"minimizer-webpack-plugin": patch
---

Stop handing `ecma` and `module` to minimizers that do not read them, so `cssnano` 10 no longer fails with "`ecma` is not an option".
