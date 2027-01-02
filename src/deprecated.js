// TODO remove this file in the next major release, with the options it reads
const { isDescriptor, isPresets } = require("./utils");

/** @typedef {import("./index.js").EXPECTED_ANY} EXPECTED_ANY */
/** @typedef {import("./index.js").EXPECTED_OBJECT} EXPECTED_OBJECT */

/** @type {Record<string, string>} */
const INSTEAD = {
  minify: "`minimizer`",
  minimizerOptions: "`options` on the minimizer",
  terserOptions: "`options` on the minimizer",
  generatorOptions: "`options` on the generator",
  terserMinify: "`MinimizerPlugin.terserMinimize`",
};

/** @type {Set<string>} */
const warned = new Set();

/**
 * Warns once per process that a name is deprecated.
 * @param {string} name the deprecated name
 * @returns {void}
 */
function deprecate(name) {
  if (warned.has(name)) {
    return;
  }

  warned.add(name);

  process.emitWarning(
    `\`${name}\` of minimizer-webpack-plugin is deprecated, use ${INSTEAD[name]} instead.`,
    "DeprecationWarning",
    `DEP_MINIMIZER_WEBPACK_PLUGIN_${name.replace(/[A-Z]/g, "_$&").toUpperCase()}`,
  );
}

/**
 * Moves options written beside the functions they are for onto those functions:
 * an array is parallel to them, an object is shared by all.
 * @param {EXPECTED_ANY} written one function or descriptor, or a list of them
 * @param {EXPECTED_ANY} declared the options written beside it
 * @param {string} name the option `declared` comes from
 * @returns {EXPECTED_ANY} the same, each holding its own options
 */
function attachOptions(written, declared, name) {
  /**
   * @param {EXPECTED_ANY} one a function or a descriptor
   * @param {number} index its position
   * @returns {EXPECTED_ANY} it with its options
   */
  const attach = (one, index) => {
    const options = Array.isArray(declared) ? declared[index] : declared;

    if (typeof options === "undefined") {
      return one;
    }

    if (!isDescriptor(one)) {
      return { implementation: one, options };
    }

    if (typeof one.options !== "undefined") {
      throw new Error(
        `Both \`options\` and the deprecated \`${name}\` are set for the same function. Keep \`options\`.`,
      );
    }

    return { ...one, options };
  };

  return Array.isArray(written) ? written.map(attach) : attach(written, 0);
}

/**
 * Rewrites the option names of v5 as the ones the plugin reads.
 * @template {EXPECTED_OBJECT} T
 * @param {T} options options as configured
 * @returns {T} options without a deprecated name
 */
function upgradeOptions(options) {
  const {
    minify,
    minimizerOptions,
    terserOptions,
    generatorOptions,
    ...upgraded
  } = /** @type {EXPECTED_ANY} */ (options);

  for (const [name, value] of Object.entries({
    minify,
    minimizerOptions,
    terserOptions,
    generatorOptions,
  })) {
    if (typeof value !== "undefined") {
      deprecate(name);
    }
  }

  if (typeof minify !== "undefined") {
    if (typeof upgraded.minimizer !== "undefined") {
      throw new Error(
        "Both `minimizer` and the deprecated `minify` are set. Keep `minimizer`.",
      );
    }

    upgraded.minimizer = minify;
  }

  const name =
    typeof minimizerOptions === "undefined"
      ? "terserOptions"
      : "minimizerOptions";
  const declared = { minimizerOptions, terserOptions }[name];

  if (typeof declared !== "undefined") {
    upgraded.minimizer = attachOptions(
      // Options alone were always terser's.
      typeof upgraded.minimizer === "undefined"
        ? { path: require.resolve("./utils.js"), export: "terserMinimize" }
        : upgraded.minimizer,
      declared,
      name,
    );
  }

  const { generate } = upgraded;

  if (generate && typeof generatorOptions !== "undefined") {
    if (isPresets(generate) && !isDescriptor(generate)) {
      upgraded.generate = { ...generate };

      for (const preset of Object.keys(generatorOptions)) {
        if (!Object.prototype.hasOwnProperty.call(generate, preset)) {
          throw new Error(
            `\`generatorOptions.${preset}\` names no generator in \`generate\`.`,
          );
        }

        upgraded.generate[preset] = attachOptions(
          generate[preset],
          generatorOptions[preset],
          "generatorOptions",
        );
      }
    } else {
      upgraded.generate = attachOptions(
        generate,
        generatorOptions,
        "generatorOptions",
      );
    }
  }

  return upgraded;
}

module.exports = { deprecate, upgradeOptions };
