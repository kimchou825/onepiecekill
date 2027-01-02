// GitHub Pages serves the repository as-is. Only change a URL when its file changes.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const root = path.resolve(__dirname,'..');
const localAsset = /((?:href|src)=")((?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.(?:js|css|png|webp|webmanifest))(?:\?v=[a-f0-9]+)?"/g;

function fileVersion(file) {
  return createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex').slice(0,12);
}

function versionAssets(html,{updatePreviews=false}={}) {
  const portraits = {};
  for (const name of fs.readdirSync(path.join(root,'assets/generals')).sort()) {
    if (/^[a-z0-9_-]+\.(jpe?g|png|webp)$/i.test(name)) portraits[name] = fileVersion('assets/generals/'+name);
  }
  if (updatePreviews) require('./previews').updatePreviews(portraits,fileVersion('assets/voyage.webp'));
  html = html.replace(/(id="portrait-versions">)[^<]*/, (_, prefix) => prefix + JSON.stringify(portraits));
  // Optional looping card art has its own cache lifetime, independent of the still.
  const {previewPacks,derivedHeroes,formsFor,portraitFor,portraitLoopKey} = require('../src/js/hero-profiles');
  const heroes = require('../src/js/game').generals.concat(
    previewPacks.flatMap(pack=>pack.heroes), Object.values(derivedHeroes).flat());
  const loops = {};
  for (const hero of heroes) {
    if (!hero.portrait) continue;
    const forms = formsFor(hero.name);
    for (const form of forms.length ? forms : [undefined]) {
      const card = {...hero,form};
      const file = 'assets/animations/'+path.parse(portraitFor(card)).name+'.webp';
      if (fs.existsSync(path.join(root,file))) loops[portraitLoopKey(card)] = file+'?v='+fileVersion(file);
    }
  }
  html = html.replace(/(id="portrait-loops">)[^<]*/, (_, prefix) => prefix + JSON.stringify(loops));
  html = html.replace(/(id="table-loops">)([^<]+)/, (_,prefix,previous) =>
    prefix + JSON.stringify(require('./table-loops').tableLoops(loops,JSON.parse(previous),updatePreviews)));
  // Of the profile data, only playable heroes’ 霸王色 affects game rules.
  const rules = createHash('sha256');
  for (const file of ['src/js/game.js','src/js/deck.js']) rules.update(fs.readFileSync(path.join(root,file)));
  const {hasConquerorHaki} = require('../src/js/hero-profiles');
  const names = require('../src/js/game').generals.map(h=>h.name).filter(hasConquerorHaki);
  rules.update(JSON.stringify(names));
  // Keep wording and animation-only builds in the same stats cohort.
  const digest = rules.digest('hex').slice(0,12);
  const rulesVersion = ({
    '088761b38500':'f965580c6208', // 【影切】仅修复弃牌显示
    '58f6c05955f7':'fec124e3e96f', // 【附身】【试炼】仅修改描述
    '4a3152f10151':'fec124e3e96f', // 僵尸的性别由图鉴和对局共用，结算不变
    '1673d0a0e472':'b2a98ff539ef', // 月光·莫利亚和僵尸换用 PNG 静态立绘
    '62a37521ceb2':'41524e6b051b', // 卡文迪许和白马换用 PNG 静态立绘
    'a97e983a73db':'41524e6b051b', // 贝尔梅尔补齐可可亚西村标签，现有角色的假投匹配结果不变
    '36cf0c861c8c':'28006d7feb81', // 萨坦圣标签更正为「深深海契约」，不改变技能结算
    'd0f67c5c665d':'57d504a59e9d', // Skill descriptions use 角色
    '73d091f483bc':'816648b5c5c5', // 【电气】 wording
    '0ad3a6206c5b':'ba5448283af0', // 【杀】 terminology
    '3198b5c9632b':'12fac8affd60', // v2.2 terminology
    'af610340327c':'72b7a156b04e', // v2.3 魂汲 marker
    '6b9474aad3fa':'8b7664c6f7d6', // 户子、日奈更名
    'aeaac3156b96':'8b7664c6f7d6', // 月神动画事件
    '2be52a858ca4':'40b43fb182eb', // 荒牧、宾兹动画事件
    'c3c7da309420':'b1974301dfbf', // 大话、欺君、门门、酒保和乱打动画事件
    '74c57088d9a4':'2c9a6dbefd0b', // 户子、日奈图鉴检索
    '82d56551e205':'dc27b670ba4e', // 萨坦圣技能动画事件
    'a70103927195':'3d40861d25fa', // 御田、狂死郎和乙姬技能动画事件
    '57aa7a2db0cc':'bf7b4fcfbc13', // 牛鬼公开化毒的飞牌数量
    '0c6c61ca6bfd':'40a936a2b5de', // 激素变身动画事件
    '2fa81614c496':'f61a22db3c4a', // 技能标记量词统一为「枚」
    '36583679381d':'f804714a635e', // 希鲁鲁克、蒙多尔和小紫的动画事件
    '0e2f311c7d24':'604a2d8ef311', // 五档路飞和佩罗娜的动画事件
    '41417857ff5c':'5943f4a8c428', // 封锁技分类与休整说明
    '5b5b29592a31':'ccd12f765283', // 统一出牌阶段每回合限一次的措辞
    '729a1b9ed267':'41524e6b051b'  // 噩梦路飞静态立绘改用 PNG
  })[digest] || digest;
  html = html.replace(/name="rules-version" content="[^"]*"/, `name="rules-version" content="${rulesVersion}"`);
  return html.replace(localAsset, (_, prefix, file) => {
    return prefix + file + '?v=' + fileVersion(file) + '"';
  });
}

// Keep retired names for validating existing records after a rename or removal.
function rosterJSON(previous) {
  const active=require('../src/js/game').generals.map(h=>h.name);
  const old=previous ? JSON.parse(previous) : {active:[],retired:[]};
  const retired=[...old.retired,...old.active].filter(name=>!active.includes(name)).sort();
  return JSON.stringify({active,retired},null,2)+'\n';
}

if (require.main === module) {
  const roster=path.join(root,'src/data/generals.json');
  const old=fs.existsSync(roster) ? fs.readFileSync(roster,'utf8') : null;
  const names=rosterJSON(old);
  if (old!==names) fs.writeFileSync(roster,names);
  const qa = path.join(root,'src/js/hero-qa.js');
  const script = require('./hero-qa').qaScript();
  if (!fs.existsSync(qa) || fs.readFileSync(qa,'utf8')!==script) fs.writeFileSync(qa,script);
  const entry = path.join(root,'index.html');
  const source = fs.readFileSync(entry,'utf8');
  const updated = versionAssets(source,{updatePreviews:true});
  if (updated !== source) fs.writeFileSync(entry,updated);
}
module.exports = { versionAssets, localAsset, rosterJSON };
