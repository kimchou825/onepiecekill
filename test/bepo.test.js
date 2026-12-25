'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,bot,deck,playable}=require('../src/js/game');
const {haki,previewPacks}=require('../src/js/hero-profiles');
const {tierFor}=require('../src/js/hero-history');
const name='贝波【月狮】';
const card=(rank='7',name='闪')=>({name,suit:'♣',rank});
function setup() {
  const g=new Game({general:name,role:'忠',random:()=>.42});
  for (const t of g.players) {
    t.hand=[];
    if (!t.id) continue;
    t.hp=t.max=4;
    t.armor=0;
    t.skills=[];
  }
  g.active=g.players[0];
  g.phase='出牌';
  return [g,...g.players];
}
function run(gen,answer=r=>r.title==='护主'?'发动':null) {
  let step=gen.next();
  while (!step.done) step=gen.next(answer(step.value));
  return step.value;
}

test('贝波担任船长时以四点体力开局，护主后上限提升至五点',()=>{
  const g=new Game({general:name,role:'主',random:()=>.42});
  const [p,q]=g.players;
  assert.deepEqual([p.baseHp,p.hp,p.max],[3,4,4]);
  q.hp=0;
  run(g.offerProtection(q));
  assert.deepEqual([p.hp,p.max,q.hp],[5,5,1]);
});

test('贝波沿用预告资料，五榜待评，求药先于起手牌明置且不计入手牌',()=>{
  const g=new Game({general:name,role:'反',random:()=>.99999});
  const p=g.players[0];
  assert.deepEqual([p.pack,p.alias,p.gender,p.faction,p.rarity,p.ability,p.hp,p.max],['生命游行','贝宝','男','贼','稀有','打',3,3]);
  assert.deepEqual(p.tags,['心脏海贼团','毛皮族']);
  assert.equal(haki[name],'');
  assert.ok(!previewPacks.some(pack=>pack.heroes.some(h=>h.name===name)));
  for (const role of ['all','主','忠','反','内']) assert.equal(tierFor(name,role),'待评');
  assert.deepEqual(p.skills,['求药','护主']);
  assert.deepEqual(p.derived,['月神','月力']);
  assert.deepEqual(p.medicine,[deck.at(-1)]);
  assert.equal(p.hand[0],deck.at(-2));
  assert.ok(g.players.every(t=>t.hand.length===4 && !g.isHidden(p.medicine[0],t)));
  assert.ok(!playable(p).includes(p.medicine[0]));
  assert.equal(g.log[0].cardId,p.medicine[0].id);
});

test('求药只有自己出牌时可用，换下旧牌进弃牌堆且不额外摸牌，额外出牌不刷新',()=>{
  const [g,p,q]=setup();
  const [old]=p.medicine, next=card('K'), drawn=card('2');
  g.pile.push(drawn,next);
  g.active=q;
  assert.deepEqual(g.skillTargets(p,'求药'),[]);
  g.active=p;
  g.phase='准备';
  assert.deepEqual(g.skillTargets(p,'求药'),[]);
  g.phase='出牌';
  run(g.activate(p,'求药',p));
  assert.deepEqual(p.medicine,[next]);
  assert.deepEqual(p.hand,[]);
  assert.equal(g.pile.at(-1),drawn);
  assert.deepEqual(g.discard,[old]);
  g.phaseUsed.clear();
  g.extraPlay=true;
  assert.deepEqual(g.skillTargets(p,'求药'),[]);
  g.resetTurn();
  assert.deepEqual(g.skillTargets(p,'求药'),[p]);
  run(g.die(p,null));
  assert.equal(p.medicine.length,0);
  assert.ok(g.discard.includes(next));
});

test('护主空手可发动，向下取整，先救人再提升自身，即使 A 也可获得月神月力',()=>{
  for (const [rank,count] of [['A',0],['2',1],['9',4],['J',5],['Q',6],['K',6]]) {
    const [g,p,q]=setup();
    p.medicine=[card(rank)];
    p.hp=2;
    g.pile=Array.from({length:8},()=>card());
    q.hp=0;
    run(g.dying(q,null),r=>{
      if (r.title==='护主') return '发动';
      if (r.focus===q && r.cue?.kind==='recover') assert.deepEqual([p.hand.length,p.hp,p.max],[count,2,3]);
    });
    assert.deepEqual([q.hp,p.hp,p.max,p.hand.length,p.medicine[0].rank],[1,3,4,count,rank]);
    assert.deepEqual(p.skills,['求药','护主','月神','月力']);
    assert.ok(p.used.has('护主'));
  }
});

test('护主可放弃，弃光手牌保留装备，负体力只加一点并继续求救，本局不能再发动',()=>{
  const [g,p,q,t]=setup();
  const gear=card('2','藤甲'),cost=[card(),card('3')];
  p.hand=cost.slice();
  p.gear=[gear];
  p.medicine=[card('A')];
  q.hp=0;
  run(g.offerProtection(q),()=>null);
  assert.ok(!p.used.has('护主'));
  assert.deepEqual(p.hand,cost);
  q.hp=-1;
  t.hand=[card('3','药')];
  let offered=0;
  function answer(r) {
    if (r.title==='护主') { offered++; return '发动'; }
    if (r.type==='reply' && r.p===t) {
      assert.equal(q.hp,0);
      return r.options[0];
    }
  }
  run(g.dying(q,null),answer);
  assert.ok(q.alive && q.hp===1);
  assert.deepEqual(p.hand,[]);
  assert.deepEqual(p.gear,[gear]);
  assert.ok(cost.every(c=>g.discard.includes(c)));
  g.resetTurn();
  t.hp=0;
  run(g.dying(t,null),answer);
  assert.equal(offered,1);
});

test('护主不能救自己，技能被封锁时不发动',()=>{
  for (const self of [true,false]) {
    const [g,p,q]=setup();
    if (!self) {p.darkWaterSkills=p.skills;p.skills=[];}
    const t=self?p:q;
    t.hp=0;
    run(g.dying(t,null),r=>{assert.notEqual(r.title,'护主');});
    assert.ok(!p.used.has('护主'));
  }
});

test('护主后共用月神和月力，三疲只移除月字技能，求药仍可用',()=>{
  const [g,p,q]=setup();
  p.medicine=[card('A')];
  q.hp=0;
  run(g.dying(q,null));
  p.fatigue=2;
  g.pile.push(...['攻','刺攻','雷攻','炎攻','闪'].map(n=>card('2',n)));
  const t=g.players[3];
  run(g.activate(p,'月神',p),r=>r.type==='multi'?[t]:null);
  assert.deepEqual([t.hp,p.hp,p.faceDown,p.fatigue],[2,3,true,3]);
  assert.deepEqual(p.skills,['求药','护主']);
  assert.deepEqual(g.skillTargets(p,'求药'),[p]);
});

test('人机保留高点数救濒危船长，低点数换牌，护主后继续求药',()=>{
  const [g,p]=setup();
  g.lord.hp=1;
  const play=()=>bot(g,{type:'play',p});
  p.medicine=[card('K')];
  assert.notEqual(play()?.skill,'求药');
  p.medicine=[card('A')];
  assert.equal(play().skill,'求药');
  p.medicine=[card('K')];
  g.lord.hp=0;
  g.pile=Array.from({length:10},()=>card());
  run(g.dying(g.lord,null),r=>bot(g,r));
  assert.equal(g.lord.hp,1);
  assert.equal(p.hand.length,6);
  assert.equal(play().skill,'求药');
});

test('求药虚拟雷杀必须选合法目标，计入出杀次数，护主仍按新牌的 K 摸六张',()=>{
  const [g,p,q]=setup();
  const next=card('K','雷攻');
  g.pile.push(next);
  let selected=0;
  run(g.activate(p,'求药',p),r=>{
    if (r.type!=='multi') return;
    assert.ok(!r.optional && r.options.includes(q) && !r.options.includes(g.players[3]));
    selected++;
    return [q];
  });
  assert.deepEqual([selected,q.hp,g.attacks,p.hand.length],[1,3,1,0]);
  assert.equal(p.medicine[0],next);
  assert.ok(!g.discard.includes(next));
  assert.ok(!p.writingUsed && !p.writtenNames.size);
  q.hp=0;
  g.pile=Array.from({length:6},()=>card());
  run(g.dying(q,null));
  assert.equal(p.hand.length,6);
});

test('求药翻出响应牌、毒、满体力时的桃或无目标的牌都只换牌',()=>{
  for (const key of ['闪','驳令','毒','药','借势']) {
    const [g,p]=setup();
    g.attacks=1;
    const next=card('Q',key);
    g.pile.push(next);
    run(g.activate(p,'求药',p),r=>assert.equal(r.type,'event'));
    assert.equal(p.medicine[0],next);
    assert.deepEqual([p.hand.length,g.attacks,g.discard.length,g.medicineUsed],[0,1,1,true]);
    assert.ok(!g.discard.includes(next));
  }
});

test('求药换出同名牌仍使用虚拟锦囊，摸牌只来自锦囊本身',()=>{
  const [g,p]=setup();
  const old=card('5','整军'),next=card('9','整军');
  p.medicine=[old];
  const draws=[card('8'),card('3')];
  g.pile.push(...draws,next);
  run(g.activate(p,'求药',p));
  assert.deepEqual(p.hand,[draws[1],draws[0]]);
  assert.deepEqual(p.medicine,[next]);
  assert.deepEqual(g.discard,[old]);
});

test('求药虚拟装备与延时锦囊正常留场，离场消失，始终只有一张实体牌',()=>{
  const [g,p,q]=setup();
  const armor=card('2','藤甲'),delay=card('6','围城');
  g.pile.push(delay,armor);
  run(g.activate(p,'求药',p));
  const copy=p.gear[0];
  assert.deepEqual([copy.name,copy.rank,copy.suit,copy.pack,copy.id],['藤甲','','','求药',undefined]);
  assert.notEqual(copy,armor);
  assert.equal(p.medicine[0],armor);
  g.resetTurn();
  run(g.activate(p,'求药',p),r=>r.type==='multi'?[q]:null);
  assert.equal(p.gear[0],copy);
  assert.equal(p.medicine[0],delay);
  assert.equal(g.discard.filter(c=>c===armor).length,1);
  const trick=q.delays.shift();
  assert.equal(trick.name,delay.name);
  assert.notEqual(trick,delay);
  g.pile.push(card('2'));
  run(g.resolveDelay(q,trick));
  assert.equal(g.skipPlay,true);
  run(g.drop(p,[copy]));
  assert.ok(!g.discard.includes(copy) && !g.discard.includes(trick) && !g.discard.includes(delay));
});

test('求药的四种杀和酒均不限次数，但会占正常次数，也不绕过距离或刷新求药',()=>{
  for (const key of ['攻','雷攻','炎攻','刺攻','酒']) {
    for (const physicalFirst of [false,true]) {
      const [g,p,q]=setup();
      const physical=card('5',key);
      p.hand=[physical];
      g.pile.push(card('9',key));
      const play=()=>{
        const targets=key==='酒'?[]:[q];
        assert.ok(!g.plan(p,physical).reason);
        run(g.play(p,physical,targets));
      };
      if (physicalFirst) play();
      run(g.activate(p,'求药',p),r=>{
        if (r.type==='multi') {
          assert.ok(!r.options.includes(g.players[3]));
          return [q];
        }
      });
      assert.ok(g.plan(p,physical).reason);
      assert.deepEqual(g.skillTargets(p,'求药'),[]);
      assert.ok(g.log.some(e=>e.text.startsWith('求药 · ')));
      if (key==='酒') assert.ok(p.drank && g.hasWine(p));
      else assert.deepEqual([q.hp,g.attacks],physicalFirst ? [2,2] : [3,1]);
    }
  }
});

test('贝波人机先用酒和能命中的实体杀，再求药，不根据牌堆顶决定顺序',()=>{
  for (const top of ['攻','闪']) {
    const [g,p]=setup();
    p.medicine=[card('2')];
    g.pile.push(card('9',top));
    const slash=card('3','攻'),wine=card('6','酒');
    p.hand=[slash,wine];
    const next=()=>bot(g,{type:'play',p});
    for (const expected of [wine,slash]) {
      const action=next();
      assert.equal(action.card,expected);
      run(g.play(p,action.card,action.targets,action.mode),r=>bot(g,r));
    }
    assert.equal(next().skill,'求药');
  }
});
