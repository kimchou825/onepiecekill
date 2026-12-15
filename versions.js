// GitHub Pages serves the repository as-is. Only change a URL when its file changes.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const localAsset = /((?:href|src)=")([a-z0-9_-]+\.(?:js|css))(?:\?v=[a-f0-9]+)?"/g;

function versionAssets(html) {
  return html.replace(localAsset, (_, prefix, file) => {
    const bytes = fs.readFileSync(path.join(__dirname,file));
    const version = createHash('sha256').update(bytes).digest('hex').slice(0,12);
    return prefix + file + '?v=' + version + '"';
  });
}

if (require.main === module) {
  const entry = path.join(__dirname,'index.html');
  const source = fs.readFileSync(entry,'utf8');
  const updated = versionAssets(source);
  if (updated !== source) fs.writeFileSync(entry,updated);
}
module.exports = { versionAssets, localAsset };
