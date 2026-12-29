const fs = require("fs");
const Module = require("module");
const path = require("path");

/** @typedef {import("./index.js").EXPECTED_ANY} EXPECTED_ANY */
/** @typedef {import("./index.js").MinimizedResult} MinimizedResult */
/** @typedef {import("./index.js").CustomOptions} CustomOptions */
/** @typedef {import("./index.js").MinimizeFunctionHelpers} MinimizeFunctionHelpers */
/** @typedef {import("./index.js").ImplementationModuleRef} ImplementationModuleRef */
/**
 * @typedef {import("./index.js").BasicMinimizerImplementation<CustomOptions> & MinimizeFunctionHelpers} MinimizerFn
 */

/**
 * @param {unknown} implementation a minify function, module path, or path ref
 * @returns {ImplementationModuleRef | undefined} how to `require` it in a worker
 */
function getImplementationModuleRef(implementation) {
  if (typeof implementation === "string") {
    return { path: implementation };
  }

  if (
    implementation &&
    typeof implementation === "object" &&
    typeof (/** @type {ImplementationModuleRef} */ (implementation).path) ===
      "string"
  ) {
    const ref = /** @type {ImplementationModuleRef} */ (implementation);

    return typeof ref.export === "string" && ref.export.length > 0
      ? { path: ref.path, export: ref.export }
      : { path: ref.path };
  }

  return undefined;
}

const WEBPACK_LIB_REGEXP = /^(.*[\\/])lib[\\/]/;

/** @type {Map<string, string | false>} */
const webpackFiles = new Map();

/**
 * @param {string} file absolute path of a module
 * @returns {string | false} the webpack Compiler module path when webpack's `lib` holds it
 */
function webpackCompilerFile(file) {
  let result = webpackFiles.get(file);

  if (typeof result === "undefined") {
    const match = WEBPACK_LIB_REGEXP.exec(file);

    result = false;

    if (match) {
      try {
        result =
          JSON.parse(fs.readFileSync(`${match[1]}package.json`, "utf8"))
            .name === "webpack"
            ? path.join(match[1], "lib", "Compiler.js")
            : false;
      } catch (_err) {
        // No package there, so not webpack's
      }
    }

    webpackFiles.set(file, result);
  }

  return result;
}

/**
 * `require` makes a module a child of this one, and the persistent cache walks
 * children to find what a build depends on. webpack already tracks itself, so
 * its own minimizers are loaded without that link: each reaches `webpack`, and
 * the walk would go through every file of it.
 * @param {string} request a module path
 * @param {typeof import("webpack").Compiler=} activeCompiler the compiler whose persistent cache will track its own files
 * @returns {EXPECTED_ANY} its exports
 */
function requireModule(request, activeCompiler) {
  const file = require.resolve(request);
  const compilerFile = webpackCompilerFile(file);
  const compilerModule = compilerFile && require.cache[compilerFile];

  // A different webpack installation is not tracked by the active compiler.
  // Link it when collecting the minimizer identity, even if a prior load
  // already put it in require.cache.
  return compilerFile &&
    (!activeCompiler ||
      (compilerModule && compilerModule.exports === activeCompiler))
    ? new Module(file).require(file)
    : require(file);
}

/**
 * @param {unknown} implementation a minify function, module path, or path ref
 * @param {typeof import("webpack").Compiler=} activeCompiler the compiler whose cache tracks its own files
 * @returns {MinimizerFn} the minify function
 */
function loadImplementation(implementation, activeCompiler) {
  if (typeof implementation === "function") {
    return /** @type {MinimizerFn} */ (implementation);
  }

  const ref = getImplementationModuleRef(implementation);

  if (!ref) {
    throw new TypeError(
      "Invalid minimizer implementation: expected a function, module path string, or { path, export }",
    );
  }

  const mod = requireModule(ref.path, activeCompiler);

  const loaded =
    typeof ref.export === "string"
      ? mod[ref.export]
      : typeof mod === "function"
        ? mod
        : mod && mod.default;

  if (typeof loaded !== "function") {
    throw new TypeError(
      typeof ref.export === "string"
        ? `Minimizer export "${ref.export}" is not a function in ${ref.path}`
        : `Minimizer module does not export a function: ${ref.path}`,
    );
  }

  return /** @type {MinimizerFn} */ (loaded);
}

/**
 * Whether a value holds a function anywhere inside it. A worker reached by
 * module path is handed the payload as it is, and a structured clone throws on
 * one rather than dropping it.
 * @param {unknown} value what a worker would be handed
 * @param {Set<unknown>=} seen values already walked
 * @returns {boolean} true when a function is in there
 */
function holdsFunction(value, seen = new Set()) {
  if (typeof value === "function") {
    return true;
  }

  if (!value || typeof value !== "object" || seen.has(value)) {
    return false;
  }

  seen.add(value);

  // A structured clone carries a `Map` or a `Set` but not what it holds, and
  // neither answers to `Object.values`.
  if (value instanceof Map) {
    return [...value].some(
      ([key, one]) => holdsFunction(key, seen) || holdsFunction(one, seen),
    );
  }

  if (value instanceof Set) {
    return [...value].some((one) => holdsFunction(one, seen));
  }

  return Object.values(/** @type {Record<string, unknown>} */ (value)).some(
    (one) => holdsFunction(one, seen),
  );
}

/**
 * Whether a value holds a regular expression anywhere inside it.
 * Child-process workers on runtimes without worker threads use the default
 * process IPC serializer, which does not preserve regular expressions.
 * @param {unknown} value what a worker would be handed
 * @param {Set<unknown>=} seen values already walked
 * @returns {boolean} true when a regular expression is in there
 */
function holdsRegExp(value, seen = new Set()) {
  if (value instanceof RegExp) {
    return true;
  }
  if (!value || typeof value !== "object" || seen.has(value)) {
    return false;
  }
  seen.add(value);

  if (value instanceof Map) {
    return [...value].some(
      ([key, one]) => holdsRegExp(key, seen) || holdsRegExp(one, seen),
    );
  }
  if (value instanceof Set) {
    return [...value].some((one) => holdsRegExp(one, seen));
  }
  return Object.values(/** @type {Record<string, unknown>} */ (value)).some(
    (one) => holdsRegExp(one, seen),
  );
}

/**
 * True when every `minimizer.implementation` is a module path (`string` or
 * `{ path, export }`). Inline minify functions keep `transform`. When
 * `embedded` is present, *every* configured implementation must be a path —
 * a single inline function in the embedded set forces `transform` for the
 * whole asset task, even if that asset's own matched minimizers are paths.
 * @template T
 * @param {import("./index.js").InternalOptions<T>} options options
 * @param {{ enableWorkerThreads?: boolean }=} capabilities worker capabilities
 * @returns {boolean} whether `worker.minify` can run without `transform`
 */
function canMinifyByPath(options, capabilities = {}) {
  /**
   * @param {unknown} implementation implementation
   * @returns {boolean} true when a module path is known
   */
  const hasPath = (implementation) =>
    Boolean(getImplementationModuleRef(implementation));

  const minimizers = Array.isArray(options.minimizer.implementation)
    ? options.minimizer.implementation
    : [options.minimizer.implementation];

  if (!minimizers.every(hasPath)) {
    return false;
  }

  // `extractComments` and a minimizer's own options both take functions, and
  // those only ever reached a worker as source.
  if (
    holdsFunction(options.extractComments) ||
    holdsFunction(options.minimizer.options) ||
    holdsFunction(options.info)
  ) {
    return false;
  }
  if (
    capabilities.enableWorkerThreads === false &&
    (holdsRegExp(options.extractComments) ||
      holdsRegExp(options.minimizer.options))
  ) {
    return false;
  }

  if (!options.embedded) {
    return true;
  }

  if (holdsFunction(options.embedded.options)) {
    return false;
  }
  if (
    capabilities.enableWorkerThreads === false &&
    holdsRegExp(options.embedded.options)
  ) {
    return false;
  }

  const embedded = Array.isArray(options.embedded.implementation)
    ? options.embedded.implementation
    : [options.embedded.implementation];

  return embedded.every(hasPath);
}

/**
 * The file `loadImplementation` would `require`, which is what tells two
 * references apart: a bare specifier and a file of that name are not one module.
 * @param {unknown} implementation a minify function, module path, or path ref
 * @returns {string | undefined} its resolved module, or nothing where no module is named
 */
function resolveImplementationModule(implementation) {
  const ref = getImplementationModuleRef(implementation);

  return ref ? require.resolve(ref.path) : undefined;
}

module.exports = {
  canMinifyByPath,
  getImplementationModuleRef,
  loadImplementation,
  resolveImplementationModule,
};
