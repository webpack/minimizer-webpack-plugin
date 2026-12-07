import fs from "fs";
import path from "path";

import del from "del";

import MinimizerPlugin from "../src";
import {
  cleanCssMinify,
  cssnanoMinify,
  cssoMinify,
  esbuildMinify,
  esbuildMinifyCss,
  htmlMinifierTerser,
  imageminMinify,
  jsonMinify,
  lightningCssMinify,
  minifyHtmlNode,
  napiRsImageMinify,
  packageVersion,
  sharpMinify,
  svgoMinify,
  swcMinify,
  swcMinifyCss,
  swcMinifyHtml,
  swcMinifyHtmlFragment,
  terserMinify,
  uglifyJsMinify,
} from "../src/utils";

import {
  BrokenCodePlugin,
  compile,
  getCompiler,
  getErrors,
  getWarnings,
  readAsset,
  readsAssets,
} from "./helpers";

describe("minify option", () => {
  it("should work", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/minify/es6.js"),
      output: {
        path: path.resolve(__dirname, "./dist-terser"),
        filename: "[name].js",
        chunkFilename: "[id].[name].js",
      },
    });

    new MinimizerPlugin({
      terserOptions: {
        keep_fnames: true,
        mangle: {
          reserved: ["baz"],
        },
      },
      minify(file, inputSourceMap, minimizerOptions) {
        return require("terser").minify(file, minimizerOptions);
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should work when the "parallel" option is "true"', async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/minify/es6.js"),
      output: {
        path: path.resolve(__dirname, "./dist-terser"),
        filename: "[name].js",
        chunkFilename: "[id].[name].js",
      },
    });

    new MinimizerPlugin({
      parallel: true,
      minify(file, inputSourceMap, minimizerOptions) {
        return require("terser").minify(file, minimizerOptions);
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should work when the "parallel" option is "false"', async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/minify/es6.js"),
      output: {
        path: path.resolve(__dirname, "./dist-terser"),
        filename: "[name].js",
        chunkFilename: "[id].[name].js",
      },
    });

    new MinimizerPlugin({
      parallel: false,
      minify(file, inputSourceMap, minimizerOptions) {
        return require("terser").minify(file, minimizerOptions);
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should throw an error when an error", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/minify/es6.js"),
      output: {
        path: path.resolve(__dirname, "./dist-terser"),
        filename: "[name].js",
        chunkFilename: "[id].[name].js",
      },
    });

    new MinimizerPlugin({
      minify() {
        throw new Error("Error");
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should throw an error when an error when the "parallel" option is "true"', async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/minify/es6.js"),
      output: {
        path: path.resolve(__dirname, "./dist-terser"),
        filename: "[name].js",
        chunkFilename: "[id].[name].js",
      },
    });

    new MinimizerPlugin({
      parallel: true,
      minify: () => {
        throw new Error("Error");
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should throw an error when an error when the "parallel" option is "false"', async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/minify/es6.js"),
      output: {
        path: path.resolve(__dirname, "./dist-terser"),
        filename: "[name].js",
        chunkFilename: "[id].[name].js",
      },
    });

    new MinimizerPlugin({
      parallel: false,
      minify: () => {
        throw new Error("Error");
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should output errors and warning", async () => {
    const compiler = getCompiler();

    new MinimizerPlugin({
      minify: () => ({
        code: "1",
        errors: ["error"],
        warnings: ["warning"],
      }),
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should snapshot with extracting comments", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/minify/es5.js"),
      output: {
        path: path.resolve(__dirname, "./dist-uglify-js"),
        filename: "[name].js",
        chunkFilename: "[id].[name].js",
      },
    });

    new MinimizerPlugin({
      extractComments: true,
      async minify(file) {
        const result = await require("terser").minify(file, {
          mangle: {
            reserved: ["baz"],
          },
        });

        return { ...result, extractedComments: ["/* Foo */"] };
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should write the banner as the minimizer's `formatBanner` says", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/minify/es6.js"),
    });

    const minify = async (input) => ({
      code: `<p>${Object.keys(input)[0]}</p>`,
      extractedComments: ["<!-- @license MIT -->"],
    });

    minify.formatBanner = (banner) => `<!-- ${banner} -->`;

    new MinimizerPlugin({ parallel: false, minify }).apply(compiler);

    const stats = await compile(compiler);

    expect(readAsset("main.js", compiler, stats)).toBe(
      "<!-- For license information please see main.js.LICENSE.txt -->\n<p>main.js</p>",
    );
    expect(readAsset("main.js.LICENSE.txt", compiler, stats)).toBe(
      "<!-- @license MIT -->\n",
    );
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should append the banner where the minimizer's `getBannerPosition` says the end", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/minify/es6.js"),
    });

    const minify = async (input) => ({
      code: `<!doctype html><p>${Object.keys(input)[0]}</p>`,
      extractedComments: ["<!-- @license MIT -->"],
    });

    minify.formatBanner = (banner) => `<!-- ${banner} -->`;
    minify.getBannerPosition = () => "end";

    new MinimizerPlugin({ parallel: false, minify }).apply(compiler);

    const stats = await compile(compiler);

    expect(readAsset("main.js", compiler, stats)).toBe(
      "<!doctype html><p>main.js</p><!-- For license information please see main.js.LICENSE.txt -->",
    );
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should keep the shebang first when the banner goes at the end", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/minify/es6.js"),
    });

    const minify = async () => ({
      code: "#!/usr/bin/env node\nrun()",
      extractedComments: ["/*! @license MIT */"],
    });

    minify.formatBanner = (banner) => `/* ${banner} */`;
    minify.getBannerPosition = () => "end";

    new MinimizerPlugin({ parallel: false, minify }).apply(compiler);

    const stats = await compile(compiler);

    expect(readAsset("main.js", compiler, stats)).toBe(
      "#!/usr/bin/env node\nrun()/* For license information please see main.js.LICENSE.txt */",
    );
  });

  it("should report a banner helper that throws as an error of the asset", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/minify/es6.js"),
      bail: false,
    });

    const minify = async () => ({
      code: "run()",
      extractedComments: ["/*! @license MIT */"],
    });

    minify.formatBanner = () => {
      throw new Error("no banner");
    };

    new MinimizerPlugin({ parallel: false, minify }).apply(compiler);

    const stats = await compile(compiler);

    expect(stats.compilation.errors).toHaveLength(1);
    expect(stats.compilation.errors[0].message).toMatch(
      /main\.js from minimizer-webpack-plugin[\s\S]*no banner/,
    );
  });

  it("should name a chunk apart when only its minimizer's banner helper differs", async () => {
    /**
     * @param {(banner: string) => string} formatBanner the helper
     * @returns {Promise<string[]>} the emitted script names
     */
    const build = async (formatBanner) => {
      const compiler = getCompiler({
        entry: path.resolve(__dirname, "./fixtures/minify/es6.js"),
        output: { filename: "[name].[chunkhash].js" },
      });

      const minify = async () => ({ code: "run()" });

      minify.formatBanner = formatBanner;

      new MinimizerPlugin({ parallel: false, minify }).apply(compiler);

      const stats = await compile(compiler);

      return Object.keys(stats.compilation.assets).filter((name) =>
        name.endsWith(".js"),
      );
    };

    expect(await build((banner) => `/* ${banner} */`)).not.toEqual(
      await build((banner) => `<!-- ${banner} -->`),
    );
  });

  /**
   * A plugin saying `charset` in the info of every script, as webpack says
   * `javascriptModule`.
   * @param {() => string} charset what the info says
   * @returns {import("webpack").WebpackPluginInstance} the plugin
   */
  const markCharset = (charset) => ({
    apply(compiler) {
      compiler.hooks.thisCompilation.tap("markCharset", (compilation) => {
        compilation.hooks.processAssets.tap(
          {
            name: "markCharset",
            stage: compiler.webpack.Compilation.PROCESS_ASSETS_STAGE_ADDITIONAL,
          },
          (assets) => {
            for (const name of Object.keys(assets)) {
              compilation.updateAsset(name, (source) => source, {
                charset: charset(),
              });
            }
          },
        );
      });
    },
  });

  /**
   * A minimizer printing the `charset` option it is handed.
   * @param {Record<string, string>} input the asset
   * @param {import("../src").RawSourceMap | undefined} sourceMap its map
   * @param {import("../src").CustomOptions} options options
   * @returns {Promise<import("../src").MinimizedResult>} the result
   */
  const charsetMinify = async (input, sourceMap, options) => ({
    code: `print(${JSON.stringify(options.charset)})`,
  });

  charsetMinify.getAssetOptions = (info) =>
    typeof info.charset === "undefined" ? undefined : { charset: info.charset };

  for (const parallel of [false, true]) {
    it(`should hand a minimizer the options its \`getAssetOptions\` takes from the asset info when the "parallel" option is "${parallel}"`, async () => {
      const compiler = getCompiler({
        entry: path.resolve(__dirname, "./fixtures/minify/es6.js"),
        plugins: [markCharset(() => "always")],
      });

      new MinimizerPlugin({
        parallel,
        minify: charsetMinify,
      }).apply(compiler);

      const stats = await compile(compiler);

      expect(readAsset("main.js", compiler, stats)).toBe('print("always")');
      expect(getErrors(stats)).toEqual([]);
    });
  }

  it("should keep a minimizer option over what `getAssetOptions` takes from the asset info", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/minify/es6.js"),
      plugins: [markCharset(() => "always")],
    });

    new MinimizerPlugin({
      parallel: false,
      minify: charsetMinify,
      minimizerOptions: { charset: "user" },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readAsset("main.js", compiler, stats)).toBe('print("user")');
  });

  it("should fill a minimizer option left `undefined` from what `getAssetOptions` takes", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/minify/es6.js"),
      plugins: [markCharset(() => "always")],
    });

    new MinimizerPlugin({
      parallel: false,
      minify: charsetMinify,
      minimizerOptions: { charset: undefined },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readAsset("main.js", compiler, stats)).toBe('print("always")');
  });

  it("should keep the `ecma` `getAssetOptions` takes over the one webpack infers", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/minify/es6.js"),
    });

    /**
     * @param {Record<string, string>} input the asset
     * @param {import("../src").RawSourceMap | undefined} sourceMap its map
     * @param {import("../src").CustomOptions} options options
     * @returns {Promise<import("../src").MinimizedResult>} the result
     */
    const ecmaMinify = async (input, sourceMap, options) => ({
      code: `print(${JSON.stringify(options.ecma)})`,
    });

    ecmaMinify.getAssetOptions = () => ({ ecma: 2099 });

    new MinimizerPlugin({ parallel: false, minify: ecmaMinify }).apply(
      compiler,
    );

    const stats = await compile(compiler);

    expect(readAsset("main.js", compiler, stats)).toBe("print(2099)");
  });

  it("should give each asset the options `getAssetOptions` took for it when it returns one shared object", async () => {
    const compiler = getCompiler({
      entry: {
        one: path.resolve(__dirname, "./fixtures/minify/es6.js"),
        two: path.resolve(__dirname, "./fixtures/minify/es6.js"),
      },
    });
    const shared = { charset: "" };

    /**
     * @param {Record<string, string>} input the asset
     * @param {import("../src").RawSourceMap | undefined} sourceMap its map
     * @param {import("../src").CustomOptions} options options
     * @returns {Promise<import("../src").MinimizedResult>} the result
     */
    const sharedMinify = async (input, sourceMap, options) => ({
      code: `print(${JSON.stringify(options.charset)})`,
    });

    sharedMinify.getAssetOptions = () => {
      shared.charset = shared.charset === "first" ? "second" : "first";

      return shared;
    };

    new MinimizerPlugin({ parallel: false, minify: sharedMinify }).apply(
      compiler,
    );

    const stats = await compile(compiler);

    expect(
      [
        readAsset("one.js", compiler, stats),
        readAsset("two.js", compiler, stats),
      ].sort(),
    ).toEqual(['print("first")', 'print("second")']);
  });

  for (const [kind, taken] of [
    ["a RegExp", { comments: /license/ }],
    ["a native function", { keep: Boolean }],
    ["a closure", { comments: () => true }],
    ["a number that is not finite", { level: Number.NaN }],
    ["an array", ["always"]],
  ]) {
    it(`should report \`getAssetOptions\` taking ${kind}, and leave the asset as it is`, async () => {
      const compiler = getCompiler({
        entry: path.resolve(__dirname, "./fixtures/minify/es6.js"),
      });

      /**
       * @returns {Promise<import("../src").MinimizedResult>} the result
       */
      const takingMinify = async () => ({ code: "minified()" });

      takingMinify.getAssetOptions = () => taken;

      new MinimizerPlugin({ parallel: true, minify: takingMinify }).apply(
        compiler,
      );

      const stats = await compile(compiler);

      expect(getErrors(stats)).toEqual([
        expect.stringContaining(
          "`getAssetOptions` must return an object of JSON data",
        ),
      ]);
      expect(readAsset("main.js", compiler, stats)).not.toBe("minified()");
    });
  }

  it("should hand a minimizer nested JSON data `getAssetOptions` takes", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/minify/es6.js"),
    });
    const taken = { levels: [1, null, { deep: true }], charset: "always" };

    /**
     * @param {Record<string, string>} input the asset
     * @param {import("../src").RawSourceMap | undefined} sourceMap its map
     * @param {import("../src").CustomOptions} options options
     * @returns {Promise<import("../src").MinimizedResult>} the result
     */
    const nestedMinify = async (input, sourceMap, options) => ({
      code: `print(${JSON.stringify(options.levels)})`,
    });

    nestedMinify.getAssetOptions = () => taken;

    new MinimizerPlugin({ parallel: true, minify: nestedMinify }).apply(
      compiler,
    );

    const stats = await compile(compiler);

    expect(getErrors(stats)).toEqual([]);
    expect(readAsset("main.js", compiler, stats)).toBe(
      'print([1,null,{"deep":true}])',
    );
  });

  it("should report a `getAssetOptions` that throws, and leave the asset as it is", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/minify/es6.js"),
    });

    /**
     * @returns {Promise<import("../src").MinimizedResult>} the result
     */
    const throwingMinify = async () => ({ code: "minified()" });

    throwingMinify.getAssetOptions = () => {
      throw new Error("cannot read the info");
    };

    new MinimizerPlugin({ parallel: false, minify: throwingMinify }).apply(
      compiler,
    );

    const stats = await compile(compiler);

    expect(getErrors(stats)).toEqual([
      expect.stringContaining("cannot read the info"),
    ]);
    expect(readAsset("main.js", compiler, stats)).not.toBe("minified()");
  });

  it("should minify a cached asset again when only what `getAssetOptions` takes from its info changes", async () => {
    let charset = "auto";
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/minify/es6.js"),
      cache: { type: "memory" },
      plugins: [markCharset(() => charset)],
    });

    new MinimizerPlugin({ parallel: false, minify: charsetMinify }).apply(
      compiler,
    );

    expect(readAsset("main.js", compiler, await compile(compiler))).toBe(
      'print("auto")',
    );

    charset = "always";

    expect(readAsset("main.js", compiler, await compile(compiler))).toBe(
      'print("always")',
    );
  });

  it("should take a cached asset whose `getAssetOptions` options are unchanged from the cache", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/minify/es6.js"),
      cache: { type: "memory" },
      plugins: [markCharset(() => "always")],
    });
    let calls = 0;

    /**
     * @param {Record<string, string>} input the asset
     * @param {import("../src").RawSourceMap | undefined} sourceMap its map
     * @param {import("../src").CustomOptions} options options
     * @returns {Promise<import("../src").MinimizedResult>} the result
     */
    const countingMinify = async (input, sourceMap, options) => {
      calls += 1;

      return charsetMinify(input, sourceMap, options);
    };

    countingMinify.getAssetOptions = charsetMinify.getAssetOptions;

    new MinimizerPlugin({ parallel: false, minify: countingMinify }).apply(
      compiler,
    );

    await compile(compiler);

    expect(readAsset("main.js", compiler, await compile(compiler))).toBe(
      'print("always")',
    );
    expect(calls).toBe(1);
  });

  it("should work with source maps", async () => {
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
      minify(file, sourceMap) {
        const terserOption = {
          mangle: {
            reserved: ["baz"],
          },
        };

        if (sourceMap) {
          terserOption.sourceMap = {
            content: sourceMap,
          };
        }

        return require("terser").minify(file, terserOption);
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should work with "uglify-js" minimizer', async () => {
    const compiler = getCompiler({
      target: ["es5", "web"],
      entry: path.resolve(__dirname, "./fixtures/minify/es5.js"),
      output: {
        path: path.resolve(__dirname, "./dist-uglify-js"),
        filename: "[name].js",
        chunkFilename: "[id].[name].js",
      },
    });

    new MinimizerPlugin({
      minify(file) {
        return require("uglify-js").minify(file, {
          mangle: {
            reserved: ["baz"],
          },
        });
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should work with "terser" minimizer', async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/minify/es6.js"),
      output: {
        path: path.resolve(__dirname, "./dist-terser"),
        filename: "[name].js",
        chunkFilename: "[id].[name].js",
      },
    });

    new MinimizerPlugin({
      minify(file) {
        return require("terser").minify(file, {
          mangle: {
            reserved: ["baz"],
          },
        });
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work with custom minimize function and support warnings and errors", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/minify/es6.js"),
      output: {
        path: path.resolve(__dirname, "./dist-terser"),
        filename: "[name].js",
        chunkFilename: "[id].[name].js",
      },
    });

    new MinimizerPlugin({
      minify(file) {
        const isOldNodeJs = process.version.match(/^v(\d+)/)[1] === "10";
        const [[, code]] = Object.entries(file);

        return {
          code,
          warnings: [
            isOldNodeJs
              ? new Error("Warning 1").toString()
              : new Error("Warning 1"),
            "Warnings 2",
          ],
          errors: [
            isOldNodeJs ? "Error 1" : new Error("Error 1"),
            "Error 2",
            { message: "Error 3" },
            { message: "Error 4", filename: "foo.js" },
            { message: "Error 5", filename: "foo.js", line: 0, col: 0 },
            { message: "Error 6", filename: "foo.js", line: 1, col: 1 },
          ],
        };
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work using when the `minify` option is `terserMinify`", async () => {
    const compiler = getCompiler();

    new MinimizerPlugin({
      minify: MinimizerPlugin.terserMinify,
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work using when the `minify` option is `terserMinify` and generate source maps", async () => {
    const compiler = getCompiler({ devtool: "source-map" });

    new MinimizerPlugin({
      minify: MinimizerPlugin.terserMinify,
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work using when the `minify` option is `terserMinify` and allows to set `terser` options", async () => {
    const compiler = getCompiler();

    new MinimizerPlugin({
      minify: MinimizerPlugin.terserMinify,
      terserOptions: {
        mangle: false,
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work using when the `minify` option is `terserMinify` and ECMA modules output", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/entry.mjs"),
      output: {
        library: {
          type: "module",
        },
        pathinfo: false,
        filename: "[name].js",
        chunkFilename: "[id].[name].js",
      },
      experiments: {
        outputModule: true,
      },
    });

    new MinimizerPlugin({
      minify: MinimizerPlugin.terserMinify,
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work using when the `minify` option is `terserMinify` and output errors", async () => {
    const compiler = getCompiler();

    new BrokenCodePlugin().apply(compiler);

    new MinimizerPlugin({
      minify: MinimizerPlugin.terserMinify,
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work using when the `minify` option is `terserMinify` and extract comments by default", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/comments.js"),
    });

    new MinimizerPlugin({
      minify: MinimizerPlugin.terserMinify,
      extractComments: true,
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work using when the `minify` option is `terserMinify` and keep legal comments when extract comments is disabled", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/comments.js"),
    });

    new MinimizerPlugin({
      minify: MinimizerPlugin.terserMinify,
      extractComments: false,
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work using when the `minify` option is `terserMinify` and allows to disable `compress` options", async () => {
    const compiler = getCompiler();

    new MinimizerPlugin({
      minify: MinimizerPlugin.terserMinify,
      terserOptions: {
        compress: false,
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work using when the `minify` option is `uglifyJsMinify`", async () => {
    const compiler = getCompiler({
      target: ["web", "es5"],
    });

    new MinimizerPlugin({
      minify: MinimizerPlugin.uglifyJsMinify,
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work using when the `minify` option is `uglifyJsMinify` and generate source maps", async () => {
    const compiler = getCompiler({
      devtool: "source-map",
      target: ["web", "es5"],
    });

    new MinimizerPlugin({
      minify: MinimizerPlugin.uglifyJsMinify,
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work using when the `minify` option is `uglifyJsMinify` and allows to set `uglify-js` options", async () => {
    const compiler = getCompiler({
      target: ["web", "es5"],
    });

    new MinimizerPlugin({
      minify: MinimizerPlugin.uglifyJsMinify,
      terserOptions: {
        mangle: false,
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  // `uglify-js` doesn't support ECMA modules

  it("should work using when the `minify` option is `uglifyJsMinify` and output errors", async () => {
    const compiler = getCompiler({
      target: ["web", "es5"],
      bail: false,
    });

    new BrokenCodePlugin().apply(compiler);

    new MinimizerPlugin({
      minify: MinimizerPlugin.uglifyJsMinify,
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work using when the `minify` option is `uglifyJsMinify` and output warnings", async () => {
    const compiler = getCompiler({
      target: ["web", "es6"],
    });

    new MinimizerPlugin({
      minify: MinimizerPlugin.uglifyJsMinify,
      terserOptions: {
        warnings: true,
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work using when the `minify` option is `uglifyJsMinify` and extract comments by default", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/comments.js"),
      target: ["web", "es5"],
    });

    new MinimizerPlugin({
      minify: MinimizerPlugin.uglifyJsMinify,
      extractComments: true,
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work using when the `minify` option is `uglifyJsMinify` and keep legal comments when extract comments is disabled", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/comments.js"),
      target: ["web", "es5"],
    });

    new MinimizerPlugin({
      minify: MinimizerPlugin.uglifyJsMinify,
      extractComments: false,
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work using when the `minify` option is `swcMinify`", async () => {
    const compiler = getCompiler();

    new MinimizerPlugin({
      minify: MinimizerPlugin.swcMinify,
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work using when the `minify` option is `swcMinify` and generate source maps", async () => {
    const compiler = getCompiler({ devtool: "source-map" });

    new MinimizerPlugin({
      minify: MinimizerPlugin.swcMinify,
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work using when the `minify` option is `swcMinify` and allows to set `swc` options", async () => {
    const compiler = getCompiler();

    new MinimizerPlugin({
      minify: MinimizerPlugin.swcMinify,
      terserOptions: {
        mangle: false,
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work using when the `minify` option is `swcMinify` and ECMA modules output", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/entry.mjs"),
      output: {
        library: {
          type: "module",
        },
        pathinfo: false,
        filename: "[name].js",
        chunkFilename: "[id].[name].js",
      },
      experiments: {
        outputModule: true,
      },
    });

    new MinimizerPlugin({
      minify: MinimizerPlugin.swcMinify,
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work using when the `minify` option is `swcMinify` and output errors", async () => {
    const compiler = getCompiler({
      target: ["web", "es5"],
      bail: false,
    });

    new BrokenCodePlugin().apply(compiler);

    new MinimizerPlugin({
      minify: MinimizerPlugin.swcMinify,
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(
      getErrors(stats).map((item) => item.replace(" [GenericFailure]", "")),
    ).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work using when the `minify` option is `swcMinify` and extract comments by default", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/comments.js"),
    });

    new MinimizerPlugin({
      minify: MinimizerPlugin.swcMinify,
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(stats.compilation.errors).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work using when the `minify` option is `swcMinify` and extract comments using object options", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/comments.js"),
    });

    new MinimizerPlugin({
      minify: MinimizerPlugin.swcMinify,
      extractComments: {
        condition: "all",
        filename: "licenses.txt",
        banner: "For license information please see licenses.txt",
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work using when the `minify` option is `swcMinify` and keep legal comments when extract comments is disabled", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/comments.js"),
    });

    new MinimizerPlugin({
      minify: MinimizerPlugin.swcMinify,
      extractComments: /moon/,
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should report an error when the `extractComments` option for `swcMinify` uses a function condition", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/comments.js"),
      bail: false,
    });

    new MinimizerPlugin({
      minify: MinimizerPlugin.swcMinify,
      parallel: false,
      extractComments: {
        condition: () => true,
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work using when the `minify` option is `esbuildMinify`", async () => {
    const compiler = getCompiler();

    new MinimizerPlugin({
      minify: MinimizerPlugin.esbuildMinify,
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work using when the `minify` option is `esbuildMinify` and generate source maps", async () => {
    const compiler = getCompiler({ devtool: "source-map" });

    new MinimizerPlugin({
      minify: MinimizerPlugin.esbuildMinify,
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(stats.compilation.errors).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work using when the `minify` option is `esbuildMinify` and allows to set `esbuild` options", async () => {
    const compiler = getCompiler();

    new MinimizerPlugin({
      minify: MinimizerPlugin.esbuildMinify,
      terserOptions: {
        minify: false,
        minifyWhitespace: true,
        minifyIdentifiers: false,
        minifySyntax: true,
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work using when the `minify` option is `esbuildMinify` and ECMA modules output", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/entry.mjs"),
      output: {
        library: {
          type: "module",
        },
        pathinfo: false,
        filename: "[name].js",
        chunkFilename: "[id].[name].js",
      },
      experiments: {
        outputModule: true,
      },
    });

    new MinimizerPlugin({
      minify: MinimizerPlugin.esbuildMinify,
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work using when the `minify` option is `esbuildMinify` and output errors", async () => {
    const compiler = getCompiler();

    new BrokenCodePlugin().apply(compiler);

    new MinimizerPlugin({
      minify: MinimizerPlugin.esbuildMinify,
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work using when the `minify` option is `jsonMinify`", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/json.js"),
    });

    new MinimizerPlugin().apply(compiler);
    new MinimizerPlugin({
      test: /\.json$/i,
      minify: MinimizerPlugin.jsonMinify,
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work using when the `minify` option is `jsonMinify` and allows to set `JSON.stringify` options", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/json.js"),
    });

    new MinimizerPlugin().apply(compiler);
    new MinimizerPlugin({
      test: /\.json$/i,
      minify: MinimizerPlugin.jsonMinify,
      terserOptions: { space: 4, replacer: null },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work using when the `minify` option is `jsonMinify` and output errors", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/json-error.js"),
    });

    new MinimizerPlugin().apply(compiler);
    new MinimizerPlugin({
      test: /\.json$/i,
      minify: MinimizerPlugin.jsonMinify,
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(stats.compilation.errors[0].message).toContain("Unexpected token");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  // Due `esbuild` doesn't support extract comments we keep legal comments by default
  it("should work using when the `minify` option is `esbuildMinify` and keep legal comments when extract comments is disabled", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/comments.js"),
    });

    new MinimizerPlugin({
      minify: MinimizerPlugin.esbuildMinify,
      terserOptions: {
        legalComments: "inline",
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work using when the `minify` option is `esbuildMinify` and output well formatted warnings", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/warning.js"),
    });

    new MinimizerPlugin({
      minify: MinimizerPlugin.esbuildMinify,
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work when `minify` is an array of functions", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/minify/es6.js"),
      output: {
        path: path.resolve(__dirname, "./dist-terser"),
        filename: "[name].js",
        chunkFilename: "[id].[name].js",
      },
    });

    new MinimizerPlugin({
      minify: [
        (file, sourceMap, minimizerOptions) =>
          require("terser").minify(file, minimizerOptions),
        async (file) => {
          const [code] = Object.values(file);

          return { code: `${code}\n/* Appended by second minimizer */` };
        },
      ],
      terserOptions: {
        mangle: false,
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work when `minify` and `terserOptions` are both arrays", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/minify/es6.js"),
      output: {
        path: path.resolve(__dirname, "./dist-terser"),
        filename: "[name].js",
        chunkFilename: "[id].[name].js",
      },
    });

    new MinimizerPlugin({
      minify: [
        (file, sourceMap, minimizerOptions) =>
          require("terser").minify(file, minimizerOptions),
        (file, sourceMap, minimizerOptions) =>
          require("terser").minify(file, minimizerOptions),
      ],
      terserOptions: [
        { mangle: false },
        { mangle: true, compress: { passes: 2 } },
      ],
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should merge warnings and errors from all minimizers in an array", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/minify/es6.js"),
    });

    new MinimizerPlugin({
      parallel: false,
      minify: [
        async (file) => ({
          code: Object.values(file)[0],
          warnings: ["warning from first"],
          errors: ["error from first"],
        }),
        async (file) => ({
          code: Object.values(file)[0],
          warnings: ["warning from second"],
          errors: ["error from second"],
        }),
      ],
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should error when the minimizer returns only warnings (no code)", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/minify/es6.js"),
    });

    new MinimizerPlugin({
      parallel: false,
      minify: async () => ({ warnings: ["just a warning, no code"] }),
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should error when the minimizer returns only extracted comments (no code)", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/minify/es6.js"),
    });

    new MinimizerPlugin({
      parallel: false,
      minify: async () => ({
        extractedComments: ["/*! @license from no-code minimizer */"],
      }),
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should carry the last good code forward when a step in the array returns no code", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/minify/es6.js"),
    });

    new MinimizerPlugin({
      parallel: false,
      minify: [
        (file, sourceMap, minimizerOptions) =>
          require("terser").minify(file, minimizerOptions),
        // Middle step returns only a warning - next step must get the previous code
        async () => ({ warnings: ["middle step did nothing"] }),
        async (file) => {
          const [code] = Object.values(file);

          return { code: `${code}\n/* Appended after skipped middle step */` };
        },
      ],
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work using when the `minify` option is `htmlMinifierTerser`", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/html.js"),
    });

    new MinimizerPlugin().apply(compiler);
    new MinimizerPlugin({
      test: /\.html(\?.*)?$/i,
      minify: MinimizerPlugin.htmlMinifierTerser,
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work using when the `minify` option is `htmlMinifierTerser` and allows to set `html-minifier-terser` options", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/html.js"),
    });

    new MinimizerPlugin().apply(compiler);
    new MinimizerPlugin({
      test: /\.html(\?.*)?$/i,
      minify: MinimizerPlugin.htmlMinifierTerser,
      minimizerOptions: {
        collapseWhitespace: false,
        removeComments: false,
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should work using when the `minify` option is `htmlMinifierTerser` and the "parallel" option is "true"', async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/html.js"),
    });

    new MinimizerPlugin().apply(compiler);
    new MinimizerPlugin({
      test: /\.html(\?.*)?$/i,
      minify: MinimizerPlugin.htmlMinifierTerser,
      parallel: true,
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should work using when the `minify` option is `htmlMinifierTerser` and the "parallel" option is "false"', async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/html.js"),
    });

    new MinimizerPlugin().apply(compiler);
    new MinimizerPlugin({
      test: /\.html(\?.*)?$/i,
      minify: MinimizerPlugin.htmlMinifierTerser,
      parallel: false,
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work using when the `minify` option is `minifyHtmlNode`", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/html.js"),
    });

    new MinimizerPlugin().apply(compiler);
    new MinimizerPlugin({
      test: /\.html(\?.*)?$/i,
      minify: MinimizerPlugin.minifyHtmlNode,
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work using when the `minify` option is `minifyHtmlNode` and allows to set `@minify-html/node` options", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/html.js"),
    });

    new MinimizerPlugin().apply(compiler);
    new MinimizerPlugin({
      test: /\.html(\?.*)?$/i,
      minify: MinimizerPlugin.minifyHtmlNode,
      minimizerOptions: {
        keep_comments: true,
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work when `minify` is an array of functions using `htmlMinifierTerser`", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/html.js"),
    });

    new MinimizerPlugin().apply(compiler);
    new MinimizerPlugin({
      test: /\.html(\?.*)?$/i,
      minify: [
        MinimizerPlugin.htmlMinifierTerser,
        // Second pass: pass-through that asserts the previous minimizer
        // produced a string we can keep working with.
        (data) => {
          const [[, code]] = Object.entries(data);

          return { code };
        },
      ],
      minimizerOptions: [
        { collapseWhitespace: true, removeComments: true },
        {},
      ],
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work when `minify` is an array of functions and dispatches by `filter`", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/html.js"),
    });

    new MinimizerPlugin({
      test: /\.(?:[cm]?js|html?)(\?.*)?$/i,
      minify: [
        MinimizerPlugin.terserMinify,
        MinimizerPlugin.htmlMinifierTerser,
      ],
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should skip assets when the only minimizer's `filter` returns `false`", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/minify/es6.js"),
      output: {
        path: path.resolve(__dirname, "./dist-terser"),
        filename: "[name].js",
        chunkFilename: "[id].[name].js",
      },
    });

    const minify = (file) => {
      const [[, code]] = Object.entries(file);

      return { code: `/* minified */${code}` };
    };

    minify.filter = () => false;

    new MinimizerPlugin({
      parallel: false,
      minify,
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should treat a `filter` returning `undefined` as accept", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/minify/es6.js"),
      output: {
        path: path.resolve(__dirname, "./dist-terser"),
        filename: "[name].js",
        chunkFilename: "[id].[name].js",
      },
    });

    const minify = (file) => {
      const [[, code]] = Object.entries(file);

      return { code: `/* undef-filter */${code}` };
    };

    minify.filter = () => undefined;

    new MinimizerPlugin({
      parallel: false,
      minify,
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should skip assets when every minimizer in the `minify` array rejects them via `filter`", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/minify/es6.js"),
      output: {
        path: path.resolve(__dirname, "./dist-terser"),
        filename: "[name].js",
        chunkFilename: "[id].[name].js",
      },
    });

    const cssOnly = (file) => {
      const [[, code]] = Object.entries(file);

      return { code: `/* css */${code}` };
    };

    cssOnly.filter = (name) => /\.css(\?.*)?$/i.test(name);

    const htmlOnly = (file) => {
      const [[, code]] = Object.entries(file);

      return { code: `/* html */${code}` };
    };

    htmlOnly.filter = (name) => /\.html?(\?.*)?$/i.test(name);

    new MinimizerPlugin({
      parallel: false,
      minify: [cssOnly, htmlOnly],
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should pass an empty source content on to the next minimizer", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/entry.js"),
      devtool: "source-map",
    });

    let received;

    new MinimizerPlugin({
      parallel: false,
      minify: [
        (file) => ({
          code: Object.values(file)[0],
          map: {
            version: 3,
            sources: ["inlined-empty.js"],
            sourcesContent: [""],
            names: [],
            mappings: "AAAA",
          },
        }),
        (file, sourceMap) => {
          received = sourceMap;

          return { code: Object.values(file)[0] };
        },
      ],
    }).apply(compiler);

    const stats = await compile(compiler);

    // An empty file has content — `""` — and that is a different answer from
    // the absent one that sends a consumer off to fetch the file itself.
    expect(received.sources).toEqual(["inlined-empty.js"]);
    expect(received.sourcesContent).toEqual([""]);
    expect(getErrors(stats)).toEqual([]);
  });

  it("should keep a map without mappings on to the next minimizer", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/entry.js"),
      devtool: "source-map",
    });

    let received;

    new MinimizerPlugin({
      parallel: false,
      minify: [
        () => ({
          code: "",
          map: {
            version: 3,
            file: "main.js",
            sources: ["main.js"],
            names: [],
            mappings: "",
          },
        }),
        (file, sourceMap) => {
          received = sourceMap;

          return { code: Object.values(file)[0] };
        },
      ],
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(received.file).toBe("main.js");
    expect(received.mappings).toBe("");
    expect(getErrors(stats)).toEqual([]);
  });

  it("should encode decoded mappings even when nothing composes", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/entry.js"),
      devtool: "source-map",
    });

    let received;

    new MinimizerPlugin({
      parallel: false,
      minify: [
        // Decoded and empty: composing it with the input map gives no map.
        () => ({
          code: "",
          map: {
            version: 3,
            file: "main.js",
            sources: ["main.js"],
            names: [],
            mappings: /** @type {EXPECTED_ANY} */ ([]),
          },
        }),
        (file, sourceMap) => {
          received = sourceMap;

          return { code: Object.values(file)[0] };
        },
      ],
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(received.mappings).toBe("");
    expect(getErrors(stats)).toEqual([]);
  });

  it("should encode decoded mappings when there is no map to compose with", async () => {
    const { minify } = require("../src/minify");

    const result = await minify(
      /** @type {EXPECTED_ANY} */ ({
        name: "main.js",
        input: "a",
        inputSourceMap: undefined,
        minimizer: {
          implementation: () => ({
            code: "a",
            map: {
              version: 3,
              sources: ["main.js"],
              names: [],
              mappings: [[[0, 0, 0, 0]]],
            },
          }),
        },
      }),
    );

    expect(result.map.mappings).toBe("AAAA");
  });
});

/**
 * Stands in for a real minimizer: what is under test is which assets are
 * offered, not what any minimizer makes of them. Self-contained, so it survives
 * being serialized into the worker, and free of any dependency the legacy Node
 * rows cannot load.
 * @returns {Promise<{ code: string }>} a fixed, shorter result
 */
const shorten = async () => ({ code: "min" });

const MINIFIED = 3;

// `output.assetModuleFilename` is `[hash][ext][query][fragment]` by default, so
// an asset imported with a query carries it in its emitted name. A rule naming
// the file has to accept it anyway.

/**
 * @param {object} options plugin options
 * @param {string=} assetModuleFilename asset name template
 * @returns {Promise<{ names: string[], sizes: { [name: string]: number } }>} what was emitted
 */
async function build(options, assetModuleFilename = "[name][ext][query]") {
  const compiler = getCompiler({
    entry: path.resolve(__dirname, "./fixtures/query-asset.js"),
    output: {
      pathinfo: false,
      path: path.resolve(__dirname, "dist"),
      filename: "[name].js",
      assetModuleFilename,
    },
    module: {
      rules: [{ test: /\.svg$/i, type: "asset/resource" }],
    },
  });

  new MinimizerPlugin(options).apply(compiler);

  const stats = await compile(compiler);

  expect(getErrors(stats)).toEqual([]);
  expect(getWarnings(stats)).toEqual([]);

  const assets = stats
    .toJson({ all: false, assets: true })
    .assets.filter((asset) => !asset.name.endsWith(".js"));

  /** @type {{ [name: string]: number }} */
  const sizes = {};

  for (const asset of assets) {
    sizes[asset.name] = asset.size;
  }

  return { names: assets.map((asset) => asset.name), sizes };
}

const ORIGINAL = 302;

describe("a query in the asset name", () => {
  it("should be carried by the emitted name", async () => {
    const { names } = await build({
      test: /\.nothing$/,
      minify: shorten,
    });

    expect(names).toEqual(["image.svg?v=2"]);
  });

  it("should not stop a `test` that names only the file", async () => {
    const { sizes } = await build({
      // Without the fix this matches nothing: the name ends in `?v=2`.
      test: /\.svg$/i,
      minify: shorten,
    });

    expect(sizes["image.svg?v=2"]).toBe(MINIFIED);
  });

  it("should still accept a `test` written for the query form", async () => {
    const { sizes } = await build({
      test: /\.svg(\?.*)?$/i,
      minify: shorten,
    });

    expect(sizes["image.svg?v=2"]).toBe(MINIFIED);
  });

  it("should let a `test` name the query itself", async () => {
    const { sizes } = await build({
      test: /\?v=2$/,
      minify: shorten,
    });

    expect(sizes["image.svg?v=2"]).toBe(MINIFIED);
  });

  it.each([
    ["names only the file", /\.svg$/i],
    ["names the query form", /\.svg(\?.*)?$/i],
    ["names the query itself", /\?v=2$/],
  ])("should honour an `exclude` that %s", async (_name, exclude) => {
    const { sizes } = await build({
      test: /\.svg(\?.*)?$/i,
      exclude,
      minify: shorten,
    });

    expect(sizes["image.svg?v=2"]).toBe(ORIGINAL);
  });

  it("should honour an `include` that names only the file", async () => {
    const { sizes } = await build({
      test: /\.svg(\?.*)?$/i,
      include: /image\.svg$/i,
      minify: shorten,
    });

    expect(sizes["image.svg?v=2"]).toBe(MINIFIED);
  });

  it("should not minify an asset no `include` accepts", async () => {
    const { sizes } = await build({
      test: /\.svg(\?.*)?$/i,
      include: /somewhere-else/,
      minify: shorten,
    });

    expect(sizes["image.svg?v=2"]).toBe(ORIGINAL);
  });

  it("should read the extension past a fragment as well", async () => {
    const { names, sizes } = await build(
      { test: /\.svg$/i, minify: shorten },
      "[name][ext][query][fragment]",
    );

    expect(names).toEqual(["image.svg?v=2"]);
    expect(sizes["image.svg?v=2"]).toBe(MINIFIED);
  });
});

const MINIMIZERS = {
  cleanCssMinify,
  cssnanoMinify,
  cssoMinify,
  esbuildMinify,
  esbuildMinifyCss,
  htmlMinifierTerser,
  imageminMinify,
  jsonMinify,
  lightningCssMinify,
  minifyHtmlNode,
  napiRsImageMinify,
  sharpMinify,
  svgoMinify,
  swcMinify,
  swcMinifyCss,
  swcMinifyHtml,
  swcMinifyHtmlFragment,
  terserMinify,
  uglifyJsMinify,
};

describe("packageVersion", () => {
  it("should report what a package's own `package.json` says", () => {
    const installed = JSON.parse(
      fs.readFileSync(
        path.resolve(__dirname, "../node_modules/terser/package.json"),
        "utf8",
      ),
    );

    expect(packageVersion("terser")).toBe(installed.version);
  });

  it("should report nothing for a package that is not installed", () => {
    expect(packageVersion("no-such-package-anywhere")).toBeUndefined();
  });

  it("should report nothing when no `package.json` above the entry names it", () => {
    // A core module resolves to its own name, so the walk runs out at the root.
    expect(packageVersion("path")).toBeUndefined();
  });
});

describe("getMinimizerVersion", () => {
  it.each(Object.keys(MINIMIZERS))(
    "should report a version or nothing for %s, never throwing",
    (name) => {
      const version = MINIMIZERS[name].getMinimizerVersion();

      if (typeof version !== "undefined") {
        expect(version).toMatch(/^\d+\.\d+\.\d+/);
      }
    },
  );
});

describe("minify option written as an object", () => {
  /**
   * @returns {EXPECTED_ANY} a minimizer that records the options it was handed
   */
  function recorder() {
    /**
     * @param {{ [file: string]: string }} input input
     * @param {undefined} sourceMap source map
     * @param {{ tag?: string }} minimizerOptions the options it was handed
     * @returns {{ code: string }} the minified result
     */
    function minimize(input, sourceMap, minimizerOptions) {
      const [[, code]] = Object.entries(input);

      minimize.saw = minimizerOptions;

      return { code };
    }

    minimize.supportsWorker = () => false;
    minimize.saw = undefined;

    return minimize;
  }

  it("should take a minimizer's options from `minify` itself", async () => {
    const first = recorder();
    const compiler = getCompiler();

    new MinimizerPlugin({
      minify: { implementation: first, options: { tag: "from-minify" } },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(getErrors(stats)).toEqual([]);
    expect(first.saw.tag).toBe("from-minify");
  });

  it("should give each minimizer in an array its own options", async () => {
    const first = recorder();
    const second = recorder();
    const compiler = getCompiler();

    new MinimizerPlugin({
      minify: [
        { implementation: first, options: { tag: "first" } },
        { implementation: second, options: { tag: "second" } },
      ],
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(getErrors(stats)).toEqual([]);
    expect(first.saw.tag).toBe("first");
    expect(second.saw.tag).toBe("second");
  });

  it("should mix minimizers written both ways in one array", async () => {
    const plain = recorder();
    const described = recorder();
    const compiler = getCompiler();

    new MinimizerPlugin({
      minify: [plain, { implementation: described }],
      // Positional, and a descriptor that names no options of its own still
      // reads the entry at its index.
      minimizerOptions: [{ tag: "first" }, { tag: "second" }],
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(getErrors(stats)).toEqual([]);
    expect(plain.saw.tag).toBe("first");
    expect(described.saw.tag).toBe("second");
  });

  /**
   * @returns {EXPECTED_ANY} a minimizer that records the assets it was handed
   */
  function watcher() {
    /**
     * @param {{ [file: string]: string }} input input
     * @param {undefined} sourceMap source map
     * @param {{ tag?: string }} minimizerOptions the options it was handed
     * @returns {{ code: string }} the minified result
     */
    function minimize(input, sourceMap, minimizerOptions) {
      const [[name, code]] = Object.entries(input);

      minimize.seen.push(`${name}:${minimizerOptions.tag}`);

      return { code };
    }

    minimize.supportsWorker = () => false;
    minimize.seen = [];

    return minimize;
  }

  /**
   * @returns {import("webpack").Compiler} a compiler emitting `one.js` and `two.js`
   */
  function twoAssets() {
    return getCompiler({
      entry: {
        one: path.resolve(__dirname, "./fixtures/minify/es6.js"),
        two: path.resolve(__dirname, "./fixtures/minify/es6.js"),
      },
    });
  }

  it("should offer a minimizer only what its own `filter` accepts", async () => {
    const only = watcher();
    const compiler = twoAssets();

    new MinimizerPlugin({
      minify: {
        implementation: only,
        options: { tag: "one" },
        filter: (name) => name === "one.js",
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(getErrors(stats)).toEqual([]);
    expect(only.seen).toEqual(["one.js:one"]);
  });

  it("should run one minimizer twice, each entry filtered and configured on its own", async () => {
    const shared = watcher();
    const compiler = twoAssets();

    // The reason `filter` is a field rather than only a property on the
    // function: two entries of the same minimizer cannot each carry their own.
    new MinimizerPlugin({
      minify: [
        {
          implementation: shared,
          options: { tag: "first" },
          filter: (name) => name === "one.js",
        },
        {
          implementation: shared,
          options: { tag: "second" },
          filter: (name) => name === "two.js",
        },
      ],
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(getErrors(stats)).toEqual([]);
    expect(shared.seen.sort()).toEqual(["one.js:first", "two.js:second"]);
  });

  it("should let the `filter` in `minify` answer for one the function carries", async () => {
    const declining = watcher();

    declining.filter = () => false;

    const compiler = twoAssets();

    new MinimizerPlugin({
      minify: {
        implementation: declining,
        options: { tag: "asked" },
        filter: (name) => name === "two.js",
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(getErrors(stats)).toEqual([]);
    expect(declining.seen).toEqual(["two.js:asked"]);
  });

  it("should fall back to the `filter` the function carries", async () => {
    const own = watcher();

    own.filter = (name) => name === "one.js";

    const compiler = twoAssets();

    new MinimizerPlugin({
      minify: { implementation: own, options: { tag: "own" } },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(getErrors(stats)).toEqual([]);
    expect(own.seen).toEqual(["one.js:own"]);
  });

  it("should still take them from the deprecated `minimizerOptions`", async () => {
    const first = recorder();
    const compiler = getCompiler();

    new MinimizerPlugin({
      minify: { implementation: first },
      minimizerOptions: { tag: "from-minimizer-options" },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(getErrors(stats)).toEqual([]);
    expect(first.saw.tag).toBe("from-minimizer-options");
  });

  it("should reject a minimizer written as an object holding several", () => {
    const first = recorder();
    const second = recorder();

    expect(() =>
      getCompiler({
        plugins: [
          new MinimizerPlugin({
            // Several minimizers are an array of objects, not one object
            // holding two lists that have to line up.
            minify: { implementation: [first, second] },
          }),
        ],
      }),
    ).toThrow(/should be an instance of function/);
  });

  it("should reject options given in both places for one minimizer", () => {
    const first = recorder();

    expect(() =>
      getCompiler({
        plugins: [
          new MinimizerPlugin({
            minify: { implementation: first, options: { tag: "a" } },
            minimizerOptions: { tag: "b" },
          }),
        ],
      }),
    ).toThrow(/`minify` sets its own `options`/);
  });

  it("should emit the same file wherever the minimizer's module sits", async () => {
    const roots = path.resolve(__dirname, "./helpers/dist/checkouts");
    const minimizer =
      "module.exports = (input) => ({ code: Object.values(input)[0] });\n";
    const entry = 'export default "one";\n';

    /**
     * @param {string} root a checkout of the same two files
     * @param {string} named how the minimizer's module is spelled
     * @returns {Promise<string[]>} the names it emitted
     */
    const namesFrom = async (root, named = "mini.js") => {
      const context = path.join(roots, root, "src");

      fs.mkdirSync(context, { recursive: true });
      fs.writeFileSync(path.join(roots, root, "mini.js"), minimizer);
      fs.writeFileSync(path.join(context, "entry.js"), entry);

      const compiler = getCompiler({
        context,
        entry: "./entry.js",
        output: {
          path: path.resolve(__dirname, "./dist-terser"),
          filename: "[name].[fullhash].js",
        },
      });

      new MinimizerPlugin({
        minify: path.join(roots, root, named),
      }).apply(compiler);

      return Object.keys((await compile(compiler)).compilation.assets);
    };

    // The same minimizer, in the same place relative to the build, under two
    // different roots: what is emitted cannot vary with where the checkout is.
    expect(await namesFrom("one")).toStrictEqual(await namesFrom("two"));

    // And one module named two ways is still one module, which only the file
    // `require` would reach says.
    expect(await namesFrom("one", "mini")).toStrictEqual(
      await namesFrom("one", "mini.js"),
    );

    await del(roots);
  });
});
