export type MinimizedResult = import("./index.js").MinimizedResult;
export type CustomOptions = import("./index.js").CustomOptions;
export type MinimizeFunctionHelpers =
  import("./index.js").MinimizeFunctionHelpers;
export type ImplementationModuleRef =
  import("./index.js").ImplementationModuleRef;
export type MinimizerFn =
  import("./index.js").BasicMinimizerImplementation<CustomOptions> &
    MinimizeFunctionHelpers;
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
export function canMinifyByPath<T>(
  options: import("./index.js").InternalOptions<T>,
  capabilities?:
    | {
        enableWorkerThreads?: boolean;
      }
    | undefined,
): boolean;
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
export function getImplementationModuleRef(
  implementation: unknown,
): ImplementationModuleRef | undefined;
/**
 * @param {unknown} implementation a minify function, module path, or path ref
 * @returns {MinimizerFn} the minify function
 */
export function loadImplementation(implementation: unknown): MinimizerFn;
/**
 * Names each minify function that says which module it is, through its `path`
 * (and `export`), so a worker can `require` it. Only a worker is given this:
 * here the function is already loaded, and a `require` of it would make its
 * module, and all it loads, a build dependency of the persistent cache.
 * @template T
 * @param {T} implementation one implementation or several
 * @returns {T} the same, with a module path for each function that has one
 */
export function nameImplementation<T>(implementation: T): T;
/**
 * The file `loadImplementation` would `require`, which is what tells two
 * references apart: a bare specifier and a file of that name are not one module.
 * @param {unknown} implementation a minify function, module path, or path ref
 * @returns {string | undefined} its resolved module, or nothing where no module is named
 */
export function resolveImplementationModule(
  implementation: unknown,
): string | undefined;
