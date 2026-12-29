import { execFileSync } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";

import del from "del";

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
        const activeCompiler = require(${JSON.stringify(require.resolve("webpack/lib/Compiler.js"))});
        const loaded = loadImplementation(${JSON.stringify(file)}, activeCompiler);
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

  it("should invalidate the filesystem cache for a minimizer in another webpack", async () => {
    const context = fs.realpathSync(
      fs.mkdtempSync(path.join(os.tmpdir(), "minimizer-foreign-webpack-")),
    );
    const foreign = path.join(context, "foreign", "webpack");
    const minimizer = path.join(foreign, "lib", "minimize.js");
    const config = path.join(context, "webpack.config.js");
    const output = path.join(context, "dist");
    const webpack = require.resolve("webpack");
    const plugin = require.resolve("../src");

    try {
      fs.mkdirSync(path.dirname(minimizer), { recursive: true });
      fs.writeFileSync(
        path.join(foreign, "package.json"),
        JSON.stringify({ name: "webpack", version: "5.0.0" }),
      );
      fs.writeFileSync(path.join(context, "index.js"), 'console.log("input");');
      // The config names the minimizer by path, so it does not create a
      // require link to the second webpack installation of its own.
      fs.writeFileSync(
        config,
        `const Plugin = require(${JSON.stringify(plugin)});
        module.exports = {
          context: __dirname,
          mode: "production",
          target: "node",
          entry: "./index.js",
          output: { path: ${JSON.stringify(output)}, filename: "main.js" },
          cache: {
            type: "filesystem",
            cacheDirectory: ${JSON.stringify(path.join(context, "cache"))},
            buildDependencies: { config: [__filename] },
          },
          optimization: {
            minimizer: [new Plugin({
              parallel: false,
              extractComments: false,
              minify: ${JSON.stringify(minimizer)},
            })],
          },
        };`,
      );

      const build = (marker) => {
        fs.writeFileSync(
          minimizer,
          `module.exports = async () => ({ code: ${JSON.stringify(`console.log("${marker}");`)} });`,
        );
        // Use separate Node processes and close each compiler so the second
        // build restores the persistent pack, not the first module registry.
        execFileSync(
          process.execPath,
          [
            "-e",
            `const compiler = require(${JSON.stringify(webpack)})(require(${JSON.stringify(config)}));
              compiler.run((error, stats) => {
                compiler.close((closeError) => {
                  if (error || closeError || stats.hasErrors()) {
                    throw error || closeError || new Error(stats.toString({ all: false, errors: true }));
                  }
                });
              });`,
          ],
          { encoding: "utf8" },
        );

        return fs.readFileSync(path.join(output, "main.js"), "utf8");
      };

      expect(build("first-marker")).toContain("first-marker");
      expect(build("changed-marker")).toContain("changed-marker");
    } finally {
      await del(context, { force: true });
    }
  });

  it("should load a module of webpack", () => {
    const file = require.resolve("webpack/lib/Compiler.js");

    const Compiler = require(file);

    // Loaded without a link, it comes from node's registry and not from jest's,
    // so only a linked one is the very same class here
    for (const unlinked of [
      loadImplementation(file),
      loadImplementation(file, Compiler),
    ]) {
      expect(unlinked.name).toBe("Compiler");
      expect(unlinked).not.toBe(Compiler);
    }

    // Another webpack is the one that builds
    expect(loadImplementation(file, class Other {})).toBe(Compiler);
  });

  it("should load a module from the `lib` of another package", async () => {
    const dir = fs.realpathSync(
      fs.mkdtempSync(path.join(os.tmpdir(), "minimizer-other-lib-")),
    );
    const file = path.join(dir, "lib", "minimize.js");

    try {
      fs.mkdirSync(path.dirname(file));
      fs.writeFileSync(
        path.join(dir, "package.json"),
        JSON.stringify({ name: "not-webpack", version: "1.0.0" }),
      );
      fs.writeFileSync(file, "module.exports = function minimize() {};");

      expect(loadImplementation(file).name).toBe("minimize");
    } finally {
      await del(dir, { force: true });
    }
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
