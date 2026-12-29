import os from "node:os";
import path from "node:path";

import { canMinifyByPath } from "../src/implementation.js";
import MinimizerPlugin from "../src/index";
import { minify as minifyWorker, transform } from "../src/minify.js";
import serialize from "../src/serialize-javascript.js";
import { terserMinimize } from "../src/utils.js";

import {
  compile,
  getCompiler,
  getErrors,
  getWarnings,
  readsAssets,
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

const workerPath = require.resolve("../src/minify");

const getParallelism = () => {
  if (typeof os.availableParallelism !== "undefined") {
    return os.availableParallelism();
  }

  return os.cpus().length;
};

/**
 * @param {import("webpack").Stats} stats stats
 * @returns {number} how many scripts were emitted, extracted comments aside
 */
const countScripts = (stats) =>
  Object.keys(stats.compilation.assets).filter((name) => name.endsWith(".js"))
    .length;

describe("parallel option", () => {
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

  it("should match snapshot when a value is not specify", async () => {
    new MinimizerPlugin().apply(compiler);

    const stats = await compile(compiler);

    expect(createWorker).toHaveBeenCalledTimes(1);
    expect(createWorker).toHaveBeenLastCalledWith(workerPath, {
      numWorkers: getParallelism() - 1,
    });
    expect(createWorker.transform).toHaveBeenCalledTimes(countScripts(stats));
    expect(createWorker.minify).not.toHaveBeenCalled();

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should use transform when implementation is an inline function", async () => {
    const impl = async (input, map, options, extractComments) =>
      terserMinimize(input, map, options, extractComments);

    new MinimizerPlugin({ parallel: true, minimizer: impl }).apply(compiler);

    const stats = await compile(compiler);

    expect(createWorker).toHaveBeenCalledTimes(1);
    expect(createWorker.transform).toHaveBeenCalledTimes(countScripts(stats));
    expect(createWorker.minify).not.toHaveBeenCalled();
  });

  it("should minify by path when implementation is a module path string", async () => {
    new MinimizerPlugin({
      parallel: true,
      minimizer: path.resolve(__dirname, "./fixtures/minify-default-export.js"),
    }).apply(compiler);

    await compile(compiler);

    expect(createWorker.minify).toHaveBeenCalled();
    expect(createWorker.transform).not.toHaveBeenCalled();
    expect(
      createWorker.minify.mock.calls[0][1].minimizer.implementation,
    ).toEqual([path.resolve(__dirname, "./fixtures/minify-default-export.js")]);
  });

  it("should use transform where one of several is an inline function", async () => {
    new MinimizerPlugin({
      parallel: true,
      minimizer: [
        path.resolve(__dirname, "./fixtures/minify-default-export.js"),
        async (input, map, options, extractComments) =>
          terserMinimize(input, map, options, extractComments),
      ],
    }).apply(compiler);

    await compile(compiler);

    // A worker requires what it is given a path to, and rebuilds what it is
    // given a function from — one of each leaves the whole task on the second.
    expect(createWorker.transform).toHaveBeenCalled();
    expect(createWorker.minify).not.toHaveBeenCalled();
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
        minimizer: path.resolve(__dirname, fixture),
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
      minimizer: path.resolve(__dirname, "./fixtures/minify-default-export.js"),
      parallel: true,
      extractComments: (astNode, comment) => comment.value.includes("@license"),
    }).apply(compiler);

    const stats = await compile(compiler);

    // The payload reaches a required minimizer as it is, and a structured
    // clone throws on a function rather than dropping it.
    expect(createWorker.transform).toHaveBeenCalled();
    expect(createWorker.minify).not.toHaveBeenCalled();
    expect(getErrors(stats)).toEqual([]);
  });

  it("should use transform when a minimizer's own options hold a function", async () => {
    new MinimizerPlugin({
      parallel: true,
      minimizer: {
        implementation: {
          path: require.resolve("../src/utils.js"),
          export: "terserMinimize",
        },
        options: {
          format: { comments: (astNode, comment) => comment.value.length > 0 },
        },
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(createWorker.transform).toHaveBeenCalled();
    expect(createWorker.minify).not.toHaveBeenCalled();
    expect(getErrors(stats)).toEqual([]);
  });

  it("should minify by path when extractComments is a RegExp", async () => {
    new MinimizerPlugin({
      parallel: true,
      extractComments: /license/i,
      minimizer: path.resolve(__dirname, "./fixtures/minify-default-export.js"),
    }).apply(compiler);

    await compile(compiler);

    expect(createWorker.minify).toHaveBeenCalled();
    expect(createWorker.transform).not.toHaveBeenCalled();
  });

  it('should match snapshot for the "false" value', async () => {
    new MinimizerPlugin({ parallel: false }).apply(compiler);

    const stats = await compile(compiler);

    expect(createWorker).not.toHaveBeenCalled();

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot for the "true" value', async () => {
    new MinimizerPlugin({ parallel: true }).apply(compiler);

    const stats = await compile(compiler);

    expect(createWorker).toHaveBeenCalledTimes(1);
    expect(createWorker).toHaveBeenLastCalledWith(workerPath, {
      numWorkers: getParallelism() - 1,
    });
    expect(createWorker.transform).toHaveBeenCalledTimes(countScripts(stats));

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot for the "undefined" value', async () => {
    new MinimizerPlugin({ parallel: undefined }).apply(compiler);

    const stats = await compile(compiler);

    expect(createWorker).toHaveBeenCalledTimes(1);
    expect(createWorker).toHaveBeenLastCalledWith(workerPath, {
      numWorkers: getParallelism() - 1,
    });
    expect(createWorker.transform).toHaveBeenCalledTimes(countScripts(stats));

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot for the "2" value', async () => {
    new MinimizerPlugin({ parallel: 2 }).apply(compiler);

    const stats = await compile(compiler);

    expect(createWorker).toHaveBeenCalledTimes(1);
    expect(createWorker).toHaveBeenLastCalledWith(workerPath, {
      numWorkers: 2,
    });
    expect(createWorker.transform).toHaveBeenCalledTimes(countScripts(stats));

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

    expect(createWorker).toHaveBeenCalledTimes(1);
    expect(createWorker).toHaveBeenLastCalledWith(workerPath, {
      numWorkers: Math.min(1, os.cpus().length - 1),
    });
    expect(createWorker.transform).toHaveBeenCalledTimes(countScripts(stats));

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

    expect(createWorker).toHaveBeenCalledTimes(1);
    expect(createWorker).toHaveBeenLastCalledWith(workerPath, {
      numWorkers: Math.min(Object.keys(entries).length, os.cpus().length - 1),
    });
    expect(createWorker.transform).toHaveBeenCalledTimes(countScripts(stats));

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

    expect(createWorker).toHaveBeenCalledTimes(1);
    expect(createWorker).toHaveBeenLastCalledWith(workerPath, {
      numWorkers: Math.min(Object.keys(entries).length, os.cpus().length - 1),
    });
    expect(createWorker.transform).toHaveBeenCalledTimes(countScripts(stats));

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

    expect(createWorker).toHaveBeenCalledTimes(1);
    expect(createWorker).toHaveBeenLastCalledWith(workerPath, {
      numWorkers: Math.min(Object.keys(entries).length, os.cpus().length - 1),
    });
    expect(createWorker.transform).toHaveBeenCalledTimes(countScripts(stats));

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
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
          export: "terserMinimize",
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
        implementation: terserMinimize,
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
        implementation: terserMinimize,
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
        implementation: terserMinimize,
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
        implementation: terserMinimize,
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
        implementation: terserMinimize,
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
        implementation: terserMinimize,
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
        implementation: terserMinimize,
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
        implementation: terserMinimize,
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
        implementation: terserMinimize,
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
        implementation: terserMinimize,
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
        implementation: terserMinimize,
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
        implementation: terserMinimize,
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
        implementation: terserMinimize,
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
        implementation: terserMinimize,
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
        implementation: terserMinimize,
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
        implementation: terserMinimize,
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
        implementation: terserMinimize,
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
        implementation: terserMinimize,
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
        implementation: terserMinimize,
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
        implementation: terserMinimize,
        options: {
          mangle: { toplevel: true },
        },
      },
    };
    const workerResult = await transform(serialize(options));

    expect(workerResult).toMatchSnapshot();
  });
});
