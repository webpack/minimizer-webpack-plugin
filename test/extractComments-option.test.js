import path from "path";

import webpack from "webpack";

import MinimizerPlugin from "../src/index";

import {
  ExistingCommentsFile,
  compile,
  getCompiler,
  getErrors,
  getWarnings,
  readAsset,
  readsAssets,
} from "./helpers";

function createFilenameFn() {
  return (fileData) => {
    expect(fileData).toBeDefined();

    // A file can contain a query string (for example when you have `output.filename: '[name].js?[chunkhash]'`)
    // You must consider this
    return `${fileData.filename}.LICENSE.txt${fileData.query}`;
  };
}

function pluginWithFunctionExtractComments(options) {
  return new MinimizerPlugin({
    minimizer: MinimizerPlugin.terserMinimize,
    ...options,
  });
}

describe("extractComments option", () => {
  let compiler;

  beforeEach(() => {
    compiler = getCompiler({
      entry: {
        one: path.resolve(__dirname, "./fixtures/comments.js"),
        two: path.resolve(__dirname, "./fixtures/comments-2.js"),
        three: path.resolve(__dirname, "./fixtures/comments-3.js"),
        four: path.resolve(__dirname, "./fixtures/comments-4.js"),
      },
      output: {
        filename: "filename/[name].js",
        chunkFilename: "chunks/[id].[name].js",
      },
    });
  });

  it("should match snapshot when a value is not specify", async () => {
    new MinimizerPlugin().apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot for the "false" value', async () => {
    new MinimizerPlugin({ extractComments: false }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot for the "true" value', async () => {
    new MinimizerPlugin({ extractComments: true }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot for the "/Foo/" value', async () => {
    new MinimizerPlugin({ extractComments: /Foo/ }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it.each([
    ["terserMinimize", MinimizerPlugin.terserMinimize],
    ["uglifyJsMinify", MinimizerPlugin.uglifyJsMinify],
  ])(
    "should extract the same comments for a global RegExp with %s",
    async (name, minify) => {
      const getAssets = async (extractComments) => {
        const instance = getCompiler({
          entry: {
            one: path.resolve(__dirname, "./fixtures/comments.js"),
            two: path.resolve(__dirname, "./fixtures/comments-2.js"),
          },
        });

        new MinimizerPlugin({
          minimizer: minify,
          extractComments,
          parallel: false,
        }).apply(instance);

        const stats = await compile(instance);

        expect(getErrors(stats)).toEqual([]);

        return readsAssets(instance, stats);
      };

      expect(await getAssets(/Foo/g)).toEqual(await getAssets(/Foo/));
    },
  );

  it("should extract comments for a frozen RegExp without a global flag", async () => {
    const instance = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/comments.js"),
    });

    new MinimizerPlugin({
      extractComments: Object.freeze(/Foo/),
      parallel: false,
    }).apply(instance);

    const stats = await compile(instance);

    expect(getErrors(stats)).toEqual([]);
  });

  it('should match snapshot for the "all" value', async () => {
    new MinimizerPlugin({ extractComments: "all" }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot for the "some" value', async () => {
    new MinimizerPlugin({ extractComments: "some" }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot for the "Foo" value', async () => {
    new MinimizerPlugin({ extractComments: "Foo" }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot for a "function" value', async () => {
    pluginWithFunctionExtractComments({ extractComments: () => true }).apply(
      compiler,
    );

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot for the "extractComments.condition" with the "true" value', async () => {
    new MinimizerPlugin({
      extractComments: {
        condition: true,
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should match snapshot when extracts comments to multiple files", async () => {
    expect.assertions(8);

    pluginWithFunctionExtractComments({
      extractComments: {
        condition: true,
        filename: createFilenameFn(),
        banner: (licenseFile) =>
          `License information can be found in ${licenseFile}`,
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should match snapshot when extracts comments to a single file", async () => {
    pluginWithFunctionExtractComments({
      extractComments: {
        condition: true,
        filename: "extracted-comments.js",
        banner(licenseFile) {
          return `License information can be found in ${licenseFile}`;
        },
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should match snapshot when extracts without condition", async () => {
    pluginWithFunctionExtractComments({
      extractComments: {
        condition: true,
        filename: "extracted-comments.js",
        banner(licenseFile) {
          return `License information can be found in ${licenseFile}`;
        },
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot for the `true` value and preserve "@license" comments', async () => {
    new MinimizerPlugin({
      minimizer: {
        implementation: MinimizerPlugin.terserMinimize,
        options: {
          output: {
            comments: /@license/i,
          },
        },
      },
      extractComments: true,
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot when no condition, preserve only `/@license/i` comments and extract "some" comments', async () => {
    expect.assertions(8);

    pluginWithFunctionExtractComments({
      minimizer: {
        implementation: MinimizerPlugin.terserMinimize,
        options: {
          output: {
            comments: /@license/i,
          },
        },
      },
      extractComments: {
        filename: createFilenameFn(),
        banner: (licenseFile) =>
          `License information can be found in ${licenseFile}`,
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should match snapshot for the `true` value and dedupe duplicate comments", async () => {
    new MinimizerPlugin({ extractComments: true }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should match snapshot when extracts comments to a single file and dedupe duplicate comments", async () => {
    pluginWithFunctionExtractComments({
      extractComments: {
        condition: true,
        filename: "extracted-comments.js",
        banner(licenseFile) {
          return `License information can be found in ${licenseFile}`;
        },
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should match snapshot when extracts comments to files with query string", async () => {
    compiler = getCompiler({
      entry: {
        one: path.resolve(__dirname, "./fixtures/comments.js"),
        two: path.resolve(__dirname, "./fixtures/comments-2.js"),
        three: path.resolve(__dirname, "./fixtures/comments-3.js"),
        four: path.resolve(__dirname, "./fixtures/comments-4.js"),
      },
      output: {
        filename: "filename/[name].js?[chunkhash]",
        chunkFilename: "chunks/[id].[name].js?[chunkhash]",
      },
    });

    new MinimizerPlugin().apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should match snapshot when extracts comments to files with query string and with placeholders", async () => {
    compiler = getCompiler({
      entry: {
        one: path.resolve(__dirname, "./fixtures/comments.js"),
        two: path.resolve(__dirname, "./fixtures/comments-2.js"),
        three: path.resolve(__dirname, "./fixtures/comments-3.js"),
        four: path.resolve(__dirname, "./fixtures/comments-4.js"),
      },
      output: {
        filename: "filename/[name].js?[chunkhash]",
        chunkFilename: "chunks/[id].[name].js?[chunkhash]",
      },
    });

    pluginWithFunctionExtractComments({
      extractComments: {
        condition: true,
        filename: "[file].LICENSE.txt?query=[query]&filebase=[base]",
        banner(licenseFile) {
          return `License information can be found in ${licenseFile}`;
        },
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should match snapshot when extracts comments to files with query string and when filename is a function", async () => {
    expect.assertions(8);

    compiler = getCompiler({
      entry: {
        one: path.resolve(__dirname, "./fixtures/comments.js"),
        two: path.resolve(__dirname, "./fixtures/comments-2.js"),
        three: path.resolve(__dirname, "./fixtures/comments-3.js"),
        four: path.resolve(__dirname, "./fixtures/comments-4.js"),
      },
      output: {
        filename: "filename/[name].js?[chunkhash]",
        chunkFilename: "chunks/[id].[name].js?[chunkhash]",
      },
    });

    pluginWithFunctionExtractComments({
      extractComments: {
        condition: true,
        filename: createFilenameFn(),
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should match snapshot for nested comment file", async () => {
    compiler = getCompiler({
      entry: {
        one: path.resolve(__dirname, "./fixtures/comments.js"),
      },
    });

    new MinimizerPlugin({
      extractComments: {
        condition: true,
        filename: "comments/directory/one.js",
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should match snapshot for comment file when filename is nested", async () => {
    compiler = getCompiler({
      entry: {
        one: path.resolve(__dirname, "./fixtures/comments.js"),
      },
      output: {
        filename: "nested/directory/[name].js?[chunkhash]",
      },
    });

    new MinimizerPlugin({
      extractComments: {
        condition: true,
        filename: "one.js",
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot and extract "some" comments', async () => {
    new MinimizerPlugin({
      extractComments: true,
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot and preserve "all" and extract "some" comments', async () => {
    new MinimizerPlugin({
      extractComments: true,
      minimizer: {
        implementation: MinimizerPlugin.terserMinimize,
        options: {
          output: {
            comments: "all",
          },
        },
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot and do not preserve and extract "all" comments', async () => {
    new MinimizerPlugin({
      extractComments: "all",
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot and preserve "all" and extract "all" comments', async () => {
    new MinimizerPlugin({
      extractComments: "all",
      minimizer: {
        implementation: MinimizerPlugin.terserMinimize,
        options: {
          output: {
            comments: "all",
          },
        },
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot and do not preserve and extract "all" comments when the option if a function', async () => {
    pluginWithFunctionExtractComments({
      extractComments: () => true,
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot and preserve "all" and extract "all" comments with output.comments "all"', async () => {
    pluginWithFunctionExtractComments({
      extractComments: () => true,
      minimizer: {
        implementation: MinimizerPlugin.terserMinimize,
        options: {
          output: {
            comments: "all",
          },
        },
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot and do not preserve and extract "some" comments', async () => {
    new MinimizerPlugin({
      extractComments: {},
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot and preserve "all" and extract comments with output.comments "all"', async () => {
    new MinimizerPlugin({
      extractComments: {},
      minimizer: {
        implementation: MinimizerPlugin.terserMinimize,
        options: {
          output: {
            comments: "all",
          },
        },
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot and preserve "all" and extract "some" comments with output.comments "all"', async () => {
    new MinimizerPlugin({
      extractComments: {
        condition: "some",
      },
      minimizer: {
        implementation: MinimizerPlugin.terserMinimize,
        options: {
          output: {
            comments: "all",
          },
        },
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot and preserve "all" and do not extract comments', async () => {
    new MinimizerPlugin({
      extractComments: {
        condition: false,
      },
      minimizer: {
        implementation: MinimizerPlugin.terserMinimize,
        options: {
          output: {
            comments: "all",
          },
        },
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot and preserve "some" do not extract comments', async () => {
    new MinimizerPlugin({
      extractComments: false,
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it('should match snapshot and preserve "all" do not extract comments', async () => {
    new MinimizerPlugin({
      extractComments: false,
      minimizer: {
        implementation: MinimizerPlugin.terserMinimize,
        options: {
          output: {
            comments: "all",
          },
        },
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should match snapshot and do not preserve or extract comments", async () => {
    new MinimizerPlugin({
      extractComments: false,
      minimizer: {
        implementation: MinimizerPlugin.terserMinimize,
        options: {
          output: {
            comments: false,
          },
        },
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should match snapshot and keep shebang", async () => {
    compiler = getCompiler({
      entry: {
        shebang: path.resolve(__dirname, "./fixtures/shebang.js"),
        shebang1: path.resolve(__dirname, "./fixtures/shebang-1.js"),
      },
      target: "node",
      plugins: [
        new webpack.BannerPlugin({ banner: "#!/usr/bin/env node", raw: true }),
      ],
    });

    new MinimizerPlugin().apply(compiler);

    const stats = await compile(compiler);

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it.each([
    ["minified", {}],
    ["beautified", { format: { beautify: true } }],
  ])(
    "should keep the source map of %s output with a shebang",
    async (name, options) => {
      /**
       * @param {boolean} shebang whether to add a shebang
       * @returns {Promise<{ lines: string[], map: RawSourceMap }>} the emitted code and its map
       */
      const build = async (shebang) => {
        compiler = getCompiler({
          entry: path.resolve(__dirname, "./fixtures/comments.js"),
          devtool: "source-map",
          target: "node",
          plugins: shebang
            ? [
                new webpack.BannerPlugin({
                  banner: "#!/usr/bin/env node",
                  raw: true,
                }),
              ]
            : [],
        });

        new MinimizerPlugin({
          minimizer: {
            implementation: MinimizerPlugin.terserMinimize,
            options,
          },
        }).apply(compiler);

        const stats = await compile(compiler);

        expect(stats.compilation.errors).toHaveLength(0);
        expect(Object.keys(stats.compilation.assets)).toContain("main.js.map");

        return {
          lines: readAsset("main.js", compiler, stats).split("\n"),
          map: JSON.parse(readAsset("main.js.map", compiler, stats)),
        };
      };

      const plain = await build(false);

      expect(plain.lines.length > 3).toBe(name === "beautified");

      const withShebang = await build(true);

      expect(withShebang.lines).toEqual([
        "#!/usr/bin/env node",
        ...plain.lines,
      ]);
      // One line more in the output is one `;` more in front of the mappings
      expect(withShebang.map.mappings).toBe(`;${plain.map.mappings}`);
      expect(withShebang.map.sourcesContent).toEqual(plain.map.sourcesContent);
    },
  );

  it("should keep the shebang when the banner is empty", async () => {
    compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/shebang.js"),
      target: "node",
      plugins: [
        new webpack.BannerPlugin({ banner: "#!/usr/bin/env node", raw: true }),
      ],
    });

    new MinimizerPlugin({ extractComments: { banner: () => "" } }).apply(
      compiler,
    );

    const stats = await compile(compiler);

    expect(readAsset("main.js", compiler, stats)).toMatch(
      /^#!\/usr\/bin\/env node\n(?!\/\*)/,
    );
  });

  it("should work with the existing licenses file", async () => {
    new ExistingCommentsFile().apply(compiler);
    new MinimizerPlugin({
      extractComments: {
        filename: "licenses.txt",
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    const licenses = readAsset("licenses.txt", compiler, stats);

    // The file another plugin emitted is kept, and the first asset to reach it
    // is merged in rather than dropped.
    expect(licenses).toContain("// Existing Comment");
    expect(licenses).toContain("/*! Legal Comment */");

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should work with the existing licenses file, when it is a Buffer", async () => {
    new ExistingCommentsFile({ asBuffer: true }).apply(compiler);
    new MinimizerPlugin({
      extractComments: {
        filename: "licenses.txt",
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    const licenses = readAsset("licenses.txt", compiler, stats);

    expect(licenses).toContain("// Existing Comment");
    expect(licenses).toContain("/*! Legal Comment */");

    expect(readsAssets(compiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it("should keep the comments of every asset sharing a file, when they are not adjacent", async () => {
    // Assets reach the comments file in name order, so `b` sits between the two
    // that share `shared.txt`.
    const sharedCompiler = getCompiler({
      entry: {
        a: path.resolve(__dirname, "./fixtures/comments-2.js"),
        b: path.resolve(__dirname, "./fixtures/comments-3.js"),
        c: path.resolve(__dirname, "./fixtures/comments-4.js"),
      },
    });

    pluginWithFunctionExtractComments({
      extractComments: {
        filename: (fileData) =>
          fileData.filename === "b.js" ? "b.txt" : "shared.txt",
      },
    }).apply(sharedCompiler);

    const stats = await compile(sharedCompiler);

    const shared = readAsset("shared.txt", sharedCompiler, stats);

    expect(shared).toContain("Information.");
    expect(shared).toContain("Duplicate comment in difference files.");
    expect(readAsset("b.txt", sharedCompiler, stats)).toContain(
      "Duplicate comment in same file.",
    );

    expect(readsAssets(sharedCompiler, stats)).toMatchSnapshot("assets");
    expect(getErrors(stats)).toMatchSnapshot("errors");
    expect(getWarnings(stats)).toMatchSnapshot("warnings");
  });

  it.each([
    ["the default filename", undefined, "", ""],
    ["a function filename", createFilenameFn(), "", ""],
    // `[query]` reads the `filename` handed to it, which carries none.
    ["the default filename and a query", undefined, "?v=1", ""],
    ["a function filename and a query", createFilenameFn(), "?v=1", "?v=1"],
  ])(
    "should keep a fragment out of the extracted comments file with %s",
    async (_, filename, query, licenseQuery) => {
      compiler = getCompiler({
        entry: path.resolve(__dirname, "./fixtures/comments.js"),
        output: {
          path: path.resolve(__dirname, "./dist"),
          filename: `[name].js${query}#[fullhash]`,
          chunkFilename: `[id].js${query}#[fullhash]`,
        },
      });

      new MinimizerPlugin({
        extractComments: filename ? { filename } : true,
      }).apply(compiler);

      const stats = await compile(compiler);
      const names = Object.keys(stats.compilation.assets);

      // Written as `main.js.LICENSE.txt`, not onto `main.js` with the bundle.
      expect(names).toEqual(
        expect.arrayContaining([
          `main.js.LICENSE.txt${licenseQuery}`,
          `203.js.LICENSE.txt${licenseQuery}`,
        ]),
      );
      expect(names.filter((name) => name.includes("LICENSE"))).toHaveLength(2);
      expect(readAsset("main.js#x", compiler, stats)).toMatch(
        new RegExp(
          `^/\\*! For license information please see main\\.js\\.LICENSE\\.txt${licenseQuery.replace("?", "\\?")} \\*/`,
        ),
      );
      expect(getErrors(stats)).toEqual([]);
      expect(getWarnings(stats)).toEqual([]);
    },
  );

  it("should record the banner and the license URL it holds in the asset info", async () => {
    new MinimizerPlugin({
      extractComments: { condition: true, filename: "licenses/[file].txt" },
    }).apply(compiler);

    const stats = await compile(compiler);
    const { info } = stats.compilation.getAsset("filename/one.js");

    expect(info.related.license).toBe("licenses/filename/one.js.txt");
    expect(info.licenseBanner).toEqual({
      comment:
        "/*! For license information please see ../licenses/filename/one.js.txt */",
      href: "../licenses/filename/one.js.txt",
    });
    expect(
      readAsset("filename/one.js", compiler, stats).startsWith(
        `${info.licenseBanner.comment}\n`,
      ),
    ).toBe(true);
  });

  it("should keep a slash in the query out of the banner's URL", async () => {
    compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/comments.js"),
      output: { filename: "filename/[name].js?x=/a" },
    });
    new MinimizerPlugin({ extractComments: true }).apply(compiler);

    const stats = await compile(compiler);

    expect(
      stats.compilation.getAsset("filename/main.js?x=/a").info.licenseBanner,
    ).toEqual({
      comment: "/*! For license information please see main.js.LICENSE.txt */",
      href: "main.js.LICENSE.txt",
    });
  });

  it("should record the banner of a result read back from the cache", async () => {
    compiler = getCompiler({
      entry: path.resolve(__dirname, "./fixtures/comments.js"),
      output: { filename: "filename/[name].js" },
      cache: { type: "memory" },
    });
    new MinimizerPlugin({ extractComments: true }).apply(compiler);

    await compile(compiler);
    const stats = await compile(compiler);

    expect(
      stats.compilation.getAsset("filename/main.js").info.licenseBanner,
    ).toEqual({
      comment: "/*! For license information please see main.js.LICENSE.txt */",
      href: "main.js.LICENSE.txt",
    });
  });

  it("should record the license file a custom banner names as its URL", async () => {
    new MinimizerPlugin({
      extractComments: {
        condition: true,
        banner: (licenseFile) => `License information is in ${licenseFile}`,
      },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(
      stats.compilation.getAsset("filename/one.js").info.licenseBanner,
    ).toEqual({
      comment: "/*! License information is in filename/one.js.LICENSE.txt */",
      href: "filename/one.js.LICENSE.txt",
    });
  });

  it("should record no URL for a banner that names no license file", async () => {
    new MinimizerPlugin({
      extractComments: { condition: true, banner: "See the licenses" },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(
      stats.compilation.getAsset("filename/one.js").info.licenseBanner,
    ).toEqual({
      comment: "/*! See the licenses */",
      href: undefined,
    });
  });

  it("should replace a banner recorded earlier as a whole", async () => {
    compiler.hooks.thisCompilation.tap("earlier-banner", (compilation) => {
      compilation.hooks.processAssets.tap(
        {
          name: "earlier-banner",
          stage: webpack.Compilation.PROCESS_ASSETS_STAGE_ADDITIONAL,
        },
        () => {
          compilation.updateAsset("filename/one.js", (source) => source, {
            licenseBanner: { comment: "/*! earlier */", href: "earlier.txt" },
          });
        },
      );
    });
    new MinimizerPlugin({
      extractComments: { condition: true, banner: "See the licenses" },
    }).apply(compiler);

    const stats = await compile(compiler);

    expect(
      stats.compilation.getAsset("filename/one.js").info.licenseBanner,
    ).toEqual({ comment: "/*! See the licenses */", href: undefined });
  });

  it("should record no banner when none is written", async () => {
    new MinimizerPlugin({
      extractComments: { condition: true, banner: false },
    }).apply(compiler);

    const stats = await compile(compiler);
    const { info } = stats.compilation.getAsset("filename/one.js");

    expect(info.related.license).toBe("filename/one.js.LICENSE.txt");
    expect(info.licenseBanner).toBeUndefined();
  });
});
