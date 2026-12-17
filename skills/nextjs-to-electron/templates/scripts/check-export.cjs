const fs = require('node:fs');
const path = require('node:path');
const {startUrl} = require('../electron/locale');
const {resolveAssetPath} = require('../electron/resolvePath');

const out = path.resolve(__dirname, '../out');
const exists = file => {
  const stat = fs.statSync(file, {throwIfNoEntry: false});
  return stat?.isFile() && stat.size > 0;
};
const start = new URL(startUrl({get: (_, fallback) => fallback}));
const page = resolveAssetPath(out, start.pathname, exists);
if (page === path.join(out, '404.html') || !exists(page))
  throw Error('out/ missing launch page for ' + start.href + ' — check DEFAULT_LOCALE and export routes');
if (!fs.readdirSync(path.join(out, '_next'), {recursive: true}).some(file => exists(path.join(out, '_next', file))))
  throw Error('out/_next/ needs exported assets');

const icon = fs.readFileSync(path.resolve(__dirname, '../build/icon.png'));
if (icon.length < 24 || icon.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a' ||
    icon.toString('ascii', 12, 16) !== 'IHDR' ||
    icon.readUInt32BE(16) < 256 || icon.readUInt32BE(16) !== icon.readUInt32BE(20))
  throw Error('build/icon.png must be a square PNG of at least 256 px');
