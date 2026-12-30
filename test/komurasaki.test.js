'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,bot}=require('../src/js/game');
const {seatsFor,totals}=require('../src/js/stats');

const card=(name='攻',suit='♥')=>({name,suit,rank:'7'});
function table(role='反') {
  const g=new Game({general:'小紫',role,random:()=>0.42});
  const [p,t]=g.players;
  for (const q of g.players) {
    q.hand=[];
    if (q!==p) {q.skills=[];q.hp=q.max=5;}
  }
  t.gender='男';
  g.phase='出牌';g.active=p;
  g.pile=Array.from({length:20},()=>card());
  return [g,...g.players];
}
function run(it,answer=()=>null) {
  let step=it.next(),count=0;
  const events=[];
  while (!step.done) {
    assert.ok(++count<300);
    const s=step.value;
    if (s.type==='event') events.push(s.text);
    step=it.next(s.type==='event' ? undefined : answer(s));
  }
  return events;
}

test('小紫保留隐藏身份的标签，魅惑只选男性，取消不消耗，本阶段限一次',()=>{
  const [g,p,t,f,r]=table();
  assert.deepEqual([p.name,p.pack,p.hp,p.tags,p.gender,p.ability],['小紫','生命游行',3,['和之国','人类'],'女','知']);
  r.gender='男';r.resting=true;f.gender='女';
  p.hand=[card(),card(),card()];
  const targets=g.skillTargets(p,'魅惑');
  assert.ok(targets.includes(t) && !targets.includes(f) && !targets.includes(r));
  assert.throws(()=>run(g.activate(p,'魅惑',f)),/技能或目标无效/);
  run(g.activate(p,'魅惑',t));
  assert.ok(!g.phaseUsed.has('魅惑'));
  const given=p.hand[0];
  run(g.activate(p,'魅惑',t),s=>s.p===p ? given : null);
  assert.deepEqual(t.hand,[given]);
  assert.equal(t.hp,4);
  assert.equal(g.skillTargets(p,'魅惑').length,0);
  g.phaseUsed.clear();
  assert.ok(g.skillTargets(p,'魅惑').includes(t));
});

test('魅惑可交回原牌和装备，按回赠后的手牌与上限比较，刚好等于上限仍流失体力',()=>{
  for (const enough of [true,false]) {
    const [g,p,t]=table();
    p.hp=1;
    const gift=card(),weapon=card('青釭剑'),delay=card('断粮');
    t.gear=[weapon];t.delays=[delay];p.hand=[gift,card(),card()];
    run(g.activate(p,'魅惑',t),s=>{
      if (s.p===p) return gift;
      assert.deepEqual(s.options,[gift,weapon]);
      assert.match(s.reason,/至少 2 张/);
      return enough ? [gift,weapon] : [gift];
    });
    assert.equal(p.hand.length,enough ? 4 : 3);
    assert.equal(t.hp,enough ? 5 : 4);
    assert.ok(!g.hurtThisTurn.has(t));
    assert.deepEqual(t.delays,[delay]);
    assert.equal(t.gear.length,enough ? 0 : 1);
  }
});

test('魅惑拒绝回赠时仅手牌数超过上限才安全，船长按 4 点上限计算',()=>{
  for (const role of ['反','主']) for (const extra of [0,1]) {
    const [g,p,t]=table(role);
    assert.equal(p.max,role==='主' ? 4 : 3);
    p.hand=Array.from({length:p.max+1+extra},()=>card());
    run(g.activate(p,'魅惑',t),s=>s.p===p ? s.options[0] : null);
    assert.equal(p.hand.length,p.max+extra);
    assert.equal(t.hp,extra ? 5 : 4);
  }
});

test('花魁先摸牌，仅有刚摸到的一张时也能保留或弃置，放弃后本回合不再触发',()=>{
  for (const keep of [true,false]) {
    const [g,p]=table();
    const wine=card('酒','♣'),drawn=g.pile.at(-1);
    p.hand=[wine];
    let prompts=0;
    run(g.play(p,wine,[]),s=>{
      prompts++;
      assert.equal(s.title,'花魁');
      assert.ok(s.optional);
      assert.deepEqual(s.options,[drawn]);
      return keep ? null : [drawn];
    });
    assert.equal(prompts,1);
    assert.deepEqual(p.hand,keep ? [drawn] : []);
    assert.equal(g.discard.includes(drawn),!keep);
    const second=card('酒','♣');
    p.hand.push(second);
    run(g.play(p,second,[]),()=>assert.fail('本回合不能再次询问'));
    assert.equal(g.pile.length,19);
  }
});

test('花魁人机保留有用手牌，装备折戟时优先弃掉折戟',()=>{
  for (const equipped of [false,true]) {
    const [g,p]=table();
    const wine=card('酒','♣'),weapon=card('折戟');
    p.hand=[wine,card('闪')];
    if (equipped) p.gear=[weapon];
    run(g.play(p,wine,[]),s=>bot(g,s));
    assert.equal(p.hand.length,2);
    assert.equal(g.discard.includes(weapon),equipped);
  }
});

test('花魁无视距离，梅花杀与酒须有额度但不占额度，首次使用可弃装备，额外出牌阶段只重置用牌次数',()=>{
  const [g,p,near,far]=table();
  const club=card('攻','♣'),other=card(),second=card('攻','♣'),armor=card('八卦阵');
  const wine=card('酒','♣'),ordinary=card('酒');
  p.hand=[club,other,second,wine,ordinary];p.gear=[armor];
  assert.ok(!g.plan(p,other).targets.includes(far));
  assert.ok(g.plan(p,club).targets.includes(far));
  run(g.play(p,club,[far]),s=>s.title==='花魁' ? [armor] : null);
  assert.equal(g.attacks,0);
  assert.equal(far.hp,4);
  assert.ok(g.discard.includes(armor));
  run(g.play(p,other,[near]));
  assert.equal(g.attacks,1);
  assert.ok(g.plan(p,second).reason);
  p.gear=[card('朱雀羽扇')];
  assert.ok(!g.modes(p,second).includes('朱雀羽扇'));
  run(g.play(p,wine,[]));
  assert.equal(p.drank,false);
  run(g.play(p,ordinary,[]));
  assert.equal(p.drank,true);
  const more=card('酒','♣');p.hand.push(more);
  assert.ok(g.plan(p,more).reason);
  assert.ok(g.plan(p,card('酒')).reason);
  run(g.resolvePlayPhase(p,7));
  assert.ok(g.plan(p,second).targets.includes(far));
  assert.ok(!g.plan(p,more).reason);
  assert.equal(g.pile.length,19);
  assert.equal(p.oiranUsed,true);
  g.resetTurn();
  assert.equal(p.oiranUsed,false);
});

test('花魁只看手牌，梅花顺手牵羊和兵粮寸断无距离限制，不绕过目标限制',()=>{
  const [g,p,,t]=table();
  const steal=card('夺粮','♣'),delay=card('断粮','♣'),stored=card('攻','♣');
  t.hand=[card()];p.hand=[steal,delay];p.cargo=[stored];
  assert.ok(g.plan(p,steal).targets.includes(t));
  assert.ok(g.plan(p,delay).targets.includes(t));
  assert.ok(!g.plan(p,stored).targets.includes(t));
  t.delays=[card('断粮')];
  assert.ok(!g.plan(p,delay).targets.includes(t));
});

test('花魁不因重铸触发，回合外首次打出或使用梅花手牌共用一次摸牌',()=>{
  for (const replyFirst of [true,false]) {
    const [g,p,t]=table();
    const chain=card('连营','♣'),slash=card('攻','♣'),counter=card('驳令','♣');
    p.hand=[chain,slash,counter];
    run(g.play(p,chain,[]));
    assert.ok(!p.oiranUsed);
    assert.equal(g.pile.length,19);
    g.active=t;
    g.resetTurn();
    const drawn=g.pile.at(-1);
    const [first,second]=replyFirst ? [slash,counter] : [counter,slash];
    let prompts=0;
    const respond=c=>run(g.reply(p,c.name,'',t),s=>{
      if (s.type==='reply') return c;
      assert.equal(s.title,'花魁');
      assert.ok(s.optional && s.options.includes(drawn));
      prompts++;
      return null;
    });
    respond(first);
    assert.ok(p.oiranUsed);
    assert.equal(prompts,1);
    assert.ok(p.hand.includes(drawn));
    respond(second);
    assert.equal(prompts,1);
    assert.equal(g.pile.length,18);
    assert.ok(g.discard.includes(first) && g.discard.includes(second));
  }
});

test('伪装只改变亮明身份与击杀奖惩，反贼阵亡无摸牌奖励，船长击杀忠臣仅弃三张',()=>{
  for (const role of ['反','忠']) {
    const [g,p]=table(role),killer=g.lord;
    const weapon=card('青釭剑'),delay=card('断粮'),keep=card('闪');
    killer.gear=[weapon];killer.hand=[card(),card(),keep];killer.delays=[delay];
    const log=run(g.die(p,killer),s=>{
      assert.equal(s.title,'伪装');
      assert.equal(s.optional,false);
      assert.equal(s.count,3);
      return [weapon,...killer.hand.slice(0,2)];
    });
    assert.ok(log.some(s=>s.includes('小紫 阵亡，身份为内奸')));
    assert.deepEqual(killer.hand,[keep]);
    assert.deepEqual(killer.gear,[]);
    assert.deepEqual(killer.delays,[delay]);
    assert.equal(g.pile.length,20);
    assert.equal(p.role,role);
    assert.equal(p.deathRole,'内');
    g.winner=role==='反' ? '反' : '主忠';
    g.settleScores();
    const seats=seatsFor(g),summary=totals([{seats,winner:g.winner}]).get(p.name);
    assert.equal(seats[0][1],role);
    assert.equal(summary[role].wins,1);
    assert.equal(summary.内.games,0);
    assert.equal(p.score,role==='反'?9:6);
    assert.equal(killer.kills,1);
  }
});

test('小紫为最后一名反贼时照常判主忠获胜，击杀者不足三张全部弃置',()=>{
  const [g,p]=table(),killer=g.lord;
  for (const t of g.players) if (t!==p && '反内'.includes(t.role)) t.alive=false;
  killer.hand=[card(),card()];
  run(g.die(p,killer));
  assert.equal(g.winner,'主忠');
  assert.equal(killer.hand.length,0);
});

test('无来源死亡仍伪装，锁定技失效时正常亮明并结算反贼奖励',()=>{
  const [g,p]=table();
  run(g.die(p,null));
  assert.equal(p.deathRole,'内');
  const [other,q]=table();
  q.skills=[];
  run(other.die(q,other.lord));
  assert.ok(!q.deathRole);
  assert.equal(other.lord.hand.length,3);
});

test('人机优先向缺少回赠资源的男性敌人发动魅惑，目标能交牌保命',()=>{
  const [g,p]=table(),t=g.lord;
  t.gender='男';t.hp=1;
  p.hand=[card('闪'),card('驳令')];
  const move=bot(g,{type:'play',p});
  assert.equal(move.skill,'魅惑');
  assert.equal(move.target,t);
  t.hand=[card('攻'),card('闪')];
  run(g.activate(p,move.skill,t),s=>bot(g,s));
  assert.equal(t.hp,1);
  assert.equal(p.hand.length,4);
});

test('花魁人机先用不计次的梅花酒杀，再用其他花色酒杀',()=>{
  const [g,p]=table();
  const slash=card(),wine=card('酒'),club=card('雷攻','♣'),extra=card('酒','♣');
  p.hand=[wine,slash,extra,club];
  g.pile=[card('闪')];
  for (const expected of [extra,club,wine,slash]) {
    const action=bot(g,{type:'play',p});
    assert.equal(action.card,expected);
    run(g.play(p,action.card,action.targets,action.mode),s=>bot(g,s));
  }
  assert.equal(g.attacks,1);
  assert.ok(p.drank && !g.hasWine(p));
});
