import path from "path";

import MinimizerPlugin from "../src";

import {
  compile,
  getCompiler,
  getErrors,
  getWarnings,
  readsAssets,
} from "./helpers";

// This file is excluded from `testPathIgnorePatterns` in `jest.config.js`
// when `process.versions.node` is older than 18 or the platform is
// Windows, because the bundled CSS minimizers (cssnano@10, @swc/css,
// `lightningcss`, `esbuild@0.27`) require modern Node and don't reliably
// install on the Windows agents.

// `parallel: true` keeps `cssnanoMinify` on a worker: cssnano 10 is an ES module,
// which this process cannot `require` inside Jest.
describe("css minify option", () => {
  it("should work using when the `minimizer` option is `cssnanoMinify`", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/css.js"),
    });

    new MinimizerPlugin({ minimizer: MinimizerPlugin.terserMinimize }).apply(
      compiler,
    );
    new MinimizerPlugin({
      test: /\.css(\?.*)?$/i,
      parallel: true,
      minimizer: MinimizerPlugin.cssnanoMinify,
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work using when the `minimizer` option is `cssnanoMinify` and allows to set `cssnano` options", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/css.js"),
    });

    new MinimizerPlugin({ minimizer: MinimizerPlugin.terserMinimize }).apply(
      compiler,
    );
    new MinimizerPlugin({
      test: /\.css(\?.*)?$/i,
      parallel: true,
      minimizer: {
        implementation: MinimizerPlugin.cssnanoMinify,
        options: { disable: ["discardComments"] },
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work using when the `minimizer` option is `cssoMinify`", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/css.js"),
    });

    new MinimizerPlugin({ minimizer: MinimizerPlugin.terserMinimize }).apply(
      compiler,
    );
    new MinimizerPlugin({
      test: /\.css(\?.*)?$/i,
      minimizer: MinimizerPlugin.cssoMinify,
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work using when the `minimizer` option is `cssoMinify` and allows to set `csso` options", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/css.js"),
    });

    new MinimizerPlugin({ minimizer: MinimizerPlugin.terserMinimize }).apply(
      compiler,
    );
    new MinimizerPlugin({
      test: /\.css(\?.*)?$/i,
      minimizer: {
        implementation: MinimizerPlugin.cssoMinify,
        options: { comments: false },
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work using when the `minimizer` option is `cleanCssMinify`", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/css.js"),
    });

    new MinimizerPlugin({ minimizer: MinimizerPlugin.terserMinimize }).apply(
      compiler,
    );
    new MinimizerPlugin({
      test: /\.css(\?.*)?$/i,
      minimizer: MinimizerPlugin.cleanCssMinify,
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work using when the `minimizer` option is `cleanCssMinify` and allows to set `clean-css` options", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/css.js"),
    });

    new MinimizerPlugin({ minimizer: MinimizerPlugin.terserMinimize }).apply(
      compiler,
    );
    new MinimizerPlugin({
      test: /\.css(\?.*)?$/i,
      minimizer: {
        implementation: MinimizerPlugin.cleanCssMinify,
        options: { format: "beautify" },
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work using when the `minimizer` option is `esbuildMinifyCss`", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/css.js"),
    });

    new MinimizerPlugin({ minimizer: MinimizerPlugin.terserMinimize }).apply(
      compiler,
    );
    new MinimizerPlugin({
      test: /\.css(\?.*)?$/i,
      minimizer: MinimizerPlugin.esbuildMinifyCss,
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work using when the `minimizer` option is `lightningCssMinify`", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/css.js"),
    });

    new MinimizerPlugin({ minimizer: MinimizerPlugin.terserMinimize }).apply(
      compiler,
    );
    new MinimizerPlugin({
      test: /\.css(\?.*)?$/i,
      minimizer: MinimizerPlugin.lightningCssMinify,
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work using when the `minimizer` option is `swcMinifyCss`", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/css.js"),
    });

    new MinimizerPlugin({ minimizer: MinimizerPlugin.terserMinimize }).apply(
      compiler,
    );
    new MinimizerPlugin({
      test: /\.css(\?.*)?$/i,
      minimizer: MinimizerPlugin.swcMinifyCss,
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should run the cssnano preset named in `preset`, in a worker too", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/css.js"),
    });

    new MinimizerPlugin({ minimizer: MinimizerPlugin.terserMinimize }).apply(
      compiler,
    );
    new MinimizerPlugin({
      test: /\.css(\?.*)?$/i,
      parallel: true,
      minimizer: {
        implementation: MinimizerPlugin.cssnanoMinify,
        options: { preset: "lite" },
      },
    }).apply(compiler);

    const stats = await compile(compiler);
    const [, css] = Object.entries(readsAssets(compiler, stats)).find(
      ([name]) => name.endsWith(".css"),
    );

    expect(getErrors(stats)).toEqual([]);
    // `lite` drops comments and whitespace but leaves the colors as written.
    expect(css).not.toContain("/*");
    expect(css).toMatch(/^\.foo\{color:/);
  });

  it("should work when `minimizer` is an array of functions using `cssnanoMinify`", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/css.js"),
    });

    new MinimizerPlugin({ minimizer: MinimizerPlugin.terserMinimize }).apply(
      compiler,
    );
    new MinimizerPlugin({
      test: /\.css(\?.*)?$/i,
      parallel: true,
      minimizer: [
        {
          implementation: MinimizerPlugin.cssnanoMinify,
          options: { preset: "default" },
        },
        (data) => {
          const [[, code]] = Object.entries(data);

          return { code };
        },
      ],
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work and merge source maps when `minimizer` is an array of `terserMinimize` minimizers", async () => {
    const compiler = getCompiler({
      devtool: "source-map",
      entry: path.resolve(__dirname, "./fixtures/minify/es6.js"),
      output: {
        path: path.resolve(__dirname, "./dist-terser"),
        filename: "[name].js",
        chunkFilename: "[id].[name].js",
      },
    });

    new MinimizerPlugin({
      minimizer: [
        {
          implementation: MinimizerPlugin.terserMinimize,
          options: { mangle: false },
        },
        {
          implementation: MinimizerPlugin.terserMinimize,
          options: { mangle: true },
        },
      ],
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work and merge source maps when `minimizer` mixes `terserMinimize` with `uglifyJsMinify`", async () => {
    const compiler = getCompiler({
      devtool: "source-map",
      entry: path.resolve(__dirname, "./fixtures/minify/es6.js"),
      output: {
        path: path.resolve(__dirname, "./dist-terser"),
        filename: "[name].js",
        chunkFilename: "[id].[name].js",
      },
    });

    new MinimizerPlugin({
      minimizer: [
        {
          implementation: MinimizerPlugin.terserMinimize,
          options: { mangle: false },
        },
        {
          implementation: MinimizerPlugin.uglifyJsMinify,
          options: { mangle: true },
        },
      ],
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work and merge source maps when `minimizer` is an array of CSS minimizers", async () => {
    const compiler = getCompiler({
      devtool: "source-map",
      entry: path.resolve(__dirname, "./fixtures/css.js"),
    });

    new MinimizerPlugin({ minimizer: MinimizerPlugin.terserMinimize }).apply(
      compiler,
    );
    new MinimizerPlugin({
      test: /\.css(\?.*)?$/i,
      parallel: true,
      minimizer: [
        {
          implementation: MinimizerPlugin.cssnanoMinify,
          options: { preset: "default" },
        },
        {
          implementation: MinimizerPlugin.cssnanoMinify,
          options: { preset: "default" },
        },
      ],
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work and merge source maps when `minimizer` mixes `terserMinimize` with `swcMinify`", async () => {
    const compiler = getCompiler({
      devtool: "source-map",
      entry: path.resolve(__dirname, "./fixtures/minify/es6.js"),
      output: {
        path: path.resolve(__dirname, "./dist-terser"),
        filename: "[name].js",
        chunkFilename: "[id].[name].js",
      },
    });

    new MinimizerPlugin({
      minimizer: [
        {
          implementation: MinimizerPlugin.terserMinimize,
          options: { mangle: false },
        },
        MinimizerPlugin.swcMinify,
      ],
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work and merge source maps when `minimizer` mixes `terserMinimize` with `esbuildMinify`", async () => {
    const compiler = getCompiler({
      devtool: "source-map",
      entry: path.resolve(__dirname, "./fixtures/minify/es6.js"),
      output: {
        path: path.resolve(__dirname, "./dist-terser"),
        filename: "[name].js",
        chunkFilename: "[id].[name].js",
      },
    });

    new MinimizerPlugin({
      minimizer: [
        {
          implementation: MinimizerPlugin.terserMinimize,
          options: { mangle: false },
        },
        MinimizerPlugin.esbuildMinify,
      ],
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should minify js, json, css, and html assets emitted in the same compilation using a single plugin instance", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/multi-asset.js"),
    });

    new MinimizerPlugin({
      test: /\.([cm]?js|json|css|html?)(\?.*)?$/i,
      parallel: false,
      minimizer: [
        MinimizerPlugin.terserMinimize,
        MinimizerPlugin.jsonMinify,
        MinimizerPlugin.cleanCssMinify,
        MinimizerPlugin.htmlMinifierTerser,
      ],
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  // The chain runs through every CSS minimizer; `esbuild` is the
  // tightest constraint at Node >=18.
  it("should work and merge source maps when `minimizer` mixes CSS minimizers using `cssnano`, `csso`, `cleanCss`, `lightningCss`, `swcCss`, and `esbuild`", async () => {
    const compiler = getCompiler({
      devtool: "source-map",
      entry: path.resolve(__dirname, "./fixtures/css.js"),
    });

    new MinimizerPlugin({ minimizer: MinimizerPlugin.terserMinimize }).apply(
      compiler,
    );
    new MinimizerPlugin({
      test: /\.css(\?.*)?$/i,
      parallel: true,
      minimizer: [
        {
          implementation: MinimizerPlugin.cssnanoMinify,
          options: { preset: "default" },
        },
        MinimizerPlugin.cssoMinify,
        MinimizerPlugin.cleanCssMinify,
        MinimizerPlugin.lightningCssMinify,
        MinimizerPlugin.swcMinifyCss,
        MinimizerPlugin.esbuildMinifyCss,
      ],
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should minify CSS and HTML assets whose names carry a fragment", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/fragment-assets.js"),
      output: {
        path: path.resolve(__dirname, "./dist"),
        filename: "[name].js",
        assetModuleFilename: "[name][ext][query][fragment]",
      },
    });

    new MinimizerPlugin({
      test: /\.(?:css|html)$/i,
      parallel: true,
      minimizer: [
        MinimizerPlugin.cssnanoMinify,
        {
          implementation: MinimizerPlugin.htmlMinifierTerser,
          options: { collapseWhitespace: true, removeComments: true },
        },
      ],
    }).apply(compiler);

    const stats = await compile(compiler);
    const assets = readsAssets(compiler, stats);

    for (const name of ["file.css#dark", "file.html#top"]) {
      expect(stats.compilation.getAsset(name).info.minimized).toBe(true);
    }

    expect(assets["file.css#dark"]).toBe(
      ".foo{color:red;background:blue}.bar{margin:10px;padding:10px}",
    );
    expect(assets["file.html#top"]).not.toMatch(/\n|<!--/);
    expect(getErrors(stats)).toEqual([]);
    expect(getWarnings(stats)).toEqual([]);
  });
});
