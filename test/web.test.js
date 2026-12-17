'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { versionAssets } = require('../scripts/versions');

test('首页的样式与游戏脚本按文件内容区分缓存版本', () => {
  const html = fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
  const files = [...html.matchAll(/(?:href|src)="([^"]+\.(?:js|css))(?:\?[^"]*)?"/g)].map(m => m[1]);
  assert.deepEqual(files,['src/css/style.css',...['deck','game','motion','stats','sync','community','app'].map(name=>'src/js/'+name+'.js')]);
  assert.match(html,/name="rules-version" content="[a-f0-9]{12}"/);
  assert.equal(versionAssets(html),html,'请运行 node scripts/versions.js 更新首页资源版本');
  assert.equal(versionAssets(html.replaceAll(/\?v=[a-f0-9]+/g,'')),html);
});

test('离线打包从首页和样式文件所在目录加载脚本、图片和字体', t => {
  const cwd = fs.mkdtempSync(path.join(require('node:os').tmpdir(),'offline-'));
  t.after(()=>fs.rmSync(cwd,{recursive:true,force:true}));
  const build = path.join(__dirname,'../scripts/build.js');
  require('node:child_process').execFileSync(process.execPath,[build,'game.html'],{cwd});
  const html = fs.readFileSync(path.join(cwd,'game.html'),'utf8');
  assert.equal(/<script src=|<link rel="stylesheet"|url\("\.\.\//.test(html),false);
  assert.equal(html.split('<script>').length-1,7);
  assert.ok(html.includes('url("data:image/webp;base64,'));
  assert.equal(html.split('url("data:font/woff;base64,').length-1,2);
});
