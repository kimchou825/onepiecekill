// Build a self-contained HTML file for offline play. No npm dependencies.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { localAsset } = require('./versions');
const read = file => fs.readFileSync(path.join(__dirname,file),'utf8');
const data = (file, mime) => 'data:' + mime + ';base64,' + fs.readFileSync(path.join(__dirname,file)).toString('base64');
const css = read('style.css').replace('assets/voyage.webp',()=>data('assets/voyage.webp','image/webp'))
  .replace(/(assets\/[a-z]+\.woff)(?:\?v=[a-f0-9]+)?/g, (_,file) => data(file,'font/woff'));
const licenses = ['assets/OFL.txt','assets/OFL-ZhiMangXing.txt'].map(read).join('\n');
let html = read('index.html')
  .replace(localAsset, '$1$2"')
  .replace('<link rel="stylesheet" href="style.css">', () => '<style>\n'+css+'\n</style>')
  .replace('</body>', () => '<script type="text/plain" id="font-license">\n' + licenses + '</script>\n</body>');
for (const file of ['deck.js','game.js','motion.js','stats.js','sync.js','community.js','app.js']) {
  let code = read(file);
  if (file === 'app.js') {
    code = code.replace(/assets\/cards\/[a-z0-9_]+\.png/g, file => data(file,'image/png'));
  }
  if (file === 'game.js') {
    code = code.replace(/assets\/generals\/[^"'\\\s]+\.(jpe?g|png|webp)/gi, (file, ext) => {
      const kind = ext.toLowerCase();
      const mime = kind === 'png' ? 'image/png' : kind === 'webp' ? 'image/webp' : 'image/jpeg';
      return data(file, mime);
    });
  }
  html = html.replace(`<script src="${file}"></script>`, () => `<script>\n${code}\n</script>`);
}
const out = path.resolve(process.argv[2] || '沧海争锋.html');
fs.writeFileSync(out,html);
console.log(out);
