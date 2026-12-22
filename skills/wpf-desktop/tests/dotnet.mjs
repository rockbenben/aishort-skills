import fs from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

// Temporary projects sit outside the checkout and resolve their own SDK.
export const sdk = {version: '10.0.100', rollForward: 'latestFeature', allowPrerelease: false};

export function dotnetProject(prefix) {
  const root = fs.mkdtempSync(join(tmpdir(), prefix));
  fs.writeFileSync(join(root, 'global.json'), JSON.stringify({sdk}));
  return root;
}
