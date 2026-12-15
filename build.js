// Build a self-contained HTML file for offline play. No npm dependencies.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const read = file => fs.readFileSync(path.join(__dirname,file),'utf8');
const font = fs.readFileSync(path.join(__dirname,'assets/ma.woff')).toString('base64');
const css = read('style.css').replace('assets/ma.woff','data:font/woff;base64,' + font);
let html = read('index.html')
  .replace('<link rel="stylesheet" href="style.css">', () => '<style>\n'+css+'\n</style>')
  .replace('</body>', () => '<script type="text/plain" id="font-license">\n' + read('assets/OFL.txt') + '</script>\n</body>');
for (const file of ['deck.js','game.js','app.js']) {
  let code = read(file);
  if (file === 'app.js') {
    code = code.replace(/assets\/cards\/[a-z0-9_]+\.png/g, match =>
      'data:image/png;base64,' + fs.readFileSync(path.join(__dirname, match)).toString('base64')
    );
  }
  html = html.replace(`<script src="${file}"></script>`, () => `<script>\n${code}\n</script>`);
}
const out = path.resolve(process.argv[2] || '逐鹿.html');
fs.writeFileSync(out,html);
console.log(out);
