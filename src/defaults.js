const { loadedImplementation } = require("./implementation");

/** @typedef {import("webpack").Compiler} Compiler */
/** @typedef {import("./index.js").EXPECTED_ANY} EXPECTED_ANY */

// What the minimizers below read, `.webmanifest` being JSON and `.svg` XML.
const DEFAULT_TEST =
  /^[^?#]*\.(?:[cm]?js|css|html|json|webmanifest|svg|xml)(?:[?#].*)?$/i;

const BROWSERSLIST_TARGET = /^browserslist(?::(.+))?$/;

// `[[C:]/path/to/config][:env]`
const BROWSERSLIST_CONFIG = /^((?:[a-z]:)?[/\\].*?)(?::([^/\\]+))?$/i;

/**
 * The browsers one `browserslist` target selects, read the way webpack reads
 * it: a config path, an environment of the project's config, or a query.
 * @param {string | undefined} input what follows `browserslist:`
 * @param {string} context the compiler's context
 * @returns {string[]} the browsers
 */
const selectBrowsers = (input, context) => {
  const browserslist = require("browserslist");

  const written = input && BROWSERSLIST_CONFIG.exec(input);

  if (written) {
    const [, config, env] = written;

    return browserslist(browserslist.loadConfig({ config, env }), { env });
  }

  const config = browserslist.loadConfig({ path: context, env: input });

  if (config) {
    try {
      return browserslist(config, { env: input, throwOnMissing: true });
    } catch (_err) {
      // The config names no such environment, so the input is a query
    }
  }

  return input ? browserslist(input) : [];
};

/**
 * The browsers the output is for. `cssMinify` told of none writes for current
 * engines alone, so a target naming none gets browserslist's own `defaults`.
 * @param {Compiler} compiler compiler
 * @returns {string[]} the browsers
 */
const getBrowsers = (compiler) => {
  const { target, context } = compiler.options;
  const browsers = new Set();

  for (const one of Array.isArray(target) ? target : [target]) {
    const written = typeof one === "string" && BROWSERSLIST_TARGET.exec(one);

    if (written) {
      for (const browser of selectBrowsers(
        written[1] && written[1].trim(),
        context || compiler.context,
      )) {
        browsers.add(browser);
      }
    }
  }

  return browsers.size > 0
    ? [...browsers]
    : require("browserslist")("defaults");
};

/**
 * What runs where `minimizer` is not set: webpack's own minimizers, and the
 * JSON one of this plugin, which webpack exports none of. They come from the
 * compiler's webpack, so they are resolved per compiler.
 * @param {Compiler} compiler compiler
 * @returns {{ implementation: EXPECTED_ANY[], options: EXPECTED_ANY[] }} the minimizers and their options, aligned by position
 */
const getDefaultMinimizer = (compiler) => {
  const { css, html, javascript } = /** @type {EXPECTED_ANY} */ (
    compiler.webpack
  );
  const environment = { browsers: getBrowsers(compiler), vendorPrefixes: true };
  // What webpack turns on itself: each changes how the document is written,
  // not what it draws.
  const xml = {
    collapseWhitespace: true,
    removeUnusedNamespaces: true,
    shortenColors: true,
    shortenNumbers: true,
    shortenPathData: true,
  };

  // Keep the defining module, rather than serializing its function into a
  // worker's require scope. Identifying it by export identity also handles
  // different webpack installations and file names across webpack versions.
  const implementations = [
    javascript.jsMinify,
    css.cssMinify,
    html.htmlMinify,
    require("./utils").jsonMinify,
    html.xmlMinify,
  ];
  const modules = new Map();

  for (const [filename, entry] of Object.entries(require.cache)) {
    if (entry && implementations.includes(entry.exports)) {
      modules.set(entry.exports, filename);
    }
  }

  return {
    implementation: implementations.map((fn) => {
      if (fn === implementations[3]) {
        return loadedImplementation(fn, {
          path: require.resolve("./utils"),
          export: "jsonMinify",
        });
      }

      const filename = modules.get(fn);

      return filename ? loadedImplementation(fn, { path: filename }) : fn;
    }),
    options: [
      {},
      { environment, svg: xml },
      { environment, svg: xml },
      {},
      { environment, ...xml },
    ],
  };
};

module.exports = { DEFAULT_TEST, getDefaultMinimizer };
