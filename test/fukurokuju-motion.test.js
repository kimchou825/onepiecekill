'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game}=require('../src/js/game');
const card=(name='闪')=>({name,suit:'♦',rank:'7'});

function setup(role='忠') {
  const g=new Game({general:'福禄寿',role,random:()=>.32});
  for (const p of g.players) {
    if (p.id) { p.skills=[]; p.hp=p.max=4; }
    p.hand=[];
  }
  g.active=g.players[0];
  g.phase='出牌';
  g.pile=Array.from({length:20},()=>card());
  return [g,...g.players];
}

function cues(stream,answer=r=>r.options?.[0]) {
  const out=[];
  let step=stream.next();
  while (!step.done) {
    const req=step.value;
    if (req.cue) out.push(req.cue);
    step=stream.next(req.type==='event'?null:answer(req));
  }
  return out;
}

test('垂击主动使用与借刀只甩一次，普通杀与寂静暗牌不显示耳垂',()=>{
  for (const mode of ['垂击','借刀','普通','寂静']) {
    const [g,hero,q,r]=setup();
    const p=mode==='寂静'?r:hero;
    const forced=mode==='借刀',normal=mode==='普通';
    if (forced) g.active=q;
    if (mode==='寂静') {
      g.active=p;
      g.silence={owner:p,group:[p,q]};
      p.skills=['垂击'];
    }
    p.hand=normal?[card('攻')]:[card(),card()];
    const out=cues(forced ? g.reply(p,'攻','借刀杀人',q,{forced:true}) :
      g.play(p,p.hand[0],[q],normal?null:'垂击'));
    const hit=out.filter(c=>c.skill==='垂击');
    assert.deepEqual(hit.map(c=>[c.source,c.targets]),normal || mode==='寂静'?[]:[[0,[1]]]);
  }
});

test('禁锢分开施放与自缚，自己已有乐时不播第二次',()=>{
  for (const existing of [false,true]) {
    const [g,p,q]=setup();
    if (existing) p.delays.push(card('围城'));
    p.hand=[card()];
    const out=cues(g.damage(q,p,1,'普通',{slash:'攻'})).filter(c=>c.skill==='禁锢');
    assert.deepEqual(out.map(c=>c.targets),existing?[[1]]:[[1],[0]]);
    assert.ok(out.every(c=>c.kind==='use' && c.source===0));
  }
});

test('假投烟幕按新势力着色，反击暗器保留伤害与护甲结算',()=>{
  const [g,p,q,r]=setup();
  q.faction='军'; q.tags=['海军']; r.faction='军'; r.tags=['人类'];
  assert.equal(cues(g.damage(p,q)).find(c=>c.label==='假投').faction,'军');
  q.armor=2;
  assert.equal(cues(g.damage(q,p)).find(c=>c.defector===0).absorbed,2);
  assert.equal(cues(g.damage(r,p)).find(c=>c.kind==='loss').defector,undefined);
  assert.equal(cues(g.damage(p,null)).find(c=>c.label==='假投').faction,'');
});

test('愚忠只演出真正跳过的阶段，御庭只在满足船长加成时引花',()=>{
  for (const role of ['主','忠']) {
    const [g,p,q]=setup(role);
    g.lord.faction=p.faction;
    const skipped=cues(g.turn(p),()=>null).filter(c=>c.label==='愚忠').map(c=>c.skipped);
    assert.deepEqual(skipped,role==='主'?['判定']:['判定','弃牌']);
    p.tags=[]; q.tags=['大蛇']; q.hp=1;
    const healed=cues(g.usePeach(p,q));
    assert.equal(healed.find(c=>c.label==='御庭')?.sender,role==='主'?0:undefined);
  }
});
