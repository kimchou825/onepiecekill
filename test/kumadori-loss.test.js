'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,generals,playable}=require('../src/js/game');

const card=(name='闪',rank='7')=>({name,suit:'♣',rank});
function table(general='巴伦大男爵&莉莉康乃馨') {
  const g=new Game({general,role:'主',random:()=>.41});
  const p=g.lord;
  for (const t of g.players) {
    t.hand=[];
    if (t!==p) t.skills=[];
  }
  g.phase='出牌';
  g.pile=Array.from({length:20},()=>card());
  return [g,p,g.players[1]];
}
function run(gen,answer=()=>null) {
  let step=gen.next();
  while (!step.done) step=gen.next(step.value.type==='event' ? undefined : answer(step.value));
}

test('筹款只恢复本人实际失去的技能，含后来获得的衍生技，重得后不重复出现',()=>{
  const [g,p,t]=table();
  assert.deepEqual(g.restoreOptions(p),[]);
  assert.equal(g.restoreSkill(p,'月神'),false);
  g.gainSkill(p,'月神');
  g.gainSkill(p,'月力');
  run(g.replaceSkills(p,['月力','月力','月神','月狮']));
  assert.deepEqual(g.restoreOptions(p),['月神','月力']);
  assert.deepEqual(g.restoreOptions(t),[]);
  assert.equal(g.restoreSkill(p,'月力'),true);
  assert.equal(g.restoreSkill(p,'月力'),false);
  assert.deepEqual(g.restoreOptions(p),['月神']);
  g.gainSkill(p,'月神');
  assert.deepEqual(g.restoreOptions(p),[]);
  run(g.replaceSkills(p,['月神']));
  assert.deepEqual(g.restoreOptions(p),['月神']);
});

test('整批失去含吞食所得的技能，不补结算开局事件，不清空限定技使用记录和标记',()=>{
  const [g,p,t]=table();
  const start=p.skills.slice();
  t.skills=['求药','护主','月神'];
  run(g.devour(p,t));
  p.used.add('护主');
  p.fatigue=2;
  const pile=g.pile.slice();
  run(g.stripSkills(p));
  assert.deepEqual(p.skills,[]);
  assert.deepEqual(g.restoreOptions(p),[...start,...t.skills]);
  assert.equal(p.hand.length,0);
  assert.equal(g.restoreSkill(p,'求药'),true);
  assert.deepEqual(p.medicine,[]);
  assert.deepEqual(g.pile,pile);
  assert.ok(g.restoreSkill(p,'护主'));
  assert.ok(p.used.has('护主'));
  assert.equal(p.fatigue,2);
  assert.deepEqual(generals.find(h=>h.name===p.name).skills,start);
});

test('暗水和坦克只令技能失效，解除封锁不会重新获得被筹款移除的技能',()=>{
  for (const field of ['darkWaterSkills','tankSkills']) {
    const [g,p]=table();
    run(g.replaceSkills(p,['交易']));
    p[field]=p.skills;
    p.skills=[];
    assert.deepEqual(g.restoreOptions(p),['交易']);
    assert.ok(g.restoreSkill(p,'交易'));
    assert.deepEqual(g.restoreOptions(p),[]);
    assert.ok(p[field].includes('交易'));
    run(g.stripSkills(p));
    assert.deepEqual(p[field],[]);
    assert.ok(g.restoreOptions(p).includes('吞食'));
    assert.ok(g.restoreSkill(p,'重现'));
    if (field==='darkWaterSkills') g.restoreTurnSkills();
    else { p.skills=p.tankSkills; delete p.tankSkills; }
    assert.deepEqual(p.skills,['重现']);
  }
});

test('蓝波中的角色失去全部技能后退出形态，跳过回合也不会恢复旧技能',()=>{
  const [g,p]=table('托尼·托尼·乔巴');
  const before=p.tags.slice();
  run(g.changeForm(p),()=> '人类');
  p.rumbleCount=2;
  const cost=card();
  p.hand=[cost];
  run(g.takeRumble(p,cost));
  assert.equal(p.rumble,'怪物');
  assert.ok(p.faceDown);
  run(g.stripSkills(p));
  assert.ok(!p.rumble && !p.form && !p.normalSkills);
  assert.deepEqual(p.tags,before);
  assert.equal(g.handLimit(p),p.hp);
  assert.ok(g.restoreOptions(p).includes('变形'));
  assert.ok(g.restoreSkill(p,'船医'));
  run(g.turn(p));
  assert.deepEqual(p.skills,['船医']);
});

test('假死期间失去全部技能不使八岐与大蛇在下一回合复得',()=>{
  const [g,p]=table('黑炭大蛇');
  run(g.activate(p,'假死',p));
  assert.deepEqual(g.restoreOptions(p),['八岐','大蛇']);
  run(g.stripSkills(p));
  p.faceDown=true;
  run(g.turn(p));
  assert.deepEqual(p.skills,[]);
  assert.ok(g.restoreSkill(p,'大蛇'));
  assert.deepEqual(p.skills,['大蛇']);
});

test('森森失去的技能允许恢复，未失去的森森仍消耗限定技次数',()=>{
  const [g,p]=table('荒牧');
  p.hp--;
  run(g.activate(p,'森森',p));
  assert.deepEqual(p.skills,['森森']);
  assert.deepEqual(g.restoreOptions(p),['光合','再生']);
  assert.ok(g.restoreSkill(p,'再生'));
  assert.deepEqual(p.skills,['森森','再生']);
  assert.ok(p.used.has('森森'));
});

test('角色失去坚城后保留存牌，恢复技能才可使用',()=>{
  const [g,p]=table('卡彭·贝基');
  const c=card('攻');
  p.fortress=[c];
  run(g.stripSkills(p));
  assert.deepEqual(p.fortress,[c]);
  assert.ok(!playable(p).includes(c));
  assert.ok(g.plan(p,c).reason);
  assert.ok(g.restoreSkill(p,'坚城'));
  assert.ok(playable(p).includes(c));
  assert.ok(!g.plan(p,c).reason);
});

test('夺刀拼点失败时可恢复当回合失去的技能，自行恢复后不再可选',()=>{
  const [g,p,t]=table();
  g.gainSkill(p,'夺刀');
  for (const immediate of [true,false]) {
    p.hand=[card('闪','A')];
    t.hand=[card('闪','K')];
    run(g.compare(p,t,'夺刀'),r=>r.options[0]);
    assert.deepEqual(g.restoreOptions(p),['夺刀']);
    if (immediate) assert.ok(g.restoreSkill(p,'夺刀'));
    else g.resetTurn();
    assert.deepEqual(g.restoreOptions(p),[]);
    assert.ok(!g.disarmLost);
    assert.equal(p.skills.filter(s=>s==='夺刀').length,1);
  }
});
