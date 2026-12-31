// Build an offline HTML file. Optionally keep animated portraits beside it.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { localAsset } = require('./versions');
const root = path.resolve(__dirname,'..');
const externalLoops = process.argv[2] === '--external-loops';
const out = path.resolve(process.argv[externalLoops ? 3 : 2] || '沧海争锋.html');
const read = file => fs.readFileSync(path.join(root,file),'utf8');
const data = (file, mime) => 'data:' + mime + ';base64,' + fs.readFileSync(path.join(root,file)).toString('base64');
function inlineStyle(_, file) {
  const css = read(file).replace(/url\("([^"]+\.(woff|webp))(?:\?v=[a-f0-9]+)?"\)/g, (_, url, ext) => {
    const asset = path.join(path.dirname(file),url);
    return 'url("' + data(asset, ext === 'woff' ? 'font/woff' : 'image/webp') + '")';
  });
  return '<style>\n'+css+'\n</style>';
}

function inlineScript(_, file) {
  let code = read(file);
  if (path.basename(file) === 'app.js') {
    code = code.replace(/assets\/cards\/[a-z0-9_]+\.png/g, file => data(file,'image/png'));
  }
  if (['game.js','hero-profiles.js','app.js'].includes(path.basename(file))) {
    code = code.replace(/assets\/generals\/[^"'\\\s]+\.(jpe?g|png|webp)/gi, (file, ext) => {
      const kind = ext.toLowerCase();
      const mime = kind === 'png' ? 'image/png' : kind === 'webp' ? 'image/webp' : 'image/jpeg';
      return data(file, mime);
    });
  }
  return '<script>\n'+code+'\n</script>';
}

const licenses = ['assets/OFL.txt','assets/OFL-ZhiMangXing.txt'].map(read).join('\n');
function offlineLoop(_, file) {
  if (!externalLoops) return data(file, 'image/webp');
  const source = path.join(root,file);
  const dest = path.join(path.dirname(out),file);
  if (source !== dest) {
    fs.mkdirSync(path.dirname(dest),{recursive:true});
    fs.copyFileSync(source,dest);
  }
  return file;
}

const html = read('index.html')
  .replace(localAsset, '$1$2"')
  .replace('  <link rel="stylesheet" href="src/css/previews.css">\n','')
  .replace(/src="(assets\/(?:voyage|effects\/quench)\.webp)"/g, (_, file) => 'src="'+data(file,'image/webp')+'"')
  .replace(/  <link rel="manifest" href="manifest\.webmanifest">\n/, '')
  .replace(/href="(assets\/icons\/[^"]+\.png)"/g, (_, file) => 'href="' + data(file,'image/png') + '"')
  .replace(/<link rel="stylesheet" href="(src\/css\/[^"]+\.css)">/g, inlineStyle)
  .replace(/<script src="(src\/js\/[^"]+\.js)"><\/script>/g, inlineScript)
  .replace('</body>', () => '<script type="text/plain" id="font-license">\n' + licenses + '</script>\n</body>')
  // Expand the largest assets last to avoid rescanning hundreds of MB.
  .replace(/(assets\/(?:animations|table-loops)\/[a-z0-9_-]+\.webp)\?v=[a-f0-9]+/g, offlineLoop);
fs.writeFileSync(out,html);
console.log(out);
