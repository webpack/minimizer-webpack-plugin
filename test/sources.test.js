import fs from "node:fs";
import path from "node:path";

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
