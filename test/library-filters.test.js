'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {generals}=require('../src/js/game');
const {previewPacks,derivedHeroes,libraryTagGroups,matchesLibraryProfile}=require('../src/js/hero-profiles');

const library=generals.concat(previewPacks.flatMap(pack=>pack.heroes));
const names=filters=>library.filter(h=>matchesLibraryProfile(h,filters)).map(h=>h.name).sort();

test('图鉴筛选项省略或留空时保留所有可选和预告角色',()=>{
  const all=library.map(h=>h.name).sort();
  assert.deepEqual(names(),all);
  assert.deepEqual(names({}),all);
  assert.deepEqual(names({gender:'',hp:'',form:'',race:'',excludeTag:''}),all);
});

test('伊万科夫只归入人妖，托特姆吉卡的无性别与未标性别分开',()=>{
  const examples={男:'利莫西弗·麒麟戈姆圣',女:'乌塔',人妖:'安普里奥·伊万科夫',无性别:'托特姆吉卡',unknown:'未标性别样例'};
  const heroes=library.concat({name:examples.unknown,tags:[]});
  for (const gender of Object.keys(examples)) {
    const selected=heroes.filter(h=>matchesLibraryProfile(h,{gender})).map(h=>h.name);
    for (const [expected,name] of Object.entries(examples)) assert.equal(selected.includes(name),gender===expected,name);
  }
});

test('初始体力与体力上限分开筛选，护甲不计入体力，预告未标体力可单独查找',()=>{
  for (const [name,max] of [['布鲁克','4'],['蒙奇·D·路飞【五档】','4']]) {
    const hero=library.find(h=>h.name===name);
    assert.ok(matchesLibraryProfile(hero,{hp:'3'}),name);
    assert.ok(matchesLibraryProfile(hero,{hp:'max:'+max}),name);
    assert.ok(!matchesLibraryProfile(hero,{hp:max}),name);
    assert.ok(!matchesLibraryProfile(hero,{hp:'max:3'}),name);
  }
  for (const hp of ['4','max:4']) assert.ok(names({hp}).includes('布鲁克【灵魂之王】'));
  assert.ok(!names({hp:'3'}).includes('布鲁克【灵魂之王】'));
  assert.ok(names({hp:'3'}).includes('战国'));
  assert.ok(names({hp:'max:3'}).includes('战国'));
  assert.deepEqual(names({hp:'unknown'}),library.filter(h=>h.baseHp==null).map(h=>h.name).sort());
});

test('多形态包括乔巴、伊万科夫、卡文迪许、托特姆吉卡和五名月狮，莫利亚的僵尸不算形态',()=>{
  const multi=['托尼·托尼·乔巴','安普里奥·伊万科夫','卡文迪许','托特姆吉卡','加洛特【月狮】','贝克慕斯【月狮】',
    '贝波【月狮】','犬岚【月狮】','猫蝮蛇【月狮】'];
  assert.deepEqual(names({form:'multi'}),multi.sort());
  const single=names({form:'single'});
  assert.ok(single.includes('月光·莫利亚') && !single.includes('卡文迪许'));
  assert.deepEqual(single,library.map(h=>h.name).filter(name=>!multi.includes(name)).sort());
});

test('切换到白马算另一形态，图鉴仍只按卡文迪许的初始资料筛选',()=>{
  const filters={form:'multi',gender:'男',ability:'斩',tag:'德雷斯罗萨'};
  assert.deepEqual(names({...filters,hp:'3'}),['卡文迪许']);
  assert.deepEqual(names({...filters,hp:'4'}),[]);
});

test('CP 标签区分幻势力的偎取与政势力的斯潘达姆',()=>{
  const filters={tag:'CP',ability:'打',hp:'4',gender:'男',form:'single',haki:'见武'};
  assert.deepEqual(names({...filters,faction:'幻'}),['偎取']);
  assert.ok(!names({...filters,faction:'政'}).includes('偎取'));
  assert.deepEqual(names({...filters,faction:'幻',haki:'霸'}),[]);
  assert.deepEqual(names({...filters,faction:'政',ability:'斩',haki:'none'}),['斯潘达姆']);
});

test('性别、体力和形态可与原筛选项组合，须同时满足全部条件',()=>{
  assert.deepEqual(names({gender:'女',hp:'4',form:'multi'}),['加洛特【月狮】']);
  const filters={gender:'男',hp:'max:4',form:'multi'};
  assert.deepEqual(names(filters),['犬岚【月狮】','猫蝮蛇【月狮】']);
  assert.deepEqual(names({...filters,haki:'霸'}),[]);
  assert.ok(names({gender:'男',hp:'4',form:'single'}).includes('巴伦大男爵&莉莉康乃馨'));
  assert.deepEqual(names({gender:'无性别',hp:'unknown'}),[]);
  assert.deepEqual(names({gender:'男',hp:'4',tag:'东海',ability:'知'}),['龙爷']);
  assert.deepEqual(names({gender:'男',hp:'3',tag:'西罗布村',ability:'射'}),['乌索普【东海】']);
});

test('偎取的衍生牌对应牌库中的六张生命归还，不作为独立角色或形态',()=>{
  const {derivedCards,formsFor}=require('../src/js/hero-profiles');
  const {cards,allCards,skills}=require('../src/js/game');
  const {name,source}=derivedCards.偎取;
  assert.equal(name,'生命归还');
  assert.ok(generals.find(h=>h.name==='偎取').skills.includes(source));
  assert.equal(allCards.filter(c=>c.name===name).length,6);
  assert.match(skills[source],/你修改你的【生命归还】/);
  assert.doesNotMatch(cards[name].text,/锁定技失效/);
  assert.ok(cards[name].modifiedText.startsWith(cards[name].text));
  assert.match(cards[name].modifiedText,/所有目标的锁定技失效，直到该回合结束/);
  assert.ok(!formsFor('偎取').includes(name));
  assert.ok(!names().includes(name));
});

test('可选、预告和衍生角色均至少有一个图鉴能识别的种族',()=>{
  const all=library.concat(Object.values(derivedHeroes).flat());
  const {races}=libraryTagGroups(all);
  const missing=all.filter(h=>!races.some(race=>matchesLibraryProfile(h,{race})));
  assert.deepEqual(missing.map(h=>h.name),[],'缺少已登记的种族：'+missing.map(h=>h.name).join('、'));
});

test('种族与普通标签分列，双种族可分别选中，种族可与标签和排除条件组合',()=>{
  const {races,tags}=libraryTagGroups(library);
  assert.deepEqual(races,['人类','鱼人','人鱼','毛皮族','巴卡尼亚族','长腿族','空岛人','机器人','动物','植物','霍米兹','MMA','魔王']);
  assert.ok(tags.includes('鱼人岛') && tags.includes('天龙人'));
  assert.ok(!tags.some(tag=>races.includes(tag)));
  assert.deepEqual(new Set([...races,...tags]),new Set(library.flatMap(h=>h.tags)));
  for (const race of ['植物','人类']) {
    assert.deepEqual(names({race,tag:'狂欢岛'}),['巴伦大男爵&莉莉康乃馨']);
  }
  assert.deepEqual(names({race:'植物',excludeTag:'人类'}),[]);
  assert.deepEqual(names({race:'动物',tag:'东海',excludeTag:'能力者'}),['龙爷']);
  assert.deepEqual(names({race:'鱼人'}),['河松','费舍尔·泰格'].sort());
  assert.deepEqual(names({race:'霍米兹'}),['宙斯','普罗米修斯']);
  assert.deepEqual(names({race:'空岛人'}),['乌尔基','艾尼路【月球】']);
  assert.deepEqual(names({race:'机器人',excludeTag:'人类'}),['释迦']);
  for (const haki of ['见','武']) assert.ok(names({race:'人类',haki}).includes('索隆'));
  assert.ok(!names({haki:'霸'}).includes('索隆'));
  assert.ok(names({race:'动物'}).includes('帕帕古'));
  assert.deepEqual(names({race:'人鱼'}),['乙姬','夏莉夫人']);
  assert.deepEqual(names({race:'巴卡尼亚族'}),['巴索罗缪·大熊']);
  assert.ok(names({race:'人类',haki:'武'}).includes('乔艾莉·波妮'));
  assert.deepEqual(names({race:'巴卡尼亚族',excludeTag:'人类'}),[]);
  for (const name of ['夏洛特·斯特隆','巴索罗缪·大熊']) {
    assert.ok(names({race:'人类'}).includes(name));
    assert.ok(!names({excludeTag:'人类'}).includes(name));
  }
  assert.deepEqual(names({race:'长腿族'}),['夏洛特·斯特隆','蛋蛋男爵']);
  assert.deepEqual(names({race:'长腿族',excludeTag:'人类'}),['蛋蛋男爵']);
});

test('不含按完整标签排除，支持与标签、性别、能力组合，跳过资料待补的角色',()=>{
  const filters={excludeTag:'人类'};
  const matches=names(filters);
  for (const h of library) assert.equal(matches.includes(h.name),!h.tags.includes('人类'),h.name);
  for (const name of ['娜美【新世界】','X·德雷克','夏洛特·克力架']) assert.ok(names({race:'人类'}).includes(name));
  assert.ok(matches.includes('河松') && matches.includes('宙斯'));
  assert.ok(!matchesLibraryProfile({tags:[]},filters));
  assert.deepEqual(names({...filters,tag:'东海',gender:'男',ability:'知'}),['龙爷']);
  assert.deepEqual(names({...filters,race:'人类'}),[]);
  assert.ok(names({tag:'鱼人岛',excludeTag:'鱼人'}).includes('乙姬'));
});

test('组合筛选保留多能力、标签和霸气原有匹配规则',()=>{
  const baron='巴伦大男爵&莉莉康乃馨';
  assert.ok(generals.some(h=>h.name===baron));
  assert.ok(!previewPacks.some(pack=>pack.heroes.some(h=>h.name===baron)));
  const filters={faction:'贼',tag:'狂欢岛',form:'single',haki:'none'};
  for (const ability of ['射','特']) {
    assert.deepEqual(names({...filters,ability}),[baron]);
  }
  assert.deepEqual(names({...filters,ability:'知'}),[]);
  assert.deepEqual(names({...filters,haki:'any'}),[]);
  const luffy='蒙奇·D·路飞【五档】';
  assert.ok(!names({hp:'max:5'}).includes(luffy));
  for (const haki of ['见','武','霸','见武霸','any']) {
    assert.ok(names({gender:'男',hp:'max:4',haki}).includes(luffy));
  }
});
