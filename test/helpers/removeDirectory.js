import fs from "fs";
import path from "path";

/**
 * Removes a directory with everything in it. Done by hand because Node.js 10 has
 * no recursive removal.
 * @param {string} directory directory to remove, which may not exist
 * @returns {void}
 */
export default function removeDirectory(directory) {
  if (!fs.existsSync(directory)) {
    return;
  }

  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const item = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      removeDirectory(item);
    } else {
      fs.unlinkSync(item);
    }
  }

  fs.rmdirSync(directory);
}
