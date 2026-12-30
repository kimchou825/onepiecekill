'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Game, bot, generals, cards, skills } = require('../src/js/game');

const name = '蒙奇·D·路飞【五档】';
const card = name => ({name,rank:'7',suit:'♠'});

function table(role='主') {
  const g=new Game({general:name,role,random:()=>0.32});
  const [p,q,r]=g.players;
  for (const t of g.players) {
    t.hand=[];
    if (t!==p) {
      t.skills=[];
      t.tags=[];
      t.hp=t.max=4;
    }
  }
  g.pile=Array.from({length:30},()=>card('闪'));
  g.active=p;
  g.phase='出牌';
  return {g,p,q,r};
}

function run(g,stream,answer=req=>bot(g,req)) {
  let step=stream.next();
  while (!step.done) step=stream.next(answer(step.value));
  return step.value;
}

test('五档路飞普通身份开局3/4，船长4/5，笑颜补至上限后恢复到初始体力',()=>{
  for (const role of ['主','忠','反','内']) {
    const {g,p}=table(role);
    const max=role==='主' ? 5 : 4;
    assert.deepEqual([p.hp,p.max],[max-1,max]);
    let played=false;
    run(g,g.turn(p),req=>{
      if (req.type==='play') {
        played=true;
        assert.deepEqual([p.hp,p.hand.length],[max,max]);
        return null;
      }
      return bot(g,req);
    });
    assert.ok(played);
    assert.deepEqual([p.hp,p.max],[max-1,max]);
  }
});

test('五档路飞归入人人果实，船长体力上限为5，领袖技护伴与泰格的限定技解放各自结算',()=>{
  const {g,p,q}=table();
  assert.deepEqual([p.alias,p.pack,p.faction,p.baseHp,p.max,p.ability],['草帽小子','人人果实','贼',4,5,'打']);
  assert.deepEqual(p.tags,['草帽一伙','超新星','人类','能力者']);
  assert.deepEqual(p.skills,['自由','笑颜','信念','护伴']);
  assert.match(skills.护伴,/^领袖技，.*草帽一伙/);
  assert.equal(skills.解放,'限定技，每轮游戏开始时，你可以选择任意数量的角色，将其角色牌复原，然后你摸X张牌。（X为此法成功复原的角色数）');
  assert.equal(g.offerLiberation(p).next().done,true);
  Object.assign(q,generals.find(h=>h.name==='费舍尔·泰格'));
  p.linked=true;
  const stream=g.run();
  const prompt=stream.next().value;
  assert.equal(prompt.title,'解放');
  assert.equal(prompt.p,q);
  stream.next([p]);
  assert.ok(q.used.has('解放') && !p.used.has('解放'));
  assert.equal(p.linked,false);
});

test('笑颜在正常摸牌后才补足手牌，已超过上限时不额外摸牌或提前弃牌',()=>{
  for (const [start,expected] of [[1,4],[2,4],[4,6]]) {
    const {g,p}=table('反');
    p.hp=2;
    p.hand=Array.from({length:start},()=>card('闪'));
    const phases=[];
    run(g,g.turn(p),req=>{
      if (g.phase==='摸牌') {
        assert.deepEqual([p.hp,p.hand.length],[2,start+2]);
        phases.push('摸牌');
      }
      if (req.type==='play') {
        phases.push('出牌');
        assert.deepEqual([p.hp,p.hand.length],[4,expected]);
        return null;
      }
      if (req.type==='discard') {
        phases.push('弃牌');
        assert.deepEqual([p.hp,p.hand.length,req.count],[2,expected,expected-2]);
      }
      return bot(g,req);
    });
    assert.deepEqual(phases,['摸牌','出牌','弃牌']);
    assert.deepEqual([p.hp,p.hand.length],[2,2]);
  }
});

test('乐不思蜀跳过出牌阶段，笑颜仍免疫闪电，不补血补牌也不扣回寻医回复',()=>{
  const {g,p,q}=table('忠');
  p.hp=1;
  g.treatment={owner:q,target:p,pending:[p]};
  g.pile.push({...card('闪'),suit:'♥'});
  p.delays.push(card('围城'),card('落雷'));
  run(g,g.turn(p),req=>{
    assert.notEqual(req.type,'play');
    return bot(g,req);
  });
  assert.ok(g.skipPlay);
  assert.deepEqual([p.hp,p.hand.length,g.pile.length],[2,2,26]);
});

test('兵粮寸断不影响笑颜，额外出牌阶段再次补满，两次均按回合开始前的体力结算',()=>{
  const {g,p,q}=table('忠');
  p.hp=1;
  g.treatment={owner:q,target:p,pending:[p]};
  g.pile.push({...card('闪'),suit:'♥'});
  p.delays.push(card('断粮'));
  g.offerExtraPlay=function*(){ return true; };
  const phases=[];
  run(g,g.turn(p),req=>{
    if (req.type==='play') {
      phases.push([p.hp,p.hand.length]);
      g.discard.push(p.hand.pop());
      return null;
    }
    return bot(g,req);
  });
  assert.ok(g.skipDraw);
  assert.deepEqual(phases,[[4,4],[4,4]]);
  assert.deepEqual([p.hp,p.hand.length],[1,1]);
});

test('笑颜仅在自己回合免疫伤害，体力流失照常结算，低于原体力时不会补回',()=>{
  const {g,p,q}=table();
  p.hp=p.max;
  g.smileHp=p.hp;
  run(g,g.damage(p,q,3,'火'));
  assert.equal(p.hp,p.max);
  run(g,g.loseHp(p,1,'毒'));
  run(g,g.settleSmile(p));
  assert.equal(p.hp,p.max-1);
  g.active=q;
  run(g,g.damage(p,q));
  assert.equal(p.hp,p.max-2);
});

test('信念按受伤时的手牌判断，弃掉最后一张触发自由也不追加空手减伤',()=>{
  const {g,p,q}=table();
  p.hp=p.max;
  g.active=q;
  p.hand=[card('闪')];
  run(g,g.damage(p,q,2));
  assert.equal(p.hp,p.max-1);
  assert.ok(p.freedomUsed);
  assert.equal(p.hand.length,1);
  assert.equal(g.discard.length,1);
});

test('信念空手先减一，仍可弃装备，单点伤害不能减免',()=>{
  const {g,p,q}=table();
  p.hp=p.max;
  g.active=q;
  p.gear=[card('青釭剑')];
  run(g,g.damage(p,q,1));
  assert.equal(p.gear.length,1);
  run(g,g.damage(p,q,2));
  assert.equal(p.gear.length,0);
  assert.equal(p.hp,p.max-1);
  assert.equal(p.freedomUsed,false);
  run(g,g.damage(p,q,2));
  assert.equal(p.hp,p.max-2);
});

test('信念可以同时弃手牌和装备，也可以拒绝弃牌',()=>{
  const {g,p,q}=table();
  p.hp=p.max;
  g.active=q;
  p.gear=[card('青釭剑')];
  p.hand=[card('闪'),card('攻')];
  run(g,g.damage(p,q,2),()=>null);
  assert.equal(p.hp,p.max-2);
  run(g,g.damage(p,q,3),req=>req.type==='multi' ? [p.hand[0],p.gear[0]] : bot(g,req));
  assert.deepEqual([p.hp,p.hand.length,p.gear.length],[p.max-3,1,0]);
});

test('自由先摸牌，再使用合法的普通锦囊，虚拟牌不入弃牌堆且每回合限一次',()=>{
  const {g,p,q}=table();
  const slash=card('攻');
  p.hand=[slash];
  let offered=false;
  run(g,g.play(p,slash,[q]),req=>{
    if (req.options?.[0]?.freedom) {
      offered=true;
      assert.equal(p.hand.length,1);
      assert.ok(req.options.every(c=>cards[c.name].kind==='锦囊' && !cards[c.name].reply));
      return req.options.find(c=>c.name==='整军');
    }
    return bot(g,req);
  });
  assert.ok(offered);
  assert.deepEqual(g.discard,[slash]);
  assert.deepEqual([p.hand.length,q.hp],[3,3]);
  run(g,g.drop(p,p.hand.slice()));
  assert.equal(p.hand.length,0);
  g.resetTurn();
  g.active=q;
  p.hand=[card('闪')];
  run(g,g.reply(p,'闪','响应',q));
  assert.equal(p.hand.length,1);
});

test('自由可放弃，手牌被取走能再询问，回合外不出现锦囊',()=>{
  const {g,p,q}=table();
  g.active=q;
  p.hand=[card('闪')];
  run(g,g.drop(p,p.hand.slice()),()=>null);
  assert.equal(p.freedomUsed,false);
  p.hand=[card('攻')];
  run(g,g.take(q,p,'夺粮'),req=>{
    assert.ok(!req.options?.[0]?.freedom);
    return req.type==='take' ? {handIndex:0} : bot(g,req);
  });
  assert.ok(p.freedomUsed);
  assert.equal(p.hand.length,1);
});

test('木牛流马存入最后一张手牌可触发自由，单独使用存牌不触发',()=>{
  const {g,p,q}=table();
  p.gear=[card('木牛流马')];
  p.hand=[card('闪')];
  run(g,g.store(p,p.hand[0]),req=>req.options?.[0]==='发动' ? '发动' : null);
  assert.equal(p.hand.length,1);
  assert.equal(p.cargo.length,1);
  run(g,g.drop(p,p.hand.slice()));
  g.resetTurn();
  g.active=q;
  run(g,g.reply(p,'闪','响应',q));
  assert.equal(p.cargo.length,0);
  assert.equal(p.freedomUsed,false);
});

test('自由的虚拟铁索不能重铸，借刀杀人依次指定持刀者和被杀者',()=>{
  const {g,p,q,r}=table();
  q.gear=[card('青釭剑')];
  run(g,g.freedomTrick(p),req=>{
    if (req.options?.[0]?.freedom) {
      assert.equal(g.plan(p,req.options.find(c=>c.name==='连营')).min,1);
      return req.options.find(c=>c.name==='借势');
    }
    if (req.options?.includes(r)) return r;
    return bot(g,req);
  });
  assert.equal(q.gear.length,0);
  assert.equal(p.hand[0].name,'青釭剑');
  assert.equal(g.discard.length,0);
});

test('船长护伴不能取消自己的延时锦囊、横置或书室翻面，即使有牌可弃',()=>{
  const {g,p,q}=table();
  g.active=q;
  p.hand=[card('闪'),card('闪')];
  const accept=req=>{
    assert.notEqual(req.title,'护伴');
    return req.options?.[0];
  };
  for (const name of ['围城','断粮']) {
    q.hand=[card(name)];
    run(g,g.play(q,q.hand[0],[p]),accept);
  }
  assert.deepEqual(p.delays.map(c=>c.name),['围城','断粮']);
  run(g,g.mass(q,'连营',[p]),accept);
  assert.ok(p.linked);
  g.pile.push({...card('闪'),rank:'K'},card('闪'));
  run(g,g.study(q,p),accept);
  assert.ok(p.faceDown);
  assert.equal(p.hand.length,2);
});

test('船长护伴可取消其他草帽一伙的乐、兵粮和横置，解除连环不触发',()=>{
  const {g,p,q,r}=table();
  g.active=q;
  r.tags=['草帽一伙'];
  p.hand=Array.from({length:3},()=>card('闪'));
  const accept=req=>{
    if (req.type==='pick' && req.p===p && req.title!=='自由') assert.equal(req.title,'护伴');
    return req.options?.[0];
  };
  for (const name of ['围城','断粮']) {
    q.hand=[card(name)];
    run(g,g.play(q,q.hand[0],[r]),accept);
    assert.equal(r.delays.length,0);
    assert.equal(g.discard.at(-1).name,name);
  }
  r.linked=true;
  run(g,g.mass(q,'连营',[r,p]),accept);
  assert.ok(!r.linked && p.linked);
  assert.equal(p.hand.length,1);
  run(g,g.mass(q,'连营',[r]),accept);
  assert.ok(!r.linked);
  assert.ok(p.freedomUsed);
  assert.equal(p.hand.length,1);
  assert.equal(p.used.has('护伴'),false);
  assert.equal(g.log.filter(e=>e.text.includes('发动【护伴】')).length,3);
});

test('护伴取消乔巴的怪物翻面，保留加上限、补牌及怪物状态',()=>{
  const {g,p,q}=table();
  Object.assign(q,generals.find(h=>h.name==='托尼·托尼·乔巴'));
  g.active=q;
  q.rumbleCount=2;
  q.hand=[card('攻')];
  p.gear=[card('青釭剑')];
  run(g,g.takeRumble(q,q.hand[0]),req=>req.options?.[0]);
  assert.equal(p.gear.length,0);
  assert.deepEqual([q.faceDown,q.rumble,q.max,q.hand.length],[false,'怪物',5,5]);
});

test('非船长、非草帽一伙以及没有可弃牌时均不能发动护伴',()=>{
  const {g,p}=table('忠');
  p.hand=[card('闪')];
  assert.equal(g.protectCrew(p,'横置').next().value,false);
  const captain=table();
  captain.r.tags=['草帽一伙'];
  assert.equal(captain.g.protectCrew(captain.r,'翻面').next().value,false);
  captain.p.hand=[card('闪')];
  assert.equal(captain.g.protectCrew(captain.q,'横置').next().value,false);
});

test('自由可只摸牌，选择的锦囊仍可被无懈可击抵消',()=>{
  for (const counter of [false,true]) {
    const {g,p,q}=table();
    p.hand=[card('青釭剑')];
    q.hand=[card('驳令')];
    run(g,g.play(p,p.hand[0],[]),req=>{
      if (req.options?.[0]?.freedom) return counter ? req.options.find(c=>c.name==='整军') : null;
      if (req.type==='reply') return req.options[0];
      return bot(g,req);
    });
    assert.equal(p.hand.length,1);
    assert.equal(p.gear.length,1);
    assert.equal(q.hand.length,counter ? 0 : 1);
    assert.equal(g.discard.length,Number(counter));
  }
});

test('自己使用最后一张无懈可击时，自由插入的五谷结算完恢复原牌池',()=>{
  const {g,p}=table();
  p.hand=[card('驳令')];
  let outer;
  run(g,g.mass(p,'分粮',[]),req=>{
    if (req.type==='reply') {
      outer=g.harvest;
      return req.options[0];
    }
    if (req.options?.[0]?.freedom) return req.options.find(c=>c.name==='分粮');
    return bot(g,req);
  });
  assert.equal(g.harvest,null);
  assert.equal([...outer.values()].filter(Boolean).length,7);
  assert.deepEqual(g.players.map(t=>t.hand.length),[2,2,2,2,2,2,2,2]);
  assert.equal(g.discard.length,2);
});
