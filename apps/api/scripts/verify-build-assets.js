// Fails the build when a module's migration or feature.json asset is missing from dist. `nest build` can exit 0
// after logging a copy error (for example EMFILE), which would ship an API that cannot provision tenants.
'use strict';

const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, '..', 'src');
const DIST = path.join(__dirname, '..', 'dist');
const ASSET = /(^feature\.json$)|(\.sql$)/;

function* assets(dir, rel = '') {
  for (const entry of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
    const next = path.join(rel, entry.name);
    if (entry.isDirectory()) yield* assets(dir, next);
    else if (ASSET.test(entry.name)) yield next;
  }
}

const missing = [];
for (const file of assets(path.join(SRC, 'modules'))) {
  const inModules = path.join('modules', file);
  const sourceOk = file.includes(`${path.sep}migrations${path.sep}`) || path.basename(file) === 'feature.json';
  if (sourceOk && !fs.existsSync(path.join(DIST, inModules))) missing.push(inModules);
}
if (missing.length) {
  console.error(`Build is missing ${missing.length} asset(s):\n  ${missing.join('\n  ')}`);
  process.exit(1);
}
console.log('Build assets verified.');
