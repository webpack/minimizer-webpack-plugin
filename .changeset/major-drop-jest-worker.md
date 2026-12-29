---
"minimizer-webpack-plugin": major
---

Remove `jest-worker`: `parallel` runs on webpack's worker threads. `supportsWorkerThreads` on a minimizer is no longer read; `supportsWorker` still is.
