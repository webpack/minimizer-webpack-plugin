const { isMainThread, threadId } = require("worker_threads");

module.exports = async () => {
  // Long enough for the other assets to need a thread of their own.
  await new Promise((resolve) => {
    setTimeout(resolve, 300);
  });

  return { code: JSON.stringify({ isMainThread, threadId }) };
};
