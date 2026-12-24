'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,bot,generals,validTargets}=require('../src/js/game');
const {haki,previewPacks}=require('../src/js/hero-profiles');

const name='加洛特【月狮】';
const card=(name='闪',suit='♠')=>({name,suit,rank:'7'});
function setup(role='忠') {
  const g=new Game({general:name,role,random:()=>.42});
  for (const t of g.players) {
    t.hand=[];
    if (!t.id) continue;
    t.hp=t.max=4;
    t.armor=0;
    t.skills=[];
  }
  g.active=g.players[0];
  g.phase='出牌';
  g.pile=Array.from({length:20},()=>card());
  return [g,...g.players];
}
function run(gen,answer=()=>null) {
  let step=gen.next();
  while (!step.done) step=gen.next(answer(step.value));
  return step.value;
}
function transformed() {
  const [g,p]=setup();
  run(g.offerSulong(p),r=>r.suggested);
  return [g,...g.players];
}

test('加洛特沿用生命游行预告资料，月狮判红可下回合再试，判黑只变身一次',()=>{
  const [g,p]=setup('主');
  assert.deepEqual([p.pack,p.alias,p.gender,p.faction,p.rarity,p.ability,p.hp,p.max],['生命游行','王之鸟','女','民','稀有','特',4,4]);
  assert.deepEqual(p.tags,['毛茸茸公国','火枪队','毛皮族']);
  assert.deepEqual(p.derived,['月神','月力']);
  assert.equal(haki[name],'');
  assert.ok(!previewPacks.some(pack=>pack.heroes.some(t=>t.name===name)));
  const start=()=>{
    const turn=g.turn(p);
    const ask=turn.next().value;
    assert.equal(ask.title,'月狮');
    const judgment=turn.next('发动').value;
    assert.equal(judgment.cue.kind,'judge');
    run(turn);
  };
  g.pile.push(card('闪','♥'));
  start();
  assert.deepEqual(p.skills,['瞭望','电气','月狮']);
  start();
  assert.deepEqual([p.hp,p.max,p.skills],[5,5,['瞭望','电气','月神','月力']]);
  assert.deepEqual(generals.find(h=>h.name===name).skills,['瞭望','电气','月狮']);
  run(g.turn(p),r=>{assert.notEqual(r.title,'月狮');return r.type==='discard' ? p.hand.slice(0,r.count) : null;});
  assert.equal(p.max,5);
});

test('瞭望按当前位置私看恰好体力值张，不改变手牌，额外出牌阶段不刷新',()=>{
  const [g,p,q,r]=setup();
  p.hp=2;
  q.hand=[card('酒'),card(),card('毒')];
  r.hand=[card('攻')]; r.resting=true;
  assert.deepEqual(g.skillTargets(p,'瞭望'),[q]);
  const before=q.hand.slice();
  const stream=g.activate(p,'瞭望',q);
  const ask=stream.next().value;
  assert.deepEqual([ask.type,ask.count,ask.handCount,ask.visible],['take',2,3,[]]);
  const result=stream.next([{handIndex:2},{handIndex:0}]).value;
  assert.deepEqual(result.cue.cards,[before[2],before[0]]);
  assert.deepEqual(q.hand,before);
  assert.doesNotMatch(JSON.stringify(g.log),/毒|酒|♠/);
  g.phaseUsed.clear(); g.extraPlay=true;
  assert.deepEqual(g.skillTargets(p,'瞭望'),[]);
  g.resetTurn();
  q.hand=[card()];
  assert.deepEqual(g.activate(p,'瞭望',q).next().value.cue.cards,q.hand);
});

test('瞭望不能少看或重复选牌，人机查看不向其他角色公开',()=>{
  const [g,p,q]=setup();
  p.hp=2; q.hand=[card(),card(),card()];
  for (const picks of [[0],[1,1]]) {
    assert.throws(()=>run(g.activate(p,'瞭望',q),()=>picks.map(handIndex=>({handIndex}))),/无效|重复/);
  }
  q.skills=['瞭望']; g.active=q;
  p.hand=[card('雷攻')];
  const event=g.activate(q,'瞭望',p).next().value;
  assert.equal(event.cue,null);
  assert.doesNotMatch(event.text,/雷杀/);
});

test('电气只给雷杀加目标，方天画戟叠加，普通杀仍受藤甲阻挡',()=>{
  assert.equal(require('../src/js/game').skills.电气,'锁定技，你的雷【杀】可指定的目标数+1，你使用普通【杀】造成的所有伤害均视为雷电伤害。');
  const [g,p,q,r,s,t]=setup();
  const thunder=card('雷攻');
  p.hand=[thunder,card('攻'),card('炎攻'),card('刺攻')];
  assert.deepEqual(p.hand.map(c=>g.plan(p,c).max),[2,1,1,1]);
  q.gear=[card('藤甲')];
  assert.ok(!g.plan(p,p.hand[1]).targets.includes(q));
  p.hand=[thunder]; p.gear=[card('方天画戟')];
  assert.ok(validTargets(g.plan(p,thunder),[q,r,s,t]));
  run(g.play(p,thunder,[q,r,s,t]));
  assert.deepEqual([q.hp,r.hp,s.hp,t.hp,g.attacks],[3,3,3,3,1]);
});

test('电气仅将普通杀转雷，刺杀、火杀、决斗保留原属性',()=>{
  for (const [name,loss] of [['攻',0],['刺攻',1],['炎攻',1],['雷攻',0],['单挑',1]]) {
    const [g,p,q]=setup();
    q.skills=['橡胶'];
    p.hand=[card(name)];
    run(g.play(p,p.hand[0],[q]));
    assert.equal(q.hp,4-loss,name);
  }
});

test('加洛特的火杀仍受藤甲加伤并传导火伤，橡胶不免疫',()=>{
  const [g,p,q,r]=setup();
  q.gear=[card('藤甲')];
  r.skills=['橡胶'];
  q.linked=r.linked=true;
  p.hand=[card('炎攻')];
  run(g.play(p,p.hand[0],[q]));
  assert.deepEqual([q.hp,r.hp],[2,2]);
});

test('月神连续命中同一目标，龟龟只免疫第一张，普通杀由电气转雷',()=>{
  const [g,p,q]=transformed();
  q.skills=['龟龟'];
  g.pile=['闪','闪','攻','雷攻','攻'].map(n=>card(n));
  run(g.activate(p,'月神',p),r=>r.type==='multi' ? [q] : null);
  assert.equal(q.hp,2);
  assert.equal(q.shellReduceUsed,false);
});

test('月神依序强制使用普通杀、雷杀，各自选目标，不计次数、距离、手牌或方天画戟',()=>{
  const [g,p,q,r,s,t]=transformed();
  const top=['炎攻','攻','刺攻','雷攻','药'].map(n=>card(n));
  g.pile=top.slice().reverse();
  g.attacks=1;
  g.negative=p;
  p.hand=[card('药')];
  p.gear=[card('方天画戟')];
  const used=[];
  run(g.activate(p,'月神',p),req=>{
    if (req.type==='multi') {
      assert.equal(req.optional,false);
      assert.equal(req.min,1);
      assert.equal(req.count,used.length+1);
      assert.ok(req.options.includes(t));
      return used.length ? [s,t] : [r];
    }
    if (req.cue?.kind==='attack') used.push(req.card);
  });
  assert.deepEqual(used,[top[1],top[3]]);
  assert.deepEqual([q.hp,r.hp,s.hp,t.hp,p.fatigue,p.hand.length,g.attacks],[4,3,3,3,1,1,1]);
  assert.equal(g.discard.length,6);
  assert.ok(top.every(c=>g.discard.includes(c)));
  assert.deepEqual(g.skillTargets(p,'月神'),[]);
  g.resetTurn();
  assert.deepEqual(g.skillTargets(p,'月神'),[p]);
});

test('月神没有可选目标及没有杀都加疲，第三次先结算杀，再流失体力翻面并失去月字技能',()=>{
  const [g,p,q]=transformed();
  p.skills.push('月光');
  g.pile.push(card('攻'));
  for (const t of g.players.slice(1)) t.resting=true;
  run(g.activate(p,'月神',p));
  assert.equal(p.fatigue,1);
  g.resetTurn();
  run(g.activate(p,'月神',p));
  assert.equal(p.fatigue,2);
  g.resetTurn();
  q.resting=false;
  g.pile.push(card('攻'));
  run(g.activate(p,'月神',p),r=>{
    if (r.type==='multi') return [q];
    if (r.cue?.kind==='attack') assert.deepEqual([p.fatigue,p.faceDown,p.hp],[2,false,4]);
    if (r.cue?.flip) assert.deepEqual([p.fatigue,p.faceDown,p.hp,q.hp],[3,true,3,3]);
  });
  assert.deepEqual(p.skills,['瞭望','电气']);
  assert.equal(p.faceDown,true);
  const count=g.pile.length;
  run(g.turn(p));
  assert.deepEqual([p.faceDown,g.pile.length],[false,count]);
});

test('月神人机只剩友方时优先指定免疫雷伤者，寂静不公开翻开的牌',()=>{
  const [g,p,q,r]=transformed();
  p.role='忠';q.support=r.support=5;
  q.skills=['橡胶'];
  g.silence={owner:r,group:[p,q,r]};
  g.pile.push(card('雷攻'));
  run(g.activate(p,'月神',p),req=>{
    if (req.type==='multi') assert.deepEqual(req.suggested,[q]);
    return bot(g,req);
  });
  assert.deepEqual([q.hp,r.hp,p.fatigue],[4,4,1]);
  assert.ok(g.discard.slice(-5).every(c=>g.isHidden(c,g.players[4])));
});
