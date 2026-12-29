'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,bot,generals}=require('../src/js/game');
const {haki,previewPacks}=require('../src/js/hero-profiles');

const name='狂死郎';
const card=(name='攻')=>({name,suit:'♠',rank:'7'});
function table(role='忠') {
  const g=new Game({general:name,role,random:()=>.42});
  const [p]=g.players;
  for (const t of g.players) t.hand=[];
  for (const t of g.players.slice(1)) {
    t.skills=[];
    t.hp=t.max=4;
    t.armor=0;
  }
  g.active=p;
  g.phase='出牌';
  g.pile=Array.from({length:20},()=>card());
  return [g,...g.players];
}
function run(gen,answer=()=>null) {
  let s=gen.next();
  while(!s.done) s=gen.next(s.value.type==='event' ? undefined : answer(s.value));
  return s.value;
}
function awakened() {
  const seats=table();
  const [g,p]=seats;
  p.hp=1;
  run(g.playPhase(p));
  return seats;
}

test('狂死郎初始有赤鞘九侠标签，没有黑炭家标签或狂死',()=>{
  const [,p]=table();
  assert.deepEqual([p.alias,p.faction,p.gender,p.hp,p.max,p.ability,p.rarity,p.pack],
    ['睡眠狂死郎','民','男',4,4,'斩','史诗','生命游行']);
  assert.deepEqual(p.tags,['和之国','赤鞘九侠','人类']);
  assert.deepEqual(p.skills,['附身','卧薪','伪装']);
  assert.deepEqual(p.derived,['狂死']);
  assert.equal(p.portrait,'assets/generals/kyoshiro.jpg');
  assert.equal(haki[name],'见武');
  assert.ok(!previewPacks.some(pack=>pack.heroes.some(h=>h.name.includes('狂死郎'))));
});

test('卧薪在出牌前强制结算，降至一点要等下个出牌阶段才附身，先觉醒就不再卧薪',()=>{
  const [g,p]=table();
  p.hp=2;
  assert.deepEqual(g.skillTargets(p,'卧薪'),[]);
  assert.throws(()=>run(g.activate(p,'卧薪',p)),/技能或目标无效/);
  run(g.playPhase(p),s=>{
    assert.equal(s.type,'play');
    assert.deepEqual([p.hp,p.max,p.hand.length,g.handLimit(p)],[1,4,2,3]);
  });
  assert.ok(!p.used.has('附身'));
  assert.ok(p.skills.includes('卧薪'));
  g.extraPlay=true;
  run(g.playPhase(p));
  assert.ok(p.used.has('附身'));
  assert.deepEqual([p.hp,p.max,p.hand.length,g.handLimit(p)],[2,3,2,4]);
  assert.deepEqual(p.tags,['和之国','赤鞘九侠','人类','黑炭家']);
  assert.ok(p.skills.includes('狂死') && !p.skills.includes('卧薪'));
  g.resetTurn();
  assert.equal(g.handLimit(p),2);
  p.hp=1;
  run(g.playPhase(p));
  assert.deepEqual([p.hp,p.max,p.hand.length],[1,3,2]);
  assert.equal(p.skills.filter(s=>s==='狂死').length,1);
  const original=generals.find(h=>h.name===name);
  assert.ok(original.skills.includes('卧薪') && !original.skills.includes('狂死') && !original.tags.includes('黑炭家'));
});

test('回合外降到一点和跳过出牌阶段都不觉醒，真正进入出牌阶段才觉醒',()=>{
  const [g,p,q]=table();
  g.active=q;
  run(g.damage(p,q,3));
  assert.equal(p.max,4);
  p.delays=[card('围城')];
  run(g.turn(p),s=>s.type==='discard' ? p.hand.slice(0,s.count) : assert.fail('出牌阶段应跳过'));
  assert.ok(g.skipPlay && !p.used.has('附身'));
  assert.deepEqual([p.hp,p.max,p.hand.length],[1,4,1]);
  run(g.turn(p),s=>{
    if (s.type==='discard') return p.hand.slice(0,s.count);
    assert.equal(s.type,'play');
    assert.ok(p.skills.includes('狂死'));
  });
  assert.deepEqual([p.hp,p.max],[2,3]);
});

test('锁定技失效期间不发动卧薪，封锁期间因附身失去的卧薪不会恢复',()=>{
  const [g,p]=table();
  run(g.sealLockedSkills([p]));
  run(g.playPhase(p));
  assert.deepEqual([p.hp,p.hand.length,g.handLimit(p)],[4,0,4]);
  p.hp=1;
  run(g.playPhase(p));
  g.restoreTurnSkills();
  assert.deepEqual([p.hp,p.max,p.hand.length],[2,3,0]);
  assert.ok(p.skills.includes('狂死') && !p.skills.includes('卧薪'));
});

test('单独持有卧薪时濒死救活后摸两张并增加上限，阵亡则不再摸牌',()=>{
  for (const saved of [true,false]) {
    const [g,p]=table();
    p.skills=['卧薪'];
    p.hp=1;
    const peach=card('药');
    if (saved) p.hand=[peach];
    run(g.playPhase(p),s=>s.type==='reply' ? peach : null);
    assert.equal(p.alive,saved);
    assert.equal(g.pile.length,saved ? 18 : 20);
    assert.equal(p.hand.length,saved ? 2 : 0);
    assert.equal(g.handLimit(p),p.hp+(saved ? 2 : 0));
  }
});

test('狂死先交牌再出杀，已用完次数也能发动，不计次数，仍受攻击范围和阶段次数限制',()=>{
  const [g,p,q,far]=awakened();
  const dodge=card('闪');
  p.hand=[dodge,card()];
  g.attacks=1;
  assert.ok(!g.canAttackAgain(p));
  assert.ok(!g.skillTargets(p,'狂死').includes(far));
  q.gear=[card('藤甲')];
  assert.ok(g.skillTargets(p,'狂死').includes(q));
  q.gear=[];
  run(g.activate(p,'狂死',q));
  assert.ok(!g.phaseUsed.has('狂死'));
  run(g.activate(p,'狂死',q),s=>{
    if (s.type==='pick') return dodge;
    assert.equal(s.need,'闪');
    assert.ok(q.hand.includes(dodge));
    return dodge;
  });
  assert.equal(q.hp,4);
  assert.equal(g.attacks,1);
  assert.deepEqual(g.skillTargets(p,'狂死'),[]);
  g.extraPlay=true;
  run(g.playPhase(p));
  run(g.activate(p,'狂死',q),s=>s.options[0]);
  assert.equal(g.attacks,0);
  assert.equal(q.hp,3);
  assert.equal(q.hand.length,1);
});

test('狂死出杀后仍能交装备和手牌让别人视为使用闪，不能替自己或响应不可响应的杀',()=>{
  const [g,p,q,t]=awakened();
  const armor=card('白银狮子'),other=card();
  p.hand=[other,card()];
  p.gear=[armor];
  run(g.activate(p,'狂死',q),s=>s.options.includes(armor) ? null : s.options[1]);
  const help=s=>{
    assert.equal(s.title,'狂死');
    assert.equal(s.p,p);
    return p.gear.length ? armor : other;
  };
  run(g.strike(q,t,'攻',1,card(),true,false,2),help);
  assert.equal(t.hp,4);
  assert.deepEqual(t.hand,[armor,other]);
  assert.equal(p.hp,3); // 觉醒后有 2 点体力，交出白银狮子再回复 1 点。
  assert.equal(p.gear.length,0);
  p.hand=[card()];
  run(g.strike(q,t,'攻',1,card(),true,true),()=>assert.fail('不可响应'));
  assert.equal(t.hp,3);
  assert.equal(run(g.reply(p,'闪','',q,{useDodge:true}),()=>assert.fail('不能自助')),false);
});

test('狂死可放弃让原目标自行使用闪，万箭齐发要求打出闪时不询问',()=>{
  const [g,p,q,t]=awakened();
  const gift=card('整军');
  p.hand=[gift];
  t.hand=[card('闪')];
  const prompts=[];
  run(g.strike(q,t,'雷攻',1,card('雷攻')),s=>{
    prompts.push(s.title || s.need);
    if (s.title==='狂死') return null;
    assert.equal(s.p,t);
    assert.equal(s.useDodge,true);
    return s.options[0];
  });
  assert.deepEqual(prompts,['狂死','闪']);
  assert.deepEqual([t.hp,t.hand],[4,[]]);
  run(g.mass(q,'箭雨',[],[t]),()=>assert.fail('万箭齐发不触发狂死'));
  assert.deepEqual([t.hp,t.hand,p.hand],[3,[],[gift]]);
});

test('狂死郎阵亡亮内奸，击杀反贼改弃三张，仍按真实身份算分',()=>{
  const [g,p]=table('反'),killer=g.lord;
  killer.hand=[card(),card(),card(),card()];
  run(g.die(p,killer),s=>s.options.slice(0,3));
  assert.equal(killer.hand.length,1);
  assert.equal(g.pile.length,20);
  assert.deepEqual([p.role,p.deathRole],['反','内']);
  g.winner='反';
  g.settleScores();
  assert.equal(p.score,9);
});

test('人机用完出杀次数仍可发动狂死，优先交毒，保留闪',()=>{
  const [g,p,q]=table('反');
  p.hp=1;
  p.hand=[card('闪'),card('毒')];
  run(g.playPhase(p));
  g.attacks=1;
  q.support=6;
  const move=bot(g,{type:'play',p});
  assert.equal(move.skill,'狂死');
  run(g.activate(p,move.skill,move.target),s=>bot(g,s));
  assert.equal(move.target.hand[0].name,'毒');
  assert.equal(p.hand[0].name,'闪');
});
