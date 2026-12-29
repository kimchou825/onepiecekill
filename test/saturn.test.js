'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,bot}=require('../src/js/game');

const saturn='杰伊戈路西亚·萨坦圣';
const card=(name='闪')=>({name,suit:'♣',rank:'7'});
function table(role='忠',general=saturn) {
  const g=new Game({general,role,random:()=>.42});
  for (const p of g.players) {
    p.hand=[];
    if (!p.id) continue;
    p.skills=[];
    p.hp=p.max=4;
    p.armor=0;
    p.faction=p.id===1?'军':'贼';
  }
  g.room=null;
  g.active=g.players[0];
  g.phase='出牌';
  g.pile=Array.from({length:40},()=>card());
  return [g,...g.players];
}
function run(stream,answer=()=>null) {
  const cues=[];
  let step=stream.next();
  while (!step.done) {
    const r=step.value;
    if (r.cue) cues.push(r.cue);
    step=stream.next(r.type==='event'?undefined:answer(r));
  }
  return cues;
}
function play(g,p,name,targets) {
  const c=card(name);
  p.hand.push(c);
  run(g.play(p,c,targets));
  return c;
}

test('萨坦圣开放选用，广播为衍生技，契约和男爵交易各自入池',()=>{
  const [g,p]=table();
  assert.deepEqual([p.name,p.pack,p.alias,p.faction,p.gender,p.ability,p.hp,p.max],
    [saturn,'噩梦降临','科学防卫武神','政','男','特',3,3]);
  assert.deepEqual(p.tags,['五老星','天龙人','深海契约','人类','能力者']);
  assert.deepEqual(p.skills,['契约','恶梦','革职','牛鬼']);
  assert.deepEqual(p.derived,['广播']);
  assert.ok(!p.broadcast);
  const pool=g.reproductionPool();
  assert.ok(pool.includes('交易') && pool.includes('广播') && !pool.includes('契约'));
});

test('契约在求救失败后取消死亡并回满，可重复，保留牌和状态，不判胜或触发击杀',()=>{
  const [g,p,q]=table('主');
  q.skills=['吞食'];
  const hand=card(),gear=card('诸葛连弩'),delay=card('围城');
  p.hand=[hand];
  p.gear=[gear];
  p.delays=[delay];
  p.faceDown=p.linked=p.broadcast=true;
  for (let i=0;i<2;i++) {
    run(g.damage(p,q,5));
    assert.ok(p.alive && p.faceDown && p.linked && p.broadcast);
    assert.deepEqual([p.hp,p.max,p.deathOrder,p.killedBy,g.winner],[4,4,undefined,undefined,null]);
    assert.deepEqual([p.hand,p.gear,p.delays],[[hand],[gear],[delay]]);
    assert.deepEqual(q.skills,['吞食']);
    assert.equal(q.devourRound,undefined);
  }
  run(g.sealLockedSkills([p]));
  run(g.damage(p,q,4));
  assert.ok(!p.alive);
  assert.equal(g.winner,'反');
});

test('男爵可单独重现契约，取消死亡后仍会因暴食失去它',()=>{
  const [g,p]=table('忠','巴伦大男爵&莉莉康乃馨');
  const pool=g.reproductionPool();
  assert.ok(pool.includes('契约') && !pool.includes('交易'));
  g.random=()=>(pool.indexOf('契约')+.5)/pool.length;
  p.hand=[card()];
  run(g.activate(p,'重现',p),r=>r.options[0]);
  assert.deepEqual(p.acquiredSkills,['契约']);
  const revival=run(g.loseHp(p,4,'测试'));
  assert.ok(p.alive && p.hp===p.max);
  assert.ok(revival.some(c=>c.kind==='recover' && c.label==='契约'));
  assert.ok(!revival.some(c=>c.label==='交易'));
  g.round++;
  run(g.gluttony(p));
  assert.deepEqual(p.acquiredSkills,[]);
  assert.equal(p.hand.length,1);
  assert.ok(p.skills.includes('交易'));
  const trade=run(g.turn(p),r=>{
    if (r.title==='交易') return '发动';
    if (r.type==='discard') return p.hand.slice(0,r.count);
  });
  assert.ok(trade.some(c=>c.kind==='status' && c.label==='交易' && c.amount===4));
  assert.ok(!trade.some(c=>c.label==='契约'));
});

test('革职等杀结算后才授予标记和技能，按存活势力数摸牌，不再出牌、弃牌或结算结束技',()=>{
  const [g,p,q]=table();
  const dead=g.players.find(t=>t!==p && t!==q && t!==g.lord);
  dead.alive=false;
  dead.faction='幻';
  const slash=card('攻'),dodge=card();
  p.hand=[dodge];
  q.hand=[slash];
  q.skills=['屹立'];
  const steps=[];
  run(g.turn(q),r=>{
    steps.push(r.type);
    if (r.type==='play' && steps.length===1) return {card:slash,targets:[p]};
    assert.equal(r.need,'闪');
    assert.ok(!q.broadcast && !q.skills.includes('广播'));
    assert.equal(q.hand.length,2);
    return dodge;
  });
  assert.deepEqual(steps,['play','reply']);
  assert.ok(g.discard.includes(slash) && g.discard.includes(dodge));
  assert.deepEqual([p.hp,p.hand.length,q.hp,q.hand.length],[3,0,4,5]);
  assert.ok(!p.broadcast && q.broadcast && q.skills.includes('广播'));
  let played=false;
  run(g.turn(q),r=>{
    if (r.type==='play') played=true;
    if (r.type==='discard') return q.hand.slice(0,r.count);
  });
  assert.ok(played);
  assert.equal(q.hp,3);
});

test('革职不取消锦囊和延时锦囊，已有广播的角色再次指定萨坦圣仍受革职且不重复获技',()=>{
  const [g,p,q]=table();
  g.active=q;
  const duel=play(g,q,'单挑',[p]);
  assert.equal(p.hp,2);
  assert.ok(g.discard.includes(duel));
  assert.ok(q.broadcast && !p.broadcast);
  assert.equal(q.hand.length,3);
  g.resetTurn();
  const delay=play(g,q,'围城',[p]);
  assert.deepEqual(p.delays,[delay]);
  assert.ok(p.broadcast && !p.skills.includes('广播'));
  assert.deepEqual([p.hand.length,q.hand.length,q.skills],[1,6,['广播']]);
});

test('借刀令回合外角色对萨坦圣使用杀，仅该角色遭革职，借刀者可继续出牌',()=>{
  const [g,p,q,t]=table();
  const trick=card('借势'),slash=card('攻'),weapon=card('诸葛连弩');
  q.gear=[weapon];
  q.hand=[slash];
  t.hand=[trick];
  let plays=0;
  run(g.turn(t),r=>{
    if (r.type==='play' && ++plays===1) return {card:trick,targets:[q,p]};
    if (r.type==='reply' && r.p===q) return slash;
  });
  assert.equal(plays,2);
  assert.equal(p.hp,2);
  assert.ok(q.broadcast && !t.broadcast && !t.skills.includes('广播'));
  assert.deepEqual([q.hand.length,q.gear,t.hand.length],[3,[weapon],2]);
});

test('他人用桃救回萨坦圣也触发革职，自救不触发，救回后无需契约',()=>{
  for (const self of [false,true]) {
    const [g,p,q]=table();
    const rescuer=self?p:q;
    const peach=card('药');
    rescuer.hand=[peach];
    p.hp=1;
    run(g.loseHp(p,1,'测试'),r=>r.type==='reply'?peach:null);
    assert.ok(g.discard.includes(peach));
    assert.equal(p.hp,1);
    assert.equal(rescuer.skills.includes('广播'),!self);
    assert.equal(rescuer.hand.length,self?0:3);
  }
});

test('生命归还改在指定时先封锁革职和契约，致命伤害可以直接击杀萨坦圣',()=>{
  const [g,p,q]=table();
  g.active=q;
  q.skills=['归还'];
  p.hp=1;
  play(g,q,'生命归还',[]);
  play(g,q,'攻',[p]);
  assert.ok(!p.alive && !q.broadcast && !q.skills.includes('广播'));
  assert.equal(p.killedBy,q.id);
});

test('多目标牌、重铸和指定角色的技能不触发革职或广播',()=>{
  const [g,p,q,t]=table();
  g.active=q;
  q.skills=['广播','镜镜'];
  play(g,q,'连营',[p,t]);
  assert.ok(p.linked && t.linked);
  play(g,q,'连营',[]);
  assert.equal(q.hand.length,1);
  run(g.activate(q,'镜镜',p),r=>r.options[0]);
  assert.ok(p.mirror);
  assert.ok(g.living.every(x=>!x.broadcast && !x.hand.length));
});

test('广播只给没有标记的唯一目标摸一张并加标记，不转授技能，也可指定自己',()=>{
  const [g,,q,t]=table();
  q.skills=['广播'];
  g.active=q;
  play(g,q,'连营',[t]);
  play(g,q,'连营',[t]);
  assert.ok(t.broadcast && !t.skills.includes('广播'));
  assert.equal(t.hand.length,1);
  play(g,q,'整军',[]);
  assert.ok(q.broadcast);
  assert.equal(q.hand.length,3);
});

test('广播在指定目标时摸不到牌而判平，正在结算的实体牌仍进入弃牌堆且只进入一次',()=>{
  for (const name of ['攻','单挑','围城','青釭剑']) {
    const [g,p]=table();
    const q=g.lord,used=card(name);
    q.skills=['广播'];
    q.gear=[card('麒麟弓')];
    g.pile=[used,card()];
    run(g.run(),r=>{
      assert.equal(r.type,'play');
      assert.equal(r.p,q);
      return {card:used,targets:name==='青釭剑'?[]:[p]};
    });
    assert.equal(g.winner,'平局');
    assert.deepEqual(g.discard,[used]);
    assert.ok(!p.broadcast && !q.broadcast);
  }
});

test('最后一人因革职或广播获得标记时，萨坦圣先失去契约，随后失去体力且不重复扣减',()=>{
  for (const via of ['革职','广播']) {
    const [g,p,q,t]=table();
    g.active=q;
    const last=via==='革职'?q:t;
    for (const x of g.living) if (x!==p && x!==last) x.broadcast=true;
    if (via==='广播') q.skills=['广播'];
    play(g,q,'连营',[via==='革职'?p:t]);
    assert.ok(last.broadcast && !p.broadcast && !p.skills.includes('契约'));
    assert.equal(p.hp,2);
    g.resetTurn();
    play(g,q,'连营',[p]);
    assert.equal(p.hp,2);
  }
});

test('最后一名无广播的其他角色死亡也会令契约消失，一体力的萨坦圣因此可以阵亡',()=>{
  const [g,p,q]=table('主');
  for (const x of g.living) if (x!==p && x!==q) x.broadcast=true;
  p.hp=1;
  run(g.die(q,null));
  assert.ok(!p.skills.includes('契约') && !p.alive);
  assert.equal(g.winner,'反');
});

test('恶梦只弃手牌，可取消、可多次发动，仅移去他人的标记，牌堆无毒时不从弃牌堆取',()=>{
  const [g,p,q,t]=table();
  p.broadcast=q.broadcast=t.broadcast=true;
  q.skills=['广播'];
  p.gear=[card('青釭剑')];
  const discarded=card('毒'),poison=card('毒'),top=card();
  g.discard=[discarded];
  g.pile=[poison,top];
  const targets=()=>g.skillTargets(p,'恶梦');
  assert.deepEqual(targets(),[]);
  const a=card(),b=card();
  p.hand=[a,b];
  assert.deepEqual(targets(),[q,t]);
  run(g.activate(p,'恶梦',q),r=>{
    assert.deepEqual(r.options,[a,b]);
    return null;
  });
  assert.ok(q.broadcast && p.hand.length===2);
  run(g.activate(p,'恶梦',q),()=>a);
  assert.ok(!q.broadcast && q.skills.includes('广播'));
  assert.equal(q.hand[0],poison);
  assert.deepEqual(g.pile,[top]);
  assert.deepEqual(targets(),[t]);
  run(g.activate(p,'恶梦',t),()=>b);
  assert.ok(!t.broadcast && !t.hand.length && !p.hand.length);
  assert.deepEqual(g.discard,[discarded,a,b]);
});

test('人机用毒支付恶梦，契约即将失效时也愿意弃酒，保留桃和闪',()=>{
  for (const name of ['毒','酒']) {
    const [g,p]=table('反');
    const q=g.lord,cost=card(name),peach=card('药'),dodge=card(),poison=card('毒');
    p.hand=[peach,cost,dodge];
    g.pile.push(poison);
    q.broadcast=true;
    if (name==='酒') {
      const last=g.living.find(t=>t!==p && t!==q);
      for (const t of g.living) if (t!==p && t!==last) t.broadcast=true;
    }
    const action=bot(g,{type:'play',p});
    assert.equal(action?.skill,'恶梦');
    assert.equal(action.target,q);
    run(g.activate(p,action.skill,action.target),r=>bot(g,r));
    assert.ok(!q.broadcast && q.hand[0]===poison);
    assert.deepEqual(p.hand,[peach,dodge]);
    assert.deepEqual(g.discard,[cost]);
    assert.equal(p.hp,3);
  }
});

test('牛鬼免疫公开弃毒与引蜂衣加重的体力流失，不豁免残生的毒标记，封锁后照常失血',()=>{
  const [g,p]=table();
  p.hp=2;
  p.gear=[card('引蜂衣')];
  p.hand=[card('毒'),card('毒')];
  run(g.drop(p,p.hand.slice()));
  assert.equal(p.hp,2);
  p.hp=3;
  p.skills=p.skills.concat('残生');
  p.poisonMarks=1;
  run(g.turn(p));
  assert.equal(p.hp,2);
  run(g.sealLockedSkills([p]));
  p.gear=[];
  const poison=card('毒');
  p.hand.push(poison);
  run(g.drop(p,[poison]));
  assert.equal(p.hp,1);
});
