import path from "path";

import webpack from "webpack";

import MinimizerPlugin from "../src/index";

import { compile, getCompiler, getErrors, readAsset } from "./helpers";

// What v5 configs hold. Each name has to do what its replacement does.
describe("deprecated options", () => {
  const entry = path.resolve(__dirname, "./fixtures/entry.js");
  const custom = (input, sourceMap, options) => ({
    code: `/* ${options.mark} */${Object.values(input)[0]}`,
  });
  const second = (input, sourceMap, options) =>
    custom(input, sourceMap, options);

  /**
   * @param {object} options plugin options
   * @returns {Promise<string>} what `main.js` is minified to
   */
  const minified = async (options) => {
    const compiler = getCompiler({ entry });

    new MinimizerPlugin({ parallel: false, ...options }).apply(compiler);

    const stats = await compile(compiler);

    expect(getErrors(stats)).toEqual([]);

    return readAsset("main.js", compiler, stats);
  };

  const readable = { mangle: false, format: { beautify: true } };
  const terser = {
    implementation: MinimizerPlugin.terserMinimize,
    options: readable,
  };

  it.each([
    ["terserOptions", { terserOptions: readable }, terser],
    ["minimizerOptions", { minimizerOptions: readable }, terser],
    [
      "minimizerOptions over terserOptions",
      { minimizerOptions: readable, terserOptions: {} },
      terser,
    ],
    [
      "minify and terserOptions",
      { minify: MinimizerPlugin.terserMinify, terserOptions: readable },
      terser,
    ],
    [
      "a list of options",
      {
        minify: [custom, { implementation: second }],
        minimizerOptions: [{ mark: 1 }, { mark: 2 }],
      },
      [
        { implementation: custom, options: { mark: 1 } },
        { implementation: second, options: { mark: 2 } },
      ],
    ],
    [
      "a list of options shorter than the minimizers",
      {
        minify: [custom, MinimizerPlugin.terserMinimize],
        minimizerOptions: [{ mark: 1 }],
      },
      [
        { implementation: custom, options: { mark: 1 } },
        MinimizerPlugin.terserMinimize,
      ],
    ],
    [
      "one set of options for a list",
      { minify: [custom, second], minimizerOptions: { mark: 1 } },
      [
        { implementation: custom, options: { mark: 1 } },
        { implementation: second, options: { mark: 1 } },
      ],
    ],
  ])("should read %s", async (name, deprecated, minimizer) => {
    const code = await minified({ minimizer });

    expect(await minified(deprecated)).toBe(code);
    expect(code).not.toBe(await minified({ minimizer: [] }));
  });

  it("should keep to JavaScript and terser", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/css.js"),
    });
    const assets = { "one.css": "a { color: red; }", "two.js": "a  (  )" };

    compiler.hooks.thisCompilation.tap("Test", (compilation) => {
      for (const [name, code] of Object.entries(assets)) {
        compilation.emitAsset(name, new webpack.sources.RawSource(code));
      }
    });

    new MinimizerPlugin({ terserOptions: {} }).apply(compiler);

    const stats = await compile(compiler);

    expect(getErrors(stats)).toEqual([]);
    expect(readAsset("one.css", compiler, stats)).toBe(assets["one.css"]);
    expect(readAsset("two.js", compiler, stats)).toBe("a();");
  });

  it("should read generatorOptions", () => {
    const generate = (input) => ({ code: Object.values(input)[0] });
    const generators = (options) => new MinimizerPlugin(options).generators();
    const options = { quality: 1 };

    expect(generators({ generate, generatorOptions: options })).toEqual(
      generators({ generate: { implementation: generate, options } }),
    );
    expect(
      generators({
        generate: { webp: generate, avif: { implementation: generate } },
        generatorOptions: { avif: options },
      }),
    ).toEqual(
      generators({
        generate: {
          webp: generate,
          avif: { implementation: generate, options },
        },
      }),
    );
  });

  it("should reject a deprecated option set beside its replacement", () => {
    const create = (options) => () => new MinimizerPlugin(options);

    expect(create({ minify: custom, minimizer: custom })).toThrow(
      "Keep `minimizer`",
    );
    expect(create({ minimizer: terser, terserOptions: {} })).toThrow(
      "`terserOptions` are set for the same function. Keep `options`",
    );
    expect(
      create({
        generate: { webp: custom },
        generatorOptions: { avif: {} },
      }),
    ).toThrow("`generatorOptions.avif` names no generator");
  });

  it("should warn once for each", () => {
    const emitWarning = jest.spyOn(process, "emitWarning").mockReturnValue();

    try {
      jest.isolateModules(() => {
        const Plugin = require("../src/index");

        for (let i = 0; i < 2; i++) {
          expect(Plugin.terserMinify).toBe(Plugin.terserMinimize);
          expect(
            new Plugin({ minify: custom, terserOptions: {} }).options.minimizer,
          ).toEqual({ implementation: custom, options: {} });
        }

        expect(new Plugin({ minimizer: custom })).toBeDefined();
      });

      expect(emitWarning.mock.calls).toEqual([
        [
          "`terserMinify` of minimizer-webpack-plugin is deprecated, use `MinimizerPlugin.terserMinimize` instead.",
          "DeprecationWarning",
          "DEP_MINIMIZER_WEBPACK_PLUGIN_TERSER_MINIFY",
        ],
        [
          "`minify` of minimizer-webpack-plugin is deprecated, use `minimizer` instead.",
          "DeprecationWarning",
          "DEP_MINIMIZER_WEBPACK_PLUGIN_MINIFY",
        ],
        [
          "`terserOptions` of minimizer-webpack-plugin is deprecated, use `options` on the minimizer instead.",
          "DeprecationWarning",
          "DEP_MINIMIZER_WEBPACK_PLUGIN_TERSER_OPTIONS",
        ],
      ]);
    } finally {
      emitWarning.mockRestore();
    }
  });
});
