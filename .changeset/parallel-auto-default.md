---
"minimizer-webpack-plugin": minor
---

Default `parallel` to `"auto"`, so a small build starts no worker pool. A minimizer that declares no `getMinPoolInputSize`, a custom function included, still always runs in the pool. Set `parallel: true` to send everything there.
