import { execFileSync } from "child_process";
import path from "path";

import {
  canMinifyByPath,
  getImplementationModuleRef,
  loadImplementation,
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
  it("should link only modules outside webpack to the plugin", () => {
    // jest has its own module registry, so node's is read in a process
    const load = (file) => {
      const implementation = require.resolve("../src/implementation.js");
      const code = `
        const { loadImplementation } = require(${JSON.stringify(implementation)});
        const loaded = loadImplementation(${JSON.stringify(file)});
        const { children } = require.cache[${JSON.stringify(implementation)}];

        console.log(JSON.stringify({
          same: loaded === require(${JSON.stringify(file)}),
          linked: children.some(({ filename }) => filename === ${JSON.stringify(file)}),
        }));
      `;

      return JSON.parse(
        execFileSync(process.execPath, ["-e", code], { encoding: "utf8" }),
      );
    };

    // Any module of webpack that exports a function
    expect(load(require.resolve("webpack/lib/Compiler.js"))).toEqual({
      same: true,
      linked: false,
    });
    expect(
      load(require.resolve("./fixtures/minify-default-export.js")),
    ).toEqual({ same: true, linked: true });
  });

  it("should load a module of webpack", () => {
    expect(
      typeof loadImplementation(require.resolve("webpack/lib/Compiler.js")),
    ).toBe("function");
  });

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

  it("should reject a RegExp option when the worker cannot transfer it", () => {
    expect(
      canMinifyByPath(
        {
          minimizer: {
            implementation: pathImpl,
            options: { comments: /license/i },
          },
        },
        { enableWorkerThreads: false },
      ),
    ).toBe(false);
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
