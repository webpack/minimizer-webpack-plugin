export type MinimizedResult = import("./index.js").MinimizedResult;
export type CustomOptions = import("./index.js").CustomOptions;
export type MinimizeFunctionHelpers =
  import("./index.js").MinimizeFunctionHelpers;
export type ImplementationModuleRef =
  import("./index.js").ImplementationModuleRef;
export type EXPECTED_ANY = import("./index.js").EXPECTED_ANY;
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
/** @typedef {import("./index.js").EXPECTED_ANY} EXPECTED_ANY */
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
 * The file `loadImplementation` would `require`, which is what tells two
 * references apart: a bare specifier and a file of that name are not one module.
 * @param {unknown} implementation a minify function, module path, or path ref
 * @returns {string | undefined} its resolved module, or nothing where no module is named
 */
export function resolveImplementationModule(
  implementation: unknown,
): string | undefined;
/**
 * A minimizer's own options, with what it took from the asset's info filling
 * each one they leave `undefined`.
 * @param {Record<string, EXPECTED_ANY>} options the minimizer's own options
 * @param {Record<string, EXPECTED_ANY> | undefined} fromAsset what it took from the asset's info
 * @returns {Record<string, EXPECTED_ANY>} the options it runs with
 */
export function withAssetOptions(
  options: Record<string, EXPECTED_ANY>,
  fromAsset: Record<string, EXPECTED_ANY> | undefined,
): Record<string, EXPECTED_ANY>;
