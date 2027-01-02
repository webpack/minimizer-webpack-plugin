export type Compiler = import("webpack").Compiler;
export type EXPECTED_ANY = import("./index.js").EXPECTED_ANY;
/** @typedef {import("webpack").Compiler} Compiler */
/** @typedef {import("./index.js").EXPECTED_ANY} EXPECTED_ANY */
export const DEFAULT_TEST: RegExp;
/**
 * What runs where `minimizer` is not set: webpack's own minimizers. They come
 * from the compiler's webpack, so they are resolved per compiler.
 * @param {Compiler} compiler compiler
 * @returns {{ implementation: EXPECTED_ANY[], options: EXPECTED_ANY[] }} the minimizers and their options, aligned by position
 */
export function getDefaultMinimizer(compiler: Compiler): {
  implementation: EXPECTED_ANY[];
  options: EXPECTED_ANY[];
};
