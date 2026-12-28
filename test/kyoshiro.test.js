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

test('狂死郎沿用预告立绘、标签和霸气，初始没有狂死',()=>{
  const [,p]=table();
  assert.deepEqual([p.alias,p.faction,p.gender,p.hp,p.max,p.ability,p.rarity,p.pack],
    ['睡眠狂死郎','民','男',4,4,'斩','史诗','生命游行']);
  assert.deepEqual(p.tags,['和之国','人类']);
  assert.deepEqual(p.skills,['附身','卧薪','伪装']);
  assert.deepEqual(p.derived,['狂死']);
  assert.equal(p.portrait,'assets/generals/kyoshiro.jpg');
  assert.equal(haki[name],'见武');
  assert.ok(!previewPacks.some(pack=>pack.heroes.some(h=>h.name.includes('狂死郎'))));
});

test('卧薪降至一点立即附身，回合内不限手牌，额外出牌阶段刷新次数，不会重复觉醒',()=>{
  const [g,p]=table('主');
  p.hp=2;
  run(g.activate(p,'卧薪',p));
  assert.deepEqual([p.hp,p.max,p.hand.length,g.handLimit(p)],[1,4,2,Infinity]);
  assert.ok(p.used.has('附身'));
  assert.deepEqual(p.tags,['和之国','人类','黑炭家']);
  assert.deepEqual(g.skillTargets(p,'卧薪'),[]);
  g.extraPlay=true;
  run(g.playPhase(p));
  assert.deepEqual(g.skillTargets(p,'卧薪'),[p]);
  assert.equal(g.handLimit(p),Infinity);
  g.resetTurn();
  assert.equal(g.handLimit(p),1);
  assert.deepEqual(g.skillTargets(p,'卧薪'),[p]);
  run(g.playPhase(p));
  assert.equal(p.max,4);
  assert.equal(p.skills.filter(s=>s==='狂死').length,1);
  const original=generals.find(h=>h.name===name);
  assert.ok(!original.skills.includes('狂死') && !original.tags.includes('黑炭家'));
});

test('回合外降到一点和跳过出牌阶段都不觉醒，真正进入出牌阶段才觉醒',()=>{
  const [g,p,q]=table();
  g.active=q;
  run(g.damage(p,q,3));
  assert.equal(p.max,4);
  g.active=p;
  g.skipPlay=true;
  assert.deepEqual(g.skillTargets(p,'卧薪'),[]);
  assert.ok(!p.used.has('附身'));
  g.extraPlay=true;
  run(g.playPhase(p),s=>{
    assert.equal(s.type,'play');
    assert.ok(p.skills.includes('狂死'));
  });
  assert.equal(p.max,3);
});

test('卧薪可以在濒死救活后摸两张，阵亡则不再摸牌',()=>{
  for (const saved of [true,false]) {
    const [g,p]=table();
    p.hp=1;
    const peach=card('药');
    if (saved) p.hand=[peach];
    run(g.activate(p,'卧薪',p),s=>s.type==='reply' ? peach : null);
    assert.equal(p.alive,saved);
    assert.equal(g.pile.length,saved ? 18 : 20);
    assert.equal(p.hand.length,saved ? 2 : 0);
  }
});

test('狂死只选范围内合法目标，先交牌再出杀，可用收到的闪，须有剩余次数但不计次',()=>{
  const [g,p,q,far]=awakened();
  const dodge=card('闪');
  p.hand=[dodge,card()];
  g.attacks=1;
  assert.deepEqual(g.skillTargets(p,'狂死'),[]);
  g.attacks=0;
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
  assert.equal(g.attacks,0);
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
  assert.equal(p.hp,2);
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

test('人机可用卧薪觉醒，狂死优先交毒，保留闪',()=>{
  const [g,p,q]=table('反');
  p.hp=2;
  p.hand=[card('闪'),card('毒')];
  assert.equal(bot(g,{type:'play',p}).skill,'卧薪');
  run(g.activate(p,'卧薪',p));
  q.support=6;
  const move=bot(g,{type:'play',p});
  assert.equal(move.skill,'狂死');
  run(g.activate(p,move.skill,move.target),s=>bot(g,s));
  assert.equal(move.target.hand[0].name,'毒');
  assert.equal(p.hand[0].name,'闪');
});
