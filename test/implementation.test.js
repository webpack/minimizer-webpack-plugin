/* global BigInt */

import path from "path";

import {
  canMinifyByPath,
  getImplementationModuleRef,
  loadImplementation,
  nameImplementation,
} from "../src/implementation.js";
import { terserMinify } from "../src/utils.js";

describe("getImplementationModuleRef", () => {
  it("should accept a module path string", () => {
    expect(getImplementationModuleRef("/abs/utils.js")).toEqual({
      path: "/abs/utils.js",
    });
  });

  it("should accept { path } without export", () => {
    expect(getImplementationModuleRef({ path: "/abs/utils.js" })).toEqual({
      path: "/abs/utils.js",
    });
  });

  it("should accept { path, export }", () => {
    expect(
      getImplementationModuleRef({
        path: "/abs/utils.js",
        export: "terserMinify",
      }),
    ).toEqual({ path: "/abs/utils.js", export: "terserMinify" });
  });

  it("should ignore an empty export name", () => {
    expect(
      getImplementationModuleRef({ path: "/abs/utils.js", export: "" }),
    ).toEqual({ path: "/abs/utils.js" });
  });

  it("should return undefined for functions and other values", () => {
    expect(getImplementationModuleRef(terserMinify)).toBeUndefined();
    expect(getImplementationModuleRef(null)).toBeUndefined();
    expect(
      getImplementationModuleRef({ export: "terserMinify" }),
    ).toBeUndefined();
  });
});

describe("loadImplementation", () => {
  it("should return a function implementation as-is", () => {
    expect(loadImplementation(terserMinify)).toBe(terserMinify);
  });

  it("should load a named export from { path, export }", () => {
    expect(
      loadImplementation({
        path: require.resolve("../src/utils.js"),
        export: "terserMinify",
      }),
    ).toBe(terserMinify);
  });

  it("should load module.exports when it is the function", () => {
    const fixture = path.resolve(
      __dirname,
      "./fixtures/minify-default-export.js",
    );

    expect(loadImplementation(fixture)).toBe(require(fixture));
  });

  it("should load the default export when the module is not a function", () => {
    const fixture = path.resolve(
      __dirname,
      "./fixtures/minify-default-property.js",
    );

    expect(loadImplementation(fixture)).toBe(require(fixture).default);
  });

  it("should throw for an invalid implementation value", () => {
    expect(() => loadImplementation(null)).toThrow(
      /expected a function, module path string, or \{ path, export \}/,
    );
  });

  it("should throw when a named export is not a function", () => {
    expect(() =>
      loadImplementation({
        path: require.resolve("../src/utils.js"),
        export: "CLASSIC_SCRIPT",
      }),
    ).toThrow(/Minimizer export "CLASSIC_SCRIPT" is not a function/);
  });

  it("should throw when the module does not export a function", () => {
    expect(() =>
      loadImplementation(require.resolve("../src/utils.js")),
    ).toThrow(/Minimizer module does not export a function/);
  });
});

describe("nameImplementation", () => {
  it("should name a function by its `path` and `export`", () => {
    const whole = Object.assign(() => {}, { path: "/abs/whole.js" });
    const named = Object.assign(() => {}, { path: "/abs/a.js", export: "b" });

    expect(nameImplementation(whole)).toEqual({ path: "/abs/whole.js" });
    expect(nameImplementation([whole, named])).toEqual([
      { path: "/abs/whole.js" },
      { path: "/abs/a.js", export: "b" },
    ]);
  });

  it("should leave everything else as it is", () => {
    const ref = { path: "/abs/a.js" };

    expect(nameImplementation(terserMinify)).toBe(terserMinify);
    expect(nameImplementation("/abs/a.js")).toBe("/abs/a.js");
    expect(nameImplementation(ref)).toBe(ref);
  });
});

describe("canMinifyByPath", () => {
  const utilsPath = require.resolve("../src/utils.js");
  const pathImpl = { path: utilsPath, export: "terserMinify" };

  it("should allow a single path implementation", () => {
    expect(
      canMinifyByPath({
        minimizer: { implementation: pathImpl },
      }),
    ).toBe(true);
  });

  it("should allow a string path implementation", () => {
    expect(
      canMinifyByPath({
        minimizer: {
          implementation: path.resolve(
            __dirname,
            "./fixtures/minify-default-export.js",
          ),
        },
      }),
    ).toBe(true);
  });

  it("should reject an inline function implementation", () => {
    expect(
      canMinifyByPath({
        minimizer: { implementation: terserMinify },
      }),
    ).toBe(false);
  });

  it("should reject a function the asset info holds", () => {
    expect(
      canMinifyByPath({
        minimizer: { implementation: pathImpl },
        info: { compute: () => true },
      }),
    ).toBe(false);
  });

  it("should reject a function a `Map` option holds", () => {
    expect(
      canMinifyByPath({
        minimizer: {
          implementation: pathImpl,
          options: { rules: new Map([["one", () => true]]) },
        },
      }),
    ).toBe(false);
  });

  it("should reject a function a `Set` option holds", () => {
    expect(
      canMinifyByPath({
        minimizer: {
          implementation: pathImpl,
          options: { rules: new Set([() => true]) },
        },
      }),
    ).toBe(false);
  });

  it("should allow a `Map` option holding no function", () => {
    expect(
      canMinifyByPath({
        minimizer: {
          implementation: pathImpl,
          options: { rules: new Map([["one", "two"]]) },
        },
      }),
    ).toBe(true);
  });

  it.each([
    ["RegExp", /license/i],
    ["Map", new Map([["one", "two"]])],
    ["Set", new Set(["one"])],
    ["Date", new Date(0)],
    ["Buffer", Buffer.from("one")],
    ["Uint16Array", new Uint16Array([1, 2])],
    ["ArrayBuffer", new ArrayBuffer(2)],
    ["URL", new URL("https://example.com")],
    ["bigint", BigInt(1)],
    ["Infinity", Infinity],
  ])(
    "should reject a %s option when the worker cannot transfer it",
    (name, value) => {
      expect(
        canMinifyByPath(
          {
            minimizer: {
              implementation: pathImpl,
              options: { nested: [value] },
            },
          },
          { enableWorkerThreads: false },
        ),
      ).toBe(false);
    },
  );

  it.each([
    ["URL", new URL("https://example.com")],
    ["symbol", Symbol("one")],
    ["function in a Set", new Set([() => true])],
  ])("should reject a %s option on a worker thread", (name, value) => {
    expect(
      canMinifyByPath({
        minimizer: { implementation: pathImpl, options: { nested: [value] } },
      }),
    ).toBe(false);
  });

  it("should reject what a worker cannot take in the embedded options", () => {
    const withOptions = (options) => ({
      minimizer: { implementation: pathImpl },
      embedded: { implementation: [pathImpl], options: [options] },
    });

    expect(canMinifyByPath(withOptions({ passes: 2 }))).toBe(true);
    expect(canMinifyByPath(withOptions({ keep: () => true }))).toBe(false);
    expect(
      canMinifyByPath(withOptions({ keep: /a/ }), {
        enableWorkerThreads: false,
      }),
    ).toBe(false);
  });

  it("should reject an Error, whose cause a worker thread may not take", () => {
    const error = new Error("one");

    error.cause = () => true;

    expect(
      canMinifyByPath({
        minimizer: { implementation: pathImpl, options: { error } },
      }),
    ).toBe(false);
  });

  it("should allow what a worker thread is handed as it is", () => {
    const options = {
      date: new Date(0),
      bytes: Buffer.from("one"),
      words: new Uint16Array([1, 2]),
      view: new DataView(new ArrayBuffer(2)),
      buffer: new ArrayBuffer(2),
      big: BigInt(1),
      passes: Infinity,
      none: undefined,
    };

    options.self = options;

    expect(
      canMinifyByPath({ minimizer: { implementation: pathImpl, options } }),
    ).toBe(true);
  });

  it("should allow a RegExp option when the worker can transfer it", () => {
    expect(
      canMinifyByPath(
        {
          minimizer: {
            implementation: pathImpl,
            options: { comments: /license/i },
          },
        },
        { enableWorkerThreads: true },
      ),
    ).toBe(true);
  });

  it("should allow embedded when every implementation is a path", () => {
    expect(
      canMinifyByPath({
        minimizer: { implementation: [pathImpl] },
        embedded: {
          implementation: pathImpl,
          options: {},
          claims: [],
          offers: [],
          at: [0],
        },
      }),
    ).toBe(true);
  });

  it("should reject embedded when any implementation is a function", () => {
    expect(
      canMinifyByPath({
        minimizer: { implementation: [pathImpl] },
        embedded: {
          implementation: [pathImpl, terserMinify],
          options: [{}, {}],
          claims: [[], []],
          offers: [[], []],
          at: [0],
        },
      }),
    ).toBe(false);
  });
});
