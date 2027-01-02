---
"minimizer-webpack-plugin": major
---

Remove `jest-worker`: `parallel` runs on webpack's worker threads. `supportsWorkerThreads` on a minimizer is deprecated in favour of `supportsWorker`; returning `false` from it still keeps the minimizer off the threads.
