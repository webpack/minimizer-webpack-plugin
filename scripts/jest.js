// Runs jest with `--experimental-vm-modules` from Node 20. `imagemin` and its
// plugins are ESM-only, so `imageminMinify` loads them through `import()`,
// which jest can only serve with VM modules enabled.
//
// Node 20 rather than the first version carrying the flag: an `import()` inside
// a jest VM context takes the worker process down with a SIGSEGV on Node 14,
// flag or no flag, and Node 20 is where `imagemin` and `sharp` install and run
// at all. `jest.config.js` reads this flag back to decide which suites may
// reach an `import()`, so the two stay in step.

const { spawnSync } = require("child_process");

const FLAG = "--experimental-vm-modules";
// V8 caches the code `new Function` compiles by its text. From Node 26 an
// `import()` in it then belongs to the first test file the worker ran, whose
// environment is gone by the next one.
const NO_CACHE_FLAG = "--no-compilation-cache";
const MIN_VM_MODULES_NODE = 20;
const supportsVmModules =
  Number(process.versions.node.split(".", 1)[0]) >= MIN_VM_MODULES_NODE;
const args = process.argv.slice(2);

// The flag has to be on the process, so this re-runs itself carrying it and
// only then hands over to jest.
if (supportsVmModules && !process.execArgv.includes(FLAG)) {
  const { status } = spawnSync(
    process.execPath,
    [FLAG, NO_CACHE_FLAG, __filename, ...args],
    { stdio: "inherit" },
  );

  // A test runner's job is to hand back the status.
  // eslint-disable-next-line n/no-process-exit
  process.exit(status === null ? 1 : status);
} else {
  require("jest").run(args);
}
