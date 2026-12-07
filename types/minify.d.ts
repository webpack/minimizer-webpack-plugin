export type MinimizedResult = import("./index.js").MinimizedResult;
export type CustomOptions = import("./index.js").CustomOptions;
export type RawSourceMap = import("./index.js").RawSourceMap;
export type EXPECTED_ANY = import("./index.js").EXPECTED_ANY;
export type EXPECTED_OBJECT = import("./index.js").EXPECTED_OBJECT;
export type MinimizeFunctionHelpers =
  import("./index.js").MinimizeFunctionHelpers;
/**
 * A concrete minify function, including optional worker-path helpers.
 */
export type MinimizerFn =
  import("./index.js").BasicMinimizerImplementation<CustomOptions> &
    MinimizeFunctionHelpers;
export type MinimizerOptions<T> = import("./index.js").MinimizerOptions<T>;
/**
 * What `minify` is called on: webpack's worker threads and the plugin set `webpack`, jest-worker passes this module's exports.
 */
export type MinifyContext = EXPECTED_OBJECT & {
  webpack?: typeof import("webpack");
};
/**
 * @template T
 * @this {MinifyContext | void}
 * @param {import("./index.js").InternalOptions<T>} options options
 * @returns {Promise<MinimizedResult>} minified result
 */
export function minify<T>(
  this: void | MinifyContext,
  options: import("./index.js").InternalOptions<T>,
): Promise<MinimizedResult>;
/**
 * @this {MinifyContext | void}
 * @param {string} options options
 * @returns {Promise<MinimizedResult>} minified result
 */
export function transform(
  this: void | MinifyContext,
  options: string,
): Promise<MinimizedResult>;
