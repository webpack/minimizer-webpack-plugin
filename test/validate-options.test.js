import { validate } from "schema-utils";

import MinimizerPlugin from "../src";
import check from "../src/options.check";
import schema from "../src/options.json";

import { getCompiler } from "./helpers";

/**
 * Whether the full validation accepts the options.
 * @param {EXPECTED_ANY} options plugin options
 * @returns {boolean} true when valid
 */
const isValid = (options) => {
  try {
    // The full validation is what the precompiled check is compared with
    // eslint-disable-next-line performance/require-precompiled-schema
    validate(/** @type {EXPECTED_ANY} */ (schema), options);
  } catch (_err) {
    return false;
  }

  return true;
};

/**
 * @param {EXPECTED_ANY} options plugin options
 * @returns {import("webpack").Compiler} compiler
 */
const createCompiler = (options) => {
  // The precompiled check has to agree with the schema it was compiled from,
  // a valid value is never validated against the schema itself
  expect(check(options === undefined ? {} : options)).toBe(isValid(options));

  return getCompiler({ plugins: [new MinimizerPlugin(options)] });
};

describe("validation", () => {
  it("validate", () => {
    expect(() => {
      createCompiler({ test: /foo/ });
    }).not.toThrow();

    expect(() => {
      createCompiler({ test: "foo" });
    }).not.toThrow();

    expect(() => {
      createCompiler({ test: [/foo/] });
    }).not.toThrow();

    expect(() => {
      createCompiler({ test: [/foo/, /bar/] });
    }).not.toThrow();

    expect(() => {
      createCompiler({ test: ["foo", "bar"] });
    }).not.toThrow();

    expect(() => {
      createCompiler({ test: [/foo/, "bar"] });
    }).not.toThrow();

    expect(() => {
      createCompiler({ test: true });
    }).toThrowErrorMatchingSnapshot();

    expect(() => {
      createCompiler({ test: [true] });
    }).toThrowErrorMatchingSnapshot();

    expect(() => {
      createCompiler({ include: /foo/ });
    }).not.toThrow();

    expect(() => {
      createCompiler({ include: "foo" });
    }).not.toThrow();

    expect(() => {
      createCompiler({ include: [/foo/] });
    }).not.toThrow();

    expect(() => {
      createCompiler({ include: [/foo/, /bar/] });
    }).not.toThrow();

    expect(() => {
      createCompiler({ include: ["foo", "bar"] });
    }).not.toThrow();

    expect(() => {
      createCompiler({ include: [/foo/, "bar"] });
    }).not.toThrow();

    expect(() => {
      createCompiler({ include: true });
    }).toThrowErrorMatchingSnapshot();

    expect(() => {
      createCompiler({ include: [true] });
    }).toThrowErrorMatchingSnapshot();

    expect(() => {
      createCompiler({ exclude: /foo/ });
    }).not.toThrow();

    expect(() => {
      createCompiler({ exclude: "foo" });
    }).not.toThrow();

    expect(() => {
      createCompiler({ exclude: [/foo/] });
    }).not.toThrow();

    expect(() => {
      createCompiler({ exclude: [/foo/, /bar/] });
    }).not.toThrow();

    expect(() => {
      createCompiler({ exclude: ["foo", "bar"] });
    }).not.toThrow();

    expect(() => {
      createCompiler({ exclude: [/foo/, "bar"] });
    }).not.toThrow();

    expect(() => {
      createCompiler({ exclude: true });
    }).toThrowErrorMatchingSnapshot();

    expect(() => {
      createCompiler({ exclude: [true] });
    }).toThrowErrorMatchingSnapshot();

    expect(() => {
      createCompiler({ parallel: true });
    }).not.toThrow();

    expect(() => {
      createCompiler({ parallel: false });
    }).not.toThrow();

    expect(() => {
      createCompiler({ parallel: 2 });
    }).not.toThrow();

    expect(() => {
      createCompiler({ parallel: "auto" });
    }).not.toThrow();

    expect(() => {
      createCompiler({ parallel: "2" });
    }).toThrowErrorMatchingSnapshot();

    expect(() => {
      createCompiler({ parallel: {} });
    }).toThrowErrorMatchingSnapshot();

    expect(() => {
      createCompiler({ minimizer() {} });
    }).not.toThrow();

    expect(() => {
      createCompiler({ minimizer: [() => ({ code: "" })] });
    }).not.toThrow();

    expect(() => {
      createCompiler({
        minimizer: [() => ({ code: "" }), () => ({ code: "" })],
      });
    }).not.toThrow();

    expect(() => {
      createCompiler({ minimizer: [] });
    }).not.toThrow();

    expect(() => {
      createCompiler({ minimizer: true });
    }).toThrowErrorMatchingSnapshot();

    expect(() => {
      createCompiler({ extractComments: true });
    }).not.toThrow();

    expect(() => {
      createCompiler({ extractComments: false });
    }).not.toThrow();

    expect(() => {
      createCompiler({ extractComments: "comment" });
    }).not.toThrow();

    expect(() => {
      createCompiler({ extractComments: /comment/ });
    }).not.toThrow();

    expect(() => {
      createCompiler({ extractComments() {} });
    }).not.toThrow();

    expect(() => {
      createCompiler({
        extractComments: {
          condition: true,
        },
      });
    }).not.toThrow();

    expect(() => {
      createCompiler({
        extractComments: {
          condition: "comment",
        },
      });
    }).not.toThrow();

    expect(() => {
      createCompiler({
        extractComments: {
          condition: /comment/,
        },
      });
    }).not.toThrow();

    expect(() => {
      createCompiler({
        extractComments: {
          condition() {},
        },
      });
    }).not.toThrow();

    expect(() => {
      createCompiler({
        extractComments: {
          condition: {},
        },
      });
    }).toThrowErrorMatchingSnapshot();

    expect(() => {
      createCompiler({
        extractComments: {
          filename: "test.js",
        },
      });
    }).not.toThrow();

    expect(() => {
      createCompiler({
        extractComments: {
          filename() {},
        },
      });
    }).not.toThrow();

    expect(() => {
      createCompiler({
        extractComments: {
          filename: true,
        },
      });
    }).toThrowErrorMatchingSnapshot();

    expect(() => {
      createCompiler({
        extractComments: {
          banner: true,
        },
      });
    }).not.toThrow();

    expect(() => {
      createCompiler({
        extractComments: {
          banner: "banner",
        },
      });
    }).not.toThrow();

    expect(() => {
      createCompiler({
        extractComments: {
          banner() {},
        },
      });
    }).not.toThrow();

    expect(() => {
      createCompiler({
        extractComments: {
          banner: /test/,
        },
      });
    }).toThrowErrorMatchingSnapshot();

    expect(() => {
      createCompiler({ extractComments: { unknown: true } });
    }).toThrowErrorMatchingSnapshot();

    expect(() => {
      createCompiler({ unknown: true });
    }).toThrowErrorMatchingSnapshot();

    expect(() => {
      createCompiler({ minimizer: false });
    }).toThrowErrorMatchingSnapshot();
  });

  it("should validate a minimizer added through `optimization.minimizer`", () => {
    expect(() => {
      getCompiler({
        optimization: {
          minimize: true,
          minimizer: [new MinimizerPlugin({ unknown: true })],
        },
      });
    }).toThrowErrorMatchingSnapshot();

    expect(() => {
      getCompiler({
        optimization: {
          minimize: true,
          minimizer: [new MinimizerPlugin({ parallel: 2 })],
        },
      });
    }).not.toThrow();
  });

  it.each(["minify", "minimizerOptions", "terserOptions", "generatorOptions"])(
    "should still validate the deprecated `%s` option",
    (name) => {
      expect(() => {
        createCompiler({ [name]: true });
      }).toThrow(`options.${name} should be one of these`);
    },
  );

  it("should accept options in a minimizer and in a list of generators", () => {
    const run = () => ({ code: "" });

    expect(() => {
      createCompiler({
        minimizer: [{ implementation: run, options: { mangle: false } }],
        generate: [run, { implementation: run, options: { quality: 90 } }],
      });
    }).not.toThrow();
  });
});
