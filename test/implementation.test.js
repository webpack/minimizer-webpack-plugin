import path from "node:path";

import {
  canMinifyByPath,
  getImplementationModuleRef,
  loadImplementation,
} from "../src/implementation.js";
import { terserMinimize } from "../src/utils.js";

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
        export: "terserMinimize",
      }),
    ).toEqual({ path: "/abs/utils.js", export: "terserMinimize" });
  });

  it("should ignore an empty export name", () => {
    expect(
      getImplementationModuleRef({ path: "/abs/utils.js", export: "" }),
    ).toEqual({ path: "/abs/utils.js" });
  });

  it("should return undefined for functions and other values", () => {
    expect(getImplementationModuleRef(terserMinimize)).toBeUndefined();
    expect(getImplementationModuleRef(null)).toBeUndefined();
    expect(
      getImplementationModuleRef({ export: "terserMinimize" }),
    ).toBeUndefined();
  });
});

describe("loadImplementation", () => {
  it("should return a function implementation as-is", () => {
    expect(loadImplementation(terserMinimize)).toBe(terserMinimize);
  });

  it("should load a named export from { path, export }", () => {
    expect(
      loadImplementation({
        path: require.resolve("../src/utils.js"),
        export: "terserMinimize",
      }),
    ).toBe(terserMinimize);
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

describe("canMinifyByPath", () => {
  const utilsPath = require.resolve("../src/utils.js");
  const pathImpl = { path: utilsPath, export: "terserMinimize" };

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
        minimizer: { implementation: terserMinimize },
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

  it("should allow a RegExp option", () => {
    expect(
      canMinifyByPath({
        minimizer: {
          implementation: pathImpl,
          options: { comments: /license/i },
        },
      }),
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
          implementation: [pathImpl, terserMinimize],
          options: [{}, {}],
          claims: [[], []],
          offers: [[], []],
          at: [0],
        },
      }),
    ).toBe(false);
  });
});
