export type EXPECTED_ANY = import("./index.js").EXPECTED_ANY;
export type EXPECTED_OBJECT = import("./index.js").EXPECTED_OBJECT;
/**
 * Warns once per process that a name is deprecated.
 * @param {string} name the deprecated name
 * @returns {void}
 */
export function deprecate(name: string): void;
/**
 * Rewrites the option names of v5 as the ones the plugin reads.
 * @template {EXPECTED_OBJECT} T
 * @param {T} options options as configured
 * @returns {T} options without a deprecated name
 */
export function upgradeOptions<T extends EXPECTED_OBJECT>(options: T): T;
