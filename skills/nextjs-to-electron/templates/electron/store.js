const fs = require("fs");
const path = require("path");

// Minimal JSON store. No third-party deps (minimal-dependency for offline/intranet).
function createStore(dir, filename = "app-state.json") {
  const file = path.join(dir, filename);
  let data = {};
  try {
    data = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    data = {}; // missing or corrupt -> empty
  }
  return {
    get(key, fallback) {
      return data[key] !== undefined ? data[key] : fallback;
    },
    set(key, value) {
      // Compare by value, not reference: windowState is a fresh object literal on every
      // save, so `===` never matches it. Value comparison also avoids writing unchanged
      // bounds when the close handler flushes a completed resize.
      // Wrapped because JSON.stringify throws on a circular value: skipping a redundant
      // write must never be the thing that takes down the main process.
      try {
        if (JSON.stringify(data[key]) === JSON.stringify(value)) return;
      } catch {
        // not comparable — fall through and write
      }
      data[key] = value;
      try {
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(file, JSON.stringify(data, null, 2));
      } catch {
        // read-only env: write failure is non-fatal
      }
    },
  };
}

module.exports = { createStore };
