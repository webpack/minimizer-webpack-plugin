import crypto from "crypto";

import path from "path";

import { TraceMap, originalPositionFor } from "@jridgewell/trace-mapping";
import del from "del";
import { SourceMapDevToolPlugin, javascript, sources, util } from "webpack";
import RequestShortener from "webpack/lib/RequestShortener";

import MinimizerPlugin from "../src/index";

import {
  BrokenCodePlugin,
  EmitNewAsset,
  ModifyExistingAsset,
  compile,
  countPlugins,
  getCompiler,
  getErrors,
  getWarnings,
  readAsset,
  readsAssets,
} from "./helpers";

jest.setTimeout(30000);

const MinimizerPluginName = "MinimizerPlugin";

expect.addSnapshotSerializer({
  test: (value) => {
    // For string that are valid JSON
    if (typeof value !== "string") {
      return false;
    }

    try {
      return typeof JSON.parse(value) === "object";
    } catch (_err) {
      return false;
    }
  },
  print: (value) => JSON.stringify(JSON.parse(value), null, 2),
});

describe("MinimizerPlugin", () => {
  const rawSourceMap = {
    version: 3,
    file: "test.js",
    names: ["bar", "baz", "n"],
    sources: ["one.js", "two.js"],
    sourceRoot: "http://example.com/www/js/",
    mappings:
      "CAAC,IAAI,IAAM,SAAUA,GAClB,OAAOC,IAAID;CCDb,IAAI,IAAM,SAAUE,GAClB,OAAOA",
  };
  const emptyRawSourceMap = {
    version: 3,
    sources: [],
    mappings: "",
  };

  const fileSystemCacheDirectory = path.resolve(
    __dirname,
    "./outputs/type-filesystem",
  );
  const fileSystemCacheDirectory1 = path.resolve(
    __dirname,
    "./outputs/type-filesystem-1",
  );
  const fileSystemCacheDirectory2 = path.resolve(
    __dirname,
    "./outputs/type-filesystem-2",
  );
  const fileSystemCacheDirectory3 = path.resolve(
    __dirname,
    "./outputs/type-filesystem-3",
  );
  const fileSystemCacheDirectory4 = path.resolve(
    __dirname,
    "./outputs/type-filesystem-4",
  );
  const fileSystemCacheDirectory5 = path.resolve(
    __dirname,
    "./outputs/type-filesystem-5",
  );

  beforeAll(() =>
    Promise.all([
      del(fileSystemCacheDirectory),
      del(fileSystemCacheDirectory1),
      del(fileSystemCacheDirectory2),
      del(fileSystemCacheDirectory3),
      del(fileSystemCacheDirectory4),
      del(fileSystemCacheDirectory5),
    ]),
  );

  it("should work (without options)", async () => {
    const compiler = getCompiler();

    new MinimizerPlugin().apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work in multi compiler mode", async () => {
    const multiCompiler = getCompiler([
      {
        mode: "production",
        bail: true,
        cache: { type: "memory" },
        entry: path.resolve(__dirname, "./fixtures/entry.js"),
        output: {
          path: path.resolve(__dirname, "./dist"),
          filename: "[name]-1.js",
          chunkFilename: "[id]-1.[name].js",
        },
        optimization: {
          minimize: false,
        },
      },
      {
        mode: "production",
        bail: true,
        cache: { type: "memory" },
        entry: path.resolve(__dirname, "./fixtures/entry.js"),
        output: {
          path: path.resolve(__dirname, "./dist"),
          filename: "[name]-2.js",
          chunkFilename: "[id]-2.[name].js",
        },
        optimization: {
          minimize: false,
        },
        plugins: [new MinimizerPlugin()],
      },
      {
        mode: "production",
        bail: true,
        cache: { type: "memory" },
        entry: path.resolve(__dirname, "./fixtures/import-export/entry.js"),
        output: {
          path: path.resolve(__dirname, "./dist-MultiCompiler"),
          filename: "[name]-3.js",
          chunkFilename: "[id]-3.[name].js",
        },
        optimization: {
          minimize: false,
        },
        plugins: [new MinimizerPlugin()],
      },
    ]);

    const emptyPluginCount = countPlugins(
      multiCompiler.compilers[0],
      MinimizerPluginName,
    );
    const expectedPluginCount = countPlugins(
      multiCompiler.compilers[1],
      MinimizerPluginName,
    );

    expect(emptyPluginCount).not.toEqual(expectedPluginCount);

    for (const compiler of multiCompiler.compilers.slice(2)) {
      const pluginCount = countPlugins(compiler, MinimizerPluginName);

      expect(pluginCount).not.toEqual(emptyPluginCount);
      expect(pluginCount).toEqual(expectedPluginCount);
      expect(pluginCount).toMatchSnapshot("compiler plugin count");
    }

    const multiStats = await compile(multiCompiler);

    for (const [index, stats] of multiStats.stats.entries()) {
      expect(
        readsAssets(multiCompiler.compilers[index], stats),
      ).toMatchSnapshot("assets");
      expect(getErrors(stats)).toMatchSnapshot("errors");
      expect(getWarnings(stats)).toMatchSnapshot("warnings");
    }
  });

  it("should work with empty files", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "fixtures/empty.js"),
    });

    new MinimizerPlugin().apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work when some of assets do not contain source maps", async () => {
    const compiler = getCompiler({
      devtool: "source-map",
      module: {
        rules: [
          {
            test: /\.js$/i,
            loader: require.resolve("./fixtures/emit-loader.js"),
          },
        ],
      },
    });

    new MinimizerPlugin().apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work in multi compiler mode with the one plugin", async () => {
    const plugins = [new MinimizerPlugin()];
    const multiCompiler = getCompiler([
      {
        mode: "production",
        bail: true,
        cache: { type: "memory" },
        entry: path.resolve(__dirname, "./fixtures/entry.js"),
        output: {
          path: path.resolve(__dirname, "./dist"),
          filename: "[name]-1.js",
          chunkFilename: "[id]-1.[name].js",
        },
        optimization: {
          minimize: false,
        },
      },
      {
        mode: "production",
        bail: true,
        cache: { type: "memory" },
        entry: path.resolve(__dirname, "./fixtures/entry.js"),
        output: {
          path: path.resolve(__dirname, "./dist"),
          filename: "[name]-2.js",
          chunkFilename: "[id]-2.[name].js",
        },
        optimization: {
          minimize: false,
        },
        plugins,
      },
      {
        mode: "production",
        bail: true,
        cache: { type: "memory" },
        entry: path.resolve(__dirname, "./fixtures/import-export/entry.js"),
        output: {
          path: path.resolve(__dirname, "./dist-MultiCompiler"),
          filename: "[name]-3.js",
          chunkFilename: "[id]-3.[name].js",
        },
        optimization: {
          minimize: false,
        },
        plugins,
      },
    ]);

    const emptyPluginCount = countPlugins(
      multiCompiler.compilers[0],
      MinimizerPluginName,
    );
    const expectedPluginCount = countPlugins(
      multiCompiler.compilers[1],
      MinimizerPluginName,
    );

    expect(emptyPluginCount).not.toEqual(expectedPluginCount);

    for (const compiler of multiCompiler.compilers.slice(2)) {
      const pluginCount = countPlugins(compiler, MinimizerPluginName);

      expect(pluginCount).not.toEqual(emptyPluginCount);
      expect(pluginCount).toEqual(expectedPluginCount);
      expect(pluginCount).toMatchSnapshot("compiler plugin count");
    }

    const multiStats = await compile(multiCompiler);

    for (const [index, stats] of multiStats.stats.entries()) {
      expect(
        readsAssets(multiCompiler.compilers[index], stats),
      ).toMatchSnapshot("assets");
      expect(getErrors(stats)).toMatchSnapshot("errors");
      expect(getWarnings(stats)).toMatchSnapshot("warnings");
    }
  });

  it("should work in multi compiler mode with the one plugin and with the same file", async () => {
    const plugins = [new MinimizerPlugin()];
    const multiCompiler = getCompiler([
      {
        mode: "production",
        bail: true,
        cache: { type: "memory" },
        entry: path.resolve(__dirname, "./fixtures/entry.js"),
        output: {
          path: path.resolve(__dirname, "./dist-0"),
          filename: "[name].js",
          chunkFilename: "[id].[name].js",
        },
        optimization: {
          minimize: false,
        },
        plugins,
      },
      {
        mode: "production",
        bail: true,
        cache: { type: "memory" },
        entry: path.resolve(__dirname, "./fixtures/entry.js"),
        output: {
          path: path.resolve(__dirname, "./dist-1"),
          filename: "[name].js",
          chunkFilename: "[id].[name].js",
        },
        optimization: {
          minimize: false,
        },
        plugins,
      },
      {
        mode: "production",
        bail: true,
        cache: { type: "memory" },
        entry: path.resolve(__dirname, "./fixtures/entry.js"),
        output: {
          path: path.resolve(__dirname, "./dist-2"),
          filename: "[name].js",
          chunkFilename: "[id].[name].js",
        },
        optimization: {
          minimize: false,
        },
        plugins,
      },
      {
        mode: "production",
        bail: true,
        cache: { type: "memory" },
        entry: path.resolve(__dirname, "./fixtures/entry.js"),
        output: {
          path: path.resolve(__dirname, "./dist-3"),
          filename: "[name].js",
          chunkFilename: "[id].[name].js",
        },
        optimization: {
          minimize: false,
        },
        plugins,
      },
      {
        mode: "production",
        bail: true,
        cache: { type: "memory" },
        entry: path.resolve(__dirname, "./fixtures/entry.js"),
        output: {
          path: path.resolve(__dirname, "./dist-4"),
          filename: "[name].js",
          chunkFilename: "[id].[name].js",
        },
        optimization: {
          minimize: false,
        },
        plugins,
      },
    ]);

    const multiStats = await compile(multiCompiler);

    for (const [index, stats] of multiStats.stats.entries()) {
      expect(
        readsAssets(multiCompiler.compilers[index], stats),
      ).toMatchSnapshot("assets");
      expect(getErrors(stats)).toMatchSnapshot("errors");
      expect(getWarnings(stats)).toMatchSnapshot("warnings");
    }
  });

  it("should work as a plugin", async () => {
    const compiler = getCompiler({
      plugins: [new MinimizerPlugin()],
    });

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work as a minimizer", async () => {
    const compiler = getCompiler({
      optimization: {
        minimize: true,
        minimizer: [new MinimizerPlugin()],
      },
    });

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should work with "file-loader"', async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "fixtures/file-loader.js"),
    });

    new MinimizerPlugin().apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should work with "asset" module type', async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "fixtures/asset-resource.js"),
      module: {
        rules: [
          {
            test: /emitted\.js$/i,
            type: "asset/resource",
            generator: {
              filename: "[name][ext]",
            },
          },
        ],
      },
    });

    new MinimizerPlugin().apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should not fail when only a js minimizer is set up but the compilation emits non-js assets", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/multi-asset.js"),
    });

    new MinimizerPlugin().apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should work and respect "terser" errors (the "parallel" option is "true")', async () => {
    const compiler = getCompiler();

    new MinimizerPlugin({
      parallel: true,
      minify(input) {
        return require("terser").minify(`${input}1()2()3()`);
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(/node_modules(\/|\\)terser/.test(stats.compilation.errors[0])).toBe(
      true,
    );
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should work and respect "terser" errors (the "parallel" option is "false")', async () => {
    const compiler = getCompiler();

    new MinimizerPlugin({
      parallel: false,
      minify(input) {
        return require("terser").minify(`${input}1()2()3()`);
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(/node_modules(\/|\\)terser/.test(stats.compilation.errors[0])).toBe(
      true,
    );
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should regenerate hash", async () => {
    const mockUpdateHashForChunk = jest.fn();
    const compiler = getCompiler({
      entry: {
        js: path.resolve(__dirname, "./fixtures/entry.js"),
        mjs: path.resolve(__dirname, "./fixtures/entry.mjs"),
        importExport: path.resolve(
          __dirname,
          "./fixtures/import-export/entry.js",
        ),
        AsyncImportExport: path.resolve(
          __dirname,
          "./fixtures/async-import-export/entry.js",
        ),
      },
      output: {
        path: path.resolve(__dirname, "./dist"),
        filename: "[name].[contenthash].js",
        chunkFilename: "[id].[name].[contenthash].js",
      },
    });

    compiler.hooks.thisCompilation.tap("MinimizerPlugin", (compilation) => {
      javascript.JavascriptModulesPlugin.getCompilationHooks(
        compilation,
      ).chunkHash.tap("MinimizerPlugin", mockUpdateHashForChunk);
    });

    new MinimizerPlugin().apply(compiler);

    const stats = await compile(compiler);

    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");

    // On each chunk we have 2 calls (we have 1 async chunk and 4 initial).
    // First call do `webpack`.
    // Second call do `MinimizerPlugin`.

    // We have 1 async chunk (1 * 2 = 2 calls) and 4 initial chunks (4 * 2 = 8 calls)
    expect(mockUpdateHashForChunk).toHaveBeenCalledTimes(10);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
  });

  it("isSourceMap method", () => {
    expect(MinimizerPlugin.isSourceMap(null)).toBe(false);
    expect(MinimizerPlugin.isSourceMap()).toBe(false);
    expect(MinimizerPlugin.isSourceMap({})).toBe(false);
    expect(MinimizerPlugin.isSourceMap([])).toBe(false);
    expect(MinimizerPlugin.isSourceMap("foo")).toBe(false);
    expect(MinimizerPlugin.isSourceMap({ version: 3 })).toBe(false);
    expect(MinimizerPlugin.isSourceMap({ sources: "" })).toBe(false);
    expect(MinimizerPlugin.isSourceMap({ mappings: [] })).toBe(false);
    expect(MinimizerPlugin.isSourceMap({ version: 3, sources: "" })).toBe(
      false,
    );
    expect(MinimizerPlugin.isSourceMap({ version: 3, mappings: [] })).toBe(
      false,
    );
    expect(MinimizerPlugin.isSourceMap({ sources: "", mappings: [] })).toBe(
      false,
    );
    expect(
      MinimizerPlugin.isSourceMap({ version: 3, sources: "", mappings: [] }),
    ).toBe(false);
    expect(MinimizerPlugin.isSourceMap(rawSourceMap)).toBe(true);
    expect(MinimizerPlugin.isSourceMap(emptyRawSourceMap)).toBe(true);
  });

  it("buildError method", () => {
    const error = new Error("Message");

    error.stack = null;

    expect(MinimizerPlugin.buildError(error, "test.js")).toMatchSnapshot();

    const errorWithLineAndCol = new Error("Message");

    errorWithLineAndCol.stack = null;
    errorWithLineAndCol.line = 1;
    errorWithLineAndCol.col = 1;

    expect(
      MinimizerPlugin.buildError(
        errorWithLineAndCol,
        "test.js",
        rawSourceMap,

        undefined,
        sources,
      ),
    ).toMatchSnapshot();

    const otherErrorWithLineAndCol = new Error("Message");

    otherErrorWithLineAndCol.stack = null;
    otherErrorWithLineAndCol.line = 1;
    otherErrorWithLineAndCol.col = 1;

    expect(
      MinimizerPlugin.buildError(
        otherErrorWithLineAndCol,
        "test.js",
        rawSourceMap,
        new RequestShortener("/example.com/www/js/"),
        sources,
      ),
    ).toMatchSnapshot();

    const errorWithLineAndColumn = new Error("Message");

    errorWithLineAndColumn.stack = null;
    errorWithLineAndColumn.line = 1;
    errorWithLineAndColumn.column = 5;

    expect(
      MinimizerPlugin.buildError(
        errorWithLineAndColumn,
        "test.js",
        rawSourceMap,
        new RequestShortener("/example.com/www/js/"),
        sources,
      ),
    ).toMatchSnapshot();

    // A webpack whose webpack-sources predates 3.7.0 has no `util.sourceMap`,
    // so the error stays at its minified position.
    expect(
      MinimizerPlugin.buildError(
        errorWithLineAndColumn,
        "test.js",
        rawSourceMap,
        new RequestShortener("/example.com/www/js/"),
        /** @type {EXPECTED_ANY} */ ({ util: {} }),
      ).message,
    ).toBe("test.js from minimizer-webpack-plugin\nMessage [test.js:1,5]");

    const errorWithStack = new Error("Message");

    errorWithStack.stack = "Stack";

    expect(
      MinimizerPlugin.buildError(errorWithStack, "test.js"),
    ).toMatchSnapshot();
  });

  it("should respect the hash options #1", async () => {
    const compiler = getCompiler({
      output: {
        pathinfo: false,
        path: path.resolve(__dirname, "dist"),
        filename: "[name].js",
        chunkFilename: "[id].[name].js",
        hashDigest: "hex",
        hashDigestLength: 20,
        hashFunction: "sha256",
        hashSalt: "salt",
      },
    });

    new MinimizerPlugin().apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should respect hash options #2", async () => {
    function sha256() {
      return crypto.createHash("sha256");
    }

    const compiler = getCompiler({
      output: {
        pathinfo: false,
        path: path.resolve(__dirname, "dist"),
        filename: "[name].js",
        chunkFilename: "[id].[name].js",
        hashDigest: "hex",
        hashDigestLength: 20,
        hashFunction: sha256,
        hashSalt: "salt",
      },
    });

    new MinimizerPlugin().apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should emit an error on a broken code in parallel mode", async () => {
    const compiler = getCompiler({
      entry: {
        one: path.resolve(__dirname, "./fixtures/entry.js"),
        two: path.resolve(__dirname, "./fixtures/entry.js"),
      },
      optimization: {
        minimize: false,
        emitOnErrors: true,
      },
    });

    new BrokenCodePlugin().apply(compiler);

    new MinimizerPlugin({ parallel: true }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should emit an error on a broken code in not parallel mode", async () => {
    const compiler = getCompiler({
      entry: {
        one: path.resolve(__dirname, "./fixtures/entry.js"),
        two: path.resolve(__dirname, "./fixtures/entry.js"),
      },
      optimization: {
        minimize: false,
        emitOnErrors: true,
      },
    });

    new BrokenCodePlugin().apply(compiler);

    new MinimizerPlugin({ parallel: false }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should write stdout and stderr of workers to stdout and stderr of main process in parallel mode", async () => {
    const { write: stdoutWrite } = process.stdout;
    const { write: stderrWrite } = process.stderr;

    let stdoutOutput = "";
    let stderrOutput = "";

    process.stdout.write = (str) => {
      stdoutOutput += str;
    };

    process.stderr.write = (str) => {
      stderrOutput += str;
    };

    const compiler = getCompiler({
      entry: {
        one: path.resolve(__dirname, "./fixtures/empty.js"),
        two: path.resolve(__dirname, "./fixtures/empty.js"),
      },
    });

    new MinimizerPlugin({
      parallel: true,
      minify: () => {
        process.stdout.write("stdout\n");

        process.stderr.write("stderr\n");

        return { code: "" };
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(stdoutOutput).toMatchSnapshot("process stdout output");
    expect(stderrOutput).toMatchSnapshot("process stderr output");
    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");

    process.stdout.write = stdoutWrite;
    process.stderr.write = stderrWrite;
  });

  it("should write stdout and stderr of workers to stdout and stderr of main process in not parallel mode", async () => {
    const { write: stdoutWrite } = process.stdout;
    const { write: stderrWrite } = process.stderr;

    let stdoutOutput = "";
    let stderrOutput = "";

    process.stdout.write = (str) => {
      stdoutOutput += str;
    };

    process.stderr.write = (str) => {
      stderrOutput += str;
    };

    const compiler = getCompiler({
      entry: {
        one: path.resolve(__dirname, "./fixtures/empty.js"),
        two: path.resolve(__dirname, "./fixtures/empty.js"),
      },
    });

    new MinimizerPlugin({
      parallel: false,
      minify: () => {
        process.stdout.write("stdout\n");

        process.stderr.write("stderr\n");

        return { code: "" };
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(stdoutOutput).toMatchSnapshot("process stdout output");
    expect(stderrOutput).toMatchSnapshot("process stderr output");
    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");

    process.stdout.write = stdoutWrite;
    process.stderr.write = stderrWrite;
  });

  it("should work with ES modules", async () => {
    // Required here rather than imported at the top of the file: from v14 on
    // `copy-webpack-plugin` reaches for `require("node:path")` and declares
    // `engines.node` as `>= 20.9.0`, so loading it on an older Node throws and
    // would take the whole suite down with it. This is the only test that uses
    // the plugin, and the workflow filters it out by name on those rows, so
    // keeping the require inside the test body means they never load it.
    const CopyWebpackPlugin = require("copy-webpack-plugin");

    const multiCompiler = getCompiler([
      {
        mode: "production",
        bail: true,
        entry: path.resolve(__dirname, "./fixtures/entry.js"),
        optimization: {
          minimize: false,
        },
        output: {
          pathinfo: false,
          path: path.resolve(__dirname, "dist/a"),
          filename: "[name].js",
          chunkFilename: "[id].[name].js",
        },
        plugins: [
          new CopyWebpackPlugin({
            patterns: [
              {
                from: path.resolve(__dirname, "./fixtures/copy.js"),
              },
              {
                from: path.resolve(__dirname, "./fixtures/copy.cjs"),
              },
              {
                from: path.resolve(__dirname, "./fixtures/copy.mjs"),
              },
            ],
          }),
          new MinimizerPlugin(),
        ],
      },
      {
        mode: "production",
        bail: true,
        entry: path.resolve(__dirname, "./fixtures/entry.js"),
        optimization: {
          minimize: false,
        },
        output: {
          pathinfo: false,
          path: path.resolve(__dirname, "dist/b"),
          filename: "[name].js",
          chunkFilename: "[id].[name].js",
        },
        experiments: {
          outputModule: true,
        },
        plugins: [
          new CopyWebpackPlugin({
            patterns: [
              {
                from: path.resolve(__dirname, "./fixtures/copy.js"),
              },
              {
                from: path.resolve(__dirname, "./fixtures/copy.cjs"),
              },
              {
                from: path.resolve(__dirname, "./fixtures/copy.mjs"),
              },
            ],
          }),
          new MinimizerPlugin(),
        ],
      },
    ]);

    const multiStats = await compile(multiCompiler);

    for (const [index, stats] of multiStats.stats.entries()) {
      expect(
        readsAssets(multiCompiler.compilers[index], stats),
      ).toMatchSnapshot("assets");
      expect(getErrors(stats)).toMatchSnapshot("errors");
      expect(getWarnings(stats)).toMatchSnapshot("warnings");
    }
  });

  it("should work with child compilation", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "fixtures/worker-loader.js"),
      devtool: false,
      module: {
        rules: [
          {
            test: /\.worker\.js$/i,
            loader: "worker-loader",
            options: {
              filename: "[name].worker.js",
              chunkFilename: "[name].chunk.worker.js",
            },
          },
        ],
      },
    });

    new MinimizerPlugin().apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work and show minimized assets in stats", async () => {
    const compiler = getCompiler();

    new MinimizerPlugin().apply(compiler);

    const stats = await compile(compiler);
    const stringStats = stats.toString({ relatedAssets: true });
    const printedCompressed = stringStats.match(/\[minimized]/g);

    expect(printedCompressed ? printedCompressed.length : 0).toBe(1);
    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work and show related assets in stats", async () => {
    const compiler = getCompiler({
      entry: { comments: path.resolve(__dirname, "./fixtures/comments-4.js") },
      devtool: "source-map",
    });

    new MinimizerPlugin().apply(compiler);

    const stats = await compile(compiler);

    expect(stats.toString()).toContain("2 related asset");
    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work and generate real content hash", async () => {
    const compiler = getCompiler({
      entry: {
        app: path.resolve(__dirname, "./fixtures/async-import-export/entry"),
      },
      output: {
        pathinfo: false,
        path: path.resolve(__dirname, "dist"),
        filename: "[name].[contenthash].[chunkhash].[fullhash].js",
        chunkFilename: "[name].[contenthash].[chunkhash].[fullhash].js",
      },
      optimization: {
        minimize: false,
        realContentHash: true,
      },
    });

    new MinimizerPlugin().apply(compiler);

    const stats = await compile(compiler);
    const {
      compilation: {
        assets,
        options: { output },
      },
    } = stats;

    for (const assetName of Object.keys(assets)) {
      const [, webpackHash] = assetName.match(/^.+?\.(.+?)\..+$/);
      const { hashDigestLength, hashDigest, hashFunction } = output;
      const cryptoHash = util
        .createHash(hashFunction)
        .update(readAsset(assetName, compiler, stats))
        .digest(hashDigest)
        .slice(0, hashDigestLength);

      expect(webpackHash).toBe(cryptoHash);
    }

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work and use memory cache out of box", async () => {
    const compiler = getCompiler({
      entry: {
        js: path.resolve(__dirname, "./fixtures/entry.js"),
        mjs: path.resolve(__dirname, "./fixtures/entry.mjs"),
        importExport: path.resolve(
          __dirname,
          "./fixtures/import-export/entry.js",
        ),
        AsyncImportExport: path.resolve(
          __dirname,
          "./fixtures/async-import-export/entry.js",
        ),
      },
      cache: true,
      output: {
        path: path.resolve(__dirname, "./dist"),
        filename: "[name].js",
        chunkFilename: "[id].[name].js",
      },
    });

    new MinimizerPlugin().apply(compiler);

    const stats = await compile(compiler);

    expect(stats.compilation.emittedAssets.size).toBe(5);
    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
    expect(getErrors(stats)).toMatchSnapshot("errors");

    const newStats = await compile(compiler);

    expect(newStats.compilation.emittedAssets.size).toBe(0);
    expect(readsAssets(compiler, newStats)).toMatchSnapshot("assets");
    expect(getWarnings(newStats)).toMatchSnapshot("errors");
    expect(getErrors(newStats)).toMatchSnapshot("warnings");
  });

  it('should work and use memory cache when the "cache" option is "true"', async () => {
    const compiler = getCompiler({
      entry: {
        js: path.resolve(__dirname, "./fixtures/entry.js"),
        mjs: path.resolve(__dirname, "./fixtures/entry.mjs"),
        importExport: path.resolve(
          __dirname,
          "./fixtures/import-export/entry.js",
        ),
        AsyncImportExport: path.resolve(
          __dirname,
          "./fixtures/async-import-export/entry.js",
        ),
      },
      cache: true,
      output: {
        path: path.resolve(__dirname, "./dist"),
        filename: "[name].js",
        chunkFilename: "[id].[name].js",
      },
    });

    new MinimizerPlugin().apply(compiler);

    const stats = await compile(compiler);

    expect(stats.compilation.emittedAssets.size).toBe(5);
    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
    expect(getErrors(stats)).toMatchSnapshot("errors");

    const newStats = await compile(compiler);

    expect(newStats.compilation.emittedAssets.size).toBe(0);
    expect(readsAssets(compiler, newStats)).toMatchSnapshot("assets");
    expect(getWarnings(newStats)).toMatchSnapshot("errors");
    expect(getErrors(newStats)).toMatchSnapshot("warnings");
  });

  it('should work and use memory cache when the "cache" option is "true" and the asset has been changed', async () => {
    const compiler = getCompiler({
      entry: {
        js: path.resolve(__dirname, "./fixtures/entry.js"),
        mjs: path.resolve(__dirname, "./fixtures/entry.mjs"),
        importExport: path.resolve(
          __dirname,
          "./fixtures/import-export/entry.js",
        ),
        AsyncImportExport: path.resolve(
          __dirname,
          "./fixtures/async-import-export/entry.js",
        ),
      },
      cache: true,
      output: {
        path: path.resolve(__dirname, "./dist"),
        filename: "[name].js",
        chunkFilename: "[id].[name].js",
      },
    });

    new MinimizerPlugin().apply(compiler);

    const stats = await compile(compiler);

    expect(stats.compilation.emittedAssets.size).toBe(5);
    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
    expect(getErrors(stats)).toMatchSnapshot("errors");

    new ModifyExistingAsset({ name: "js.js" }).apply(compiler);

    const newStats = await compile(compiler);

    expect(newStats.compilation.emittedAssets.size).toBe(1);
    expect(readsAssets(compiler, newStats)).toMatchSnapshot("assets");
    expect(getWarnings(newStats)).toMatchSnapshot("errors");
    expect(getErrors(newStats)).toMatchSnapshot("warnings");
  });

  it('should work with source map and use memory cache when the "cache" option is "true"', async () => {
    const compiler = getCompiler({
      devtool: "source-map",
      entry: {
        js: path.resolve(__dirname, "./fixtures/entry.js"),
        mjs: path.resolve(__dirname, "./fixtures/entry.mjs"),
        importExport: path.resolve(
          __dirname,
          "./fixtures/import-export/entry.js",
        ),
        AsyncImportExport: path.resolve(
          __dirname,
          "./fixtures/async-import-export/entry.js",
        ),
      },
      cache: true,
      output: {
        path: path.resolve(__dirname, "./dist"),
        filename: "[name].js",
        chunkFilename: "[id].[name].js",
      },
    });

    new MinimizerPlugin().apply(compiler);

    const stats = await compile(compiler);

    expect(stats.compilation.emittedAssets.size).toBe(10);
    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
    expect(getErrors(stats)).toMatchSnapshot("errors");

    const newStats = await compile(compiler);

    expect(newStats.compilation.emittedAssets.size).toBe(0);
    expect(readsAssets(compiler, newStats)).toMatchSnapshot("assets");
    expect(getWarnings(newStats)).toMatchSnapshot("errors");
    expect(getErrors(newStats)).toMatchSnapshot("warnings");
  });

  it('should work with source map and use memory cache when the "cache" option is "true" and the asset has been changed', async () => {
    const compiler = getCompiler({
      devtool: "source-map",
      entry: {
        js: path.resolve(__dirname, "./fixtures/entry.js"),
        mjs: path.resolve(__dirname, "./fixtures/entry.mjs"),
        importExport: path.resolve(
          __dirname,
          "./fixtures/import-export/entry.js",
        ),
        AsyncImportExport: path.resolve(
          __dirname,
          "./fixtures/async-import-export/entry.js",
        ),
      },
      cache: true,
      output: {
        path: path.resolve(__dirname, "./dist"),
        filename: "[name].js",
        chunkFilename: "[id].[name].js",
      },
    });

    new MinimizerPlugin().apply(compiler);

    const stats = await compile(compiler);

    expect(stats.compilation.emittedAssets.size).toBe(10);
    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
    expect(getErrors(stats)).toMatchSnapshot("errors");

    new ModifyExistingAsset({ name: "js.js" }).apply(compiler);

    const newStats = await compile(compiler);

    expect(newStats.compilation.emittedAssets.size).toBe(2);
    expect(readsAssets(compiler, newStats)).toMatchSnapshot("assets");
    expect(getWarnings(newStats)).toMatchSnapshot("errors");
    expect(getErrors(newStats)).toMatchSnapshot("warnings");
  });

  it('should work, extract comments in different files and use memory cache memory cache when the "cache" option is "true"', async () => {
    const compiler = getCompiler({
      entry: {
        one: path.resolve(__dirname, "./fixtures/comments.js"),
        two: path.resolve(__dirname, "./fixtures/comments-2.js"),
        three: path.resolve(__dirname, "./fixtures/comments-3.js"),
        four: path.resolve(__dirname, "./fixtures/comments-4.js"),
      },
      cache: true,
      output: {
        path: path.resolve(__dirname, "./dist"),
        filename: "[name].js",
        chunkFilename: "[id].[name].js",
      },
    });

    new MinimizerPlugin().apply(compiler);

    const stats = await compile(compiler);

    expect(stats.compilation.emittedAssets.size).toBe(10);
    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
    expect(getErrors(stats)).toMatchSnapshot("errors");

    const newStats = await compile(compiler);

    expect(newStats.compilation.emittedAssets.size).toBe(0);
    expect(readsAssets(compiler, newStats)).toMatchSnapshot("assets");
    expect(getWarnings(newStats)).toMatchSnapshot("errors");
    expect(getErrors(newStats)).toMatchSnapshot("warnings");
  });

  it('should work, extract comments in different files and use memory cache memory cache when the "cache" option is "true" and the asset has been changed', async () => {
    const compiler = getCompiler({
      entry: {
        one: path.resolve(__dirname, "./fixtures/comments.js"),
        two: path.resolve(__dirname, "./fixtures/comments-2.js"),
        three: path.resolve(__dirname, "./fixtures/comments-3.js"),
        four: path.resolve(__dirname, "./fixtures/comments-4.js"),
      },
      cache: true,
      output: {
        path: path.resolve(__dirname, "./dist"),
        filename: "[name].js",
        chunkFilename: "[id].[name].js",
      },
    });

    new MinimizerPlugin().apply(compiler);

    const stats = await compile(compiler);

    expect(stats.compilation.emittedAssets.size).toBe(10);
    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
    expect(getErrors(stats)).toMatchSnapshot("errors");

    new ModifyExistingAsset({ name: "two.js", comment: true }).apply(compiler);

    const newStats = await compile(compiler);

    expect(newStats.compilation.emittedAssets.size).toBe(2);
    expect(readsAssets(compiler, newStats)).toMatchSnapshot("assets");
    expect(getWarnings(newStats)).toMatchSnapshot("errors");
    expect(getErrors(newStats)).toMatchSnapshot("warnings");
  });

  it('should work, extract comments in one file and use memory cache memory cache when the "cache" option is "true"', async () => {
    const compiler = getCompiler({
      entry: {
        one: path.resolve(__dirname, "./fixtures/comments.js"),
        two: path.resolve(__dirname, "./fixtures/comments-2.js"),
        three: path.resolve(__dirname, "./fixtures/comments-3.js"),
        four: path.resolve(__dirname, "./fixtures/comments-4.js"),
      },
      cache: true,
      output: {
        path: path.resolve(__dirname, "./dist"),
        filename: "[name].js",
        chunkFilename: "[id].[name].js",
      },
    });

    new MinimizerPlugin({
      extractComments: {
        filename: "licenses.txt",
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(stats.compilation.emittedAssets.size).toBe(6);
    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
    expect(getErrors(stats)).toMatchSnapshot("errors");

    const newStats = await compile(compiler);

    expect(newStats.compilation.emittedAssets.size).toBe(0);
    expect(readsAssets(compiler, newStats)).toMatchSnapshot("assets");
    expect(getWarnings(newStats)).toMatchSnapshot("errors");
    expect(getErrors(newStats)).toMatchSnapshot("warnings");
  });

  it('should work, extract comments in one file and use memory cache memory cache when the "cache" option is "true" and the asset has been changed', async () => {
    const compiler = getCompiler({
      entry: {
        one: path.resolve(__dirname, "./fixtures/comments.js"),
        two: path.resolve(__dirname, "./fixtures/comments-2.js"),
        three: path.resolve(__dirname, "./fixtures/comments-3.js"),
        four: path.resolve(__dirname, "./fixtures/comments-4.js"),
      },
      cache: true,
      output: {
        path: path.resolve(__dirname, "./dist"),
        filename: "[name].js",
        chunkFilename: "[id].[name].js",
      },
    });

    new MinimizerPlugin({
      extractComments: {
        filename: "licenses.txt",
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(stats.compilation.emittedAssets.size).toBe(6);
    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
    expect(getErrors(stats)).toMatchSnapshot("errors");

    new ModifyExistingAsset({ name: "two.js", comment: true }).apply(compiler);

    const newStats = await compile(compiler);

    expect(newStats.compilation.emittedAssets.size).toBe(2);
    expect(readsAssets(compiler, newStats)).toMatchSnapshot("assets");
    expect(getWarnings(newStats)).toMatchSnapshot("errors");
    expect(getErrors(newStats)).toMatchSnapshot("warnings");
  });

  it('should work and do not use memory cache when the "cache" option is "false"', async () => {
    const compiler = getCompiler({
      entry: {
        js: path.resolve(__dirname, "./fixtures/entry.js"),
        mjs: path.resolve(__dirname, "./fixtures/entry.mjs"),
        importExport: path.resolve(
          __dirname,
          "./fixtures/import-export/entry.js",
        ),
        AsyncImportExport: path.resolve(
          __dirname,
          "./fixtures/async-import-export/entry.js",
        ),
      },
      cache: false,
      output: {
        path: path.resolve(__dirname, "./dist"),
        filename: "[name].js",
        chunkFilename: "[id].[name].js",
      },
    });

    new MinimizerPlugin().apply(compiler);

    const stats = await compile(compiler);

    expect(stats.compilation.emittedAssets.size).toBe(5);
    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
    expect(getErrors(stats)).toMatchSnapshot("errors");

    const newStats = await compile(compiler);

    expect(newStats.compilation.emittedAssets.size).toBe(5);
    expect(readsAssets(compiler, newStats)).toMatchSnapshot("assets");
    expect(getWarnings(newStats)).toMatchSnapshot("errors");
    expect(getErrors(newStats)).toMatchSnapshot("warnings");
  });

  it('should work with the "devtool" option and the "false" value', async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/entry.js"),
      devtool: false,
    });

    new MinimizerPlugin().apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should work with "devtool" option and the "source-map" value', async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/entry.js"),
      devtool: "source-map",
    });

    new MinimizerPlugin().apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should work with "devtool" option and the "inline-source-map" value', async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/entry.js"),
      devtool: "inline-source-map",
    });

    new MinimizerPlugin().apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should work with "devtool" option and the "hidden-source-map" value', async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/entry.js"),
      devtool: "hidden-source-map",
    });

    new MinimizerPlugin().apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should work with "devtool" option and the "nosources-source-map" value', async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/entry.js"),
      devtool: "nosources-source-map",
    });

    new MinimizerPlugin().apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should work with "devtool" option and the "eval" value', async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/entry.js"),
      devtool: "eval",
    });

    new MinimizerPlugin().apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should work with "devtool" option and the "cheap-source-map" value', async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/entry.js"),
      devtool: "cheap-source-map",
    });

    new MinimizerPlugin().apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should not attribute generated code the input map does not cover", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/entry.js"),
      devtool: "source-map",
    });

    new MinimizerPlugin().apply(compiler);

    const stats = await compile(compiler);

    const [code] = readAsset("main.js", compiler, stats).split("\n");
    const map = new TraceMap(
      JSON.parse(readAsset("main.js.map", compiler, stats)),
    );

    // The bundle's own closing wrapper comes from no original file, so the
    // mapping before it has to end rather than run on over it.
    expect(
      originalPositionFor(map, { line: 1, column: code.length - 1 }).source,
    ).toBeNull();
    expect(getErrors(stats)).toEqual([]);
  });

  it('should work with the "SourceMapDevToolPlugin" plugin (like "source-map")', async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/entry.js"),
      devtool: false,
      plugins: [
        new SourceMapDevToolPlugin({
          filename: "[file].map[query]",
          module: true,
          columns: true,
        }),
      ],
    });

    new MinimizerPlugin().apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should work with the "SourceMapDevToolPlugin" plugin (like "cheap-source-map")', async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/entry.js"),
      devtool: false,
      plugins: [
        new SourceMapDevToolPlugin({
          filename: "[file].map[query]",
          module: false,
          columns: false,
        }),
      ],
    });

    new MinimizerPlugin().apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work with multi compiler mode with source maps", async () => {
    const multiCompiler = getCompiler([
      {
        mode: "production",
        devtool: "eval",
        bail: true,
        cache: { type: "memory" },
        entry: path.resolve(__dirname, "./fixtures/entry.js"),
        output: {
          path: path.resolve(__dirname, "./dist"),
          filename: "[name]-1.js",
          chunkFilename: "[id]-1.[name].js",
        },
        optimization: {
          minimize: false,
        },
        plugins: [new MinimizerPlugin()],
      },
      {
        mode: "production",
        devtool: "source-map",
        bail: true,
        cache: { type: "memory" },
        entry: path.resolve(__dirname, "./fixtures/entry.js"),
        output: {
          path: path.resolve(__dirname, "./dist"),
          filename: "[name]-2.js",
          chunkFilename: "[id]-2.[name].js",
        },
        optimization: {
          minimize: false,
        },
        plugins: [new MinimizerPlugin()],
      },
      {
        mode: "production",
        bail: true,
        cache: { type: "memory" },
        devtool: false,
        entry: path.resolve(__dirname, "./fixtures/entry.js"),
        output: {
          path: path.resolve(__dirname, "./dist"),
          filename: "[name]-3.js",
          chunkFilename: "[id]-3.[name].js",
        },
        optimization: {
          minimize: false,
        },
        plugins: [
          new SourceMapDevToolPlugin({
            filename: "[file].map[query]",
            module: false,
            columns: false,
          }),
          new MinimizerPlugin(),
        ],
      },
      {
        mode: "production",
        bail: true,
        cache: { type: "memory" },
        devtool: false,
        entry: path.resolve(__dirname, "./fixtures/entry.js"),
        output: {
          path: path.resolve(__dirname, "./dist"),
          filename: "[name]-4.js",
          chunkFilename: "[id]-4.[name].js",
        },
        optimization: {
          minimize: false,
        },
        plugins: [
          new SourceMapDevToolPlugin({
            filename: "[file].map[query]",
            module: true,
            columns: true,
          }),
          new MinimizerPlugin(),
        ],
      },
    ]);

    const multiStats = await compile(multiCompiler);

    for (const [index, stats] of multiStats.stats.entries()) {
      expect(
        readsAssets(multiCompiler.compilers[index], stats),
      ).toMatchSnapshot("assets");
      expect(getErrors(stats)).toMatchSnapshot("errors");
      expect(getWarnings(stats)).toMatchSnapshot("warnings");
    }
  });

  it('should work with "devtool" option and the "source-map" value (the "parallel" option is "false")', async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/entry.js"),
      devtool: "source-map",
    });

    new MinimizerPlugin({ parallel: false }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should work with "devtool" option and the "source-map" value (the "parallel" option is "true")', async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/entry.js"),
      devtool: "source-map",
    });

    new MinimizerPlugin({ parallel: true }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should run plugin against assets added later by plugins", async () => {
    const compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/entry.js"),
    });

    new MinimizerPlugin().apply(compiler);
    new EmitNewAsset({ name: "newFile.js" }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should work with "false" value for the "cache" option', async () => {
    const compiler = getCompiler({
      entry: {
        one: path.resolve(__dirname, "./fixtures/cache.js"),
        two: path.resolve(__dirname, "./fixtures/cache-1.js"),
        three: path.resolve(__dirname, "./fixtures/cache-2.js"),
        four: path.resolve(__dirname, "./fixtures/cache-3.js"),
        five: path.resolve(__dirname, "./fixtures/cache-4.js"),
      },
      cache: false,
    });

    new MinimizerPlugin().apply(compiler);

    let getCounter = 0;

    compiler.cache.hooks.get.tap(
      { name: "TestCache", stage: -100 },
      (identifier) => {
        if (identifier.includes("TerserWebpackPlugin")) {
          getCounter += 1;
        }
      },
    );

    let storeCounter = 0;

    compiler.cache.hooks.store.tap(
      { name: "TestCache", stage: -100 },
      (identifier) => {
        if (identifier.includes("TerserWebpackPlugin")) {
          storeCounter += 1;
        }
      },
    );

    const stats = await compile(compiler);

    // Without cache webpack always try to get
    expect(getCounter).toBe(5);
    // Without cache webpack always try to store
    expect(storeCounter).toBe(5);
    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");

    getCounter = 0;
    storeCounter = 0;

    await new Promise((resolve) => {
      compiler.close(() => {
        resolve();
      });
    });

    const newStats = await compile(compiler);

    // Without cache webpack always try to get
    expect(getCounter).toBe(5);
    // Without cache webpack always try to store
    expect(storeCounter).toBe(5);
    expect(readsAssets(compiler, newStats)).toMatchSnapshot("assets");
    expect(getErrors(newStats)).toMatchSnapshot("errors");
    expect(getWarnings(newStats)).toMatchSnapshot("warnings");

    await new Promise((resolve) => {
      compiler.close(() => {
        resolve();
      });
    });
  });

  it('should work with "memory" value for the "cache.type" option', async () => {
    const compiler = getCompiler({
      entry: {
        one: path.resolve(__dirname, "./fixtures/cache.js"),
        two: path.resolve(__dirname, "./fixtures/cache-1.js"),
        three: path.resolve(__dirname, "./fixtures/cache-2.js"),
        four: path.resolve(__dirname, "./fixtures/cache-3.js"),
        five: path.resolve(__dirname, "./fixtures/cache-4.js"),
      },
      cache: {
        type: "memory",
      },
    });

    new MinimizerPlugin().apply(compiler);

    let getCounter = 0;

    compiler.cache.hooks.get.tap(
      { name: "TestCache", stage: -100 },
      (identifier) => {
        if (identifier.includes("TerserWebpackPlugin")) {
          getCounter += 1;
        }
      },
    );

    let storeCounter = 0;

    compiler.cache.hooks.store.tap(
      { name: "TestCache", stage: -100 },
      (identifier) => {
        if (identifier.includes("TerserWebpackPlugin")) {
          storeCounter += 1;
        }
      },
    );

    const stats = await compile(compiler);

    // Get cache for assets
    expect(getCounter).toBe(5);
    // Store cached assets
    expect(storeCounter).toBe(5);
    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");

    getCounter = 0;
    storeCounter = 0;

    const newStats = await compile(compiler);

    // Get cache for assets
    expect(getCounter).toBe(5);
    // No need to store, we got cached assets
    expect(storeCounter).toBe(0);
    expect(readsAssets(compiler, newStats)).toMatchSnapshot("assets");
    expect(getErrors(newStats)).toMatchSnapshot("errors");
    expect(getWarnings(newStats)).toMatchSnapshot("warnings");

    await new Promise((resolve) => {
      compiler.close(() => {
        resolve();
      });
    });
  });

  it('should work with "filesystem" value for the "cache.type" option', async () => {
    const compiler = getCompiler({
      entry: {
        one: path.resolve(__dirname, "./fixtures/cache.js"),
        two: path.resolve(__dirname, "./fixtures/cache-1.js"),
        three: path.resolve(__dirname, "./fixtures/cache-2.js"),
        four: path.resolve(__dirname, "./fixtures/cache-3.js"),
        five: path.resolve(__dirname, "./fixtures/cache-4.js"),
      },
      cache: {
        type: "filesystem",
        cacheDirectory: fileSystemCacheDirectory,
      },
    });

    new MinimizerPlugin().apply(compiler);

    let getCounter = 0;

    compiler.cache.hooks.get.tap(
      { name: "TestCache", stage: -100 },
      (identifier) => {
        if (identifier.includes("TerserWebpackPlugin")) {
          getCounter += 1;
        }
      },
    );

    let storeCounter = 0;

    compiler.cache.hooks.store.tap(
      { name: "TestCache", stage: -100 },
      (identifier) => {
        if (identifier.includes("TerserWebpackPlugin")) {
          storeCounter += 1;
        }
      },
    );

    const stats = await compile(compiler);

    // Get cache for assets
    expect(getCounter).toBe(5);
    // Store cached assets
    expect(storeCounter).toBe(5);
    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");

    getCounter = 0;
    storeCounter = 0;

    await new Promise((resolve) => {
      compiler.close(() => {
        resolve();
      });
    });

    const newStats = await compile(compiler);

    // Get cache for assets
    expect(getCounter).toBe(5);
    // No need to store, we got cached assets
    expect(storeCounter).toBe(0);
    expect(readsAssets(compiler, newStats)).toMatchSnapshot("assets");
    expect(getErrors(newStats)).toMatchSnapshot("errors");
    expect(getWarnings(newStats)).toMatchSnapshot("warnings");

    await new Promise((resolve) => {
      compiler.close(() => {
        resolve();
      });
    });
  });

  it('should work with "filesystem" value for the "cache.type" option and source maps', async () => {
    const compiler = getCompiler({
      devtool: "source-map",
      entry: {
        one: path.resolve(__dirname, "./fixtures/cache.js"),
        two: path.resolve(__dirname, "./fixtures/cache-1.js"),
        three: path.resolve(__dirname, "./fixtures/cache-2.js"),
        four: path.resolve(__dirname, "./fixtures/cache-3.js"),
        five: path.resolve(__dirname, "./fixtures/cache-4.js"),
      },
      cache: {
        type: "filesystem",
        cacheDirectory: fileSystemCacheDirectory1,
      },
    });

    new MinimizerPlugin().apply(compiler);

    let getCounter = 0;

    compiler.cache.hooks.get.tap(
      { name: "TestCache", stage: -100 },
      (identifier) => {
        if (identifier.includes("TerserWebpackPlugin")) {
          getCounter += 1;
        }
      },
    );

    let storeCounter = 0;

    compiler.cache.hooks.store.tap(
      { name: "TestCache", stage: -100 },
      (identifier) => {
        if (identifier.includes("TerserWebpackPlugin")) {
          storeCounter += 1;
        }
      },
    );

    const stats = await compile(compiler);

    // Get cache for assets
    expect(getCounter).toBe(5);
    // Store cached assets
    expect(storeCounter).toBe(5);
    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");

    getCounter = 0;
    storeCounter = 0;

    await new Promise((resolve) => {
      compiler.close(() => {
        resolve();
      });
    });

    const newStats = await compile(compiler);

    // Get cache for assets
    expect(getCounter).toBe(5);
    // No need to store, we got cached assets
    expect(storeCounter).toBe(0);
    expect(readsAssets(compiler, newStats)).toMatchSnapshot("assets");
    expect(getErrors(newStats)).toMatchSnapshot("errors");
    expect(getWarnings(newStats)).toMatchSnapshot("warnings");

    await new Promise((resolve) => {
      compiler.close(() => {
        resolve();
      });
    });
  });

  it('should work with "filesystem" value for the "cache.type" option and extract comments in different files', async () => {
    const compiler = getCompiler({
      entry: {
        one: path.resolve(__dirname, "./fixtures/comments.js"),
        two: path.resolve(__dirname, "./fixtures/comments-2.js"),
        three: path.resolve(__dirname, "./fixtures/comments-3.js"),
        four: path.resolve(__dirname, "./fixtures/comments-4.js"),
      },
      cache: {
        type: "filesystem",
        cacheDirectory: fileSystemCacheDirectory2,
      },
    });

    new MinimizerPlugin().apply(compiler);

    let getCounter = 0;

    compiler.cache.hooks.get.tap(
      { name: "TestCache", stage: -100 },
      (identifier) => {
        if (identifier.includes("TerserWebpackPlugin")) {
          getCounter += 1;
        }
      },
    );

    let storeCounter = 0;

    compiler.cache.hooks.store.tap(
      { name: "TestCache", stage: -100 },
      (identifier) => {
        if (identifier.includes("TerserWebpackPlugin")) {
          storeCounter += 1;
        }
      },
    );

    const stats = await compile(compiler);

    // Get cache for assets
    expect(getCounter).toBe(5);
    // Store cached assets
    expect(storeCounter).toBe(5);
    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");

    getCounter = 0;
    storeCounter = 0;

    await new Promise((resolve) => {
      compiler.close(() => {
        resolve();
      });
    });

    const newStats = await compile(compiler);

    // Get cache for assets
    expect(getCounter).toBe(5);
    // No need to store, we got cached assets
    expect(storeCounter).toBe(0);
    expect(readsAssets(compiler, newStats)).toMatchSnapshot("assets");
    expect(getErrors(newStats)).toMatchSnapshot("errors");
    expect(getWarnings(newStats)).toMatchSnapshot("warnings");

    await new Promise((resolve) => {
      compiler.close(() => {
        resolve();
      });
    });
  });

  it('should work with "filesystem" value for the "cache.type" option and extract comments in the one file', async () => {
    const compiler = getCompiler({
      entry: {
        one: path.resolve(__dirname, "./fixtures/comments.js"),
        two: path.resolve(__dirname, "./fixtures/comments-2.js"),
        three: path.resolve(__dirname, "./fixtures/comments-3.js"),
        four: path.resolve(__dirname, "./fixtures/comments-4.js"),
      },
      cache: {
        type: "filesystem",
        cacheDirectory: fileSystemCacheDirectory3,
      },
    });

    new MinimizerPlugin({
      extractComments: {
        filename: "licenses.txt",
      },
    }).apply(compiler);

    let getCounter = 0;

    compiler.cache.hooks.get.tap(
      { name: "TestCache", stage: -100 },
      (identifier) => {
        if (identifier.includes("TerserWebpackPlugin")) {
          getCounter += 1;
        }
      },
    );

    let storeCounter = 0;

    compiler.cache.hooks.store.tap(
      { name: "TestCache", stage: -100 },
      (identifier) => {
        if (identifier.includes("TerserWebpackPlugin")) {
          storeCounter += 1;
        }
      },
    );

    const stats = await compile(compiler);

    // Get cache for assets
    expect(getCounter).toBe(9);
    // Store cached assets
    expect(storeCounter).toBe(9);
    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");

    getCounter = 0;
    storeCounter = 0;

    await new Promise((resolve) => {
      compiler.close(() => {
        resolve();
      });
    });

    const newStats = await compile(compiler);

    // Get cache for assets
    expect(getCounter).toBe(9);
    // No need to store, we got cached assets
    expect(storeCounter).toBe(0);
    expect(readsAssets(compiler, newStats)).toMatchSnapshot("assets");
    expect(getErrors(newStats)).toMatchSnapshot("errors");
    expect(getWarnings(newStats)).toMatchSnapshot("warnings");

    await new Promise((resolve) => {
      compiler.close(() => {
        resolve();
      });
    });
  });

  it('should work with "filesystem" value for the "cache.type" option when the `minify` options is custom option and keep warnings', async () => {
    const compiler = getCompiler({
      cache: {
        type: "filesystem",
        cacheDirectory: fileSystemCacheDirectory4,
      },
    });

    new MinimizerPlugin({
      minify(input) {
        const [[, code]] = Object.entries(input);
        const isOldNodeJs = process.version.match(/^v(\d+)/)[1] === "10";

        return {
          code,
          warnings: [
            isOldNodeJs ? "Error: Warning 1" : new Error("Warning 1"),
            "Warnings 2",
          ],
        };
      },
    }).apply(compiler);

    let getCounter = 0;

    compiler.cache.hooks.get.tap(
      { name: "TestCache", stage: -100 },
      (identifier) => {
        if (identifier.includes("TerserWebpackPlugin")) {
          getCounter += 1;
        }
      },
    );

    let storeCounter = 0;

    compiler.cache.hooks.store.tap(
      { name: "TestCache", stage: -100 },
      (identifier) => {
        if (identifier.includes("TerserWebpackPlugin")) {
          storeCounter += 1;
        }
      },
    );

    const stats = await compile(compiler);

    // Get cache for assets
    expect(getCounter).toBe(1);
    // Store cached assets
    expect(storeCounter).toBe(1);
    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");

    getCounter = 0;
    storeCounter = 0;

    await new Promise((resolve) => {
      compiler.close(() => {
        resolve();
      });
    });

    const newStats = await compile(compiler);

    // Get cache for assets
    expect(getCounter).toBe(1);
    // No need to store, we got cached assets
    expect(storeCounter).toBe(0);
    expect(readsAssets(compiler, newStats)).toMatchSnapshot("assets");
    expect(getErrors(newStats)).toMatchSnapshot("errors");
    expect(getWarnings(newStats)).toMatchSnapshot("warnings");

    await new Promise((resolve) => {
      compiler.close(() => {
        resolve();
      });
    });
  });

  it('should work with "filesystem" value for the "cache.type" option when the `minify` options is custom option and keep errors', async () => {
    const compiler = getCompiler({
      cache: {
        type: "filesystem",
        cacheDirectory: fileSystemCacheDirectory5,
      },
    });

    new MinimizerPlugin({
      minify(input) {
        const [[, code]] = Object.entries(input);
        const isOldNodeJs = process.version.match(/^v(\d+)/)[1] === "10";

        return {
          code,
          errors: [isOldNodeJs ? "Error 1" : new Error("Error 1"), "Error 2"],
        };
      },
    }).apply(compiler);

    let getCounter = 0;

    compiler.cache.hooks.get.tap(
      { name: "TestCache", stage: -100 },
      (identifier) => {
        if (identifier.includes("TerserWebpackPlugin")) {
          getCounter += 1;
        }
      },
    );

    let storeCounter = 0;

    compiler.cache.hooks.store.tap(
      { name: "TestCache", stage: -100 },
      (identifier) => {
        if (identifier.includes("TerserWebpackPlugin")) {
          storeCounter += 1;
        }
      },
    );

    const stats = await compile(compiler);

    // Get cache for assets
    expect(getCounter).toBe(1);
    // Store cached assets
    expect(storeCounter).toBe(1);
    // expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");

    getCounter = 0;
    storeCounter = 0;

    await new Promise((resolve) => {
      compiler.close(() => {
        resolve();
      });
    });

    const newStats = await compile(compiler);

    // Get cache for assets
    expect(getCounter).toBe(1);
    // No need to store, we got cached assets
    expect(storeCounter).toBe(0);
    // expect(readsAssets(compiler, newStats)).toMatchSnapshot("assets");
    expect(getErrors(newStats)).toMatchSnapshot("errors");
    expect(getWarnings(newStats)).toMatchSnapshot("warnings");

    await new Promise((resolve) => {
      compiler.close(() => {
        resolve();
      });
    });
  });
});
