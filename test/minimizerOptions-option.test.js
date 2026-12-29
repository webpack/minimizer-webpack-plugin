import path from "node:path";

import MinimizerPlugin from "../src/index";
import { getEcmaVersion } from "../src/utils";

import {
  compile,
  getCompiler,
  getErrors,
  getWarnings,
  readAsset,
  readsAssets,
} from "./helpers";

// An ES module output is not wrapped, so its top-level names are terser's to
// mangle — which is what the `module` option decides.
function getEsmCompiler() {
  return getCompiler({
    entry: path.resolve(__dirname, "./fixtures/entry.mjs"),
    output: {
      filename: "[name].mjs",
      module: true,
      library: { type: "module" },
    },
    experiments: { outputModule: true },
  });
}

/**
 * Builds the same ES module output through a minimizer that only reports the
 * `module` option it was handed.
 * @param {object=} minimizerOptions options given to the plugin
 * @returns {Promise<boolean[]>} the value each asset's minimizer received
 */
async function recordModuleOption(minimizerOptions = {}) {
  const received = [];
  const compiler = getEsmCompiler();

  new MinimizerPlugin({
    // In a worker the minimizer runs in another process, where it could not
    // report back to this one.
    parallel: false,
    minimizer: {
      implementation: (input, sourceMap, options) => {
        received.push(options.module);

        return { code: Object.values(input)[0] };
      },
      options: minimizerOptions,
    },
  }).apply(compiler);

  await compile(compiler);

  return received;
}

describe("minimizer options", () => {
  it("should apply them", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/ecma-5/entry.js"),
      target: ["web", "es5"],
    });

    new MinimizerPlugin({
      minimizer: {
        implementation: MinimizerPlugin.terserMinimize,
        options: {
          mangle: false,
          output: {
            beautify: true,
          },
        },
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should default to an empty object", () => {
    const plugin = new MinimizerPlugin({
      minimizer: MinimizerPlugin.terserMinimize,
    });

    expect(plugin.options.minimizer.options).toEqual({});
  });

  it("should hand the minimizer the `module` value webpack inferred", async () => {
    expect(await recordModuleOption()).toEqual([true]);
  });

  it("should keep an explicit `module: false` over the value webpack inferred", async () => {
    expect(await recordModuleOption({ module: false })).toEqual([false]);
  });

  it("should keep an explicit `module: false` when terser is the minimizer", async () => {
    const compiler = getEsmCompiler();

    new MinimizerPlugin({
      minimizer: {
        implementation: MinimizerPlugin.terserMinimize,
        options: { module: false },
      },
    }).apply(compiler);

    const stats = await compile(compiler);
    const code = readAsset("main.mjs", compiler, stats);

    // `module` lets terser mangle top-level names, so an explicit `false` has
    // to reach it: they survive instead.
    expect(code).toContain("function test()");
    expect(getErrors(stats)).toEqual([]);
  });

  it("should still mangle the top level when `module` is left to webpack", async () => {
    const compiler = getEsmCompiler();

    new MinimizerPlugin().apply(compiler);

    const stats = await compile(compiler);

    expect(readAsset("main.mjs", compiler, stats)).not.toContain(
      "function test()",
    );
    expect(getErrors(stats)).toEqual([]);
  });
});

describe("terser options", () => {
  it('should match snapshot for the "ecma" and set the option depending on the "output.environment" option ("es3")', async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/ecma-5/entry.js"),
      target: ["web", "es3"],
    });

    new MinimizerPlugin({
      minimizer: {
        implementation: MinimizerPlugin.terserMinimize,
        options: {
          mangle: false,
          output: {
            beautify: true,
          },
        },
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot for the "ecma" and set the option depending on the "output.environment" option ("es5")', async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/ecma-5/entry.js"),
      target: ["web", "es5"],
    });

    new MinimizerPlugin({
      minimizer: {
        implementation: MinimizerPlugin.terserMinimize,
        options: {
          mangle: false,
          output: {
            beautify: true,
          },
        },
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot for the "ecma" and set the option depending on the "output.environment" option ("es2020")', async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/ecma-5/entry.js"),
      target: ["web", "es2020"],
    });

    new MinimizerPlugin({
      minimizer: {
        implementation: MinimizerPlugin.terserMinimize,
        options: {
          mangle: false,
          output: {
            beautify: true,
          },
        },
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot for the "ecma" option with the "5" value', async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/ecma-5/entry.js"),
    });

    new MinimizerPlugin({
      minimizer: {
        implementation: MinimizerPlugin.terserMinimize,
        options: {
          ecma: 5,
          mangle: false,
          output: {
            beautify: true,
          },
        },
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot for the "ecma" option with the "5" value ("swc")', async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/ecma-5/entry.js"),
    });

    new MinimizerPlugin({
      minimizer: {
        implementation: MinimizerPlugin.swcMinify,
        options: {
          ecma: 5,
          mangle: false,
          format: {
            beautify: true,
          },
        },
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot for the "ecma" option with the "6" value', async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/ecma-6/entry.js"),
    });

    new MinimizerPlugin({
      minimizer: {
        implementation: MinimizerPlugin.terserMinimize,
        options: {
          ecma: 6,
          mangle: false,
          output: {
            beautify: true,
          },
        },
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot for the "ecma" option with the "6" value ("swc")', async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/ecma-6/entry.js"),
    });

    new MinimizerPlugin({
      minimizer: {
        implementation: MinimizerPlugin.swcMinify,
        options: {
          ecma: 6,
          mangle: false,
          format: {
            beautify: true,
          },
        },
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot for the "ecma" option with the "7" value', async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/ecma-7/entry.js"),
    });

    new MinimizerPlugin({
      minimizer: {
        implementation: MinimizerPlugin.terserMinimize,
        options: {
          ecma: 7,
          mangle: false,
          output: {
            beautify: true,
          },
        },
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot for the "ecma" option with the "8" value', async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/ecma-8/entry.js"),
    });

    new MinimizerPlugin({
      minimizer: {
        implementation: MinimizerPlugin.terserMinimize,
        options: {
          ecma: 8,
          mangle: false,
          output: {
            beautify: true,
          },
        },
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot for the "parse.ecma" option with the "8" value', async () => {
    const compiler = getCompiler();

    new MinimizerPlugin({
      minimizer: {
        implementation: MinimizerPlugin.terserMinimize,
        options: {
          parse: {
            ecma: 8,
          },
        },
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot for the "compress" option with the "false" value', async () => {
    const compiler = getCompiler();

    new MinimizerPlugin({
      minimizer: {
        implementation: MinimizerPlugin.terserMinimize,
        options: {
          compress: false,
        },
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot for the "compress" option with the "true" value', async () => {
    const compiler = getCompiler();

    new MinimizerPlugin({
      minimizer: {
        implementation: MinimizerPlugin.terserMinimize,
        options: {
          compress: true,
        },
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot for the "compress" option with an object value', async () => {
    const compiler = getCompiler();

    new MinimizerPlugin({
      minimizer: {
        implementation: MinimizerPlugin.terserMinimize,
        options: {
          compress: {
            join_vars: false,
          },
        },
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot for the "mangle" option with the "false" value', async () => {
    const compiler = getCompiler();

    new MinimizerPlugin({
      minimizer: {
        implementation: MinimizerPlugin.terserMinimize,
        options: {
          mangle: false,
        },
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot for the "mangle" option with the "true" value', async () => {
    const compiler = getCompiler();

    new MinimizerPlugin({
      minimizer: {
        implementation: MinimizerPlugin.terserMinimize,
        options: {
          mangle: true,
        },
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot for the "mangle" option with object values', async () => {
    const compiler = getCompiler();

    new MinimizerPlugin({
      minimizer: {
        implementation: MinimizerPlugin.terserMinimize,
        options: {
          mangle: {
            reserved: ["baz"],
          },
        },
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot for the "module" option with the "false" value', async () => {
    const compiler = getCompiler();

    new MinimizerPlugin({
      minimizer: {
        implementation: MinimizerPlugin.terserMinimize,
        options: {
          module: false,
        },
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot for the "module" option with the "true" value', async () => {
    const compiler = getCompiler();

    new MinimizerPlugin({
      minimizer: {
        implementation: MinimizerPlugin.terserMinimize,
        options: {
          module: true,
        },
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot for the "output.beautify" option with "true" value', async () => {
    const compiler = getCompiler();

    new MinimizerPlugin({
      minimizer: {
        implementation: MinimizerPlugin.terserMinimize,
        options: {
          output: {
            beautify: true,
          },
        },
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot for the "output.comments" option with the "true"', async () => {
    const compiler = getCompiler();

    new MinimizerPlugin({
      minimizer: {
        implementation: MinimizerPlugin.terserMinimize,
        options: {
          output: {
            comments: true,
          },
        },
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot for the "format.beautify" option with "true" value', async () => {
    const compiler = getCompiler();

    new MinimizerPlugin({
      minimizer: {
        implementation: MinimizerPlugin.terserMinimize,
        options: {
          format: {
            beautify: true,
          },
        },
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot for the "format.comments" option with the "true"', async () => {
    const compiler = getCompiler();

    new MinimizerPlugin({
      minimizer: {
        implementation: MinimizerPlugin.terserMinimize,
        options: {
          format: {
            comments: true,
          },
        },
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot for the "toplevel" option with the "false" value', async () => {
    const compiler = getCompiler();

    new MinimizerPlugin({
      minimizer: {
        implementation: MinimizerPlugin.terserMinimize,
        options: {
          toplevel: false,
        },
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot for the "toplevel" option with the "true" value', async () => {
    const compiler = getCompiler();

    new MinimizerPlugin({
      minimizer: {
        implementation: MinimizerPlugin.terserMinimize,
        options: {
          toplevel: true,
        },
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot for the "nameCache" option with a empty object value', async () => {
    const compiler = getCompiler();

    new MinimizerPlugin({
      minimizer: {
        implementation: MinimizerPlugin.terserMinimize,
        options: {
          nameCache: {},
        },
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot for the "ie8" option with the "false" value', async () => {
    const compiler = getCompiler();

    new MinimizerPlugin({
      minimizer: {
        implementation: MinimizerPlugin.terserMinimize,
        options: {
          ie8: false,
        },
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot for the "ie8" option with the "true" value', async () => {
    const compiler = getCompiler();

    new MinimizerPlugin({
      minimizer: {
        implementation: MinimizerPlugin.terserMinimize,
        options: {
          ie8: true,
        },
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot for the "keep_classnames" option with the "false" value', async () => {
    const compiler = getCompiler();

    new MinimizerPlugin({
      minimizer: {
        implementation: MinimizerPlugin.terserMinimize,
        options: {
          keep_classnames: false,
        },
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot for the "keep_classnames" option with the "true" value', async () => {
    const compiler = getCompiler();

    new MinimizerPlugin({
      minimizer: {
        implementation: MinimizerPlugin.terserMinimize,
        options: {
          keep_classnames: true,
        },
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot for the "keep_fnames" option with the "false" value', async () => {
    const compiler = getCompiler();

    new MinimizerPlugin({
      minimizer: {
        implementation: MinimizerPlugin.terserMinimize,
        options: {
          keep_fnames: false,
        },
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot for the "keep_fnames" option with the "true" value', async () => {
    const compiler = getCompiler();

    new MinimizerPlugin({
      minimizer: {
        implementation: MinimizerPlugin.terserMinimize,
        options: {
          keep_fnames: true,
        },
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot for the "safari10" option with the "false" value', async () => {
    const compiler = getCompiler();

    new MinimizerPlugin({
      minimizer: {
        implementation: MinimizerPlugin.terserMinimize,
        options: {
          safari10: false,
        },
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot for the "safari10" option with the "true" value', async () => {
    const compiler = getCompiler();

    new MinimizerPlugin({
      minimizer: {
        implementation: MinimizerPlugin.terserMinimize,
        options: {
          safari10: true,
        },
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot for the "unknown" option', async () => {
    const compiler = getCompiler();

    new MinimizerPlugin({
      parallel: false,
      minimizer: {
        implementation: MinimizerPlugin.terserMinimize,
        options: {
          output: {
            unknown: true,
          },
        },
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });
});

describe("the `ecma` handed to a minimizer", () => {
  // Every flag `getEcmaVersion` reads, all off, so a case turns exactly one on
  // and webpack's own defaults cannot raise the answer behind it.
  const NOTHING_SUPPORTED = {
    arrowFunction: false,
    asyncFunction: false,
    bigIntLiteral: false,
    const: false,
    destructuring: false,
    dynamicImport: false,
    dynamicImportInWorker: false,
    forOf: false,
    globalThis: false,
    methodShorthand: false,
    module: false,
    optionalChaining: false,
    templateLiteral: false,
    // Not an ES feature, so it must not move the answer.
    document: false,
    nodePrefixForCoreModules: false,
  };

  /**
   * Records the `ecma` it was handed and rewrites nothing.
   * @param {{ [file: string]: string }} input input
   * @param {undefined} sourceMap source map
   * @param {{ ecma?: number }} minimizerOptions the options as they arrived
   * @returns {{ code: string }} the input, unchanged
   */
  function records(input, sourceMap, minimizerOptions) {
    const [[, code]] = Object.entries(input);

    records.ecma = minimizerOptions.ecma;

    return { code };
  }

  /**
   * @param {object} environment what the target is said to support
   * @returns {Promise<number | undefined>} the `ecma` the minimizer received
   */
  async function ecmaFor(environment) {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/minify/es6.js"),
      output: { environment: { ...NOTHING_SUPPORTED, ...environment } },
    });

    // In process, or the recording happens in a worker and never comes back.
    new MinimizerPlugin({ parallel: false, minimizer: records }).apply(
      compiler,
    );

    const stats = await compile(compiler);

    expect(getErrors(stats)).toEqual([]);

    return records.ecma;
  }

  // Each edition's syntax that a minimizer may write; an edition is handed on
  // only where all of it and all of every edition below it is supported.
  const ES2015 = {
    arrowFunction: true,
    const: true,
    destructuring: true,
    forOf: true,
    methodShorthand: true,
    templateLiteral: true,
  };
  const ES2017 = { ...ES2015, asyncFunction: true };

  it.each([
    [5, {}],
    [5, { document: true }],
    [5, { nodePrefixForCoreModules: true }],
    // One ES2015 feature alone leaves the rest unsupported.
    [5, { arrowFunction: true }],
    [5, { const: true }],
    [5, { destructuring: true }],
    [5, { forOf: true }],
    [5, { methodShorthand: true }],
    [5, { module: true }],
    [5, { templateLiteral: true }],
    [5, { ...ES2015, destructuring: false }],
    [2015, ES2015],
    [2015, { ...ES2015, module: true, document: true }],
    [5, { asyncFunction: true }],
    [2017, ES2017],
    // ES2020's syntax a minimizer writes is `?.` and `??`; the other ES2020
    // features do not reach it.
    [5, { bigIntLiteral: true }],
    [5, { dynamicImport: true }],
    [5, { dynamicImportInWorker: true }],
    [5, { globalThis: true }],
    [5, { optionalChaining: true }],
    [2015, { ...ES2015, optionalChaining: true }],
    [2020, { ...ES2017, optionalChaining: true }],
    // Chrome 70 to 79 import dynamically but have no optional chaining.
    [
      2017,
      {
        ...ES2017,
        bigIntLiteral: true,
        dynamicImport: true,
        globalThis: true,
      },
    ],
    // Edge 13 has every ES2015 feature but destructuring.
    [5, { ...ES2015, destructuring: false, module: true }],
  ])("should be %i for %o", async (expected, environment) => {
    await expect(ecmaFor(environment)).resolves.toBe(expected);
  });

  // webpack 5.1 to 5.50 define only these flags; the ES2015 syntax they leave
  // out is not a reason to fall back to ES5.
  it.each([
    [
      2015,
      {
        arrowFunction: true,
        bigIntLiteral: true,
        const: true,
        destructuring: true,
        dynamicImport: true,
        forOf: true,
        module: true,
      },
    ],
    [
      5,
      { arrowFunction: true, const: true, destructuring: false, forOf: true },
    ],
  ])(
    "should be %i for %o from a webpack without newer flags",
    (expected, environment) => {
      expect(getEcmaVersion(environment)).toBe(expected);
    },
  );
});
