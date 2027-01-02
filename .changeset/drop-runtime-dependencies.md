---
"minimizer-webpack-plugin": patch
---

Drop `schema-utils` and `browserslist` from the dependencies, webpack does both. A `target` naming no browsers now gets those of the project's browserslist config, as in webpack.
