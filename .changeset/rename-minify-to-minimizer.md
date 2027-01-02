---
"minimizer-webpack-plugin": minor
---

Rename the `minify` option to `minimizer`, where each minimizer takes its own `options`, and accept `{ implementation, options }` entries in a `generate` list. `minify`, `minimizerOptions`, `terserOptions` and `generatorOptions` still work, as deprecated.
