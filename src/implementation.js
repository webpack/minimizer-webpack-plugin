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

/**
 * @param {unknown} implementation a minify function, module path, or path ref
 * @returns {MinimizerFn} the minify function
 */
function loadImplementation(implementation) {
  if (typeof implementation === "function") {
    return /** @type {MinimizerFn} */ (implementation);
  }

  const ref = getImplementationModuleRef(implementation);

  if (!ref) {
    throw new TypeError(
      "Invalid minimizer implementation: expected a function, module path string, or { path, export }",
    );
  }

  const mod = require(ref.path);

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
 * Names each minify function that says which module it is, through its `path`
 * (and `export`), so a worker can `require` it. Only a worker is given this:
 * here the function is already loaded, and a `require` of it would make its
 * module, and all it loads, a build dependency of the persistent cache.
 * @template T
 * @param {T} implementation one implementation or several
 * @returns {T} the same, with a module path for each function that has one
 */
function nameImplementation(implementation) {
  if (Array.isArray(implementation)) {
    return /** @type {T} */ (
      /** @type {unknown} */ (implementation.map(nameImplementation))
    );
  }

  if (typeof implementation !== "function") {
    return implementation;
  }

  const { path, export: name } =
    /** @type {Partial<ImplementationModuleRef>} */
    (/** @type {unknown} */ (implementation));

  return /** @type {T} */ (
    getImplementationModuleRef({ path, export: name }) || implementation
  );
}

// What a structured clone, which a worker thread is handed, keeps as it is.
const CLONED = new Set([
  "[object RegExp]",
  "[object Date]",
  "[object Map]",
  "[object Set]",
  "[object Error]",
  "[object ArrayBuffer]",
  "[object SharedArrayBuffer]",
]);

/**
 * Whether a value reaches a worker as it is. One reached by module path is
 * handed the payload itself: a thread through a structured clone, which throws
 * on a function or a `URL`, and a child process through JSON, which also turns
 * a `RegExp` or a `Map` into an empty object. Anything not known to survive is
 * left to `transform`, whose serializer writes it as source.
 * @param {unknown} value what a worker would be handed
 * @param {boolean} threads whether the worker is a thread
 * @param {Set<unknown>=} seen values already walked
 * @returns {boolean} true when nothing in there is lost
 */
function reachesWorker(value, threads, seen = new Set()) {
  if (value === null || typeof value !== "object") {
    return typeof value === "bigint" ||
      (typeof value === "number" && !Number.isFinite(value))
      ? threads
      : typeof value !== "function" && typeof value !== "symbol";
  }

  if (seen.has(value)) {
    return true;
  }

  seen.add(value);

  // Read off the tag, as a config evaluated in another realm has its own classes.
  const tag = Object.prototype.toString.call(value);

  if (CLONED.has(tag) || ArrayBuffer.isView(value)) {
    return (
      threads &&
      (!(tag === "[object Map]" || tag === "[object Set]") ||
        [.../** @type {Iterable<unknown>} */ (value)].every((one) =>
          reachesWorker(one, threads, seen),
        ))
    );
  }

  return (
    (tag === "[object Object]" || tag === "[object Array]") &&
    Object.values(/** @type {Record<string, unknown>} */ (value)).every((one) =>
      reachesWorker(one, threads, seen),
    )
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

  const threads = capabilities.enableWorkerThreads !== false;

  // `extractComments` and a minimizer's own options both take functions, and
  // those only ever reached a worker as source.
  if (
    !reachesWorker(options.extractComments, threads) ||
    !reachesWorker(options.minimizer.options, threads) ||
    !reachesWorker(options.info, threads)
  ) {
    return false;
  }

  if (!options.embedded) {
    return true;
  }

  if (!reachesWorker(options.embedded.options, threads)) {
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
  nameImplementation,
  resolveImplementationModule,
};
