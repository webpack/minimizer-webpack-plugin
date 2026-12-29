---
"minimizer-webpack-plugin": major
---

Rename the `minify` option to `minimizer`, and remove `minimizerOptions`, `terserOptions` and `generatorOptions`: each minimizer and generator takes its own `options`. A `generate` list accepts `{ implementation, options }` entries.
