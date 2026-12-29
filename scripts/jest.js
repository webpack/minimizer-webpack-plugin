// Runs jest with `--experimental-vm-modules`. `imagemin` and its plugins are
// ESM-only, so `imageminMinify` loads them through `import()`, which jest can
// only serve with VM modules enabled. `test/helpers/env.js` reads this flag back
// to decide which suites may reach an `import()`.

const { spawnSync } = require("node:child_process");

const FLAG = "--experimental-vm-modules";
const args = process.argv.slice(2);

// The flag has to be on the process, so this re-runs itself carrying it and
// only then hands over to jest.
if (!process.execArgv.includes(FLAG)) {
  const { status } = spawnSync(process.execPath, [FLAG, __filename, ...args], {
    stdio: "inherit",
  });

  // A test runner's job is to hand back the status.
  // eslint-disable-next-line n/no-process-exit
  process.exit(status === null ? 1 : status);
} else {
  require("jest").run(args);
}
