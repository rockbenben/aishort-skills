const fs = require('node:fs');
const path = require('node:path');
const {app, build, bundle, plugins} = require('./tauri.conf.json');

const out = path.resolve(__dirname, build.frontendDist);
const route = app.windows.find(window => window.label === 'main')?.url;
if (!/^\/(?:[^/?#\\<>]+\/)*$/.test(route) || route.split('/').some(s => s === '.' || s === '..'))
  throw Error('tauri.conf.json: set the main window URL to the shipped directory, e.g. / or /en/');
const page = path.join(out, route, 'index.html');
const exists = file => {
  const stat = fs.statSync(file, {throwIfNoEntry: false});
  return stat?.isFile() && stat.size > 0;
};
if (!exists(page)) throw Error('missing launch page ' + page + ' — check the export and main window URL');
if (!fs.readdirSync(path.join(out, '_next'), {recursive: true}).some(file => exists(path.join(out, '_next', file))))
  throw Error('frontendDist/_next/ needs exported assets');
if (!app.security?.csp) throw Error('tauri.conf.json: configure the production CSP');
if (bundle.createUpdaterArtifacts || plugins?.updater) {
  const updater = plugins?.updater;
  if (!bundle.createUpdaterArtifacts || !updater?.pubkey?.trim() || updater.pubkey.includes('<') ||
      !Array.isArray(updater.endpoints) || !updater.endpoints.length ||
      !updater.endpoints.every(url => /^https:\/\/[^<>]+$/i.test(url) && URL.canParse(url)))
    throw Error('tauri.conf.json: set updater artifacts, actual public key and HTTPS feed together');
}
