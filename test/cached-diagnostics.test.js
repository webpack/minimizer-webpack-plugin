import path from "path";
import v8 from "v8";
import vm from "vm";

import MinimizerPlugin from "../src/index";

import { compile, getCompiler, getErrors, getWarnings } from "./helpers";

jest.setTimeout(30000);

v8.setFlagsFromString("--expose-gc");

/** @type {() => void} */
const gc = vm.runInNewContext("gc");

/**
 * @returns {Promise<void>} resolves after a collection outside the current job
 */
const collect = () =>
  new Promise((resolve) => {
    setImmediate(() => {
      gc();
      setImmediate(resolve);
    });
  });

/**
 * @param {boolean} condition whether this environment can run the block
 * @returns {jest.Describe} describe, or describe.skip
 */
const describeIf = (condition) => (condition ? describe : describe.skip);

describe("cached warnings and errors", () => {
  // `WeakRef` arrived in Node.js 14.6
  describeIf(typeof global.WeakRef === "function")("across builds", () => {
    it("should not keep the compilation that made them", async () => {
      const compiler = getCompiler({
        cache: { type: "memory" },
        entry: path.resolve(__dirname, "./fixtures/minify/es6.js"),
      });

      new MinimizerPlugin({
        parallel: false,
        minimizer(input) {
          const [[, code]] = Object.entries(input);

          return {
            code,
            warnings: ["cached warning"],
            errors: ["cached error"],
          };
        },
      }).apply(compiler);

      /** @type {WeakRef<import("webpack").Compilation>[]} */
      const compilations = [];

      compiler.hooks.thisCompilation.tap("Track", (compilation) => {
        compilations.push(new global.WeakRef(compilation));
      });

      for (let build = 0; build < 2; build++) {
        const stats = await compile(compiler);

        // the second build restores both from the cache
        expect(getWarnings(stats)).toHaveLength(1);
        expect(getErrors(stats)).toHaveLength(1);
      }

      await collect();

      // the first build's compilation is only kept by the cached diagnostics'
      // unread stacks, whose frames' closures reach it
      expect(compilations[0].deref()).toBeUndefined();

      await new Promise((resolve) => {
        compiler.close(resolve);
      });
    });
  });
});
