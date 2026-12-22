'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,playable,bot}=require('../src/js/game');
const card=(name,rank='7')=>({name,rank,suit:'♥'});

function table() {
  const g=new Game({general:'艾斯【少年】',role:'忠',random:()=>.43});
  for (const t of g.players) {
    t.hand=[];
    if (t.id) t.skills=[];
  }
  g.active=g.players[0];
  g.phase='出牌';
  g.pile=Array.from({length:20},()=>card('攻','3'));
  return [g,...g.players];
}
function run(it,answer=()=>null) {
  let s=it.next(),n=0;
  while (!s.done) {
    assert.ok(++n<300);
    s=it.next(s.value.type==='event' ? null : answer(s.value));
  }
  return s.value;
}

test('答案回答开放少年艾斯，起手四张照常保留，只有自己的摸牌阶段不存金',()=>{
  const g=new Game({general:'艾斯【少年】',role:'忠'});
  const [p,q]=g.players;
  assert.deepEqual([p.alias,p.pack,p.faction,p.hp,p.ability,p.rarity],['科尔波山的少年','答案回答','民',4,'打','稀有']);
  assert.deepEqual(p.tags,['人类','哥亚王国']);
  assert.deepEqual(p.skills,['指梦','存金','侠盗']);
  assert.equal(p.hand.length,4);
  assert.equal(p.gold.length,0);
  for (const t of g.players.slice(1)) t.skills=[];
  g.active=p; g.phase='摸牌';
  const a=card('攻'),b=card('闪'),c=card('酒');
  g.pile.push(c,b,a);
  run(g.drawCards(p,2));
  assert.deepEqual(p.hand.slice(-2),[a,b]);
  g.active=q;
  run(g.drawCards(p,1));
  assert.deepEqual(p.gold,[c]);
  assert.equal(g.isHidden(c,q),false);
  assert.equal(p.hand.length,6);
});

for (const n of [0,1,2,3]) test('指梦有 '+n+' 人响应，每人仅换一张，恰好两人才能追加奖励',()=>{
  const [g,p,...others]=table();
  const cost=card('青釭剑');
  p.gear=[cost];
  for (const [i,t] of others.entries()) {
    t.hand=[card('酒','2')];
    if (i<n) t.hand.push(card('酒','A'));
  }
  let count=0,reward=0;
  run(g.playPhase(p),r=>{
    if (r.title!=='指梦') return null;
    if (r.options.includes('A')) {
      assert.equal(r.options.length,13);
      return 'A';
    }
    if (r.p===p) {
      reward++;
      return cost;
    }
    count++;
    assert.deepEqual(r.options,[r.p.hand[1]]);
    return r.options[0];
  });
  assert.equal(count,n);
  assert.equal(reward,Number(n===2));
  assert.equal(g.hasWine(p),n>0);
  assert.equal(p.drank,n>0);
  assert.equal(g.log.filter(e=>e.text.includes('指梦') && e.text.includes('使用「酒」')).length,Number(n>0));
  assert.equal(p.gold.length,Number(n===2));
  assert.equal(p.gear.length,Number(n!==2));
  for (const t of others.slice(0,n)) assert.equal(t.hand.length,n===2?3:2);
  assert.equal(g.discard.length,n+Number(n===2));
});

test('存金可按原牌装备、响应闪、使用无懈或转酒，所有用途共用一次',()=>{
  const [g,p,t]=table();
  const dodge=card('闪'),armor=card('白银狮子'),counter=card('驳令'),c=card('攻');
  p.gold=[armor,dodge,counter,c];
  run(g.play(p,armor,[]));
  assert.deepEqual(p.gear,[armor]);
  assert.deepEqual(playable(p),[]);
  assert.ok(g.plan(p,c).reason);
  assert.equal(run(g.reply(p,'闪','',t)),false);
  g.resetTurn();
  assert.equal(run(g.reply(p,'闪','',t),()=>dodge),dodge);
  assert.deepEqual(playable(p),[]);
  g.resetTurn();
  assert.equal(run(g.reply(p,'驳令','',t),()=>counter),counter);
  assert.deepEqual(playable(p),[]);
  g.resetTurn();
  assert.ok(g.modes(p,c).includes('存金'));
  run(g.play(p,c,[],'存金'));
  assert.ok(g.hasWine(p));
  assert.equal(p.gold.length,0);
  assert.deepEqual(g.discard,[dodge,counter,c]);
});

test('存金可用桃救人，其他牌转酒仅能救自己',()=>{
  const [g,p,t]=table();
  const peach=card('药'),spare=card('青釭剑');
  p.gold=[peach,spare];t.hp=0;
  run(g.dying(t,p),r=>{
    assert.deepEqual(r.options,[peach]);
    return peach;
  });
  assert.equal(t.hp,1);
  g.resetTurn();
  p.hp=0;
  run(g.dying(p,t),r=>r.options[0]);
  assert.equal(p.hp,1);
  assert.equal(p.gold.length,0);
  assert.ok(p.goldUsed);
});

test('存金公开置毒仅失去一次体力，转酒不再扣血，转交出去的毒不会误存',()=>{
  const [g,p,q]=table();
  const first=card('毒'),second=card('毒'),old=card('闪');
  p.hand=[old];
  g.pile.push(second,first);
  run(g.drawCards(p,2),r=>r.title==='摸到毒' && r.promptCard===first ? q : null);
  assert.deepEqual(p.hand,[old]);
  assert.deepEqual(q.hand,[first]);
  assert.deepEqual(p.gold,[second]);
  assert.equal(p.hp,3);
  run(g.play(p,second,[],'存金'));
  assert.equal(p.hp,3);
});

test('侠盗跨距离，放弃不耗次数，得牌存金，整个回合只发动一次',()=>{
  const [g,p,a,b,c,d]=table();
  p.hand=[card('酒'),card('闪')];
  assert.ok(g.distance(p,d)>1);
  let asked=0;
  const answer=r=>{
    if (r.title==='侠盗') return ++asked===1 ? null : r.options[0];
    if (r.type==='take') return {handIndex:0};
  };
  run(g.drawCards(a,1),answer);
  run(g.drawCards(d,1),answer);
  run(g.drawCards(b,1),answer);
  assert.equal(asked,2);
  assert.equal(d.hand.length,0);
  assert.equal(p.gold.length,1);
  assert.equal(p.hand.length,1);
  assert.equal(g.discard.length,1);
  g.resetTurn();g.active=b;
  run(g.drawCards(b,1),answer);
  assert.equal(asked,2);
  run(g.drawCards(c,1),answer);
  assert.equal(asked,3);
  assert.equal(p.gold.length,2);
});

test('侠盗遵守佛陀和无懈，抵消后仍消耗本回合次数',()=>{
  const [g,p,t,q]=table();
  p.hand=[card('酒'),card('闪')];
  t.skills=['佛陀'];
  run(g.drawCards(t,1),()=>assert.fail('不能指定战国'));
  t.skills=[];
  const counter=card('驳令');
  q.hand=[counter];
  run(g.drawCards(t,1),r=>r.title==='侠盗'?p.hand[0]:counter);
  assert.equal(t.hand.length,2);
  assert.equal(p.gold.length,0);
  assert.ok(g.discard.includes(counter));
  run(g.drawCards(q,1),()=>assert.fail('本回合已用'));
});

test('人机可用存牌转酒，再用手牌出杀',()=>{
  const [g,p,t]=table();
  t.role='反';t.hp=1;
  p.hand=[card('攻')];
  p.gold=[card('毒')];
  const action=bot(g,{type:'play',p});
  assert.equal(action.mode,'存金');
  run(g.play(p,action.card,[],action.mode));
  assert.equal(bot(g,{type:'play',p}).card,p.hand[0]);
});
