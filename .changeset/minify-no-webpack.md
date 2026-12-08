---
"minimizer-webpack-plugin": patch
---

Join the source maps of a chain of minimizers with the compiler's webpack: a worker no longer loads `webpack`. From the second minimizer of a chain on, `minify` receives the previous minimizer's own map as `sourceMap`, rather than one already joined back to the original sources.
