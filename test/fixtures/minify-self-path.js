/**
 * @param {Record<string, string>} input input
 * @returns {Promise<{ code: string }>} the input behind a marker
 */
const minify = async (input) => ({
  code: `/* self */${Object.values(input)[0]}`,
});

minify.path = __filename;

module.exports = minify;
