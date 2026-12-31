import path from "path";
import zlib from "zlib";

import MinimizerPlugin from "../src/index";
import { terserMinimize } from "../src/utils.js";

import {
  compile,
  getCompiler,
  getErrors,
  getWarnings,
  spyCompilerWorker,
} from "./helpers";

jest.mock("os", () => {
  const actualOs = jest.requireActual("os");
  const isAvailableParallelism =
    typeof actualOs.availableParallelism !== "undefined";

  const mocked = {
    availableParallelism: isAvailableParallelism ? jest.fn(() => 4) : undefined,
    cpus: jest.fn(() => ({ length: 4 })),
  };

  return { ...actualOs, ...mocked };
});

/**
 * @param {import("webpack").Compiler} compiler compiler
 * @param {import("webpack").Stats} stats stats
 * @param {string} name asset name
 * @returns {Buffer} its emitted bytes
 */
const readBytes = (compiler, stats, name) =>
  compiler.outputFileSystem.readFileSync(
    path.join(stats.compilation.outputOptions.path, name),
  );

describe("parallel across stages", () => {
  let compiler;
  let createWorker;

  beforeEach(() => {
    jest.clearAllMocks();

    createWorker = spyCompilerWorker();

    compiler = getCompiler({
      entry: {
        one: path.resolve(__dirname, "./fixtures/entry.js"),
        two: path.resolve(__dirname, "./fixtures/entry.js"),
        three: path.resolve(__dirname, "./fixtures/entry.js"),
        four: path.resolve(__dirname, "./fixtures/entry.js"),
      },
    });
  });

  afterEach(() => {
    createWorker.mockRestore();
  });

  it("should keep one pool when `compress` minifies beside a worker minimizer", async () => {
    new MinimizerPlugin({
      parallel: true,
      minimizer: [
        terserMinimize,
        {
          implementation: MinimizerPlugin.compress,
          options: { algorithm: "gzip" },
        },
      ],
    }).apply(compiler);

    const stats = await compile(compiler);

    // The two run a stage apart, and only one of them can reach a worker, so
    // the extra pass costs no pool at all.
    expect(createWorker).toHaveBeenCalledTimes(1);
    expect(getErrors(stats)).toEqual([]);
    expect(getWarnings(stats)).toEqual([]);
  });

  it("should compress what the worker minified", async () => {
    new MinimizerPlugin({
      parallel: true,
      minimizer: [
        terserMinimize,
        {
          implementation: MinimizerPlugin.compress,
          options: { algorithm: "gzip" },
        },
      ],
    }).apply(compiler);

    const stats = await compile(compiler);
    const text = zlib
      .gunzipSync(readBytes(compiler, stats, "one.js"))
      .toString();

    // Minified first and compressed second, through the asset rather than in
    // one pass: what comes back out is terser's output, not the original.
    expect(text).not.toContain("\n\n");
    expect(text.length).toBeGreaterThan(0);
    expect(getErrors(stats)).toEqual([]);
  });

  it("should start no pool for `compress` on its own", async () => {
    new MinimizerPlugin({
      parallel: true,
      minimizer: {
        implementation: MinimizerPlugin.compress,
        options: { algorithm: "gzip" },
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    // It declares `supportsWorker` false — its bytes have no way across — so
    // nothing is spawned rather than a pool being built and left idle.
    expect(createWorker).not.toHaveBeenCalled();
    expect(getErrors(stats)).toEqual([]);
  });

  it("should start no pool for a generator", async () => {
    new MinimizerPlugin({
      parallel: true,
      minimizer: terserMinimize,
      generate: {
        implementation: MinimizerPlugin.compress,
        options: { algorithm: "gzip" },
        type: "asset",
        filename: "[path][base].gz",
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    // Generating runs in process, so the only pool is the minimizer's.
    expect(createWorker).toHaveBeenCalledTimes(1);
    expect(Object.keys(stats.compilation.assets)).toContain("one.js.gz");
    expect(getErrors(stats)).toEqual([]);
  });

  it("should ask for the same threads when two minimizers ask for two stages", async () => {
    // Self-contained: a minify function reaches the pool as source and carries
    // nothing from this module's scope with it.
    const late = (input) => ({
      code: `/* late */${Object.values(input)[0]}`,
    });

    late.getStage = (compilation) =>
      compilation.PROCESS_ASSETS_STAGE_OPTIMIZE_TRANSFER;

    new MinimizerPlugin({
      parallel: true,
      minimizer: [terserMinimize, late],
    }).apply(compiler);

    const stats = await compile(compiler);

    // Two passes ask for the same worker with the same number of threads, which
    // webpack answers with one pool.
    const [first, second] = createWorker.mock.calls;

    expect(createWorker).toHaveBeenCalledTimes(2);
    expect(second).toEqual(first);
    expect(getErrors(stats)).toEqual([]);
  });
});
