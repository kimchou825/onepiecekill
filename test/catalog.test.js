'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {generals}=require('../src/js/game');
const {packs}=require('../src/js/hero-history');
const {previewPacks,derivedHeroes,libraryPackNames,haki,matchesLibraryProfile}=require('../src/js/hero-profiles');

const previews=previewPacks.flatMap(p=>p.heroes);
const library=generals.concat(previews);
const derived=Object.values(derivedHeroes).flat();
const read=file=>fs.readFileSync(path.join(__dirname,'../docs/generals',file),'utf8');

test('可选、预告和衍生角色不重名，只有可选角色计入战绩',()=>{
  const all=library.concat(derived).map(h=>h.name);
  assert.equal(new Set(all).size,all.length);
  const {active}=require('../src/data/generals.json');
  assert.deepEqual(active,generals.map(h=>h.name));
  for (const h of previews) assert.equal(h.skills,undefined,h.name);
});

test('图鉴索引、包内表格和游戏的角色顺序、开放状态及资料一致',()=>{
  const index=read('README.md');
  const rows=[...index.matchAll(/^\| \[(.+?)\]\(([\w-]+\.md)\)(.*?) \| (.+) \|$/gm)];
  const order=libraryPackNames(packs);
  assert.deepEqual(rows.map(([,pack])=>pack),order);
  assert.deepEqual(new Set(order),new Set([...generals.map(h=>h.pack),...previewPacks.map(p=>p.name)]));
  assert.equal(order.length,new Set(order).size);
  assert.ok(index.includes(order.length+' 个扩展包、'+generals.length+' 名可选角色、'+previews.length+' 名预告角色'));
  for (const [,pack,file,status,links] of rows) {
    const playable=generals.filter(h=>h.pack===pack);
    const upcoming=previewPacks.find(p=>p.name===pack)?.heroes ?? [];
    const heroes=playable.concat(upcoming);
    const guide=read(file);
    const table=guide.split(/\r?\n/).filter(line=>line.startsWith('| ['));
    assert.equal(status.includes('即将推出'),!playable.length,pack);
    assert.equal(table.length,heroes.length,pack);
    assert.deepEqual([...links.matchAll(/\[(.+?)\]\((.+?)\)/g)].map(m=>m[1]),heroes.map(h=>h.name),pack);
    for (const [i,h] of heroes.entries()) {
      const [label,faction,hp,ability]=table[i].split('|').slice(1).map(cell=>cell.trim());
      const anchor=label.match(/\(#([\w-]+)\)/)?.[1];
      assert.ok(anchor && links.includes('['+h.name+']('+file+'#'+anchor+')'),pack+' '+h.name);
      assert.ok(label.startsWith('['+h.name+']'),h.name);
      assert.equal(label.includes('即将推出'),!!playable.length && i>=playable.length,h.name);
      const health=(h.initialHp ? h.initialHp+'/' : '')+(h.baseHp ?? '')+
        (h.initialArmor ? ' + '+h.initialArmor+' 护甲' : '');
      assert.deepEqual([faction,hp,ability],[h.faction,health,h.ability ?? ''],h.name);
      const section=guide.split('<a id="'+anchor+'"></a>')[1];
      assert.ok(section,h.name);
      const [heading,bio]=section.trim().split(/\r?\n/).filter(Boolean);
      assert.equal(heading,'## '+h.name);
      for (const field of [h.alias,h.gender,h.tags.join(' / '),h.portrait]) {
        if (field) assert.ok(bio.includes(field),h.name+' '+field);
      }
    }
  }
});

test('每个可选、预告和衍生角色都按版本登记霸气，图鉴按登记筛选',()=>{
  const names=library.concat(derived).map(h=>h.name);
  assert.deepEqual(Object.keys(haki).sort(),names.sort(),'请核对新增或改名角色的霸气，按完整角色名登记');
  for (const [name,marks] of Object.entries(haki)) assert.match(marks,/^见?武?霸?$/,name);
  for (const h of library) {
    for (const mark of '见武霸') assert.equal(matchesLibraryProfile(h,{haki:mark}),haki[h.name].includes(mark),h.name);
  }
});

test('图鉴检索别名和剧情时期的霸气按角色版本区分',()=>{
  const find=name=>library.find(h=>h.name===name);
  for (const [name,alias] of [
    ['噩梦路飞','梦魇路飞'],['赞高','强高'],['宾兹','宾滋'],['偎取','幻·偎取'],['偎取','4.10'],
    ['蛋蛋男爵','幻·蛋蛋男爵'],['利莫西弗·麒麟戈姆圣','幻·利莫西弗·麒麟戈姆圣']
  ]) assert.ok(find(name).keywords.includes(alias),name);
  for (const old of ['南子','缇娜']) assert.ok(!library.some(h=>h.name===old || h.keywords?.includes(old)));
  for (const [name,marks] of Object.entries({
    '波特卡斯·D·艾斯':'见武霸','艾斯【少年】':'霸','噩梦路飞':'霸','蒙奇·D·路飞':'霸',
    '蒙奇·D·路飞【顶上战争】':'霸','蒙奇·D·路飞【五档】':'见武霸','杰伊戈路西亚·萨坦圣':'见霸',
    '乙姬':'见','偎取':'见武','利莫西弗·麒麟戈姆圣':'见','蛋蛋男爵':'见武','河松':'见武',
    'X·德雷克':'见武','夏洛特·克力架':'见武','马尔科':'见武','香克斯【风车村】':'霸',
    '巴索罗缪·大熊':'见武','巴兹尔·霍金斯':'见武','夏洛特·卡塔库栗':'见武霸',
    '艾尼路【月球】':'见','藤虎':'见武','索隆':'见武','乔艾莉·波妮':'武'
  })) assert.equal(haki[name],marks,name);
});

test('标签按完整词匹配，地点与海贼团、深海契约与深深海契约分开',()=>{
  const has=(name,tag)=>matchesLibraryProfile(library.find(h=>h.name===name),{tag});
  for (const name of ['佩罗娜','月光·莫利亚','噩梦路飞']) {
    assert.ok(has(name,'恐怖三桅帆船'),name);
    assert.equal(has(name,'恐怖三桅帆船海贼团'),name!=='噩梦路飞',name);
  }
  for (const name of ['利莫西弗·麒麟戈姆圣','杰伊戈路西亚·萨坦圣']) {
    assert.equal(has(name,'深海契约'),name==='利莫西弗·麒麟戈姆圣');
    assert.equal(has(name,'深深海契约'),name==='杰伊戈路西亚·萨坦圣');
  }
  assert.ok(has('托特姆吉卡','魔王') && !has('托特姆吉卡','能力者'));
  assert.ok(has('乌塔','人类') && has('乌塔','能力者'));
  assert.ok(matchesLibraryProfile(library.find(h=>h.name==='蛋蛋男爵'),{race:'长腿族'}));
});
