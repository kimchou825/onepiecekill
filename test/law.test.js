'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,bot,validTargets}=require('../src/js/game');

const card=(name,suit='♦')=>({name,suit,rank:'7'});
function table(role='反') {
  const g=new Game({general:'特拉法尔加·罗',role,random:()=>.32});
  for (const p of g.players) {
    if (p.id) { p.skills=[]; p.hp=p.max=4; }
    p.hand=[];
  }
  g.pile=Array.from({length:50},()=>card('闪'));
  g.active=g.players[0];
  g.phase='出牌';
  return [g,...g.players];
}
function run(g,stream,answer=req=>bot(g,req)) {
  let step=stream.next();
  while (!step.done) step=stream.next(step.value.type==='event' ? undefined : answer(step.value));
  return step.value;
}

test('手术从罗本人开始，回合开始可转移、保留或收回，不改变实际距离',()=>{
  const [g,p,,q,r]=table();
  assert.equal(g.room,p);
  const turn=g.turn(p);
  const request=turn.next().value;
  assert.equal(request.title,'手术');
  assert.ok(request.optional && !request.options.includes(p));
  turn.next(r);
  assert.equal(g.room,r);
  assert.equal(g.distance(p,r),3);
  assert.ok(!g.inAttackRange(p,r));
  assert.ok(g.plan(p,card('断粮')).targets.includes(r));
  assert.ok(!g.plan(p,card('断粮')).targets.includes(q));
  run(g,g.moveRoom(p),()=>null);
  assert.equal(g.room,r);
  run(g,g.moveRoom(p),()=>p);
  assert.equal(g.room,p);
  g.room=r;
  run(g,g.die(r,null),()=>null);
  assert.equal(g.room,p);
});

test('只对 Room 出杀不计次，用完次数后不能再对 Room 出杀',()=>{
  const [g,p,q,,r]=table();
  g.room=r;
  const [a,b,c]=p.hand=[card('攻'),card('攻'),card('炎攻')];
  run(g,g.play(p,a,[r]));
  assert.equal(g.attacks,0);
  run(g,g.play(p,b,[q]));
  assert.equal(q.hp,3);
  assert.equal(g.attacks,1);
  assert.ok(g.plan(p,c).reason);
  p.gear=[card('诸葛连弩')];
  assert.ok(g.plan(p,c).targets.includes(r));
  run(g,g.play(p,c,[r]));
  assert.equal(g.attacks,1);
  assert.equal(r.hp,4);
  assert.equal(r.slaughterMarks,2);
});

test('手术可指定有防具的角色，保留寂静和藏孤的选人限制，方天画戟混选他人要计次数',()=>{
  const [g,p,q,,r]=table();
  g.room=r;
  const hit=card('攻');
  p.gear=[card('方天画戟')];
  p.hand=[hit];
  r.gear=[card('藤甲')];
  assert.ok(g.plan(p,hit).targets.includes(r));
  assert.equal(g.plan(p,hit).blocked.get(r),'藤甲');
  r.gear=[];
  g.silence={owner:q,group:[p,q]};
  assert.ok(!g.plan(p,hit).targets.includes(r));
  g.silence=null;
  g.guard={owner:q,target:r};
  assert.ok(!g.plan(p,hit).targets.includes(r));
  g.guard=null;
  assert.ok(validTargets(g.plan(p,hit),[q,r]));
  run(g,g.play(p,hit,[q,r]));
  assert.equal(g.attacks,1);
  assert.equal(q.hp,3);
  assert.equal(r.hp,4);
});

test('手术先于白银狮子按来源伤害给屠，不传导、不碎镜，其他来源的伤害照常生效',()=>{
  const [g,p,q,r]=table();
  g.room=r;
  r.mirror=true;
  q.linked=r.linked=true;
  assert.equal(run(g,g.damage(r,p,2,'火')),false);
  assert.equal(r.slaughterMarks,2);
  assert.ok(q.linked && r.linked && r.mirror);
  assert.equal(q.hp,4);
  assert.equal(r.hp,4);
  r.gear=[card('白银狮子')];
  run(g,g.damage(r,p,3));
  assert.equal(r.slaughterMarks,5);
  run(g,g.damage(r,q,1));
  assert.equal(r.hp,3);
  assert.equal(r.mirror,false);
  assert.equal(p.hand.length,0);
});

for (const skill of ['感化','藏子','幽灵']) {
  test('手术先于'+skill+'转化伤害，移走 Room 后流失体力也不触发'+skill,()=>{
    const [g,p,q]=table();
    g.room=q;
    q.skills=[skill];
    const noPrompt=req=>assert.fail('意外触发'+req.title);
    const hit=card('攻');
    p.hand=[hit];
    const size=g.pile.length;
    run(g,g.play(p,hit,[q]),noPrompt);
    assert.deepEqual([q.hp,q.slaughterMarks],[4,1]);
    run(g,g.moveRoom(p),()=>p);
    run(g,g.settleSurgery(p),noPrompt);
    assert.deepEqual([q.hp,q.slaughterMarks,q.timeMarks,q.spirits],[3,0,0,0]);
    assert.equal(g.pile.length,size-1); // 只有屠宰摸牌，没有实际伤害
    assert.equal(p.hand.length,1);
    // 同一目标失去 Room 后恢复常规伤害流程。
    const prompts=[];
    run(g,g.damage(q,p,1,'普通',{soleCard:'攻'}),req=>{ prompts.push(req.title); return null; });
    if (skill==='幽灵') assert.deepEqual([p.spirits,q.spirits],[1,0]);
    else assert.deepEqual(prompts,[skill]);
  });
}

test('手术计入并消耗来源的鼓舞，目标的藤甲不追加屠',()=>{
  const [g,p,q]=table();
  g.room=q;
  q.gear=[card('藤甲')];
  p.inspired=1;
  run(g,g.damage(q,p,1,'火'));
  assert.equal(p.inspired,0);
  assert.equal(q.slaughterMarks,2);
  run(g,g.damage(q,p,1,'火'));
  assert.equal(q.slaughterMarks,3);
  assert.equal(q.hp,4);
});

test('手术每人各移去一枚屠，Room 持有者暂缓，屠宰按实际流失事件摸牌',()=>{
  const [g,p,q,r,s]=table();
  q.slaughterMarks=3;
  r.slaughterMarks=1;
  s.slaughterMarks=1;
  g.room=s;
  run(g,g.settleSurgery(p));
  assert.deepEqual([q.hp,r.hp,s.hp],[3,3,4]);
  assert.deepEqual([q.slaughterMarks,r.slaughterMarks,s.slaughterMarks],[2,0,1]);
  assert.equal(p.hand.length,2);
  run(g,g.loseHp(p,2,'测试'));
  assert.equal(p.hand.length,3);
  run(g,g.damage(q,p,1));
  assert.equal(p.hand.length,3);
  q.skills=['船医'];
  q.hand=[card('闪')];
  run(g,g.loseHp(q,1,'测试'),req=>req.options[0]);
  assert.equal(p.hand.length,3);
});

test('空手永生在死亡之前救船长，复原清空判定区且保留手牌和装备，整局仅限一次',()=>{
  const [g,p,q]=table('忠');
  const captain=g.lord;
  const keep=card('闪');
  captain.linked=captain.faceDown=true;
  captain.hand=[keep];
  captain.gear=[card('藤甲')];
  const delay=card('断粮');
  captain.delays=[delay];
  run(g,g.damage(captain,q,5),req=>{
    assert.equal(req.title,'永生');
    return '发动';
  });
  assert.equal(g.winner,null);
  assert.equal(captain.hp,captain.max);
  assert.equal(captain.hand.length,4);
  assert.ok(captain.hand.includes(keep));
  assert.equal(captain.gear.length,1);
  assert.ok(!captain.delays.length && g.discard.includes(delay));
  assert.ok(captain.alive && !captain.linked && !captain.faceDown);
  assert.equal(captain.deathOrder,undefined);
  assert.equal(captain.killedBy,undefined);
  assert.ok(p.used.has('永生') && p.skills.includes('屠心'));
  run(g,g.damage(captain,q,captain.hp),()=>assert.fail('不应再次发动'));
  assert.equal(g.winner,'反');
  assert.ok(!table()[1].skills.includes('屠心'));
});

test('永生可放弃，弃掉所有手牌，恢复不超过上限，装备不作代价',()=>{
  const [g,p,q,r]=table('忠');
  p.hand=[card('攻'),card('闪')];
  p.gear=[card('青釭剑')];
  run(g,g.die(q,null),()=>null);
  assert.ok(!q.alive && !p.used.has('永生'));
  r.hp=0;
  r.max=2;
  run(g,g.die(r,null),()=>'发动');
  assert.equal(r.hp,2);
  assert.equal(r.hand.length,3);
  assert.equal(p.hand.length,0);
  assert.equal(p.gear.length,1);
});

test('屠心按座次结算含 Room 的全部屠，每人一次流失，然后罗直接死亡',()=>{
  const [g,p,q,r]=table('忠');
  p.skills=p.skills.concat('屠心');
  p.used.add('永生');
  g.room=q;
  q.slaughterMarks=3;
  r.slaughterMarks=2;
  run(g,g.turn(p),()=>assert.fail('不询问手术或自救'));
  assert.deepEqual([q.hp,r.hp],[1,2]);
  const losses=g.log.filter(e=>e.text.includes('因屠心失去'));
  assert.ok(losses[0].text.startsWith(q.name) && losses[1].text.startsWith(r.name));
  assert.equal(g.log.filter(e=>e.text.includes('因【屠宰】')).length,2);
  assert.equal(p.alive,false);
  assert.equal(g.room,null);
  assert.equal(q.slaughterMarks,0);
});

test('心脏限船长出牌阶段，红桃手牌或装备可支付，额外阶段重置',()=>{
  for (const role of ['忠','主']) {
    const [g,p,q,r]=table(role);
    q.tags=['心脏海贼团'];
    q.hp=r.hp=1;
    p.hand=[card('攻','♥')];
    p.gear=[card('赤兔','♥')];
    assert.deepEqual(g.skillTargets(p,'心脏'),role==='主'?[q]:[]);
    if (role!=='主') continue;
    run(g,g.activate(p,'心脏',q),()=>p.gear[0]);
    assert.equal(q.hp,2);
    assert.equal(p.gear.length,0);
    assert.deepEqual(g.skillTargets(p,'心脏'),[]);
    g.extraPlay=true;
    run(g,g.playPhase(p),()=>null);
    assert.deepEqual(g.skillTargets(p,'心脏'),[q]);
    run(g,g.activate(p,'心脏',q),()=>p.hand[0]);
    assert.equal(q.hp,3);
    assert.equal(p.hand.length,0);
  }
});

test('手术持有者被闪抵挡时不加屠，罗收回 Room 后不限制自己用酒',()=>{
  const [g,p,q]=table();
  g.room=q;
  q.hand=[card('闪')];
  const hit=card('攻');
  p.hand=[hit];
  run(g,g.play(p,hit,[q]),req=>req.options[0]);
  assert.equal(q.slaughterMarks,0);
  run(g,g.moveRoom(p),()=>p);
  const [a,b]=p.hand=[card('酒'),card('酒')];
  p.drank=true;
  assert.ok(g.plan(p,a).reason);
  p.drank=false;
  run(g,g.play(p,a,[]));
  assert.ok(validTargets(g.plan(p,b),[]));
  run(g,g.play(p,b,[]));
  assert.equal(g.hasWine(p),true);
});

test('屠心不会在翻面跳过的回合发动，无人有屠时也会死亡',()=>{
  const [g,p]=table('忠');
  p.skills=p.skills.concat('屠心');
  p.faceDown=true;
  run(g,g.turn(p));
  assert.ok(p.alive && !p.faceDown);
  run(g,g.turn(p));
  assert.ok(!p.alive);
});

test('手术回合结束触发，即使没有出牌阶段，濒死优先于屠宰摸牌',()=>{
  const [g,p,q]=table('忠');
  g.room=q;
  q.slaughterMarks=1;
  q.hp=1;
  q.hand=[card('药')];
  const stream=g.turn(p);
  const prompt=stream.next().value;
  assert.equal(prompt.title,'手术');
  g.skipPlay=true;
  let step=stream.next(p);
  let rescued=false;
  while (!step.done) {
    if (step.value.type==='reply') {
      assert.equal(step.value.p,q);
      assert.equal(p.hand.length,2);
      rescued=true;
      step=stream.next(q.hand[0]);
    } else step=stream.next(null);
  }
  assert.ok(rescued);
  assert.equal(q.hp,1);
  assert.equal(q.slaughterMarks,0);
  assert.equal(p.hand.length,3);
});

test('罗有两张杀时先对远处 Room 出杀，再攻击其他敌人',()=>{
  const [g,p,q,,r]=table();
  g.room=r;
  p.hand=[card('攻'),card('攻')];
  q.support=2;
  const play=()=>bot(g,{type:'play',p});
  const first=play();
  assert.deepEqual(first.targets.map(t=>t.id),[r.id]);
  run(g,g.play(p,first.card,first.targets));
  assert.equal(g.attacks,0);
  const next=play();
  assert.notEqual(next.targets[0].id,r.id);
  run(g,g.play(p,next.card,next.targets));
  assert.equal(g.attacks,1);
});
