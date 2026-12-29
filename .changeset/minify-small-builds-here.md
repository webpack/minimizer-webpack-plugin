---
"minimizer-webpack-plugin": minor
---

Add `parallel: "auto"`, which sends to a worker pool only the minimizers whose own assets pay for it, by a cutoff measured for each built-in minimizer that can run on a worker, and minifies the rest on the main thread meanwhile.
