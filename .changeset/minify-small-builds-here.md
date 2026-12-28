---
"minimizer-webpack-plugin": minor
---

Add `parallel: "auto"`, which minifies on the main thread when a build has too little for a worker pool to pay off, using a cutoff measured for each built-in minimizer that can run on a worker.
