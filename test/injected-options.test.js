import {
  cleanCssMinify,
  cssnanoMinify,
  cssoMinify,
  htmlMinifierTerser,
  lightningCssMinify,
  minifyHtmlNode,
  swcMinifyCss,
  swcMinifyHtml,
  swcMinifyHtmlFragment,
} from "../src/utils";

// Stand-ins that record the options each library is handed, so this runs
// wherever the real packages, some of them native, would not load.
jest.mock("html-minifier-terser", () => ({ minify: jest.fn(() => "") }));
jest.mock("@minify-html/node", () => ({
  minify: jest.fn(() => Buffer.from("")),
}));
jest.mock("@swc/html", () => ({
  minify: jest.fn(() => ({ code: "" })),
  minifyFragment: jest.fn(() => ({ code: "" })),
}));
jest.mock("csso", () => ({ minify: jest.fn(() => ({ css: "" })) }));
jest.mock("clean-css", () =>
  jest.fn(() => ({
    minify: () => ({ styles: "", warnings: [], errors: [] }),
  })),
);
jest.mock("lightningcss", () => ({
  transform: jest.fn(() => ({ code: Buffer.from(""), warnings: [] })),
}));
jest.mock("@swc/css", () => ({
  minify: jest.fn(() => ({ code: Buffer.from("") })),
}));
jest.mock("cssnano", () => jest.fn(() => ({ postcssPlugin: "cssnano" })));

// cssnano exposes itself only through `exports`, which the `import` plugin's
// resolver does not read.
// eslint-disable-next-line import/no-unresolved
const cssnanoMock = () => require("cssnano");

/**
 * @param {jest.Mock} mock a library entry point
 * @param {number} index which argument holds the options
 * @returns {Record<string, unknown>} the options its last call was handed
 */
const lastOptions = (mock, index) =>
  mock.mock.calls[mock.mock.calls.length - 1][index];

// What the plugin fills in for every minimizer, next to an option of the user's.
const injected = { ecma: 2020, module: true, keep: 1 };

describe("options the plugin fills in", () => {
  it.each([
    [
      "html-minifier-terser",
      htmlMinifierTerser,
      "index.html",
      () => lastOptions(require("html-minifier-terser").minify, 1),
    ],
    [
      "@minify-html/node",
      minifyHtmlNode,
      "index.html",
      () => lastOptions(require("@minify-html/node").minify, 1),
    ],
    [
      "@swc/html",
      swcMinifyHtml,
      "index.html",
      () => lastOptions(require("@swc/html").minify, 1),
    ],
    [
      "@swc/html fragment",
      swcMinifyHtmlFragment,
      "index.html",
      () => lastOptions(require("@swc/html").minifyFragment, 1),
    ],
    [
      "csso",
      cssoMinify,
      "index.css",
      () => lastOptions(require("csso").minify, 1),
    ],
    [
      "clean-css",
      cleanCssMinify,
      "index.css",
      () => lastOptions(require("clean-css"), 0),
    ],
    [
      "lightningcss",
      lightningCssMinify,
      "index.css",
      () => lastOptions(require("lightningcss").transform, 0),
    ],
    [
      "@swc/css",
      swcMinifyCss,
      "index.css",
      () => lastOptions(require("@swc/css").minify, 1),
    ],
    [
      "cssnano",
      cssnanoMinify,
      "index.css",
      () => lastOptions(cssnanoMock(), 0),
    ],
  ])(
    "are not handed to %s, which reads neither",
    async (_name, minimizer, file, handed) => {
      await minimizer({ [file]: "" }, undefined, { ...injected });

      expect(handed()).not.toHaveProperty("ecma");
      expect(handed()).not.toHaveProperty("module");
      expect(handed()).toHaveProperty("keep", 1);
    },
  );

  it("leaves cssnano only cssnano's own options", async () => {
    await cssnanoMinify({ "index.css": "" }, undefined, {
      ...injected,
      as: "declaration-list",
      processorOptions: {},
    });

    expect(lastOptions(cssnanoMock(), 0)).toEqual({ keep: 1 });
  });
});
