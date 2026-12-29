'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,bot,deck}=require('../src/js/game');

const card=name=>({...deck.find(c=>c.name===name && !c.gift)});
function table() {
  const g=new Game({general:'乙姬',role:'主',random:()=>.42});
  const [p,q]=g.players;
  g.active=p;
  g.phase='出牌';
  g.pile=Array.from({length:12},()=>card('闪'));
  for (const t of g.players.slice(1)) {
    t.hand=[];
    t.skills=[];
    t.tags=['人类'];
    t.hp=t.max=4;
  }
  q.support=3;
  p.hand=[card('闪')];
  const run=it=>{
    let step=it.next();
    while (!step.done) step=it.next(step.value.type==='event' ? undefined : bot(g,step.value));
    return step.value;
  };
  return {g,p,q,run};
}

test('乙姬借共处让友方触发感化，保留闪、跳过八卦阵，遇害不降低友方评价',()=>{
  const {g,p,q,run}=table();
  const trick=card('整军'), dodge=p.hand[0];
  p.hand.push(trick);
  p.gear=[card('八卦阵')];
  run(g.play(p,trick,[]));
  assert.ok(p.reformUsed && p.hand.includes(dodge));
  assert.equal(p.hp,p.max);
  assert.equal(q.hand.length,4);
  assert.equal(q.support,3);
});

test('共处优先让能安全触发感化的队友受益，残血或仅有敌人时放弃',()=>{
  const {g,p,q}=table(), other=g.players[2];
  const pick=()=>bot(g,g.coexist(p,'整军',[p],true).next().value);
  other.support=3;
  other.hp=1;
  g.addWine(other);
  assert.equal(pick(),q);
  q.skills=['奋起'];
  other.support=-3;
  assert.equal(pick(),null);
  q.skills=[];
  p.hp=1;
  assert.equal(pick(),null);
  p.hp=p.max;
  q.support=other.support=-3;
  assert.equal(pick(),null);
});

test('乙姬感化已用、体力不足、遇到加伤或敌方时仍出闪，普通来杀也正常防御',()=>{
  for (const reason of ['已感化','残血','加伤','铁拳','好色','鼓舞','残生','腕力','敌方','普通来杀']) {
    const {g,p,q,run}=table();
    if (reason==='已感化') p.reformUsed=true;
    if (reason==='残血') p.hp=1;
    if (['铁拳','好色','残生','腕力'].includes(reason)) q.skills=[reason];
    if (reason==='鼓舞') q.inspired=1;
    if (reason==='残生') q.poisonMarks=1;
    if (reason==='敌方') q.support=-3;
    const slash=card('攻');
    if (reason==='普通来杀') q.support=5; // 主动攻击船长扣 3 分后仍被视为友方
    else slash.coexistTarget=p;
    const hp=p.hp;
    run(g.attackTargets(q,[p],'攻',reason==='加伤'?2:1,slash));
    assert.equal(p.hand.length,0,reason);
    assert.equal(p.hp,hp,reason);
  }
});
