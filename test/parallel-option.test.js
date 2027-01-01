import fs from "fs";
import os from "os";
import path from "path";

import { Worker } from "jest-worker";

import { canMinifyByPath } from "../src/implementation.js";
import MinimizerPlugin from "../src/index";
import { minify as minifyWorker, transform } from "../src/minify.js";
import serialize from "../src/serialize-javascript.js";
import { selectPoolAssets, terserMinify } from "../src/utils.js";

import {
  compile,
  getCompiler,
  getErrors,
  getWarnings,
  hideCompilerWorker,
  readsAssets,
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

// Based on https://github.com/facebook/jest/blob/edde20f75665c2b1e3c8937f758902b5cf28a7b4/packages/jest-runner/src/__tests__/test_runner.test.js
let workerTransform;
let workerMinify;
let workerEnd;

const ENABLE_WORKER_THREADS =
  typeof process.env.ENABLE_WORKER_THREADS !== "undefined"
    ? process.env.ENABLE_WORKER_THREADS === "true"
    : true;

const WORKER_THREADS_AVAILABLE = (() => {
  try {
    require("worker_threads");
    return true;
  } catch (_error) {
    return false;
  }
})();

const CAN_USE_WORKER_THREADS =
  ENABLE_WORKER_THREADS && WORKER_THREADS_AVAILABLE;

jest.mock("jest-worker", () => ({
  Worker: jest.fn().mockImplementation((workerPath) => ({
    transform: (workerTransform = jest.fn((data) =>
      require(workerPath).transform(data),
    )),
    minify: (workerMinify = jest.fn((data) =>
      require(workerPath).minify(data),
    )),
    end: (workerEnd = jest.fn()),
    getStderr: jest.fn(),
    getStdout: jest.fn(),
  })),
}));

const workerPath = require.resolve("../src/minify");

const getParallelism = () => {
  if (typeof os.availableParallelism !== "undefined") {
    return os.availableParallelism();
  }

  return os.cpus().length;
};

/**
 * Two entries of 750 kB each, past terser's `getMinPoolInputSize` together; a
 * string literal keeps them quick to minify.
 * @returns {{ dir: string, entries: Record<string, string> }} where they are
 */
const writeLargeEntries = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "minimizer-pool-"));
  const entries = {};

  for (const name of ["one", "two"]) {
    const file = path.join(dir, `${name}.js`);

    fs.writeFileSync(
      file,
      `module.exports = ${JSON.stringify(name.repeat(250 * 1024))};`,
    );
    entries[name] = file;
  }

  return { dir, entries };
};

/**
 * Removes what `writeLargeEntries` wrote, without `fs.rmSync` (Node 14.14+).
 * @param {string} dir the directory
 * @param {Record<string, string>} entries the files in it
 */
const removeEntries = (dir, entries) => {
  for (const file of Object.values(entries)) {
    fs.unlinkSync(file);
  }

  fs.rmdirSync(dir);
};

describe("parallel option", () => {
  // these cases cover the jest-worker pool
  let restoreCompilerWorker;

  beforeAll(() => {
    restoreCompilerWorker = hideCompilerWorker();
  });

  let compiler;

  beforeEach(() => {
    jest.clearAllMocks();

    compiler = getCompiler({
      entry: {
        one: path.resolve(__dirname, "./fixtures/entry.js"),
        two: path.resolve(__dirname, "./fixtures/entry.js"),
        three: path.resolve(__dirname, "./fixtures/entry.js"),
        four: path.resolve(__dirname, "./fixtures/entry.js"),
      },
    });
  });

  afterAll(() => {
    restoreCompilerWorker();
  });

  it("should match snapshot when a value is not specify", async () => {
    new MinimizerPlugin().apply(compiler);

    const stats = await compile(compiler);

    expect(Worker).not.toHaveBeenCalled();

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should use transform when implementation is an inline function", async () => {
    const impl = async (input, map, options, extractComments) =>
      terserMinify(input, map, options, extractComments);

    new MinimizerPlugin({ parallel: true, minify: impl }).apply(compiler);

    const stats = await compile(compiler);

    expect(Worker).toHaveBeenCalledTimes(1);
    expect(workerTransform).toHaveBeenCalledTimes(
      Object.keys(stats.compilation.assets).length,
    );
    expect(workerMinify).not.toHaveBeenCalled();
    expect(workerEnd).toHaveBeenCalledTimes(1);
  });

  it("should minify by path when implementation is a module path string", async () => {
    new MinimizerPlugin({
      parallel: true,
      minify: path.resolve(__dirname, "./fixtures/minify-default-export.js"),
    }).apply(compiler);

    await compile(compiler);

    expect(workerMinify).toHaveBeenCalled();
    expect(workerTransform).not.toHaveBeenCalled();
    expect(workerMinify.mock.calls[0][0].minimizer.implementation).toEqual([
      path.resolve(__dirname, "./fixtures/minify-default-export.js"),
    ]);
  });

  it("should minify by path when a function names its module", async () => {
    const minify = require("./fixtures/minify-self-path.js");

    new MinimizerPlugin({ parallel: true, minify }).apply(compiler);

    const stats = await compile(compiler);

    expect(getErrors(stats)).toEqual([]);
    expect(workerMinify).toHaveBeenCalled();
    expect(workerTransform).not.toHaveBeenCalled();
    expect(workerMinify.mock.calls[0][0].minimizer.implementation).toEqual([
      { path: minify.path },
    ]);
    expect(
      Object.values(readsAssets(compiler, stats)).every((code) =>
        code.startsWith("/* self */"),
      ),
    ).toBe(true);
  });

  it("should call a function that names its module as it is with no worker", async () => {
    const minify = Object.assign(
      jest.fn(async (input) => ({ code: Object.values(input)[0] })),
      { path: "/does/not/exist.js" },
    );

    new MinimizerPlugin({ parallel: false, minify }).apply(compiler);

    expect(getErrors(await compile(compiler))).toEqual([]);
    expect(minify).toHaveBeenCalledTimes(4);
  });

  it("should use transform where one of several is an inline function", async () => {
    new MinimizerPlugin({
      parallel: true,
      minify: [
        path.resolve(__dirname, "./fixtures/minify-default-export.js"),
        async (input, map, options, extractComments) =>
          terserMinify(input, map, options, extractComments),
      ],
    }).apply(compiler);

    await compile(compiler);

    // A worker requires what it is given a path to, and rebuilds what it is
    // given a function from — one of each leaves the whole task on the second.
    expect(workerTransform).toHaveBeenCalled();
    expect(workerMinify).not.toHaveBeenCalled();
  });

  it("should cache a path minimizer apart from another path", async () => {
    /**
     * @param {string} fixture the minimizer's module
     * @returns {Promise<string[]>} the cache identifiers it asked for
     */
    const identifiersFrom = async (fixture) => {
      const own = getCompiler({
        entry: { one: path.resolve(__dirname, "./fixtures/entry.js") },
      });
      const asked = [];

      own.cache.hooks.get.tap({ name: "ReadCacheKeys", stage: -100 }, (id) => {
        if (id.includes("TerserWebpackPlugin")) {
          asked.push(id);
        }
      });
      new MinimizerPlugin({
        parallel: true,
        minify: path.resolve(__dirname, fixture),
      }).apply(own);

      await compile(own);

      return asked;
    };

    const first = await identifiersFrom("./fixtures/minify-default-export.js");
    const second = await identifiersFrom(
      "./fixtures/minify-default-property.js",
    );

    // Neither module reports a version, so the path is all that tells them
    // apart — a warm cache would otherwise answer for whichever ran first.
    expect(first.length).toBeGreaterThan(0);
    expect(second).not.toEqual(first);
  });

  it("should use transform when `extractComments` is a function", async () => {
    new MinimizerPlugin({
      parallel: true,
      extractComments: (astNode, comment) => comment.value.includes("@license"),
    }).apply(compiler);

    const stats = await compile(compiler);

    // The payload reaches a required minimizer as it is, and a structured
    // clone throws on a function rather than dropping it.
    expect(workerTransform).toHaveBeenCalled();
    expect(workerMinify).not.toHaveBeenCalled();
    expect(getErrors(stats)).toEqual([]);
  });

  it("should use transform when a minimizer's own options hold a function", async () => {
    new MinimizerPlugin({
      parallel: true,
      minimizerOptions: {
        format: { comments: (astNode, comment) => comment.value.length > 0 },
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(workerTransform).toHaveBeenCalled();
    expect(workerMinify).not.toHaveBeenCalled();
    expect(getErrors(stats)).toEqual([]);
  });

  it("should minify by path when extractComments is a RegExp", async () => {
    new MinimizerPlugin({
      parallel: true,
      extractComments: /license/i,
    }).apply(compiler);

    await compile(compiler);

    if (CAN_USE_WORKER_THREADS) {
      expect(workerMinify).toHaveBeenCalled();
      expect(workerTransform).not.toHaveBeenCalled();
    } else {
      expect(workerTransform).toHaveBeenCalled();
      expect(workerMinify).not.toHaveBeenCalled();
    }
  });

  it('should match snapshot for the "false" value', async () => {
    new MinimizerPlugin({ parallel: false }).apply(compiler);

    const stats = await compile(compiler);

    expect(Worker).not.toHaveBeenCalled();

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot for the "true" value', async () => {
    new MinimizerPlugin({ parallel: true }).apply(compiler);

    const stats = await compile(compiler);

    expect(Worker).toHaveBeenCalledTimes(1);
    expect(Worker).toHaveBeenLastCalledWith(workerPath, {
      enableWorkerThreads: ENABLE_WORKER_THREADS,
      numWorkers: getParallelism() - 1,
    });
    expect(workerMinify).toHaveBeenCalledTimes(
      Object.keys(stats.compilation.assets).length,
    );
    expect(workerEnd).toHaveBeenCalledTimes(1);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot for the "undefined" value', async () => {
    new MinimizerPlugin({ parallel: undefined }).apply(compiler);

    const stats = await compile(compiler);

    expect(Worker).not.toHaveBeenCalled();

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot for the "2" value', async () => {
    new MinimizerPlugin({ parallel: 2 }).apply(compiler);

    const stats = await compile(compiler);

    expect(Worker).toHaveBeenCalledTimes(1);
    expect(Worker).toHaveBeenLastCalledWith(workerPath, {
      enableWorkerThreads: ENABLE_WORKER_THREADS,
      numWorkers: 2,
    });
    expect(workerMinify).toHaveBeenCalledTimes(
      Object.keys(stats.compilation.assets).length,
    );
    expect(workerEnd).toHaveBeenCalledTimes(1);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot for the "true" value when only one file passed', async () => {
    compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/entry.js"),
    });

    new MinimizerPlugin({ parallel: true }).apply(compiler);

    const stats = await compile(compiler);

    expect(Worker).toHaveBeenCalledTimes(1);
    expect(Worker).toHaveBeenLastCalledWith(workerPath, {
      enableWorkerThreads: ENABLE_WORKER_THREADS,
      numWorkers: Math.min(1, os.cpus().length - 1),
    });
    expect(workerMinify).toHaveBeenCalledTimes(
      Object.keys(stats.compilation.assets).length,
    );
    expect(workerEnd).toHaveBeenCalledTimes(1);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot for the "true" value and the number of files is less than the number of cores', async () => {
    const entries = {};

    for (let i = 0; i < os.cpus().length / 2; i++) {
      entries[`entry-${i}`] = path.resolve(__dirname, "./fixtures/entry.js");
    }

    compiler = getCompiler({ entry: entries });

    new MinimizerPlugin({ parallel: true }).apply(compiler);

    const stats = await compile(compiler);

    expect(Worker).toHaveBeenCalledTimes(1);
    expect(Worker).toHaveBeenLastCalledWith(workerPath, {
      enableWorkerThreads: ENABLE_WORKER_THREADS,
      numWorkers: Math.min(Object.keys(entries).length, os.cpus().length - 1),
    });
    expect(workerMinify).toHaveBeenCalledTimes(
      Object.keys(stats.compilation.assets).length,
    );
    expect(workerEnd).toHaveBeenCalledTimes(1);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot for the "true" value and the number of files is same than the number of cores', async () => {
    const entries = {};

    for (let i = 0; i < os.cpus().length; i++) {
      entries[`entry-${i}`] = path.resolve(__dirname, "./fixtures/entry.js");
    }

    compiler = getCompiler({ entry: entries });

    new MinimizerPlugin({ parallel: true }).apply(compiler);

    const stats = await compile(compiler);

    expect(Worker).toHaveBeenCalledTimes(1);
    expect(Worker).toHaveBeenLastCalledWith(workerPath, {
      enableWorkerThreads: ENABLE_WORKER_THREADS,
      numWorkers: Math.min(Object.keys(entries).length, os.cpus().length - 1),
    });
    expect(workerMinify).toHaveBeenCalledTimes(
      Object.keys(stats.compilation.assets).length,
    );
    expect(workerEnd).toHaveBeenCalledTimes(1);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot for the "true" value and the number of files is more than the number of cores', async () => {
    const entries = {};

    for (let i = 0; i < os.cpus().length * 2; i++) {
      entries[`entry-${i}`] = path.resolve(__dirname, "./fixtures/entry.js");
    }

    compiler = getCompiler({
      entry: {
        one: path.resolve(__dirname, "./fixtures/entry.js"),
        two: path.resolve(__dirname, "./fixtures/entry.js"),
        three: path.resolve(__dirname, "./fixtures/entry.js"),
        four: path.resolve(__dirname, "./fixtures/entry.js"),
        five: path.resolve(__dirname, "./fixtures/entry.js"),
        six: path.resolve(__dirname, "./fixtures/entry.js"),
        seven: path.resolve(__dirname, "./fixtures/entry.js"),
        eight: path.resolve(__dirname, "./fixtures/entry.js"),
      },
    });

    new MinimizerPlugin({ parallel: true }).apply(compiler);

    const stats = await compile(compiler);

    expect(Worker).toHaveBeenCalledTimes(1);
    expect(Worker).toHaveBeenLastCalledWith(workerPath, {
      enableWorkerThreads: ENABLE_WORKER_THREADS,
      numWorkers: Math.min(Object.keys(entries).length, os.cpus().length - 1),
    });
    expect(workerMinify).toHaveBeenCalledTimes(
      Object.keys(stats.compilation.assets).length,
    );
    expect(workerEnd).toHaveBeenCalledTimes(1);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should end the worker pool when an asset fails after the worker ran", async () => {
    new MinimizerPlugin({
      parallel: true,
      extractComments: {
        condition: "all",
        banner: () => {
          throw new Error("banner failed");
        },
      },
    }).apply(compiler);

    await expect(compile(compiler)).rejects.toThrow("banner failed");

    // Whatever the pool was started for has to be shut down again — this
    // failure used to leave its workers running.
    expect(Worker).toHaveBeenCalledTimes(1);
    expect(workerEnd).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["not specified", {}],
    ["undefined", { parallel: undefined }],
  ])("should be auto when a value is %s", async (name, options) => {
    const { dir, entries } = writeLargeEntries();

    compiler = getCompiler({ entry: entries });
    new MinimizerPlugin(options).apply(compiler);

    expect(getErrors(await compile(compiler))).toEqual([]);
    expect(Worker).toHaveBeenCalledTimes(1);

    removeEntries(dir, entries);
  });

  it("should keep a custom minimizer on a worker by default, one asset too", async () => {
    compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/entry.js"),
    });

    new MinimizerPlugin({
      minify: (input) => ({ code: Object.values(input)[0] }),
    }).apply(compiler);

    expect(getErrors(await compile(compiler))).toEqual([]);
    expect(Worker).toHaveBeenCalledTimes(1);
    expect(workerTransform).toHaveBeenCalledTimes(1);
  });

  it('should keep a small build here with the "auto" value', async () => {
    compiler = getCompiler({
      entry: {
        one: path.resolve(__dirname, "./fixtures/entry.js"),
        two: path.resolve(__dirname, "./fixtures/entry.js"),
      },
    });

    new MinimizerPlugin({ parallel: "auto" }).apply(compiler);

    const stats = await compile(compiler);

    expect(getErrors(stats)).toEqual([]);
    expect(Worker).not.toHaveBeenCalled();
  });

  it("should start the pool with the auto value once there is enough to minify", async () => {
    const { dir, entries } = writeLargeEntries();

    compiler = getCompiler({ entry: entries });

    new MinimizerPlugin({ parallel: "auto" }).apply(compiler);

    const stats = await compile(compiler);

    expect(getErrors(stats)).toEqual([]);
    expect(Worker).toHaveBeenCalledTimes(1);
    expect(Worker).toHaveBeenLastCalledWith(workerPath, {
      enableWorkerThreads: ENABLE_WORKER_THREADS,
      numWorkers: 2,
    });
    expect(workerMinify).toHaveBeenCalledTimes(2);
    expect(workerTransform).not.toHaveBeenCalled();
    expect(workerMinify.mock.calls[0][0].minimizer.implementation).toEqual([
      {
        path: require.resolve("../src/utils.js"),
        export: "terserMinify",
      },
    ]);
    expect(workerEnd).toHaveBeenCalledTimes(1);

    removeEntries(dir, entries);
  });

  it.each([
    ["declares no cutoff", undefined],
    ["declares no size", () => undefined],
  ])(
    "should start the pool with the auto value for a small build when its minimizer %s",
    async (name, getMinPoolInputSize) => {
      const minify = (input) => ({ code: Object.values(input)[0] });

      minify.getMinPoolInputSize = getMinPoolInputSize;

      compiler = getCompiler({
        entry: {
          one: path.resolve(__dirname, "./fixtures/entry.js"),
          two: path.resolve(__dirname, "./fixtures/entry.js"),
        },
      });

      new MinimizerPlugin({ minify, parallel: "auto" }).apply(compiler);

      const stats = await compile(compiler);

      expect(getErrors(stats)).toEqual([]);
      expect(Worker).toHaveBeenCalledTimes(1);
    },
  );

  it("should keep the work here with the auto value when its minimizer never pays for a pool", async () => {
    const { dir, entries } = writeLargeEntries();
    const minify = (input) => ({ code: Object.values(input)[0] });

    minify.getMinPoolInputSize = () => Number.POSITIVE_INFINITY;
    compiler = getCompiler({ entry: entries });

    new MinimizerPlugin({ minify, parallel: "auto" }).apply(compiler);

    const stats = await compile(compiler);

    expect(getErrors(stats)).toEqual([]);
    expect(Worker).not.toHaveBeenCalled();

    removeEntries(dir, entries);
  });

  it("should not count an asset for a minimizer preferring the main thread toward the auto value", async () => {
    const mainThread = (input) => ({ code: Object.values(input)[0] });

    mainThread.prefersMainThread = () => true;

    compiler = getCompiler({
      entry: {
        one: path.resolve(__dirname, "./fixtures/entry.js"),
        two: path.resolve(__dirname, "./fixtures/entry.js"),
      },
    });

    new MinimizerPlugin({ minify: mainThread, parallel: "auto" }).apply(
      compiler,
    );

    const stats = await compile(compiler);

    expect(getErrors(stats)).toEqual([]);
    expect(Worker).not.toHaveBeenCalled();
  });

  it("should not count an asset that stays here toward the auto value", async () => {
    const inlineOnly = (input) => ({ code: Object.values(input)[0] });

    inlineOnly.supportsWorker = () => false;
    inlineOnly.filter = (name) => name.startsWith("two");

    compiler = getCompiler({
      entry: {
        one: path.resolve(__dirname, "./fixtures/entry.js"),
        two: path.resolve(__dirname, "./fixtures/entry.js"),
      },
    });

    new MinimizerPlugin({
      minify: [MinimizerPlugin.terserMinify, inlineOnly],
      parallel: "auto",
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(getErrors(stats)).toEqual([]);
    expect(Worker).not.toHaveBeenCalled();
  });

  it("should send only the minimizers that pay for the pool to it with the auto value", async () => {
    const { dir, entries } = writeLargeEntries();
    const here = [];
    // Not serialized, as it stays here, so it may close over `here`
    const small = (input) => {
      const [[name, code]] = Object.entries(input);

      here.push(name);

      return { code };
    };

    small.filter = (name) => /small/.test(name);
    small.getMinPoolInputSize = () => 1024 * 1024;

    const large = (input) => ({ code: Object.values(input)[0] });

    large.filter = (name) => !/small/.test(name);
    large.getMinPoolInputSize = () => 384 * 1024;

    compiler = getCompiler({
      entry: {
        ...entries,
        "small-one": path.resolve(__dirname, "./fixtures/entry.js"),
        "small-two": path.resolve(__dirname, "./fixtures/entry.js"),
      },
    });

    new MinimizerPlugin({ minify: [large, small], parallel: "auto" }).apply(
      compiler,
    );

    const stats = await compile(compiler);

    expect(getErrors(stats)).toEqual([]);
    expect(Worker).toHaveBeenCalledTimes(1);
    // Two assets go there, so there is nothing for a third worker
    expect(Worker).toHaveBeenLastCalledWith(workerPath, {
      enableWorkerThreads: ENABLE_WORKER_THREADS,
      numWorkers: 2,
    });
    expect(workerTransform).toHaveBeenCalledTimes(2);
    expect(here).toHaveLength(2);
    expect(here.every((name) => /small/.test(name))).toBe(true);

    removeEntries(dir, entries);
  });

  it.each([
    ["terserMinify", [240, 384, 384, 96]],
    ["uglifyJsMinify", [96, 96, 96, 96]],
    ["cssnanoMinify", [96, 160, 160, 96]],
    ["cssoMinify", [1280, 2048, 2048, 1024]],
    ["cleanCssMinify", [1024, 1792, 1792, 448]],
    ["htmlMinifierTerser", [2048, 3072, 3072, 1536]],
    ["svgoMinify", [512, 1024, 1024, 512]],
    ["lightningCssMinify", [Infinity, Infinity, Infinity, Infinity]],
    ["minifyHtmlNode", [Infinity, Infinity, Infinity, Infinity]],
  ])("should ask for the input `%s` was measured to need", (name, sizes) => {
    expect(
      [2, 3, 4, 5].map(
        (workers) => MinimizerPlugin[name].getMinPoolInputSize(workers) / 1024,
      ),
    ).toEqual(sizes);
  });

  it("should tell a minimizer how many workers there may be with the auto value", async () => {
    const cores = jest
      .spyOn(MinimizerPlugin, "getAvailableNumberOfCores")
      .mockReturnValue(7);
    const minify = (input) => ({ code: Object.values(input)[0] });
    const given = [];

    // Never pays, so the pool does not start
    minify.getMinPoolInputSize = (workers) => {
      given.push(workers);

      return Infinity;
    };

    try {
      for (const count of [3, 9]) {
        const entry = {};

        for (let i = 0; i < count; i++) {
          entry[`entry-${i}`] = path.resolve(__dirname, "./fixtures/entry.js");
        }

        compiler = getCompiler({ entry });
        new MinimizerPlugin({ minify, parallel: "auto" }).apply(compiler);

        const stats = await compile(compiler);

        expect(getErrors(stats)).toEqual([]);
      }

      // As many as there are assets, and no more than there are cores
      expect(given).toEqual([3, 7]);
      expect(Worker).not.toHaveBeenCalled();
    } finally {
      cores.mockRestore();
    }
  });

  it("should keep the work here with the auto value when only one worker is free", async () => {
    const cores = jest
      .spyOn(MinimizerPlugin, "getAvailableNumberOfCores")
      .mockReturnValue(1);
    const { dir, entries } = writeLargeEntries();

    compiler = getCompiler({ entry: entries });

    try {
      new MinimizerPlugin({ parallel: "auto" }).apply(compiler);
    } finally {
      cores.mockRestore();
    }

    const stats = await compile(compiler);

    expect(getErrors(stats)).toEqual([]);
    // One worker would only move the work off a main thread that then waits.
    expect(Worker).not.toHaveBeenCalled();

    removeEntries(dir, entries);
  });
});

describe("selectPoolAssets", () => {
  const asset = (name, size, ...matched) => ({ name, size, matched });
  const select = (assets, sizes, workers = 3) => [
    ...selectPoolAssets(assets, (i) => sizes[i], workers),
  ];

  it("should select assets once their minimizer pays for the pool", () => {
    const six = (size) =>
      ["a", "b", "c", "d", "e", "f"].map((name) => asset(name, size, 0));

    expect(select(six(16), [100])).toEqual([]);
    expect(select(six(17), [100])).toHaveLength(6);
  });

  it("should weigh each minimizer on its own", () => {
    const assets = [
      asset("a.js", 200, 0),
      asset("b.js", 200, 0),
      asset("a.css", 200, 1),
      asset("b.css", 200, 1),
    ];

    expect(select(assets, [100, 1000])).toEqual(["a.js", "b.js"]);
    // neither pays, though together they are past one cutoff
    expect(select(assets, [400, 400])).toEqual([]);
  });

  it("should ask for the workers the assets keep busy", () => {
    const given = [];
    const ask = (assets, workers) =>
      selectPoolAssets(
        assets,
        (i, count) => {
          given.push(count);

          return Infinity;
        },
        workers,
      );

    // A tiny runtime beside two entries needs no third worker
    ask([asset("a", 500, 0), asset("b", 500, 0), asset("c", 1, 0)], 7);
    ask([asset("a", 500, 0), asset("b", 500, 0), asset("c", 500, 0)], 7);
    ask([asset("a", 0, 0), asset("b", 0, 0)], 7);

    expect(given).toEqual([2, 3, 2]);
  });

  it("should not wait on a pool for one large asset", () => {
    expect(
      select(
        [asset("a", 1000, 0), asset("b", 10, 0), asset("c", 10, 0)],
        [100],
      ),
    ).toEqual([]);
  });

  it("should not select for one asset or one worker", () => {
    expect(select([asset("a", 1000, 0)], [100])).toEqual([]);
    expect(
      select([asset("a", 1000, 0), asset("b", 1000, 0)], [100], 1),
    ).toEqual([]);
  });

  it("should always select for a minimizer that declares nothing", () => {
    expect(select([asset("a", 1, 0)], [undefined])).toEqual(["a"]);
    expect(select([asset("a", 1, 0, 1)], [Infinity, undefined])).toEqual(["a"]);
    expect(select([asset("a", 1, 0, 1)], [0, undefined])).toEqual(["a"]);
    expect(select([asset("a", 1, 0, 1)], [undefined, 0])).toEqual(["a"]);
    expect(select([asset("a", 1, 0)], [0])).toEqual([]);
  });

  it("should add up minimizers that run one after another", () => {
    const assets = [asset("a", 80, 0, 1), asset("b", 80, 0, 1)];

    expect(select(assets, [200, 100])).toHaveLength(2);
    expect(select(assets, [Infinity, 200])).toEqual([]);
    expect(select(assets, [Infinity, undefined])).toHaveLength(2);
  });

  it("should ask each minimizer for the workers its own assets can use", () => {
    const given = [];
    const assets = [
      ...["a", "b"].map((name) => asset(name, 100, 0)),
      ...["c", "d", "e", "f"].map((name) => asset(name, 100, 1)),
      asset("g", 100, 2),
    ];

    selectPoolAssets(
      assets,
      (...args) => {
        given.push(args);

        return 100;
      },
      3,
    );

    expect(given).toEqual([
      [0, 2],
      [1, 3],
      [2, 1],
    ]);
  });

  it("should never select for a minimizer that never pays", () => {
    expect(
      select([asset("a", 1e9, 0), asset("b", 1e9, 0)], [Infinity]),
    ).toEqual([]);
  });
});

describe("worker", () => {
  it("should minify via implementation path without serialize/new Function", async () => {
    const options = {
      name: "test1.js",
      input: "var foo = 1;/* hello */",
      minimizer: {
        implementation: {
          path: require.resolve("../src/utils.js"),
          export: "terserMinify",
        },
      },
      extractComments: false,
    };

    expect(canMinifyByPath(options)).toBe(true);

    const workerResult = await minifyWorker(options);

    expect(workerResult.code).toContain("foo");
    expect(workerResult).toMatchSnapshot();
  });

  it('should match snapshot when options.extractComments is "false"', async () => {
    const options = {
      name: "test1.js",
      input:
        "var foo = 1;/* hello */\n// Comment\n/* duplicate */\n/* duplicate */",
      minimizer: {
        implementation: terserMinify,
      },
      extractComments: false,
    };
    const workerResult = await transform(serialize(options));

    expect(workerResult).toMatchSnapshot();
  });

  it('should match snapshot when options.extractComments is "true"', async () => {
    const options = {
      name: "test1.js",
      input:
        "var foo = 1;/* hello */\n// Comment\n/* duplicate */\n/* duplicate */",
      minimizer: {
        implementation: terserMinify,
      },
      extractComments: true,
    };
    const workerResult = await transform(serialize(options));

    expect(workerResult).toMatchSnapshot();
  });

  it("should match snapshot when options.extractComments is RegExp", async () => {
    const options = {
      name: "test1.js",
      input:
        "var foo = 1;/* hello */\n// Comment\n/* duplicate */\n/* duplicate */",
      minimizer: {
        implementation: terserMinify,
      },
      extractComments: /hello/,
    };
    const workerResult = await transform(serialize(options));

    expect(workerResult).toMatchSnapshot();
  });

  it("should match snapshot when options.extractComments is Function", async () => {
    const options = {
      name: "test1.js",
      input:
        "var foo = 1;/* hello */\n// Comment\n/* duplicate */\n/* duplicate */",
      minimizer: {
        implementation: terserMinify,
      },
      extractComments: () => true,
    };
    const workerResult = await transform(serialize(options));

    expect(workerResult).toMatchSnapshot();
  });

  it("should match snapshot when options.extractComments is empty Object", async () => {
    const options = {
      name: "test1.js",
      input:
        "var foo = 1;/* hello */\n// Comment\n/* duplicate */\n/* duplicate */",
      minimizer: {
        implementation: terserMinify,
      },
      extractComments: {},
    };
    const workerResult = await transform(serialize(options));

    expect(workerResult).toMatchSnapshot();
  });

  it('should match snapshot when options.extractComments is Object with "true" value', async () => {
    const options = {
      name: "test1.js",
      input:
        "var foo = 1;/* hello */\n// Comment\n/* duplicate */\n/* duplicate */",
      minimizer: {
        implementation: terserMinify,
      },
      extractComments: {
        condition: true,
      },
    };
    const workerResult = await transform(serialize(options));

    expect(workerResult).toMatchSnapshot();
  });

  it('should match snapshot when options.extractComments is Object with "some" value', async () => {
    const options = {
      name: "test1.js",
      input:
        "var foo = 1;/* hello */\n// Comment\n/* duplicate */\n/* duplicate */",
      minimizer: {
        implementation: terserMinify,
      },
      extractComments: {
        condition: "some",
      },
    };
    const workerResult = await transform(serialize(options));

    expect(workerResult).toMatchSnapshot();
  });

  it('should match snapshot when options.extractComments is Object with "all" value', async () => {
    const options = {
      name: "test1.js",
      input:
        "var foo = 1;/* hello */\n// Comment\n/* duplicate */\n/* duplicate */",
      minimizer: {
        implementation: terserMinify,
      },
      extractComments: {
        condition: "all",
      },
    };
    const workerResult = await transform(serialize(options));

    expect(workerResult).toMatchSnapshot();
  });

  it('should match snapshot when options.extractComments is "all" value', async () => {
    const options = {
      name: "test1.js",
      input:
        "var foo = 1;/* hello */\n// Comment\n/* duplicate */\n/* duplicate */",
      minimizer: {
        implementation: terserMinify,
      },
      extractComments: "all",
    };
    const workerResult = await transform(serialize(options));

    expect(workerResult).toMatchSnapshot();
  });

  it('should match snapshot when options.extractComments is "some" value', async () => {
    const options = {
      name: "test1.js",
      input:
        "var foo = 1;/* hello */\n// Comment\n/* duplicate */\n/* duplicate */",
      minimizer: {
        implementation: terserMinify,
      },
      extractComments: "some",
    };
    const workerResult = await transform(serialize(options));

    expect(workerResult).toMatchSnapshot();
  });

  it("normalizes when minimizerOptions.output.comments is string: all", async () => {
    const options = {
      name: "test2.js",
      input:
        "var foo = 1;/* hello */\n// Comment\n/* duplicate */\n/* duplicate */",
      minimizer: {
        implementation: terserMinify,
        options: {
          output: {
            comments: "all",
          },
        },
      },
    };
    const workerResult = await transform(serialize(options));

    expect(workerResult).toMatchSnapshot();
  });

  it("should match snapshot when minimizerOptions.compress.comments is boolean", async () => {
    const options = {
      name: "test3.js",
      input:
        "var foo = 1;/* hello */\n// Comment\n/* duplicate */\n/* duplicate */",
      minimizer: {
        implementation: terserMinify,
        options: {
          compress: true,
        },
      },
    };
    const workerResult = await transform(serialize(options));

    expect(workerResult).toMatchSnapshot();
  });

  it("should match snapshot when minimizerOptions.compress.comments is object", async () => {
    const options = {
      name: "test3.js",
      input:
        "var foo = 1;/* hello */\n// Comment\n/* duplicate */\n/* duplicate */",
      minimizer: {
        implementation: terserMinify,
        options: {
          compress: {
            passes: 2,
          },
        },
      },
    };
    const workerResult = await transform(serialize(options));

    expect(workerResult).toMatchSnapshot();
  });

  it("should match snapshot when minimizerOptions.output.comments is string: some", async () => {
    const options = {
      name: "test3.js",
      input:
        "var foo = 1;/* hello */\n// Comment\n/* duplicate */\n/* duplicate */",
      minimizer: {
        implementation: terserMinify,
        options: {
          output: {
            comments: "some",
          },
        },
      },
    };
    const workerResult = await transform(serialize(options));

    expect(workerResult).toMatchSnapshot();
  });

  it("should match snapshot when minimizerOptions.extractComments is number", async () => {
    const options = {
      name: "test4.js",
      input:
        "var foo = 1;/* hello */\n// Comment\n/* duplicate */\n/* duplicate */",
      minimizer: {
        implementation: terserMinify,
        options: {
          output: {
            comments: "some",
          },
        },
      },
      extractComments: 1,
    };
    const workerResult = await transform(serialize(options));

    expect(workerResult).toMatchSnapshot();
  });

  it("should match snapshot with extract option set to a single file", async () => {
    const options = {
      name: "test5.js",
      input: "/******/ function hello(a) {console.log(a)}",
      minimizer: {
        implementation: terserMinify,
        options: {
          output: {
            comments: "all",
          },
        },
      },
      extractComments: {
        condition: "should be extracted",
        filename: (file) => file.filename.replace(/(\.\w+)$/, ".license$1"),
        banner: (licenseFile) =>
          `License information can be found in ${licenseFile}`,
      },
    };
    const workerResult = await transform(serialize(options));

    expect(workerResult).toMatchSnapshot();
  });

  it("should match snapshot with options.inputSourceMap", async () => {
    const options = {
      minimizer: {
        implementation: terserMinify,
      },
      name: "test6.js",
      input: "function foo(x) { if (x) { return bar(); not_called1(); } }",
      inputSourceMap: {
        version: 3,
        sources: ["test1.js"],
        names: ["foo", "x", "bar", "not_called1"],
        mappings: "AAAA,QAASA,KAAIC,GACT,GAAIA,EAAG,CACH,MAAOC,MACPC",
      },
    };
    const workerResult = await transform(serialize(options));

    expect(workerResult).toMatchSnapshot();
  });

  it('should match snapshot when options.output.comments is "some"', async () => {
    const options = {
      name: "test1.js",
      input:
        "var foo = 1;/* hello */\n// Comment\n/* duplicate */\n/* duplicate */",
      minimizer: {
        implementation: (item) => item["test1.js"],
        options: {
          output: {
            comments: "some",
          },
        },
      },
    };
    const workerResult = await transform(serialize(options));

    expect(workerResult).toMatchSnapshot();
  });

  it('should match snapshot when minimizerOptions.mangle is "null"', async () => {
    const options = {
      name: "test4.js",
      input:
        "var foo = 1;/* hello */\n// Comment\n/* duplicate */\n/* duplicate */",
      minimizer: {
        implementation: terserMinify,
        options: {
          mangle: null,
        },
      },
    };
    const workerResult = await transform(serialize(options));

    expect(workerResult).toMatchSnapshot();
  });

  it("should match snapshot when minimizerOptions.mangle is boolean", async () => {
    const options = {
      name: "test4.js",
      input:
        "var foo = 1;/* hello */\n// Comment\n/* duplicate */\n/* duplicate */",
      minimizer: {
        implementation: terserMinify,
        options: {
          mangle: true,
        },
      },
    };
    const workerResult = await transform(serialize(options));

    expect(workerResult).toMatchSnapshot();
  });

  it("should match snapshot when minimizerOptions.mangle is object", async () => {
    const options = {
      name: "test4.js",
      input:
        "var foo = 1;/* hello */\n// Comment\n/* duplicate */\n/* duplicate */",
      minimizer: {
        implementation: terserMinify,
        options: {
          mangle: { toplevel: true },
        },
      },
    };
    const workerResult = await transform(serialize(options));

    expect(workerResult).toMatchSnapshot();
  });
});
