/* global jest */
import webpack from "webpack";

/**
 * Stands in for `compiler.worker()`, running what the threads would run here.
 * @returns {jest.SpyInstance & { minify: jest.Mock, transform: jest.Mock }} the spy, and the calls each export of the worker module got
 */
export default function spyCompilerWorker() {
  const minify = jest.fn((path, options) => require(path).minify(options));
  const transform = jest.fn((path, options) =>
    require(path).transform(options),
  );
  const spy = jest
    .spyOn(webpack.Compiler.prototype, "worker")
    .mockImplementation((path) => ({
      run: (method, options) =>
        (method === "minify" ? minify : transform)(path, options),
    }));

  return Object.assign(spy, { minify, transform });
}
