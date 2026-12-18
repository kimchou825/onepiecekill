'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { versionAssets } = require('../scripts/versions');

test('首页的样式与游戏脚本按文件内容区分缓存版本', () => {
  const html = fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
  const files = [...html.matchAll(/(?:href|src)="([^"]+\.(?:js|css))(?:\?[^"]*)?"/g)].map(m => m[1]);
  assert.deepEqual(files,['src/css/style.css',...['deck','game','motion','stats','sync','community','hero-history','hero-qa','app'].map(name=>'src/js/'+name+'.js')]);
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
  assert.doesNotMatch(html,/assets\/generals\//,'图鉴与对局立绘均应内嵌');
  assert.equal(html.split('<script>').length-1,9);
  assert.ok(html.includes('url("data:image/webp;base64,'));
  assert.equal(html.split('url("data:font/woff;base64,').length-1,2);
});

test('图鉴问答与扩展包文档一致，按武将及其技能或衍生技分组',()=>{
  const {generals}=require('../src/js/game');
  const {heroQuestions,qaScript}=require('../scripts/hero-qa');
  assert.equal(fs.readFileSync(path.join(__dirname,'../src/js/hero-qa.js'),'utf8'),qaScript(),
    '请运行 node scripts/versions.js 更新图鉴问答');
  const questions=heroQuestions();
  assert.deepEqual(Object.keys(questions).sort(),generals.map(h=>h.name).sort());
  for (const h of generals) {
    const names=[...h.skills,...(h.derived || [])];
    for (const [skill,items] of Object.entries(questions[h.name])) {
      assert.ok(names.includes(skill),h.name+' · '+skill);
      assert.ok(items.length);
      for (const {q,a} of items) {
        assert.ok(q.endsWith('？') && a.trim(),q);
        assert.doesNotMatch(q+' '+a,/人机|机器人|电脑玩家|托管|\b(?:AI|bots?)\b/i,'图鉴问答不收录人机相关内容');
      }
    }
  }
});

test('图鉴调整记录按日期倒序，角色、分类和内容有效且不重复', () => {
  const {generals} = require('../src/js/game');
  const {changes,types} = require('../src/js/hero-history');
  assert.deepEqual(types,['加强','削弱','平调','Bug 修复']);
  const names = new Set(generals.map(h=>h.name));
  const seen = new Set();
  for (const [i,change] of changes.entries()) {
    const {date,hero,items} = change;
    assert.ok(names.has(hero),hero);
    assert.match(date,/^\d{4}-\d{2}-\d{2}$/);
    assert.equal(new Date(date).toISOString().slice(0,10),date);
    if (i) assert.ok(changes[i-1].date>=date,'最近的调整应排在前面');
    assert.doesNotMatch(JSON.stringify(change),/人机|机器人|[<>]/);
    assert.ok(items.length);
    for (const {type,text,comparisons} of items) {
      assert.ok(types.includes(type),type);
      if (type==='Bug 修复') {
        assert.ok(text.trim());
        assert.equal(comparisons.length,0);
      } else {
        assert.ok(comparisons.length,hero+' 缺少前后对照');
        for (const {name,before,after} of comparisons) {
          assert.ok(name.trim() && before.trim() && after.trim());
          assert.notEqual(before.replaceAll('**',''),after.replaceAll('**',''));
          for (const effect of [before,after]) assert.doesNotMatch(effect.replace(/\*\*.+?\*\*/g,''),/\*/);
        }
      }
    }
    const key = date+hero;
    assert.ok(!seen.has(key),key);
    seen.add(key);
  }
});

test('调整总表同日按图鉴排武将，先分调整类型再按技能顺序，筛选和详情保持一致',()=>{
  const {select,types}=require('../src/js/hero-history');
  const {generals}=require('../src/js/game');
  const all=select();
  const sameDay=all.filter(c=>c.date==='2026-12-18');
  const names=sameDay.map(c=>c.hero);
  assert.equal(names[0],'幻·光月御田');
  assert.ok(names.indexOf('唐吉诃德·罗西南迪')<names.indexOf('佩德洛'));
  assert.ok(names.indexOf('蒙布朗·诺兰度')<names.indexOf('牛鬼丸'));
  const oden=sameDay[0];
  assert.deepEqual(oden.items.map(i=>i.type),['加强','削弱']);
  assert.deepEqual(oden.items[1].comparisons.map(c=>c.name),['【烹刑】触发条件','【开国】']);
  const chopper=select('托尼·托尼·乔巴','削弱').find(c=>c.date==='2026-12-17');
  assert.deepEqual(chopper.items[0].comparisons.map(c=>c.name),['【怪物】暂时失去的技能','【船医】']);
  for (const {hero,items} of all) {
    const h=generals.find(g=>g.name===hero);
    const order=[...h.skills,...(h.derived || [])];
    const kinds=items.map(i=>types.indexOf(i.type));
    assert.deepEqual(kinds,[...kinds].sort((a,b)=>a-b),hero);
    for (const kind of new Set(kinds)) {
      const indices=items.filter(i=>i.type===types[kind]).flatMap(i=>
        i.comparisons.length ? i.comparisons.map(c=>c.name) : [i.text])
        .map(label=>order.findIndex(name=>label.startsWith('【'+name+'】'))).filter(i=>i>=0);
      assert.deepEqual(indices,[...indices].sort((a,b)=>a-b),hero);
    }
  }
  for (const type of types) {
    assert.deepEqual(select(null,type),all.map(c=>({...c,items:c.items.filter(i=>i.type===type)})).filter(c=>c.items.length));
  }
});

test('同日同武将只记一次，筛选保留对应分类，希鲁鲁克对照当天初版与最终版',()=>{
  const {select}=require('../src/js/hero-history');
  const {skills}=require('../src/js/game');
  const hero='唐吉诃德·罗西南迪';
  const day=select(hero).find(c=>c.date==='2026-12-17');
  assert.deepEqual(day.items.map(i=>i.type),['加强','平调','Bug 修复']);
  assert.deepEqual(select(hero,'加强')[0].items,[day.items[0]]);
  assert.equal(select(hero,'Bug 修复').find(c=>c.date==='2026-12-16').items.length,2);
  const doctor=select('希鲁鲁克').find(c=>c.date==='2026-12-17');
  const comparisons=doctor.items.flatMap(item=>item.comparisons);
  assert.ok(!comparisons.some(c=>c.name==='体力上限'),'当日体力上限恢复原值，无需列出中间改动');
  assert.match(comparisons.find(c=>c.name==='【服毒】').before,/【酒】/);
  const diagnosis=comparisons.find(c=>c.name==='【庸医】');
  assert.doesNotMatch(diagnosis.before,/刮骨疗毒|♦/);
  assert.equal(diagnosis.after.replaceAll('**',''),skills.庸医);
  assert.ok(select('乙姬','削弱')[0].items[0].comparisons.some(item=>item.after.includes('每回合限一次')));
});
