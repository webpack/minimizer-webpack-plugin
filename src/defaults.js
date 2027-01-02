const path = require("path");

/** @typedef {import("webpack").Compiler} Compiler */
/** @typedef {import("./index.js").EXPECTED_ANY} EXPECTED_ANY */

// What the minimizers below read, `.webmanifest` being JSON and `.svg` XML.
const DEFAULT_TEST =
  /^[^?#]*\.(?:[cm]?js|css|html|json|webmanifest|svg|xml)(?:[?#].*)?$/i;

/**
 * The browsers the output is for. `cssMinify` told of none writes for current
 * engines alone, so a target naming none gets those of the project's
 * browserslist config, or else browserslist's own `defaults`.
 * @param {Compiler} compiler compiler
 * @returns {string[]} the browsers
 */
const getBrowsers = (compiler) => {
  const { browsers } = /** @type {EXPECTED_ANY} */ (compiler.platform);

  if (browsers) return browsers;

  // TODO use `compiler.platform.browsers` alone once the minimum webpack has it,
  // and drop the rest with `default-browsers.txt`
  // @ts-expect-error webpack types no internal file
  const { getTargetsBrowsers } = require("webpack/lib/config/target");

  const { target } = compiler.options;
  const context = compiler.options.context || compiler.context;

  return (
    (target &&
      getTargetsBrowsers(Array.isArray(target) ? target : [target], context)) ||
    getTargetsBrowsers(["browserslist:defaults"], context) ||
    // A config of environments alone names none either. A config given by its
    // path is read before the project's and `BROWSERSLIST_CONFIG`.
    getTargetsBrowsers(
      [`browserslist:${path.resolve(__dirname, "default-browsers.txt")}`],
      context,
    )
  );
};

/**
 * What runs where `minimizer` is not set: webpack's own minimizers. They come
 * from the compiler's webpack, so they are resolved per compiler.
 * @param {Compiler} compiler compiler
 * @returns {{ implementation: EXPECTED_ANY[], options: EXPECTED_ANY[] }} the minimizers and their options, aligned by position
 */
const getDefaultMinimizer = (compiler) => {
  const { css, html, javascript, json } = /** @type {EXPECTED_ANY} */ (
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

  return {
    implementation: [
      javascript.jsMinify,
      css.cssMinify,
      html.htmlMinify,
      // TODO use `json.jsonMinify` alone once the minimum webpack exports it. The
      // file reads nothing outside itself, so any copy of webpack will do.
      json.jsonMinify ||
        // @ts-expect-error webpack types no internal file
        require("webpack/lib/json/json-minify"),
      html.xmlMinify,
    ],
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
