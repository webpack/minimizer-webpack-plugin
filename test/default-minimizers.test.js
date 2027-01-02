import path from "path";

import { getDefaultMinimizer } from "../src/defaults";
import MinimizerPlugin from "../src/index";

import {
  compile,
  getCompiler,
  getErrors,
  getWarnings,
  readsAssets,
} from "./helpers";

const SOURCES = {
  "a.css":
    "/*! license */\n.a { color: #ff0000; top: 0; right: 0; bottom: 0; left: 0 }\n@media (max-width: 200px) { .a { color: blue } }\n",
  "a.json": '{\n  "id": 9007199254740993,\n  "text": "a  \\" b"\n}\n',
  "a.webmanifest": '{ "name": "app" }\n',
  "a.xml": '<?xml version="1.0"?>\n<!-- note -->\n<a>\n  <b>text</b>\n</a>\n',
  "a.svg":
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">\n  <path d="M 0.50 1.00 L 10.0 10.0" fill="#ff0000"/>\n</svg>\n',
  "a.html": "<!doctype html>\n<p>  text  </p>\n",
  "a.txt": "a   b\n",
};

/**
 * @param {import("webpack").Compiler} compiler compiler
 * @param {{ [name: string]: string }} sources assets to emit
 */
const emit = (compiler, sources) => {
  compiler.hooks.thisCompilation.tap("Emit", (compilation) => {
    compilation.hooks.processAssets.tap(
      {
        name: "Emit",
        stage: compiler.webpack.Compilation.PROCESS_ASSETS_STAGE_ADDITIONAL,
      },
      () => {
        for (const [name, source] of Object.entries(sources)) {
          compilation.emitAsset(
            name,
            new compiler.webpack.sources.RawSource(source),
          );
        }
      },
    );
  });
};

/**
 * @param {object} config webpack options
 * @param {{ [name: string]: string }} sources assets to emit
 * @param {object=} options plugin options
 * @returns {Promise<{ assets: { [name: string]: string }, stats: import("webpack").Stats }>} the build
 */
const build = async (config, sources, options) => {
  const compiler = getCompiler(config);

  emit(compiler, sources);
  new MinimizerPlugin(options).apply(compiler);

  const stats = await compile(compiler);

  return { assets: readsAssets(compiler, stats), stats };
};

describe("default minimizers", () => {
  it.each([true, false])(
    "should minify js, css, html, json and xml with `parallel: %s`",
    async (parallel) => {
      const { assets, stats } = await build({}, SOURCES, { parallel });

      expect(getErrors(stats)).toEqual([]);
      expect(getWarnings(stats)).toEqual([]);
      expect(assets).toMatchSnapshot("assets");
      // Nothing by default reads this.
      expect(assets["a.txt"]).toBe(SOURCES["a.txt"]);
    },
  );

  it("should minify what a document nests", async () => {
    const { assets, stats } = await build(
      {},
      {
        "a.html":
          "<!doctype html>\n<style>\n  .a { color: #ff0000 }\n</style>\n<script>\n  var foo = 1 + 2;\n</script>\n",
      },
    );

    expect(getErrors(stats)).toEqual([]);
    expect(assets["a.html"]).toContain("<style>.a{color:red}</style>");
    expect(assets["a.html"]).toContain("<script>var foo=3;</script>");
  });

  it("should keep every JSON token as written", async () => {
    const { assets } = await build({}, SOURCES);

    expect(assets["a.json"]).toBe('{"id":9007199254740993,"text":"a  \\" b"}');
  });

  it("should leave invalid JSON as written", async () => {
    const source = '{\n  // comment\n  "a": 1\n}\n';
    const { assets, stats } = await build({}, { "bad.json": source });

    expect(getErrors(stats)).toEqual([]);
    expect(getWarnings(stats)).toEqual([]);
    expect(assets["bad.json"]).toBe(source);
  });

  it("should take the JSON minimizer webpack exports", () => {
    const { options, context, webpack } = getCompiler();
    const { config, css, html, javascript, json } = webpack;
    const jsonMinify = () => {};
    const pick = (ownJson) =>
      getDefaultMinimizer({
        options,
        context,
        webpack: { config, css, html, javascript, json: ownJson },
      }).implementation;

    expect(pick({ jsonMinify })).toContain(jsonMinify);
    // Not exported by every version this plugin supports.
    expect(pick({ ...json, jsonMinify: undefined })).toContain(
      require("webpack/lib/json/json-minify"),
    );
  });

  it("should take the browsers of a target from what webpack exports", () => {
    const { context, webpack } = getCompiler();
    const { css, html, javascript, json } = webpack;
    const asked = [];
    const getTargetsBrowsers = (targets) => {
      asked.push(targets);

      return targets[0] === "web" ? undefined : ["chrome 120"];
    };
    const pick = (target, config) =>
      getDefaultMinimizer({
        options: { target },
        context,
        webpack: { config, css, html, javascript, json },
      }).options[1].environment.browsers;

    expect(pick("web", { getTargetsBrowsers })).toEqual(["chrome 120"]);
    expect(pick(["browserslist"], { getTargetsBrowsers })).toEqual([
      "chrome 120",
    ]);
    expect(pick(false, { getTargetsBrowsers })).toEqual(["chrome 120"]);
    expect(asked).toEqual([
      ["web"],
      ["browserslist:defaults"],
      ["browserslist"],
      ["browserslist:defaults"],
    ]);
    // Not exported by every version this plugin supports.
    expect(pick("browserslist:chrome 120", {})).toEqual(["chrome 120"]);
  });

  it("should write CSS the browsers of the target can read", async () => {
    const css = { "a.css": SOURCES["a.css"] };
    const modern = await build({ target: "browserslist:chrome 120" }, css);
    const old = await build({ target: "browserslist:ie 11" }, css);
    const unnamed = await build({ target: "web" }, css);

    expect(modern.assets["a.css"]).toContain("inset:0");
    expect(old.assets["a.css"]).not.toContain("inset");
    expect(old.assets["a.css"]).toContain("(max-width:200px)");
    // Names no browsers, which is not every current engine alone.
    expect(unnamed.assets["a.css"]).not.toContain("inset");
  });

  it("should read a browserslist config by path and environment", async () => {
    const css = { "a.css": SOURCES["a.css"] };
    const config = path.resolve(__dirname, "./fixtures/browserslist/config");
    const modern = await build(
      { target: `browserslist:${config}:modern` },
      css,
    );
    const legacy = await build(
      { target: `browserslist:${config}:legacy` },
      css,
    );

    expect(modern.assets["a.css"]).toContain("inset:0");
    expect(legacy.assets["a.css"]).not.toContain("inset");
  });

  it("should read the project's own browserslist config", async () => {
    const css = { "a.css": SOURCES["a.css"] };
    const context = path.resolve(__dirname, "./fixtures/browserslist/project");
    const write = async (target) => {
      const { assets, stats } = await build({ context, target }, css);

      expect(getErrors(stats)).toEqual([]);

      return assets["a.css"];
    };

    expect(await write("browserslist:modern")).toContain("inset:0");
    expect(await write("browserslist:legacy")).not.toContain("inset");
  });

  it("should read the project's browserslist config for a target naming no browsers", () => {
    const fixtures = path.resolve(__dirname, "./fixtures/browserslist");
    const pick = (name) =>
      getDefaultMinimizer(
        getCompiler({
          context: path.join(fixtures, name),
          target: "web",
        }),
      ).options[1].environment.browsers;

    expect(pick("default")).toEqual(["chrome 120"]);

    const defaults = expect.arrayContaining([
      expect.stringMatching(/^chrome /),
      expect.stringMatching(/^firefox /),
      expect.stringMatching(/^op_mini /),
    ]);

    const { BROWSERSLIST_CONFIG } = process.env;

    process.env.BROWSERSLIST_CONFIG = path.join(
      fixtures,
      "sections/.browserslistrc",
    );

    try {
      // A config of environments alone. webpack remembers what it read for a
      // directory, so this is a new one and goes first.
      expect(pick("from-environment")).toEqual(defaults);
    } finally {
      if (typeof BROWSERSLIST_CONFIG === "undefined") {
        delete process.env.BROWSERSLIST_CONFIG;
      } else {
        process.env.BROWSERSLIST_CONFIG = BROWSERSLIST_CONFIG;
      }
    }

    expect(pick("sections")).toEqual(defaults);
  });

  it("should set each compiler of one instance up for its own target", async () => {
    const plugin = new MinimizerPlugin();
    const written = [];

    for (const target of ["browserslist:chrome 120", "browserslist:ie 11"]) {
      const compiler = getCompiler({ target });

      emit(compiler, { "a.css": SOURCES["a.css"] });
      plugin.apply(compiler);
      written.push([compiler, await compile(compiler)]);
    }

    const [modern, old] = written.map(
      ([compiler, stats]) => readsAssets(compiler, stats)["a.css"],
    );

    expect(modern).toContain("inset:0");
    expect(old).not.toContain("inset");
  });

  it("should keep to JavaScript once a minimizer is set", async () => {
    const { assets } = await build({}, SOURCES, {
      minimizer: () => ({ code: "min" }),
    });

    expect(assets["main.js"]).toBe("min");
    expect(assets["a.css"]).toBe(SOURCES["a.css"]);
  });
});
