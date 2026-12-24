'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,bot,generals,skills}=require('../src/js/game');

const name='蒙奇·D·路飞【顶上战争】';
const card=(name='攻')=>({name,rank:'7',suit:'♥'});
function table(role='忠') {
  const g=new Game({general:name,role,random:()=>.42});
  for (const t of g.players) {
    t.hand=[];
    if (t.id) {
      t.tags=[];
      t.skills=[];
      t.max=t.hp=4;
    }
  }
  g.active=g.players[1];
  g.phase='出牌';
  g.pile=Array.from({length:30},()=>card());
  return [g,...g.players];
}
function run(stream,answer=()=>null) {
  let s=stream.next(),n=0;
  while (!s.done) {
    assert.ok(++n<400,'结算未结束');
    s=stream.next(s.value.type==='event' ? null : answer(s.value));
  }
  return s.value;
}

test('答案回答路飞保留独立立绘、技能和战绩名，船长加一点体力',()=>{
  const [,p]=table();
  assert.deepEqual([p.name,p.alias,p.pack,p.faction,p.hp,p.max,p.rarity,p.ability],
    [name,'草帽小子','答案回答','贼',4,4,'史诗','打']);
  assert.deepEqual(p.tags,['超新星','人类','草帽一伙','能力者']);
  assert.deepEqual(p.skills,['援兄','霸王']);
  assert.match(skills.霸王,/^限定技/);
  assert.equal(table('主')[1].hp,5);
  const versions=generals.filter(t=>t.name.startsWith('蒙奇·D·路飞'));
  assert.equal(new Set(versions.map(t=>t.portrait)).size,3);
});

test('援兄只在他人回合获得手牌生效，已经受伤也能减伤但回合结束不能交牌',()=>{
  const [g,p,a]=table();
  g.active=p;
  run(g.drawCards(p,2));
  assert.equal(g.brotherGuard,null);
  run(g.offerBrotherAid(),()=>assert.fail('自己的回合不能交牌'));
  g.active=a;
  run(g.damage(p,a));
  run(g.drawCards(p,1));
  assert.equal(g.brotherGuard,p);
  assert.equal(run(g.damage(p,a)),false);
  assert.equal(p.hp,3);
  run(g.offerBrotherAid(),()=>assert.fail('获牌前已受伤'));
  g.resetTurn();
  run(g.damage(p,a));
  assert.equal(p.hp,2);
});

test('援兄完全减伤与体力流失均不算受伤，交一半向下取整，交牌后两项并列最低都触发',()=>{
  const [g,p,a,t,b]=table();
  for (const q of g.players) q.hand=[card(),card()];
  t.hand=[card()];
  t.hp=b.hp=2;
  const gift=card('酒');
  g.pile.push(gift);
  run(g.drawCards(p,1));
  run(g.damage(p,a));
  run(g.loseHp(p,1,'毒'));
  assert.equal(p.hp,3);
  run(g.offerBrotherAid(),r=>{
    assert.equal(r.title,'援兄');
    if (r.type==='pick') return t;
    assert.equal(r.count,1);
    return [gift];
  });
  assert.equal(t.hp,3);
  assert.ok(t.hand.includes(gift));
  assert.equal(p.hand.length,3);
  assert.ok(!p.hand.includes(gift));
});

test('援兄在真正的回合结束时只结算一次，联动少年艾斯存金，结束后减伤消失',()=>{
  const [g,p,a,t]=table();
  p.hand=[card()];
  t.skills=['存金'];
  t.hp=1;
  const gift=card('酒');
  a.hand=[gift];
  a.gear=[card('信鸽')];
  let sent=false,asked=0;
  run(g.turn(a),r=>{
    if (r.type==='play' && !sent) {
      sent=true;
      return {card:gift,targets:[p],mode:'信鸽'};
    }
    if (r.title==='援兄') {
      assert.equal(g.phase,'结束');
      if (r.type==='pick') {
        asked++;
        return t;
      }
      return [gift];
    }
  });
  assert.equal(asked,1);
  assert.deepEqual(t.gold,[gift]);
  assert.equal(t.hp,2);
  assert.equal(p.hand.length,1);
  assert.equal(g.brotherGuard,null);
});

test('援兄只有一张手牌时不询问，满两张可放弃，休整角色不可选',()=>{
  const [g,p,a,t]=table();
  run(g.drawCards(p,1));
  run(g.offerBrotherAid(),()=>assert.fail('一张不能发动'));
  run(g.drawCards(p,1));
  t.resting=true;
  let asked=false;
  run(g.offerBrotherAid(),r=>{
    assert.ok(!r.options.includes(p) && !r.options.includes(t) && r.options.includes(a));
    asked=true;
    return null;
  });
  assert.ok(asked);
  assert.equal(p.hand.length,2);
});

function rescue(r) {
  if (r.title==='霸王') return r.type==='multi' ? r.options.slice(0,2) : '发动';
  return null;
}

test('霸王可弃手牌和装备，救援优先于求桃，翻面可翻回并遵守佛陀和休整',()=>{
  const [g,p,a,t,b,c,d,whitebeard]=table();
  p.hand=[card()];p.gear=[card('青釭剑')];
  t.hp=1;
  b.faceDown=true;
  c.skills=['佛陀'];
  d.resting=true;
  a.hand=[card('药')];
  run(g.damage(t,a),r=>{
    assert.notEqual(r.need,'药');
    return rescue(r);
  });
  assert.deepEqual([p.hp,p.hand.length,p.gear.length,t.hp],[3,0,0,1]);
  assert.ok(t.alive && !t.faceDown && !p.faceDown);
  assert.ok(a.faceDown && !b.faceDown && !c.faceDown && !d.faceDown);
  assert.equal(g.discard.length,2);
  assert.equal(g.hurtThisTurn.has(p),false);
  assert.equal(whitebeard.name,'爱德华·纽盖特');
  assert.equal(whitebeard.faceDown,false);
  assert.equal(g.log.filter(e=>e.text.includes('霸王') && e.text.includes('翻面')).length,3);
});

test('霸王仅对其他角色发动，背面朝上或牌数不足不可用，正面朝上可放弃',()=>{
  const [g,p,a,t]=table();
  p.hand=[card(),card()];
  const no=()=>assert.fail('不应询问');
  p.hp=0;
  run(g.offerConqueror(p),no);
  p.hp=4;
  t.hp=0;
  p.faceDown=true;
  run(g.offerConqueror(t),no);
  p.faceDown=false;
  p.hand.pop();
  p.delays.push(card('围城'));
  run(g.offerConqueror(t),no);
  p.hand.push(card());
  a.hand=[card('药')];
  const steps=[];
  run(g.dying(t,a),r=>{
    steps.push(r.title || r.need);
    return r.need==='药' ? r.options[0] : null;
  });
  assert.deepEqual(steps,['霸王','药']);
  assert.ok(!p.used.has('霸王'));
  assert.equal(p.hp,4);
  assert.equal(t.hp,1);
  assert.ok(!a.faceDown);
});

test('霸王只回复一点，负体力仍需救援，布蕾可使有镜角色免于翻面',()=>{
  const [g,p,a,t,b]=table();
  p.hand=[card(),card()];
  t.hp=-1;
  b.skills=['镜世','反射'];
  b.mirror=true;
  b.hand=[card()];
  a.hand=[card('药')];
  const steps=[];
  run(g.dying(t,a),r=>{
    steps.push(r.title || r.need);
    if (r.title==='反射') return r.options[0];
    if (r.need==='药') {
      assert.equal(t.hp,0);
      return r.options[0];
    }
    return rescue(r);
  });
  assert.deepEqual(steps,['霸王','霸王','反射','药']);
  assert.ok(!b.faceDown && a.faceDown);
  assert.equal(t.hp,1);
});

test('霸王全局限一次，下一回合即使有足够手牌也不能再救另一人',()=>{
  const [g,p,a,t,b]=table();
  p.hand=Array.from({length:4},()=>card());
  t.hp=0;
  run(g.dying(t,a),rescue);
  assert.ok(p.used.has('霸王') && a.faceDown);
  assert.equal(t.hp,1);
  const no=()=>assert.fail('不应再次询问霸王');
  b.hp=0;
  run(g.offerConqueror(b),no);
  g.resetTurn();
  run(g.offerConqueror(b),no);
  assert.deepEqual([p.hp,p.hand.length,b.hp,a.faceDown],[3,2,0,true]);
});

test('霸王可救有霸王色的角色，其他带霸徽章者无论正反面都保持朝向',()=>{
  const [g,p,a,t,b,c,d]=table();
  p.hand=[card(),card()];
  t.name='艾斯【少年】';
  t.hp=0;
  a.name='蒙奇·D·路飞';
  b.name='蒙奇·D·卡普';
  b.faceDown=true;
  c.name='马歇尔·D·蒂奇';
  d.name='蒙奇·D·路飞【五档】';
  run(g.dying(t,a),rescue);
  assert.equal(t.hp,1);
  assert.deepEqual([t,a,b,c,d].map(x=>x.faceDown),[false,false,true,true,false]);
});

test('霸王先排除霸王色，只有一个翻面目标时不询问反射',()=>{
  const [g,p,mirror,t,...others]=table();
  p.hand=[card(),card()];
  t.hp=0;
  mirror.skills=['镜世','反射'];
  mirror.mirror=true;
  const names=['光月御田','波特卡斯·D·艾斯','蒙奇·D·卡普','爱德华·纽盖特','蒙奇·D·路飞'];
  others.forEach((x,i)=>x.name=names[i]);
  run(g.offerConqueror(t),r=>{
    assert.notEqual(r.title,'反射');
    return rescue(r);
  });
  assert.ok(mirror.faceDown && others.every(x=>!x.faceDown));
});

test('援兄重复获牌不叠加，每次伤害均减一，回合结束清除',()=>{
  const [g,p,a]=table();
  run(g.drawCards(p,2));
  run(g.drawCards(p,1));
  run(g.damage(p,a,2));
  assert.equal(p.hp,3);
  run(g.damage(p,a,2,'火'));
  assert.equal(p.hp,2);
  assert.equal(g.log.filter(e=>e.text.includes('发动【援兄】')).length,1);
  g.resetTurn();
  run(g.damage(p,a,1));
  assert.equal(p.hp,1);
});

test('霸王选择弃牌时取消不扣体力、不救援、不翻面',()=>{
  const [g,p,a,t]=table();
  t.hp=0;
  p.hand=[card(),card()];
  run(g.offerConqueror(t),r=>r.type==='multi'?null:'发动');
  assert.deepEqual([p.hp,p.hand.length,t.hp,a.faceDown],[4,2,0,false]);
  assert.equal(g.discard.length,0);
  assert.ok(!p.used.has('霸王'));
  run(g.offerConqueror(t),rescue);
  assert.ok(p.used.has('霸王') && t.hp===1);
});

test('霸王一血先弃两张，路飞因此阵亡后仍救人和翻面',()=>{
  const [g,p,a,t]=table();
  p.hp=1;
  p.hand=[card('药'),card('酒')];
  t.hp=0;
  run(g.dying(t,a),r=>{
    assert.equal(r.title,'霸王');
    if (r.type==='multi') assert.equal(p.hp,1);
    return rescue(r);
  });
  assert.ok(!p.alive && t.alive && a.faceDown);
  assert.equal(t.hp,1);
  assert.equal(g.discard.length,2);
  const death=g.log.findIndex(e=>e.text.includes('阵亡'));
  assert.ok(death>=0 && death<g.log.findIndex(e=>e.text.includes('因【霸王】回复')));
});

test('人机一血救船长，先保留桃自救，自己的濒死结算后再救船长',()=>{
  const [g,p]=table();
  const t=g.lord;
  p.hand=[card('药'),card(),card()];
  p.hp=1;
  t.hp=0;
  let rescued=false;
  run(g.dying(t,null),r=>{
    if (r.need==='药') {
      assert.equal(t.hp,0);
      assert.equal(p.hp,0);
      assert.equal(p.hand.length,1);
      assert.equal(r.other,p);
      rescued=true;
    }
    return bot(g,r);
  });
  assert.ok(rescued && p.alive && t.alive);
  assert.deepEqual([p.hp,t.hp],[1,1]);
});
