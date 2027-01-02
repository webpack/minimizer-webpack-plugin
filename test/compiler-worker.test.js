import path from "path";

import MinimizerPlugin from "../src/index";

import {
  compile,
  getCompiler,
  getErrors,
  getWarnings,
  readsAssets,
} from "./helpers";
import { RUN_THREADS_TESTS } from "./helpers/env";

const describeWithThreads = RUN_THREADS_TESTS ? describe : describe.skip;

/**
 * One-CPU hosts compute zero parallel workers and skip the worker branch, so
 * pin a positive count while the plugin reads it in `apply`.
 * @param {MinimizerPlugin} plugin the plugin
 * @param {import("webpack").Compiler} compiler the compiler
 */
const applyWithCores = (plugin, compiler) => {
  const cores = jest
    .spyOn(MinimizerPlugin, "getAvailableNumberOfCores")
    .mockReturnValue(2);

  try {
    plugin.apply(compiler);
  } finally {
    cores.mockRestore();
  }
};

describe("compiler.worker", () => {
  describeWithThreads("real", () => {
    it("minifies on webpack's pool when experiments.threads is on", async () => {
      const inline = getCompiler();

      new MinimizerPlugin({ parallel: false }).apply(inline);

      const expected = readsAssets(inline, await compile(inline));

      const compiler = getCompiler({ experiments: { threads: { max: 2 } } });
      const workerSpy = jest.spyOn(compiler, "worker");

      applyWithCores(new MinimizerPlugin({ parallel: true }), compiler);

      try {
        const stats = await compile(compiler);
        const pool = compiler.getWorkerPool();

        expect(readsAssets(compiler, stats)).toEqual(expected);
        expect(getErrors(stats)).toEqual([]);
        expect(getWarnings(stats)).toEqual([]);
        expect(workerSpy).toHaveBeenCalledWith(
          require.resolve("../src/minify"),
          { numWorkers: expect.any(Number) },
        );
        // a one-CPU host gets an inline pool (`max: 0`)
        if (pool.options.max > 0) {
          expect(pool.stats.spawned).toBeGreaterThan(0);
        }
        expect(pool.stats.spawned).toBeLessThanOrEqual(2);

        // the next build runs on the same threads
        const { spawned } = pool.stats;

        await compile(compiler);

        expect(pool.stats.spawned).toBe(spawned);
      } finally {
        await new Promise((resolve, reject) => {
          compiler.close((error) => (error ? reject(error) : resolve()));
        });
      }
    });

    it("minifies on webpack's threads while experiments.threads is off", async () => {
      const inline = getCompiler();

      new MinimizerPlugin({ parallel: false }).apply(inline);

      const expected = readsAssets(inline, await compile(inline));

      const compiler = getCompiler();

      applyWithCores(new MinimizerPlugin({ parallel: true }), compiler);

      try {
        const stats = await compile(compiler);

        expect(readsAssets(compiler, stats)).toEqual(expected);
        expect(getErrors(stats)).toEqual([]);

        const { _pool: pool } = compiler.worker(
          require.resolve("../src/minify"),
          { numWorkers: 2 },
        );

        // the configured pool stays inline; the minimizer's runs on threads,
        // unless a second CPU is missing (`max: 0`)
        if (pool.options.max > 0) {
          expect(pool).not.toBe(compiler.getWorkerPool());
        }
        expect(pool.stats.spawned).toBeLessThanOrEqual(2);
      } finally {
        await new Promise((resolve, reject) => {
          compiler.close((error) => (error ? reject(error) : resolve()));
        });
      }
    });

    it("minifies assets on several threads at once", async () => {
      const names = ["one", "two", "three", "four"];
      const entry = {};

      for (const name of names) {
        entry[name] = path.resolve(__dirname, "./fixtures/entry.js");
      }

      const compiler = getCompiler({ entry });

      applyWithCores(
        new MinimizerPlugin({
          minimizer: require.resolve("./fixtures/minify-thread.js"),
        }),
        compiler,
      );

      const stats = await compile(compiler);
      const assets = readsAssets(compiler, stats);
      const ran = names.map((name) => JSON.parse(assets[`${name}.js`]));

      expect(getErrors(stats)).toEqual([]);

      // webpack starts no more threads than the host has spare CPUs, and runs
      // in its own process where there is none
      const threads = Math.min(2, MinimizerPlugin.getAvailableNumberOfCores());

      expect(ran.every(({ isMainThread }) => isMainThread)).toBe(threads === 0);
      expect(new Set(ran.map(({ threadId }) => threadId)).size).toBe(
        Math.max(1, threads),
      );
    });
  });

  // The stub stands in for `compiler.worker()`.
  describe("stubbed", () => {
    describe("with worker_threads", () => {
      it("sends the default minimizers to compiler.worker with numWorkers", async () => {
        const inline = getCompiler();

        new MinimizerPlugin({ parallel: false }).apply(inline);

        const expected = readsAssets(inline, await compile(inline));

        const compiler = getCompiler();
        const run = jest.fn((method, ...args) =>
          require("../src/minify")[method](...args),
        );

        Object.assign(compiler, { worker: jest.fn(() => ({ run })) });

        applyWithCores(new MinimizerPlugin({ parallel: true }), compiler);

        const stats = await compile(compiler);

        expect(readsAssets(compiler, stats)).toEqual(expected);
        expect(getErrors(stats)).toEqual([]);
        expect(compiler.worker).toHaveBeenCalledTimes(1);
        expect(compiler.worker).toHaveBeenCalledWith(
          require.resolve("../src/minify"),
          { numWorkers: expect.any(Number) },
        );
        expect(run).toHaveBeenCalled();
        // functions of the compiler's webpack, so they travel as source
        expect(run.mock.calls.every(([method]) => method === "transform")).toBe(
          true,
        );
      });

      it("starts a shared pool with the auto value for a small build", async () => {
        const compiler = getCompiler();
        const run = jest.fn((method, ...args) =>
          require("../src/minify")[method](...args),
        );

        Object.assign(compiler, { worker: jest.fn(() => ({ run })) });
        // set after validation: webpack without the experiment refuses it
        compiler.options.experiments.threads = { max: 2 };

        applyWithCores(new MinimizerPlugin({ parallel: "auto" }), compiler);

        const stats = await compile(compiler);

        expect(getErrors(stats)).toEqual([]);
        expect(compiler.worker).toHaveBeenCalledTimes(1);
        expect(run).toHaveBeenCalled();
      });

      it("sends an inline minify function through transform", async () => {
        // serialized as source for `transform`, so it must not close over anything
        const impl = (input) => ({ code: Object.values(input)[0] });

        const compiler = getCompiler();
        const run = jest.fn((method, ...args) =>
          require("../src/minify")[method](...args),
        );

        Object.assign(compiler, { worker: jest.fn(() => ({ run })) });

        applyWithCores(new MinimizerPlugin({ minimizer: impl }), compiler);

        const stats = await compile(compiler);

        expect(getErrors(stats)).toEqual([]);
        expect(run).toHaveBeenCalledTimes(
          Object.keys(stats.compilation.assets).length,
        );
        expect(run.mock.calls.every(([method]) => method === "transform")).toBe(
          true,
        );
      });
    });

    describe("minimizers preferring the main thread", () => {
      /**
       * @returns {EXPECTED_ANY} a native-like minimizer
       */
      const nativeMinify = () => {
        const impl = jest.fn((input) => ({ code: Object.values(input)[0] }));

        impl.prefersMainThread = () => true;

        return impl;
      };

      it("runs them on the main thread, not on compiler.worker", async () => {
        const impl = nativeMinify();
        const compiler = getCompiler();
        const worker = jest.fn();

        Object.assign(compiler, { worker });

        applyWithCores(new MinimizerPlugin({ minimizer: impl }), compiler);

        const stats = await compile(compiler);

        expect(getErrors(stats)).toEqual([]);
        expect(worker).not.toHaveBeenCalled();
        expect(impl).toHaveBeenCalled();
      });

      it("keeps a minimizer with the deprecated `supportsWorkerThreads` off the threads", async () => {
        const impl = jest.fn((input) => ({ code: Object.values(input)[0] }));
        const compiler = getCompiler();
        const worker = jest.fn();

        impl.supportsWorkerThreads = () => false;
        Object.assign(compiler, { worker });

        applyWithCores(
          new MinimizerPlugin({ minify: impl, parallel: true }),
          compiler,
        );

        expect(getErrors(await compile(compiler))).toEqual([]);
        expect(worker).not.toHaveBeenCalled();
        expect(impl).toHaveBeenCalled();
      });

      it.each([
        ["prefersMainThread", true],
        ["supportsWorkerThreads", false],
      ])(
        "keeps an asset off the threads when one it embeds may reach a minimizer declaring `%s`",
        async (name, value) => {
          const host = jest.fn((input) => ({ code: Object.values(input)[0] }));
          const nested = (input) => ({ code: Object.values(input)[0] });
          const compiler = getCompiler();
          const worker = jest.fn();

          host.getEmbeddedTypes = () => ["css"];
          nested.getTypes = () => ["css"];
          nested.filter = (file) => file.endsWith(".css");
          nested[name] = () => value;
          Object.assign(compiler, { worker });

          applyWithCores(
            new MinimizerPlugin({ minify: [host, nested], parallel: true }),
            compiler,
          );

          expect(getErrors(await compile(compiler))).toEqual([]);
          expect(worker).not.toHaveBeenCalled();
          expect(host).toHaveBeenCalled();
        },
      );

      it("is declared by the async native minimizers only", () => {
        const prefers = (fn) =>
          typeof fn.prefersMainThread === "function" && fn.prefersMainThread();

        for (const fn of [
          MinimizerPlugin.swcMinify,
          MinimizerPlugin.esbuildMinify,
          MinimizerPlugin.swcMinifyHtml,
          MinimizerPlugin.swcMinifyHtmlFragment,
          MinimizerPlugin.esbuildMinifyCss,
          MinimizerPlugin.swcMinifyCss,
        ]) {
          expect(prefers(fn)).toBe(true);
        }

        // synchronous: on the main thread they would run one asset at a time
        for (const fn of [
          MinimizerPlugin.minifyHtmlNode,
          MinimizerPlugin.jsonMinify,
          MinimizerPlugin.lightningCssMinify,
          MinimizerPlugin.terserMinimize,
        ]) {
          expect(prefers(fn)).toBe(false);
        }
      });

      describe("with worker_threads", () => {
        it("keeps a synchronous minimizer on compiler.worker", async () => {
          // serialized as source for `transform`, so it must not close over anything
          const impl = (input) => ({ code: Object.values(input)[0] });

          const compiler = getCompiler();
          const run = jest.fn((method, ...args) =>
            require("../src/minify")[method](...args),
          );

          Object.assign(compiler, { worker: jest.fn(() => ({ run })) });

          applyWithCores(new MinimizerPlugin({ minimizer: impl }), compiler);

          const stats = await compile(compiler);

          expect(getErrors(stats)).toEqual([]);
          expect(compiler.worker).toHaveBeenCalledTimes(1);
          expect(run).toHaveBeenCalled();
        });

        it("keeps the minimizers beside them on compiler.worker", async () => {
          const impl = nativeMinify();

          // claims no asset of this build, so terser alone handles each one
          impl.filter = () => false;
          const compiler = getCompiler();
          const run = jest.fn((method, ...args) =>
            require("../src/minify")[method](...args),
          );

          Object.assign(compiler, { worker: jest.fn(() => ({ run })) });

          applyWithCores(
            new MinimizerPlugin({
              parallel: true,
              minimizer: [MinimizerPlugin.terserMinimize, impl],
            }),
            compiler,
          );

          const stats = await compile(compiler);

          expect(getErrors(stats)).toEqual([]);
          expect(compiler.worker).toHaveBeenCalledTimes(1);
          expect(run).toHaveBeenCalled();
          expect(impl).not.toHaveBeenCalled();
        });
      });

      it("keeps an asset on the main thread when a body it embeds may reach them", async () => {
        const native = nativeMinify();

        native.filter = () => false;
        native.getTypes = () => ["css"];

        const outer = (input) => ({ code: Object.values(input)[0] });

        outer.getTypes = () => ["javascript"];
        outer.getEmbeddedTypes = () => ["css"];

        const compiler = getCompiler();
        const worker = jest.fn();

        Object.assign(compiler, { worker });

        applyWithCores(
          new MinimizerPlugin({ minimizer: [outer, native] }),
          compiler,
        );

        const stats = await compile(compiler);

        expect(getErrors(stats)).toEqual([]);
        expect(worker).not.toHaveBeenCalled();
      });
    });
  });
});
