import fs from "fs";
import path from "path";

import { sources as webpackSources } from "webpack";

import { getSourceMapUtil } from "../src/sources";

describe("getSourceMapUtil", () => {
  it("should take `util.sourceMap` from webpack-sources 3.7.0 and later", () => {
    const sourceMap = { originalPositionFor: () => null };

    expect(
      getSourceMapUtil(/** @type {EXPECTED_ANY} */ ({ util: { sourceMap } })),
    ).toBe(sourceMap);
  });

  it("should give nothing for an older webpack-sources", () => {
    // 3.x before 3.7.0 has `util` without `util.sourceMap`; 2.x has no `util`.
    expect(
      getSourceMapUtil(/** @type {EXPECTED_ANY} */ ({ util: {} })),
    ).toBeUndefined();
    expect(getSourceMapUtil(/** @type {EXPECTED_ANY} */ ({}))).toBeUndefined();
  });

  it("should give nothing without webpack-sources", () => {
    expect(getSourceMapUtil()).toBeUndefined();
  });

  it("should read the compiler's own webpack-sources", () => {
    expect(getSourceMapUtil(webpackSources)).toBe(
      /** @type {EXPECTED_ANY} */ (webpackSources).util.sourceMap,
    );
  });
});

describe("webpack", () => {
  it("should come from the compiler, never from `require`", () => {
    const dir = path.resolve(__dirname, "../src");

    for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".js"))) {
      expect([
        file,
        /require\(\s*["']webpack["']\s*\)/.test(
          fs.readFileSync(path.join(dir, file), "utf8"),
        ),
      ]).toEqual([file, false]);
    }
  });
});
