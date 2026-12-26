'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {Game,bot} = require('../src/js/game');
const card = (name,suit='♠',rank='3')=>({name,suit,rank});

function resolve(stream,answer=()=>null) {
  const events = [];
  let result = stream.next();
  while (!result.done) {
    events.push(result.value);
    result = stream.next(answer(result.value));
  }
  return {events,value:result.value};
}
function setup(role='主') {
  const g = new Game({general:'战国',role,random:()=>.34});
  for (const p of g.players) {
    p.hand = [];
    if (p.id) {
      p.skills = [];
      p.faction = '民';
      p.max = p.hp = 4;
    }
  }
  g.pile = Array.from({length:40},()=>card('闪'));
  g.active = g.players[0];
  g.phase = '出牌';
  return g;
}
function judge(g) {
  g.pile.push(card('酒','♥','7'));
  resolve(g.offerBuddha(g.active),r=>bot(g,r));
}
test('战国加入人人果实，佛陀阻止翻面和横置，自己用非伤害锦囊仍能指定自己',()=>{
  const g=setup(), [p,q]=g.players;
  assert.deepEqual([p.name,p.alias,p.pack,p.faction,p.gender,p.ability,p.rarity,p.baseHp,p.hp,p.max,p.armor],
    ['战国','大佛','人人果实','军','男','打','史诗',3,4,4,1]);
  assert.deepEqual(p.tags,['海军','人类','能力者']);
  assert.ok(require('node:fs').existsSync(p.portrait));
  assert.equal(g.turnOver(p),false);
  assert.equal(p.faceDown,false);
  const chain=card('连营'),gain=card('整军');
  p.hand=[chain,gain];
  assert.ok(g.plan(p,chain).targets.includes(p));
  resolve(g.play(p,chain,[p,q]));
  assert.deepEqual([p.linked,q.linked],[false,true]);
  resolve(g.play(p,gain,[]));
  assert.equal(p.hand.length,2);
  p.hp--;
  for (const name of ['分粮','休整']) {
    assert.ok(g.massTargets(p,name).includes(p));
    assert.ok(!g.massTargets(q,name).includes(p));
  }
  assert.ok(g.plan(p,card('解毒')).targets.includes(p));
});
test('佛陀排除其他人使用的普通及延时非伤害锦囊，仍可成为伤害目标或借刀的第二人',()=>{
  const g=setup(), [p,q,r]=g.players;
  g.active=q;
  p.hp--;
  p.hand=[card('攻')];
  p.gear=[card('诸葛连弩')];
  r.gear=[card('麒麟弓')];
  for (const name of ['拆营','夺粮','围城','断粮','解毒','互市','连营','借势']) {
    assert.ok(!g.plan(q,card(name)).targets.includes(p),name);
  }
  assert.ok(g.plan(q,card('借势')).victims.get(r).includes(p));
  for (const name of ['单挑','火计','索贡','攻']) assert.ok(g.plan(q,card(name)).targets.includes(p),name);
  for (const name of ['箭雨','伏兵']) assert.ok(g.massTargets(q,name).includes(p));
  assert.ok(g.canTarget(q,p,'落雷'));
  q.tags=['人鱼'];
  q.skills=['共处'];
  const {events}=resolve(g.coexist(q,'整军',[q]));
  assert.ok(events.every(r=>!r.options?.includes(p)));
  assert.throws(()=>g.play(q,card('连营'),[r,p]).next(),/不能指定/);
});
test('战国开局一点护甲，体力流失绕过护甲，伤害先扣护甲，回合刷新不补甲',()=>{
  const g=setup('忠'),[p,q]=g.players;
  assert.deepEqual([p.hp,p.max,p.armor],[3,3,1]);
  resolve(g.loseHp(p,1,'测试'));
  assert.deepEqual([p.hp,p.armor],[2,1]);
  const {value}=resolve(g.damage(p,q));
  assert.ok(value && g.hurtThisTurn.has(p));
  assert.deepEqual([p.hp,p.armor],[2,0]);
  assert.equal(g.log.at(-1).health,'2 / 3 · 护甲 0');
  g.resetTurn();
  resolve(g.damage(p,q));
  assert.deepEqual([p.hp,p.armor],[1,0]);
});

test('护甲只抵扣本人扣血，不减少连环传导的伤害值',()=>{
  const g=setup(), [p,q,r]=g.players;
  p.skills=[];
  p.linked=r.linked=true;
  resolve(g.damage(p,q,2,'火'));
  assert.deepEqual([p.hp,p.armor,r.hp],[3,0,2]);
});

test('大佛在出牌阶段开始时强制判定，多阶段保留判定，回合结束清空',()=>{
  const g=setup(), [p,q]=g.players;
  g.pile.push(card('酒','♥','7'));
  const first=resolve(g.playPhase(p));
  assert.ok(!first.events.some(r=>r.title==='大佛'));
  assert.equal(g.buddhaSeals.length,1);
  g.pile.push(card('攻','♣','J'));
  resolve(g.playPhase(p,1),r=>r.type==='pick'?'发动':null);
  assert.equal(g.buddhaSeals.length,2);
  q.hand=[card('闪','♣'),card('攻','♦','7')];
  assert.ok(q.hand.every(c=>g.blockedHand(q,c)));
  const {events}=resolve(g.turn(p),r=>r.type==='pick'?'发动':null);
  assert.ok(events.some(r=>r.cue?.kind==='judge' && r.cue.label==='大佛'));
  assert.equal(g.buddhaSeals.length,0);
  assert.ok(q.hand.every(c=>!g.blockedHand(q,c)));
});
test('大佛按有效花色或点数限制手牌，木牛存牌仍可响应，丈八不能选受限手牌',()=>{
  const g=setup(), [,q]=g.players;
  judge(g);
  const good=card('闪'),stored=card('闪','♥');
  q.hand=[card('闪','♥'),card('闪','♦','7'),good];
  q.cargo=[stored];
  let choices;
  resolve(g.reply(q,'闪','测试',g.active),r=>{if (r.type==='reply') choices=r.options;return stored;});
  assert.deepEqual(choices,[good,stored]);
  assert.equal(q.cargo.length,0);
  q.gear=[card('丈八蛇矛')];
  assert.equal(resolve(g.reply(q,'攻','测试',g.active)).events.length,0);
  q.skills=['失感'];
  assert.ok(g.blockedHand(q,good));
  assert.equal(resolve(g.reply(q,'闪','测试',g.active)).events.length,0);
  resolve(g.drop(q,[good]));
  assert.ok(g.discard.includes(good));
});
test('大佛花色和点数都匹配的装备也只摸一次，赠予和重铸不触发',()=>{
  const g=setup(), [p,q]=g.players;
  judge(g);
  const equip=card('麒麟弓','♥','7'),gift={...card('闪','♥'),gift:true},chain=card('连营','♥');
  p.hand=[equip,gift,chain];
  const {events}=resolve(g.play(p,equip,[]));
  assert.equal(events.filter(r=>r.cue?.label==='大佛').length,1);
  assert.ok(p.gear.includes(equip));
  assert.equal(p.hand.length,3);
  for (const stream of [g.play(p,gift,[q],'赠予'),g.play(p,chain,[])]) {
    assert.ok(!resolve(stream).events.some(r=>r.cue?.label==='大佛'));
  }
  assert.ok(q.hand.includes(gift));
});
test('大佛不能响应的杀跳过八卦和护航，防具和伤害技能仍然有效',()=>{
  const g=setup(), [p,q,r]=g.players;
  judge(g);
  q.gear=[card('八卦阵'),card('赤兔')];
  r.skills=['护航'];
  q.hand=[card('闪')]; r.hand=[card('闪')];
  const hit=()=>{
    const c=card('攻','♣','7');
    p.hand=[c];
    return resolve(g.play(p,c,[q])).events;
  };
  assert.ok(hit().every(r=>r.type==='event'));
  assert.equal(q.hp,3);
  q.gear=[card('仁王盾')];
  hit();
  assert.equal(q.hp,3);
  q.gear=[];
  q.skills=['感化'];
  assert.ok(hit().some(r=>r.title==='感化'));
});
test('大佛封锁整张决斗或群体锦囊的无懈与杀闪，不封锁濒死救援',()=>{
  for (const name of ['单挑','伏兵','箭雨']) {
    const g=setup(), [p,q,r]=g.players;
    judge(g);
    const c=card(name,'♥');
    p.hand=[c]; q.hp=1;
    q.hand=[card('闪'),card('攻'),card('驳令')];
    r.hand=[card('药')];
    const {events}=resolve(g.play(p,c,name==='单挑'?[q]:[]),req=>{
      if (req.type==='reply') {
        assert.equal(req.need,'药');
        return req.options[0];
      }
      return null;
    });
    assert.ok(events.some(r=>r.rescue));
    assert.equal(q.hp,1);
    assert.equal(q.hand.length,3);
    assert.equal(r.hp,name==='单挑'?4:3);
  }
});
test('大佛匹配的杀和无懈可击都无法被响应且摸一张牌',()=>{
  const g=setup(),[p,q]=g.players;
  judge(g);
  const hit=card('攻','♥');
  p.hand=[hit]; q.hand=[card('闪')];
  resolve(g.play(p,hit,[q]),req=>req.type==='reply'?req.options[0]:null);
  assert.equal(q.hp,q.max-1);
  assert.equal(q.hand.length,1);
  assert.equal(p.hand.length,1);
  const counter=card('驳令','♥');
  p.hand=[counter]; q.hand=[card('驳令')];
  const {value}=resolve(g.cancel('单挑',q),req=>req.type==='reply'?req.options[0]:null);
  assert.equal(value,true);
  assert.equal(p.hand.length,1);
  assert.equal(q.hand.length,1);
});
test('元帅只在战国担任船长的回合按势力禁桃，普通酒可以自救',()=>{
  const g=setup(),[p,q,r]=g.players;
  q.faction='贼'; q.role='忠'; r.role='反';
  const wine=card('酒'),peach=card('药');
  q.hand=[wine,peach]; q.cargo=[card('药')]; r.hand=[card('药')];
  assert.deepEqual(g.reply(q,'药','测试',q).next().value.options,[wine]);
  assert.equal(g.reply(q,'药','测试',r).next().done,true);
  assert.equal(g.reply(r,'药','测试',q).next().value.options.length,1);
  g.active=r;
  assert.equal(g.reply(q,'药','测试',r).next().value.options.length,2);
  g.active=p;
  g.peachesChanged=true;
  assert.deepEqual(g.reply(q,'闪','测试',r).next().value.options,[peach,...q.cargo]);
  const other=setup('忠'), pirate=other.players[1];
  pirate.faction='贼';pirate.hand=[peach];
  assert.equal(other.reply(pirate,'药','测试',pirate).next().value.options.length,1);
});
test('翻面、到回合翻回与提前复原都有动画提示，仅解除连环不翻面',()=>{
  const g=setup(),[,q]=g.players;
  q.skills=['蓝波','船医','变形','怪物'];q.rumbleCount=2;
  const cost=card('闪');
  q.hand=[cost];
  assert.ok(resolve(g.takeRumble(q,cost)).events.some(r=>r.cue?.flip));
  assert.ok(q.faceDown);
  q.linked=true; q.delays=[card('断粮')];
  const {events}=resolve(g.turn(q));
  assert.ok(events.some(r=>r.cue?.flip && r.text.includes('翻回正面并跳过该回合')));
  assert.ok(!q.faceDown && q.linked && q.delays.length===1);
  g.turnOver(q);
  assert.ok(resolve(g.restore(q)).events.some(r=>r.cue?.flip));
  assert.ok(!q.linked && !q.delays.length);
  q.linked=true;
  assert.ok(!resolve(g.restore(q)).events[0].cue.flip);
});

test('大佛的响应限制跟随本次使用，延时锦囊判定后不会污染下一次使用',()=>{
  const g=setup(), [p,q]=g.players;
  judge(g);
  const delay=card('围城','♥');
  p.hand=[delay];
  q.hand=[card('驳令')];
  resolve(g.play(p,delay,[q]));
  g.active=q;
  g.resetTurn();
  const first=resolve(g.resolveDelay(q,q.delays.pop()));
  assert.ok(first.events.some(r=>r.cue?.kind==='judge'));
  assert.ok(!first.events.some(r=>r.type==='reply'));
  p.hand=[g.discard.pop()];
  resolve(g.play(p,delay,[q]));
  assert.equal(g.resolveDelay(q,q.delays.pop()).next().value.need,'驳令');
});
