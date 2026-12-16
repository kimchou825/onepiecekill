'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { versionAssets } = require('../versions');

test('首页的样式与游戏脚本按文件内容区分缓存版本', () => {
  const html = fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
  const files = [...html.matchAll(/(?:href|src)="([^"]+\.(?:js|css))(?:\?[^"]*)?"/g)].map(m => m[1]);
  assert.deepEqual(files,['style.css','deck.js','game.js','motion.js','stats.js','sync.js','community.js','app.js']);
  assert.match(html,/name="rules-version" content="[a-f0-9]{12}"/);
  assert.equal(versionAssets(html),html,'请运行 node versions.js 更新首页资源版本');
  assert.equal(versionAssets(html.replaceAll(/\?v=[a-f0-9]+/g,'')),html);
});
