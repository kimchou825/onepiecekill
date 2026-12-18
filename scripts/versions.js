// GitHub Pages serves the repository as-is. Only change a URL when its file changes.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const root = path.resolve(__dirname,'..');
const localAsset = /((?:href|src)=")((?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.(?:js|css))(?:\?v=[a-f0-9]+)?"/g;

function versionAssets(html) {
  // Only the rules and deck determine comparability across UI releases.
  const rules = createHash('sha256');
  for (const file of ['src/js/game.js','src/js/deck.js']) rules.update(fs.readFileSync(path.join(root,file)));
  html = html.replace(/name="rules-version" content="[^"]*"/, `name="rules-version" content="${rules.digest('hex').slice(0,12)}"`);
  return html.replace(localAsset, (_, prefix, file) => {
    const bytes = fs.readFileSync(path.join(root,file));
    const version = createHash('sha256').update(bytes).digest('hex').slice(0,12);
    return prefix + file + '?v=' + version + '"';
  });
}

if (require.main === module) {
  const qa = path.join(root,'src/js/hero-qa.js');
  const script = require('./hero-qa').qaScript();
  if (!fs.existsSync(qa) || fs.readFileSync(qa,'utf8')!==script) fs.writeFileSync(qa,script);
  const entry = path.join(root,'index.html');
  const source = fs.readFileSync(entry,'utf8');
  const updated = versionAssets(source);
  if (updated !== source) fs.writeFileSync(entry,updated);
}
module.exports = { versionAssets, localAsset };
