'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {Game,virtualCopy}=require('../src/js/game');
const {seatsFor}=require('../src/js/stats');

const card=(name='闪')=>({name,suit:'♥',rank:'7'});
function table(role='忠') {
  const g=new Game({role,general:'卡文迪许',random:()=>.43});
  for (const t of g.players) {
    t.hand=[];
    t.armor=0;
    if (t.id) { t.skills=[]; t.hp=t.max=4; }
  }
  g.active=g.players[0];
  g.phase='出牌';
  g.pile=Array.from({length:50},()=>card());
  return [g,...g.players];
}
function run(stream,answer=e=>e.suggested) {
  const events=[];
  let s=stream.next();
  while(!s.done) {
    const e=s.value;
    events.push(e);
    assert.ok(events.length<500);
    s=stream.next(e.type==='event' ? null : e.type==='take' ? {handIndex:0} : e.type==='discard' ? e.p.hand.slice(-e.count) : answer(e));
  }
  return events;
}
function white() {
  const [g,p,...others]=table();
  run(g.switchPersona(p,true));
  return [g,p,...others];
}
function play(g,p,name,targets=[],answer) {
  const c=card(name);
  p.hand.push(c);
  return run(g.play(p,c,targets),answer);
}
const added=events=>events.filter(e=>e.cue?.label==='屠戮').length;

test('白马在跳过回合前检查控制，复原后行动，俊美自然翻回时跳过该回合',()=>{
  const [g,p]=table();
  p.hp=2;
  p.skills=p.skills.concat('月步');
  p.faceDown=p.linked=true;
  p.delays.push(card('落雷'),card('围城'));
  const seen=run(g.turn(p));
  assert.ok(seen.some(e=>e.type==='play'));
  assert.deepEqual([p.name,p.hp,p.max,p.faceDown,p.linked,p.delays.length],['白马',2,4,true,false,0]);
  assert.ok(p.skills.includes('月步') && !p.skills.includes('公子'));
  assert.equal(seatsFor(g)[0][0],'卡文迪许');
  p.hp=4;
  p.linked=true;
  p.delays.push(card('断粮'));
  assert.ok(!run(g.turn(p)).some(e=>e.type==='play'));
  assert.deepEqual([p.name,p.hp,p.max,p.faceDown,p.linked,p.delays.length],['卡文迪许',3,3,false,false,0]);
  assert.ok(p.skills.includes('月步') && p.skills.includes('公子'));
});

test('白马识别各类控制，只有闪电或休整不切换，也不解除休整',()=>{
  const [g,p,t]=table();
  p.delays.push(card('落雷'));
  p.resting=true;
  assert.equal(g.controlled(p),false);
  run(g.restore(p));
  assert.ok(p.resting);
  p.resting=false;
  for (const name of ['围城','断粮']) {
    p.delays=[card(name)];
    assert.ok(g.controlled(p));
  }
  p.delays=[];
  for (const key of ['linked','faceDown','hypnotized']) {
    p[key]=true;
    assert.ok(g.controlled(p));
    p[key]=false;
  }
  g.silence={owner:t,group:[p,t]};
  assert.ok(g.controlled(p));
});

test('船长保留体力上限加成，白马回合外翻回或被复原立即切回',()=>{
  for (const restore of [true,false]) {
    const [g,p,t]=table('主');
    run(g.switchPersona(p,true));
    assert.deepEqual([p.max,p.hp],[5,4]);
    p.faceDown=p.linked=true;
    p.delays=[card('落雷')];
    run(restore ? g.restore(p,t,'解放') : g.flipBySkill(p,'书室'));
    assert.deepEqual([p.name,p.max,p.hp,p.faceDown,p.linked,p.delays.length],['卡文迪许',4,4,false,false,0]);
    assert.ok(run(g.turn(p)).some(e=>e.type==='play'));
  }
});

test('圆桌只修正自己到最远角色的距离，计入修正及并列',()=>{
  const [g,p,,,a,b,,,last]=table();
  assert.deepEqual([g.distance(p,a),g.distance(p,b),g.distance(b,p)],[3,1,4]);
  a.skills=['月步'];
  assert.equal(g.distance(p,a),1);
  a.skills=[];
  last.alive=false;
  assert.deepEqual([g.distance(p,a),g.distance(p,b)],[1,1]);
});

test('公子只在女性用牌指定唯一目标时摸一张',()=>{
  const [g,p,q,t]=table();
  q.gender='女';
  run(g.designateCard(q,[p,t]));
  assert.equal(p.hand.length,0);
  run(g.designateCard(q,[p]));
  assert.equal(p.hand.length,1);
  q.gender='男';
  run(g.designateCard(q,[p]));
  assert.equal(p.hand.length,1);
});

test('极剑先补满转化普通杀，正常摸牌不转化，换回后转交恢复原牌',()=>{
  const [g,p,q]=white();
  const slash=card('攻');
  p.hand=[slash,card('雷攻')];
  g.pile=Array.from({length:20},()=>card('攻'));
  let names;
  run(g.turn(p),e=>{
    if (e.type==='play') {names=p.hand.map(c=>c.name);return null;}
    return e.suggested;
  });
  assert.deepEqual(names,['刺攻','雷攻','刺攻','刺攻','攻','攻']);
  run(g.restore(p));
  assert.equal(slash.name,'刺攻');
  run(g.giveCard(p,q,slash,'测试'));
  assert.equal(q.hand[0].name,'攻');
});

test('屠戮仅在攻击范围内追加，极剑的刺杀穿藤甲，单张结算只算一次',()=>{
  const [g,p,q,far,,,,,other]=white();
  const c=card('攻');
  p.hand=[c];
  q.gear=[card('藤甲')];
  run(g.sharpBlade(p));
  const ev=run(g.play(p,c,[q]));
  assert.equal(added(ev),1);
  assert.deepEqual([q.hp,other.hp,far.hp,g.attacks],[3,3,4,1]);
  assert.ok(g.discard.includes(c));
  assert.equal(c.name,'攻');
});

test('屠戮无法追加时可使用单目标牌，不借用圆桌，不重复已有目标',()=>{
  for (const name of ['攻','断粮','夺粮']) {
    const [g,p,q,far,,,,,other]=white();
    q.hand=[card()];
    far.hand=[card()];
    other.resting=true;
    assert.equal(added(play(g,p,name,[q])),0);
    assert.equal(far.hp,4);
    assert.equal(far.delays.length,0);
    assert.equal(far.hand.length,1);
    if (name==='攻') assert.equal(q.hp,3);
  }
});

test('屠戮排除装备、重铸和已经指定两人的牌',()=>{
  const [g,p,q,t]=white();
  assert.equal(added(play(g,p,'青釭剑')),0);
  assert.equal(p.gear[0].name,'青釭剑');
  assert.equal(added(play(g,p,'连营')),0);
  assert.equal(added(play(g,p,'连营',[q,t])),0);
  assert.deepEqual(g.living.filter(x=>x.linked),[q,t]);
});

test('屠戮给桃追加受伤角色，整军可选第二名，合法目标多时必须选择',()=>{
  const [g,p,q,t]=white();
  p.hp=q.hp=2;
  assert.equal(added(play(g,p,'药')),1);
  assert.deepEqual([p.hp,q.hp],[3,3]);
  const ev=play(g,p,'整军',[],e=>e.title==='屠戮' ? t : e.suggested);
  assert.ok(ev.some(e=>e.title==='屠戮' && !e.optional && !e.options.includes(p)));
  assert.deepEqual([p.hand.length,t.hand.length],[2,2]);
});

test('屠戮的兵粮寸断也检查距离，原目标放实体牌，第二名放虚拟牌',()=>{
  const [g,p,q,far,,,,,other]=white();
  const c=card('断粮');
  p.hand=[c];
  run(g.play(p,c,[q]));
  assert.equal(q.delays[0],c);
  assert.equal(far.delays.length,0);
  assert.ok(virtualCopy(other.delays[0]));
  run(g.restore(other));
  assert.equal(g.discard.length,0);
});

test('屠戮根据当前武器射程筛选第二名，距离二可以选，距离三不可选',()=>{
  const [g,p,q,near,far,,,,last]=white();
  p.gear=[card('青釭剑')];
  const ev=play(g,p,'攻',[q],e=>e.title==='屠戮' ? near : e.suggested);
  const pick=ev.find(e=>e.title==='屠戮');
  assert.ok(pick.options.includes(near) && pick.options.includes(last));
  assert.ok(!pick.options.includes(far) && !pick.options.includes(q));
  assert.deepEqual([q.hp,near.hp,far.hp,last.hp],[3,3,4,4]);
});

test('屠戮处理指定自己的酒、闪电以及技能视为使用的酒',()=>{
  const [g,p,q]=white();
  const select=e=>e.title==='屠戮' ? q : e.suggested;
  play(g,p,'酒',[],select);
  assert.deepEqual([g.wineBonus(p),g.wineBonus(q)],[1,1]);
  p.drank=false;
  run(g.musician(p,'♠'),select);
  assert.deepEqual([g.wineBonus(p),g.wineBonus(q)],[2,2]);
  play(g,p,'落雷',[],select);
  assert.equal(p.delays[0].name,'落雷');
  assert.ok(virtualCopy(q.delays[0]));
});
