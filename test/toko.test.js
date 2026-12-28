'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,bot}=require('../src/js/game');
const {previewPacks,haki}=require('../src/js/hero-profiles');

const card=(name='攻',suit='♣')=>({name,suit,rank:'7'});
function setup() {
  const g=new Game({general:'户子',role:'忠',random:()=>.42});
  const [p]=g.players;
  for (const t of g.players) {
    t.hand=[];
    if (t!==p) { t.skills=[]; t.hp=t.max=4; t.armor=0; }
  }
  g.active=p;
  g.phase='出牌';
  g.pile=Array.from({length:20},()=>card());
  return [g,...g.players];
}
function run(stream,answer=()=>null) {
  let s=stream.next();
  while(!s.done) s=stream.next(s.value.type==='event' ? undefined : answer(s.value));
}

test('户子从生命游行预告进入可选名单，保留立绘和未确认的霸气',()=>{
  const [,p]=setup();
  assert.deepEqual([p.name,p.alias,p.faction,p.pack,p.hp,p.max,p.gender,p.rarity,p.ability],
    ['户子','见习游女','民','生命游行',4,4,'女','普通','知']);
  assert.deepEqual(p.skills,['爆笑','花童']);
  assert.equal(haki[p.name],'');
  assert.equal(p.portrait,'assets/generals/toko.jpg');
  assert.ok(!previewPacks.some(pack=>pack.heroes.some(t=>t.name===p.name)));
});

test('花童的梅花杀和酒无距离限制且不计次，常规次数用完后不能再用',()=>{
  const [g,p,near,far]=setup();
  const slash=card(),second=card(),normal=card('攻','♥'),wine=card('酒'),ordinary=card('酒','♦');
  p.hand=[slash,normal,second,wine,ordinary];
  assert.ok(!g.plan(p,normal).targets.includes(far));
  assert.ok(g.plan(p,slash).targets.includes(far));
  run(g.play(p,slash,[far]));
  assert.equal(g.attacks,0);
  run(g.play(p,normal,[near]));
  assert.equal(g.attacks,1);
  assert.ok(g.plan(p,second).reason);
  run(g.play(p,wine,[]));
  assert.equal(p.drank,false);
  run(g.play(p,ordinary,[]));
  assert.ok(p.drank && g.plan(p,card('酒')).reason);
  assert.equal(g.pile.length,20);
  assert.equal(p.oiranUsed,false);
});

test('花童只放宽梅花手牌的距离与次数，存牌、重复延时锦囊和禁用手牌仍受限',()=>{
  const [g,p,,t]=setup();
  const steal=card('夺粮'),delay=card('断粮'),stored=card();
  t.hand=[card()];p.hand=[steal,delay];p.cargo=[stored];
  assert.ok(g.plan(p,steal).targets.includes(t));
  assert.ok(g.plan(p,delay).targets.includes(t));
  assert.ok(!g.plan(p,stored).targets.includes(t));
  t.delays=[card('断粮')];
  assert.ok(!g.plan(p,delay).targets.includes(t));
  g.negative=p;
  assert.ok(g.plan(p,steal).reason);
});

test('户子的爆笑与康家共用出牌阶段时机，摸三弃一，额外出牌阶段刷新',()=>{
  const [g,p,q]=setup();
  assert.deepEqual(p.tags,['和之国','SMILE','人类']);
  g.active=q;
  assert.deepEqual(g.skillTargets(p,'爆笑'),[]);
  g.active=p;
  const armor=card('八卦阵');
  p.gear=[armor];
  run(g.activate(p,'爆笑',p),req=>{
    assert.equal(p.hp,3);
    assert.equal(p.hand.length,3);
    assert.equal(req.count,1);
    assert.ok(req.options.includes(armor));
    return [armor];
  });
  assert.deepEqual([p.hp,p.hand.length,p.gear.length],[3,3,0]);
  assert.deepEqual(g.skillTargets(p,'爆笑'),[]);
  g.extraPlay=true;
  run(g.playPhase(p));
  assert.deepEqual(g.skillTargets(p,'爆笑'),[p]);
});

test('户子人机可发动爆笑，体力不足时保留体力',()=>{
  const [g,p]=setup();
  assert.equal(bot(g,{type:'play',p})?.skill,'爆笑');
  p.hp=1;
  assert.notEqual(bot(g,{type:'play',p})?.skill,'爆笑');
});

test('户子优先出能用的牌，三血不盲目爆笑，有桃或负面装备才值得换牌',()=>{
  const [g,p]=setup();
  const draw=card('整军');
  p.hand=[draw];
  const next=()=>bot(g,{type:'play',p});
  assert.equal(next().card,draw);
  p.hp=3;
  p.hand=[card('闪')];
  assert.equal(next(),null);
  p.gear=[card('折戟')];
  assert.equal(next().skill,'爆笑');
  p.gear=[];
  p.hp=p.max;
  p.hand=[card('药'),card('闪'),card('闪')];
  assert.equal(next().skill,'爆笑');
  p.skills=['爆笑','失感','隐居'];
  p.hp=3;
  p.hand=[];
  assert.equal(next().skill,'爆笑');
});

test('户子尚有出杀次数时，爆笑优先保留梅花杀和桃',()=>{
  const [g,p]=setup();
  const normal=card('攻','♠'),club=card('攻'),heal=card('药'),bad=card('折戟');
  p.hand=[normal,club,heal];
  p.gear=[bad];
  const costs=options=>bot(g,{type:'multi',title:'爆笑',p,options,count:1});
  assert.deepEqual(costs([...p.hand,bad]),[bad]);
  p.gear=[];
  assert.deepEqual(costs(p.hand),[normal]);
});

test('花童人机先用梅花酒杀，再用其他酒杀，不重复叠酒',()=>{
  const [g,p]=setup();
  const slash=card('攻','♥'),wine=card('酒','♦'),club=card('雷攻'),extra=card('酒');
  p.hand=[wine,slash,extra,club];
  for (const expected of [extra,club,wine,slash]) {
    const action=bot(g,{type:'play',p});
    assert.equal(action.card,expected);
    run(g.play(p,action.card,action.targets,action.mode));
  }
  assert.equal(g.attacks,1);
  assert.ok(!g.hasWine(p));
});
