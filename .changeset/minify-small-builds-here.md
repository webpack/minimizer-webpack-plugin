---
"minimizer-webpack-plugin": patch
---

With `parallel: true`, minify on the main thread when a build has too little to minify for a worker pool to pay off, using a cutoff measured for each built-in minimizer.
