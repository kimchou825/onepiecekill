'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,bot}=require('../src/js/game');
const general='噩梦路飞';
const card=(name='闪',rank='7',suit='♣')=>({name,rank,suit});
function table(role='反') {
  const g=new Game({general,role,random:()=>.42});
  const p=g.players[0];
  for (const t of g.players) {
    t.hand=[];
    if (t!==p) {
      t.skills=[];
      t.hp=t.max=4;
      t.tags=[];
    }
  }
  g.phase='出牌';
  g.active=p;
  g.room=null;
  g.pile=Array.from({length:60},()=>card());
  return [g,...g.players];
}
function run(it,answer=()=>null) {
  const events=[];
  let s=it.next();
  while (!s.done) {
    const e=s.value;
    events.push(e);
    s=it.next(e.type==='event' ? undefined : answer(e));
  }
  return events;
}
function awaken(g,p) { run(g.changeShadows(p,99,'百影')); }

test('噩梦路飞各身份初始一甲，船长只额外增加体力，百影成长不补甲',()=>{
  for (const role of '主忠反内') {
    const [g,p,q]=table(role);
    const hp=role==='主'?2:1;
    assert.deepEqual([p.hp,p.max,p.armor,p.shadowMarks],[hp,hp,1,1]);
    run(g.damage(p,q));
    assert.deepEqual([p.hp,p.armor,p.shadowMarks],[hp,0,1]);
    run(g.changeShadows(p,10,'百影'));
    assert.deepEqual([p.hp,p.max,p.armor],[hp+1,hp+1,0]);
    run(g.loseHp(p,1,'测试'));
    assert.equal(p.hp,hp);
  }
});

test('百影按所有角色实际弃置的手牌双倍计数，一次跨多档只回复一点，船长额外加一',()=>{
  for (const role of ['主','反']) {
    const [g,p,q]=table(role);
    const base=role==='主'?2:1;
    assert.deepEqual([p.shadowMarks,p.hp,p.max],[1,base,base]);
    q.hand=[card()];
    run(g.drop(q,q.hand.slice()));
    assert.equal(p.shadowMarks,3);
    g.phase='弃牌';
    p.hand=[card()];
    run(g.drop(p,p.hand.slice()));
    assert.equal(p.shadowMarks,5);
    q.gear=[card('青龙偃月刀')];
    q.hand=Array.from({length:2},()=>card());
    run(g.drop(q,[...q.hand,...q.gear]));
    assert.deepEqual([p.shadowMarks,p.max],[9,base]);
    q.hand=Array.from({length:11},()=>card());
    run(g.drop(q,q.hand.slice()));
    assert.deepEqual([p.shadowMarks,p.hp,p.max],[31,base+1,base+3]);
  }
});

test('阵亡手牌与上限分别计影，契约救回不计影，弃牌阶段阵亡不重复计算',()=>{
  const [g,p,a,b]=table('主');
  g.phase='弃牌';
  a.skills=['契约'];
  a.hand=[card()];
  run(g.loseHp(a,a.hp,'测试'));
  assert.ok(a.alive && a.hp===a.max);
  assert.equal(p.shadowMarks,1);
  b.gear=[card('白银狮子')];
  b.delays=[card('围城')];
  b.hand=[card(),card(),card()];
  run(g.die(b,null));
  assert.deepEqual([p.shadowMarks,p.hp,p.max],[11,3,3]);
});

test('百影只计弃置手牌，起手、摸牌、用牌和存书不加影，安全弃毒照常加影',()=>{
  const fresh=new Game({general,role:'反',random:()=>.42}).players[0];
  assert.deepEqual([fresh.hand.length,fresh.shadowMarks,fresh.armor],[4,1,1]);
  const [g,p,q]=table();
  run(g.drawCards(p,3));
  run(g.drop(p,[p.hand[0]],{asUse:true}));
  run(g.drop(p,[p.hand[0]],{asBook:true}));
  assert.equal(p.shadowMarks,1);
  q.hp=3;
  const poison=card('毒'), cure=card('解毒');
  q.hand=[poison,cure];
  run(g.play(q,cure,[q]),r=>r.options?.includes(poison)?poison:null);
  assert.ok(g.discard.includes(poison));
  assert.equal(p.shadowMarks,3);
});

test('念力禁止使用、转移及传入延时锦囊，仍可判定；灌体觉醒后开放判定区',()=>{
  const [g,p,a]=table();
  assert.ok(g.plan(p,card('落雷')).reason);
  for (const name of ['围城','断粮','落雷']) assert.equal(g.canTarget(a,p,name),false);
  assert.ok(run(g.judge(p,'女装')).some(e=>e.cue?.kind==='judge'));
  const delay=card('落雷');
  a.delays=[delay];
  assert.ok(g.movableDelays(a).every(m=>!m.targets.includes(p)));
  const prev=g.players.at(-1);
  run(g.resolveDelay(prev,card('落雷')));
  assert.equal(p.delays.length,0);
  awaken(g,p);
  assert.ok(!g.plan(p,card('落雷')).reason);
  assert.ok(g.plan(a,card('围城')).targets.includes(p));
});

test('灌体跨过100保留溢出并回满，降上限不触发体力流失，再次达到不重复觉醒',()=>{
  const [g,p,a]=table();
  run(g.changeShadows(p,97,'百影'));
  assert.equal(p.shadowMarks,98);
  assert.ok(p.skills.includes('念力'));
  run(g.changeShadows(p,5,'百影'));
  assert.deepEqual([p.shadowMarks,p.max,p.hp],[103,11,11]);
  assert.ok(p.used.has('灌体') && !p.skills.includes('念力'));
  for (const skill of ['暴走','暴风','剑师']) assert.ok(p.skills.includes(skill));
  a.skills=['梦魇'];
  run(g.changeShadows(p,-13,'暴走'));
  assert.deepEqual([p.shadowMarks,p.max,p.hp,a.hand.length],[90,9,9,0]);
  p.hp=1;
  run(g.changeShadows(p,10,'百影'));
  assert.deepEqual([p.shadowMarks,p.max,p.hp],[100,10,2]);
});

test('暴走按手牌点数结算使用、响应与打出，弃牌、重铸及判定不扣影',()=>{
  const [g,p,a]=table();
  awaken(g,p);
  p.hand=[card('酒','A'),card('闪','K'),card('攻','Q'),card('连营','J'),card('药')];
  run(g.play(p,p.hand[0],[]));
  assert.equal(p.shadowMarks,99);
  run(g.reply(p,'闪','响应',a,{useDodge:true}),e=>e.options[0]);
  assert.equal(p.shadowMarks,86);
  run(g.reply(p,'攻','决斗',a),e=>e.options[0]);
  assert.equal(p.shadowMarks,74);
  run(g.play(p,p.hand[0],[]));
  assert.deepEqual([p.shadowMarks,p.hand.length],[74,2]);
  run(g.drop(p,p.hand.slice()));
  run(g.judge(p,'女装'));
  assert.equal(p.shadowMarks,78);
});

test('剑师用最终判定牌为刺杀，保留距离，正常检查次数但不计次，弃牌堆不重复',()=>{
  const [g,p,a,b,c,d]=table();
  awaken(g,p);
  const result=card('药','K');
  g.pile.push(result);
  const weapon=card('青龙偃月刀','J');
  p.hand=[weapon];
  let chosen=0;
  run(g.play(p,weapon,[]),e=>{
    if (e.title!=='剑师') return null;
    if (e.type==='pick') return '发动';
    assert.ok(e.options.includes(a) && !e.options.includes(d));
    assert.ok(!g.discard.includes(result));
    chosen++;
    return [a];
  });
  assert.equal(chosen,1);
  assert.deepEqual([p.shadowMarks,a.hp,g.attacks],[79,3,0]);
  assert.equal(g.discard.filter(c=>c===result).length,1);
  assert.equal(result.name,'药');
  g.attacks=1;
  const next=card('闪','2');
  g.pile.push(next);
  const events=run(g.equip(p,card('古锭刀')),e=>'发动');
  assert.ok(!events.some(e=>e.type==='multi'));
  assert.equal(g.discard.filter(c=>c===next).length,1);
  assert.equal(p.shadowMarks,69);
});

test('影耗尽跳过濒死求救，剑师支付最后十枚后不再判定',()=>{
  for (const sword of [true,false]) {
    const [g,p,a]=table();
    awaken(g,p);
    run(g.changeShadows(p,-90,'暴走'));
    a.hand=[card('药')];
    p.hand=[card('闪','K')];
    const stream=sword ? g.equip(p,card('古锭刀')) : g.reply(p,'闪','响应',a);
    const out=run(stream,e=>e.options[0]);
    assert.ok(!p.alive);
    assert.equal(p.shadowMarks,0);
    assert.ok(!out.some(e=>e.need==='药' || e.cue?.kind==='judge'));
  }
});

test('暴风原回合摸至上限后完整插入一回合，仅额外回合保护，结束后恢复正常死亡',()=>{
  const [g,p]=table();
  awaken(g,p);
  const plays=[];
  g.pile=Array.from({length:40},()=>card('酒','K'));
  const turns=run(g.turn(p),e=>{
    if (e.type==='play') {
      plays.push([p.stormTurn,p.hand.length,g.attacks]);
      if (p.stormTurn && plays.length===3) assert.equal(p.shadowMarks,1);
      if (p.stormTurn && plays.length===2) {
        run(g.changeShadows(p,-99,'暴走'));
        return {card:p.hand[0],targets:[]};
      }
      return null;
    }
    return bot(g,e);
  });
  assert.deepEqual(plays.slice(0,2),[[false,2,0],[true,12,0]]);
  assert.equal(turns.filter(e=>e.title==='暴风').length,1);
  // 暴风保护至 1 影；手牌上限随之降为 1，弃置其余 10 张再加 20 影。
  assert.deepEqual([p.used.has('暴风'),p.stormTurn,p.shadowMarks,p.alive,g.round],[true,false,21,true,1]);
  run(g.changeShadows(p,-21,'暴走'));
  assert.ok(!p.alive);
});

test('吞食只继承百影和念力的技能，独立从一枚影起步并清空判定区',()=>{
  const [g,p,a]=table();
  a.skills=['吞食'];
  a.delays=[card('围城')];
  run(g.changeShadows(p,30,'百影'));
  run(g.die(p,a));
  const base=a===g.lord ? 2 : 1;
  assert.ok(a.skills.includes('百影') && a.skills.includes('念力'));
  g.raiseMax(a);
  assert.deepEqual([a.shadowMarks,a.max,a.hp,a.delays.length],[1,base,base,0]);
});

test('人机发动剑师前预留装备牌稍后因暴走扣除的影',()=>{
  const [g,p]=table('主');
  awaken(g,p);
  run(g.changeShadows(p,-85,'暴走'));
  p.hand=[card('古锭刀','K')];
  g.players[1].support=-5;
  const events=run(g.play(p,p.hand[0],[]),e=>bot(g,e));
  assert.ok(events.some(e=>e.title==='剑师'));
  assert.deepEqual([p.alive,p.shadowMarks,p.hp],[true,2,2]);
});
