'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { versionAssets } = require('../scripts/versions');

test('首页的样式与游戏脚本按文件内容区分缓存版本', () => {
  const html = fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
  const files = [...html.matchAll(/(?:href|src)="([^"]+\.(?:js|css))(?:\?[^"]*)?"/g)].map(m => m[1]);
  assert.deepEqual(files,['src/css/style.css',...['deck','game','motion','stats','sync','community','hero-history','app'].map(name=>'src/js/'+name+'.js')]);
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
  assert.equal(html.split('<script>').length-1,8);
  assert.ok(html.includes('url("data:image/webp;base64,'));
  assert.equal(html.split('url("data:font/woff;base64,').length-1,2);
});

test('图鉴调整记录按日期倒序，角色、分类和内容有效且不重复', () => {
  const {generals} = require('../src/js/game');
  const {changes,types} = require('../src/js/hero-history');
  assert.deepEqual(types,['加强','削弱','平调','Bug 修复']);
  const names = new Set(generals.map(h=>h.name));
  const seen = new Set();
  for (const [i,change] of changes.entries()) {
    const {date,hero,type,text} = change;
    assert.ok(names.has(hero),hero);
    assert.ok(types.includes(type),type);
    assert.match(date,/^\d{4}-\d{2}-\d{2}$/);
    assert.equal(new Date(date).toISOString().slice(0,10),date);
    if (i) assert.ok(changes[i-1].date>=date,'最近的调整应排在前面');
    assert.doesNotMatch(JSON.stringify(change),/人机|机器人|[<>]/);
    if (type==='Bug 修复') {
      assert.ok(text.trim());
      assert.equal(change.comparisons.length,0);
    } else {
      assert.ok(change.comparisons.length,hero+' 缺少前后对照');
      for (const {name,before,after} of change.comparisons) {
        assert.ok(name.trim() && before.trim() && after.trim());
        assert.notEqual(before.replaceAll('**',''),after.replaceAll('**',''));
        for (const effect of [before,after]) assert.doesNotMatch(effect.replace(/\*\*.+?\*\*/g,''),/\*/);
      }
    }
    const key = JSON.stringify(change);
    assert.ok(!seen.has(key),key);
    seen.add(key);
  }
  assert.ok(changes.some(c=>c.hero==='乙姬' && c.type==='削弱' && c.comparisons.some(item=>item.after.includes('每回合限一次'))));
});
