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
  assert.deepEqual(p.tags,['五老星','天龙人','深深海契约','人类','能力者']);
  assert.deepEqual(p.skills,['契约','恶梦','革职','牛鬼']);
  assert.deepEqual(p.derived,['广播']);
  assert.ok(!p.broadcast);
  const pool=g.reproductionPool();
  assert.ok(pool.includes('交易') && pool.includes('广播') && !pool.includes('契约'));
});

test('非霸王色来源令萨坦圣濒死时，契约在求救前回满，可重复，保留牌和状态，不判胜或触发击杀',()=>{
  const [g,p,q]=table('主');
  q.name='佩德洛';
  q.skills=['吞食'];
  const hand=card(),gear=card('诸葛连弩'),delay=card('围城');
  const peach=card('药');
  p.hand=[hand,peach];
  p.gear=[gear];
  p.delays=[delay];
  p.faceDown=p.linked=p.broadcast=true;
  for (let i=0;i<2;i++) {
    const cues=run(g.damage(p,q,5),r=>assert.fail('契约应先于求救结算：'+r.type));
    assert.equal(cues.filter(c=>c.skill==='契约' && c.kind==='recover').length,1);
    assert.ok(p.alive && p.faceDown && p.linked && p.broadcast);
    assert.deepEqual([p.hp,p.max,p.deathOrder,p.killedBy,g.winner],[4,4,undefined,undefined,null]);
    assert.deepEqual([p.hand,p.gear,p.delays],[[hand,peach],[gear],[delay]]);
    assert.deepEqual(q.skills,['吞食']);
    assert.equal(q.devourRound,undefined);
  }
  run(g.sealLockedSkills([p]));
  run(g.damage(p,q,4));
  assert.ok(!p.alive);
  assert.equal(g.winner,'反');
});

test('无来源伤害和体力流失均触发契约，直接死亡跳过濒死',()=>{
  const [g,p]=table('主');
  g.active=p;
  for (const stream of [g.damage(p,null,5,'雷'),g.loseHp(p,5,'测试')]) {
    const cues=run(stream);
    assert.ok(cues.some(c=>c.skill==='契约'));
    assert.ok(p.alive && p.hp===p.max);
  }
  run(g.die(p,null));
  assert.ok(!p.alive);
});

test('霸王色来源阻止本次契约，求救失败后正常记录击杀',()=>{
  const [g,p,q]=table('主');
  q.name='噩梦路飞';
  const cues=run(g.damage(p,q,p.hp));
  assert.ok(!cues.some(c=>c.skill==='契约'));
  assert.ok(!p.alive);
  assert.equal(p.killedBy,q.id);
  assert.equal(g.winner,'反');
});

test('霸王色来源令船长濒死时忠臣人机会用桃救援，后续契约仍能触发',()=>{
  const [g,p,q]=table('主');
  const ally=g.players.find(t=>t.role==='忠');
  const peach=card('药');
  q.name='蒙奇·D·路飞【五档】';
  ally.hand=[peach];
  g.phase='判定';
  run(g.damage(p,q,p.hp),r=>bot(g,r));
  assert.ok(p.alive && p.hp===1 && g.discard.includes(peach));
  assert.ok(p.skills.includes('契约'));
  run(g.damage(p,ally,1));
  assert.equal(p.hp,p.max);
});

test('男爵可单独重现契约，濒死回满后仍会因暴食失去它',()=>{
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

test('革职在杀结算后授予广播，两名政角色存活时摸三张且手牌上限加三，仍弃牌并结算结束技',()=>{
  const [g,p,q]=table();
  const dead=g.players.find(t=>t!==p && t!==q && t!==g.lord);
  dead.alive=false;
  dead.faction=q.faction='政';
  const slash=card('攻'),dodge=card();
  p.hand=[dodge];
  q.hand=[slash,card(),card(),card(),card()];
  q.skills=['屹立'];
  const steps=[];
  run(g.turn(q),r=>{
    steps.push(r.type);
    if (r.type==='play' && steps.length===1) return {card:slash,targets:[p]};
    if (r.type==='discard') {
      assert.ok(q.broadcast && q.skills.includes('广播'));
      assert.deepEqual([q.hand.length,g.handLimit(q),r.count],[9,7,2]);
      return q.hand.slice(0,r.count);
    }
    assert.equal(r.need,'闪');
    assert.ok(!q.broadcast && !q.skills.includes('广播'));
    assert.deepEqual([q.hand.length,g.handLimit(q)],[6,4]);
    return dodge;
  });
  assert.deepEqual(steps,['play','reply','discard']);
  assert.ok(g.discard.includes(slash) && g.discard.includes(dodge));
  assert.deepEqual([p.hp,p.hand.length,q.hp,q.hand.length,g.handLimit(q)],[3,0,3,9,3]);
  assert.ok(!p.broadcast);
});

test('革职只结束当前出牌阶段，笑颜仍结算，额外出牌阶段可以再次触发且上限累加',()=>{
  const [g,p,q]=table();
  q.hp=2;
  q.skills=['笑颜'];
  q.delays=[card('断粮')];
  g.pile.push({...card(),suit:'♥'});
  g.offerExtraPlay=function*(){return true;};
  const a=card('连营'),b=card('连营');
  q.hand=[a,b,card(),card(),card(),card()];
  const phases=[];
  run(g.turn(q),r=>{
    if (r.type==='play') {
      assert.ok(phases.length<2);
      phases.push([g.extraPlay,q.hp,g.handLimit(q)]);
      return {card:g.extraPlay?b:a,targets:[p]};
    }
    if (r.type==='discard') {
      assert.deepEqual([q.hp,q.hand.length,g.handLimit(q),r.count],[2,8,6,2]);
      return q.hand.slice(0,r.count);
    }
  });
  assert.deepEqual(phases,[[false,4,4],[true,4,6]]);
  assert.deepEqual([q.hp,q.hand.length,g.handLimit(q)],[2,6,2]);
});

test('革职不取消锦囊和延时锦囊，已有广播的角色再次指定萨坦圣仍受革职且不重复获技',()=>{
  const [g,p,q]=table();
  g.active=q;
  const duel=play(g,q,'单挑',[p]);
  assert.equal(p.hp,2);
  assert.ok(g.discard.includes(duel));
  assert.ok(q.broadcast && !p.broadcast);
  assert.deepEqual([q.hand.length,g.handLimit(q)],[2,6]);
  g.resetTurn();
  g.players[2].faction='政';
  q.escapeBonus=2;
  const delay=play(g,q,'围城',[p]);
  assert.deepEqual(p.delays,[delay]);
  assert.ok(p.broadcast && !p.skills.includes('广播'));
  assert.deepEqual([p.hand.length,q.hand.length,q.skills,g.handLimit(q)],[1,5,['广播'],9]);
});

test('场上没有政势力时革职仍结束出牌阶段并授予广播，摸一张牌且手牌上限加一',()=>{
  const [g,p,q]=table();
  g.active=q;
  p.faction='贼';
  play(g,q,'连营',[p]);
  assert.ok(p.linked && q.broadcast && q.skills.includes('广播') && g.playEnded);
  assert.deepEqual([q.hand.length,g.handLimit(q)],[1,5]);
});

test('青龙偃月刀追杀补齐最后一枚广播后，前一张杀已经触发的革职仍结算',()=>{
  const [g,p,q]=table();
  g.active=q;
  for (const t of g.living) if (t!==p && t!==q) t.broadcast=true;
  const first=card('攻'),second=card('攻'),dodge=card();
  p.hand=[dodge];
  q.hand=[first,second];
  q.gear=[card('青龙偃月刀')];
  run(g.play(q,first,[p]),r=>r.need==='闪'?dodge:r.need==='攻'?second:null);
  assert.ok(q.broadcast && !p.broadcast);
  assert.deepEqual(p.skills,['恶梦','牛鬼']);
  assert.deepEqual([p.hp,q.hand.length,g.handLimit(q),q.skills],[2,4,8,['广播']]);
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
    if (r.type==='play') assert.deepEqual([g.handLimit(q),g.handLimit(t)],[6,4]);
  });
  assert.equal(plays,2);
  assert.equal(p.hp,2);
  assert.ok(q.broadcast && !t.broadcast && !t.skills.includes('广播'));
  assert.deepEqual([q.hand.length,q.gear,t.hand.length,g.handLimit(q)],[2,[weapon],2,4]);
});

test('判定阶段因霸王色来源濒死，用桃救回萨坦圣也触发革职，不会结束阶段或回合，自救不触发',()=>{
  for (const self of [false,true]) {
    const [g,p,q,source]=table();
    source.name='战国';
    const rescuer=self?p:q;
    g.active=rescuer;
    g.phase='判定';
    const peach=card('药');
    rescuer.hand=[peach];
    p.hp=1;
    run(g.damage(p,source,1),r=>r.type==='reply'?peach:null);
    assert.ok(g.discard.includes(peach));
    assert.equal(p.hp,1);
    assert.equal(rescuer.skills.includes('广播'),!self);
    assert.deepEqual([rescuer.hand.length,g.handLimit(rescuer)],self?[0,1]:[2,6]);
    assert.ok(!g.playEnded && g.turnContinues(rescuer));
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

test('广播无毒可取时仍给没有标记的唯一目标摸一张并加标记，不转授技能，也可指定自己',()=>{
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

test('广播先摸后取毒，摸到的毒可转交，额外取得的毒不能立即转交，再指定同一目标不重复',()=>{
  const [g,,q,t,u]=table();
  g.active=q;
  q.skills=['广播'];
  const use=card('连营'),draw=card('毒'),extra=card('毒'),discarded=card('毒');
  q.hand=[use];
  g.pile=[extra,card(),draw];
  g.discard=[discarded];
  let offers=0;
  run(g.play(q,use,[t]),r=>{
    assert.equal(r.title,'摸到毒');
    assert.ok(r.p===t && !t.broadcast && t.hand.length===1 && t.hand[0]===draw);
    offers++;
    return u;
  });
  assert.equal(offers,1);
  assert.equal(u.hand[0],draw);
  assert.ok(t.broadcast && t.hand[0]===extra && g.discard.includes(discarded));
  play(g,q,'连营',[t]);
  assert.equal(t.hand.length,1);
  assert.equal(g.pile.length,1);
  assert.ok(g.discard.includes(discarded));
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

test('最后一人因革职或广播获得标记时，同时失去契约和革职，体力不变，之后不再触发革职',()=>{
  for (const via of ['革职','广播']) {
    const [g,p,q,t]=table();
    g.active=q;
    const last=via==='革职'?q:t;
    for (const x of g.living) if (x!==p && x!==last) x.broadcast=true;
    if (via==='广播') q.skills=['广播'];
    play(g,q,'连营',[via==='革职'?p:t]);
    assert.ok(last.broadcast && !p.broadcast && q.skills.includes('广播'));
    assert.deepEqual(p.skills,['恶梦','牛鬼']);
    assert.equal(p.hp,3);
    if (via==='革职') assert.deepEqual([q.hand.length,g.handLimit(q)],[2,6]);
    g.resetTurn();
    g.active=p;
    p.hand=[card()];
    run(g.activate(p,'恶梦',q),r=>r.options[0]);
    assert.ok(!q.broadcast && !q.skills.includes('广播'));
    const n=q.hand.length;
    g.active=q;
    play(g,q,'连营',[p]);
    assert.ok(!q.broadcast && !q.skills.includes('广播') && !g.playEnded);
    assert.equal(q.hand.length,n);
    assert.deepEqual(p.skills,['恶梦','牛鬼']);
  }
});

test('最后一名无广播的其他角色死亡也会令两技消失，一体力仍可存活，后续致命伤害可击杀',()=>{
  const [g,p,q]=table('主');
  for (const x of g.living) if (x!==p && x!==q) x.broadcast=true;
  p.hp=1;
  run(g.die(q,null));
  assert.ok(p.alive && p.hp===1 && !g.winner);
  assert.deepEqual(p.skills,['恶梦','牛鬼']);
  run(g.loseHp(p,1,'测试'));
  assert.ok(!p.alive);
  assert.equal(g.winner,'反');
});

test('恶梦可取消、可多次发动，移除标记和技能，牌堆优先，其次可取刚弃置并转为毒的牌',()=>{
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
  assert.ok(!q.broadcast && !q.skills.includes('广播'));
  assert.equal(q.hand[0],poison);
  assert.deepEqual(g.pile,[top]);
  assert.deepEqual(targets(),[t]);
  run(g.activate(p,'恶梦',t),()=>b);
  assert.ok(!t.broadcast && !p.hand.length);
  assert.equal(t.hand[0],b);
  assert.equal(b.name,'毒');
  assert.deepEqual(g.discard,[discarded,a]);
  run(g.drop(t,[b]));
  assert.equal(t.hp,3);
});

test('没有牛鬼时恶梦仍可取弃牌堆的毒，无毒可取也移除广播标记和技能',()=>{
  const [g,p,q,t]=table();
  p.skills=['恶梦'];
  const poison=card('毒');
  g.discard=[poison];
  p.hand=[card(),card()];
  for (const target of [q,t]) {
    target.broadcast=true;
    target.skills=['广播'];
    run(g.activate(p,'恶梦',target),r=>r.options[0]);
    assert.ok(!target.broadcast && !target.skills.includes('广播'));
  }
  assert.equal(q.hand[0],poison);
  assert.equal(t.hand.length,0);
});

test('契约即将失效时人机愿意弃酒发动恶梦，保留桃和闪',()=>{
  const [g,p]=table('反');
  const q=g.lord,cost=card('酒'),peach=card('药'),dodge=card(),poison=card('毒');
  p.hand=[peach,cost,dodge];
  g.pile.push(poison);
  const last=g.living.find(t=>t!==p && t!==q);
  for (const t of g.living) if (t!==p && t!==last) t.broadcast=true;
  const action=bot(g,{type:'play',p});
  assert.equal(action?.skill,'恶梦');
  assert.equal(action.target,q);
  run(g.activate(p,action.skill,action.target),r=>bot(g,r));
  assert.ok(!q.broadcast && q.hand[0]===poison);
  assert.deepEqual(p.hand,[peach,dodge]);
  assert.deepEqual(g.discard,[cost]);
  assert.equal(p.hp,3);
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

test('牛鬼出牌阶段可多次重铸手牌中的毒，保留赠予选项，不触发广播或消耗生命归还',()=>{
  const [g,p,q]=table();
  p.skills=p.skills.concat('广播');
  p.lifeReturn='普通';
  const a={...card('毒'),gift:true},b=card('毒'),c=card('毒'),d=card();
  p.hand=[a,b,d];
  p.cargo=[c];
  assert.ok(g.modes(p,a).includes('赠予'));
  assert.ok(!g.modes(p,c).includes('牛鬼') && !g.modes(p,d).includes('牛鬼'));
  g.active=q;
  assert.ok(!g.modes(p,a).includes('牛鬼'));
  g.active=p;
  g.phase='弃牌';
  assert.ok(!g.modes(p,a).includes('牛鬼'));
  g.phase='出牌';
  for (const poison of [a,b]) {
    assert.ok(g.modes(p,poison).includes('牛鬼'));
    const plan=g.plan(p,poison,'牛鬼');
    assert.deepEqual([plan.min,plan.max],[0,0]);
    run(g.play(p,poison,[],'牛鬼'));
    assert.equal(p.hand.length,3);
  }
  assert.deepEqual([p.lifeReturn,p.broadcast,p.hp],['普通',false,3]);
  assert.deepEqual(g.discard,[a,b]);
  assert.deepEqual(p.cargo,[c]);
});

test('牛鬼只转换弃牌阶段外自己因弃置失去的牌，使用、打出、重铸和拆别人的牌均不转',()=>{
  const [g,p,q]=table();
  const a=card(),b=card('酒'),c=card('连营'),d=card(),e=card('药'),f=card();
  p.hand=[a,b,c,d,f];
  q.hand=[e];
  g.phase='弃牌';
  run(g.drop(p,[a]));
  g.phase='出牌';
  run(g.play(p,b,[]));
  run(g.play(p,c,[]));
  run(g.drop(p,[d],{by:q}));
  run(g.drop(q,[e],{by:p}));
  g.active=q;
  const slash=card('攻');
  q.hand=[slash];
  run(g.play(q,slash,[p]),r=>r.need==='闪'?f:null);
  assert.deepEqual([a,b,c,d,e,f].map(x=>x.name),['闪','酒','连营','毒','药','闪']);
  assert.ok(g.discard.includes(f) && g.discard.includes(e) && p.hp===p.max);
});

test('过河拆桥只让萨坦圣被拆的牌化毒，手牌、装备和判定牌均按失牌者判断',()=>{
  for (const [zone,name] of [['hand','药'],['gear','诸葛连弩'],['delays','围城']]) {
    for (const targetIsSaturn of [true,false]) {
      const [g,p,q]=table();
      const [user,target]=targetIsSaturn ? [q,p] : [p,q];
      const trick=card('拆营'), lost=card(name);
      g.active=user;
      user.hand=[trick];
      target[zone]=[lost];
      const cues=run(g.play(user,trick,[target]),r=>r.type==='take' ? (zone==='hand' ? {handIndex:0} : lost) : null);
      assert.ok(g.discard.includes(lost) && g.discard.includes(trick));
      assert.equal(trick.name,'拆营');
      assert.equal(lost.name,targetIsSaturn ? '毒' : name);
      assert.deepEqual(cues.filter(c=>c.venomCount).map(c=>c.venomCount),targetIsSaturn ? [1] : []);
      assert.deepEqual(cues.filter(c=>c.venomOwner!=null).map(c=>c.venomOwner),targetIsSaturn ? [p.id] : []);
    }
  }
});

test('牛鬼回合外弃装备仍结算失去装备效果，转成的毒可由广播从弃牌堆取得',()=>{
  const [g,p,q,t]=table();
  g.active=q;
  q.skills=['广播'];
  p.hp=2;
  const armor=card('白银狮子');
  p.gear=[armor];
  run(g.drop(p,[armor]));
  assert.equal(p.hp,p.max);
  assert.equal(armor.name,'毒');
  play(g,q,'连营',[t]);
  assert.ok(t.broadcast && t.hand.includes(armor));
  assert.ok(!g.discard.includes(armor));
});

test('洗牌、转手、契约回满体力和失去契约都保留转毒，真正死亡才还原各区实体牌',()=>{
  const [g,p,q]=table();
  const a={...card('酒'),gift:true},b=card('攻'),c=card('药'),d=card('毒');
  p.hand=[a,b,c,d];
  run(g.drop(p,[a]));
  g.pile=[];
  assert.equal(g.top(),a);
  q.hand.push(a);
  run(g.drop(p,[b,c,d]));
  g.pile.push(g.discard.pop(),g.discard.pop());
  run(g.loseHp(p,3,'测试'));
  assert.ok(p.alive && p.hp===p.max);
  for (const t of g.living) if (t!==p) t.broadcast=true;
  run(g.checkBroadcast());
  assert.ok(!p.skills.includes('契约') && [a,b,c,d].every(x=>x.name==='毒'));
  assert.deepEqual([a.suit,a.rank,a.gift],['♣','7',true]);
  run(g.loseHp(p,3,'测试'));
  assert.ok(!p.alive);
  assert.deepEqual([q.hand[0].name,g.discard[0].name,g.pile[1].name,g.pile[0].name],['酒','攻','药','毒']);
});

test('不同对局中的同一张实体牌不会共享牛鬼转化',()=>{
  const make=()=>new Game({general:saturn,role:'忠',random:()=>.42});
  const a=make(),b=make(),p=a.players[0];
  const c=p.hand.find(x=>x.name!=='毒'),name=c.name;
  a.phase='出牌';
  run(a.drop(p,[c]));
  assert.equal(c.name,'毒');
  assert.equal(b.players[0].hand.find(x=>x.id===c.id).name,name);
});

test('牛鬼人机保留摸到的毒并优先重铸，短牌堆重摸同一张不循环',()=>{
  const [g,p]=table();
  const poison=card('毒');
  g.pile=[poison];
  run(g.drawCards(p,1),r=>bot(g,r));
  assert.equal(p.hand[0],poison);
  g.discard=[card()];
  const action=bot(g,{type:'play',p});
  assert.ok(action.card===poison && action.mode==='牛鬼');
  g.discard=[];
  run(g.play(p,poison,action.targets,action.mode),r=>r.title==='摸到毒'?null:bot(g,r));
  assert.equal(p.hand[0],poison);
  g.discard=[card()];
  assert.notEqual(bot(g,{type:'play',p})?.mode,'牛鬼');
});

test('持有广播的反贼人机在只缺一枚标记或手牌达到十张时优先改打未标记的敌人',()=>{
  const [g,p]=table('主');
  const q=g.players.find(t=>t.role==='反'),t=g.players.find(u=>u!==p && u!==q);
  g.active=q;
  q.skills=['广播'];
  q.broadcast=true;
  for (const x of g.players) if (x!==p) x.support=-4;
  t.support=4;
  q.hand=[card('单挑'),...Array.from({length:8},()=>card())];
  const target=()=>bot(g,{type:'play',p:q}).targets[0];
  assert.equal(target(),p);
  q.hand.push(card());
  assert.equal(target(),t);
  q.hand.pop();
  for (const x of g.players) if (x!==p && x!==t) x.broadcast=true;
  assert.equal(target(),t);
  q.name='噩梦路飞';
  assert.equal(target(),p,'有霸王色时无需绕开船长来破除契约');
  q.name='宾兹';
  t.support=-4;
  assert.equal(target(),p);
});

test('木牛流马存牌达到体力上限两倍时人机不再主动存牌，真人仍可操作',()=>{
  const [g,,p]=table();
  g.active=p;
  p.gear=[card('木牛流马')];
  p.hand=[card()];
  p.cargo=Array.from({length:2*p.max-1},()=>card());
  assert.equal(bot(g,{type:'play',p})?.mode,'木牛流马');
  p.cargo.push(card());
  assert.notEqual(bot(g,{type:'play',p})?.mode,'木牛流马');
  assert.ok(g.modes(p,p.hand[0]).includes('木牛流马'));
});

test('牛鬼弃置的木牛和存牌按当时牌面回放，阵亡还原不改记录，暗牌不暴露牌号',()=>{
  for (const hidden of [false,true]) {
    const [g,p,q]=table();
    const ox=g.cardsById.find(c=>c.name==='木牛流马'),cargo=g.cardsById.find(c=>c.name==='攻');
    p.gear=[ox];
    p.cargo=[cargo];
    if (hidden) {
      g.active=q;
      g.silence={owner:q,group:[q]};
    }
    run(g.drop(p,[ox]));
    const entries=g.log.filter(e=>e.discardIds);
    assert.equal(entries.length,2);
    assert.deepEqual([ox.name,cargo.name],['毒','毒']);
    assert.ok(!p.cargo.length);
    p.skills=[];
    run(g.die(p,q));
    assert.deepEqual([ox.name,cargo.name],['木牛流马','攻']);
    for (const [i,c] of [ox,cargo].entries()) {
      assert.deepEqual(entries[i].discardIds,[hidden ? null : c.id]);
      assert.deepEqual(entries[i].poisonedIds,hidden ? undefined : [c.id]);
    }
  }
});

test('革职动画区分上限增量和技能失效，广播提供实际发送者',()=>{
  const [g,p,q,t]=table();
  q.faction='政';
  const dismiss=run(g.dismiss(q,p)).find(c=>c.label==='革职');
  assert.equal(dismiss.amount,3);
  assert.equal(dismiss.lostSkills,undefined);
  for (const u of g.living) if (u!==p && u!==t) u.broadcast=true;
  const cues=run(g.designateCard(q,[t]));
  assert.equal(cues.find(c=>c.label==='广播').sender,q.id);
  const broken=cues.find(c=>c.label==='革职');
  assert.deepEqual(broken.lostSkills,['契约','革职']);
  assert.equal(broken.amount,undefined);
});

test('恶梦只断讯一次，保留牛鬼化毒和弃牌堆得毒的动画顺序',()=>{
  const [g,p,q]=table();
  const cost=card();
  p.hand=[cost];
  q.skills=['广播'];
  q.broadcast=true;
  const cues=run(g.activate(p,'恶梦',q),()=>cost);
  assert.equal(cues[0].venomOwner,p.id);
  assert.equal(cues[0].venomCount,1);
  const nightmare=cues.filter(c=>c.label==='恶梦');
  assert.deepEqual(nightmare.map(c=>c.lostSkills),[['广播'],undefined]);
  assert.equal(cues.at(-1).label,'恶梦得毒');
  assert.equal(cues.at(-1).fromDiscard,true);
  assert.equal(q.hand[0],cost);
});

test('牛鬼化毒跟随失牌者，公开弃毒只免疫，暗牌不提示转化',()=>{
  const [g,p,q]=table();
  const a=card(),b=card('毒'),c=card('药');
  q.hand=[a];
  p.hand=[b,c];
  const other=run(g.drop(q,[a],{by:p}));
  assert.equal(other[0].from,q.id);
  assert.equal(other[0].venomOwner,undefined);
  assert.equal(other[0].venomCount,undefined);
  const immune=run(g.drop(p,[b]));
  assert.equal(immune.length,1);
  assert.ok(immune[0].immune && immune[0].venomOwner==null);
  g.active=q;
  g.silence={owner:q,group:[q]};
  const hidden=run(g.drop(p,[c],{by:q}));
  assert.equal(c.name,'毒');
  assert.ok(hidden.every(c=>c.venomOwner==null && !c.immune));
});

test('牛鬼的飞牌毒印仅计入本次公开转化的牌',()=>{
  const [g,p]=table();
  const list=[card(),card('毒'),card('药'),card('攻')];
  g.concealed.set(list[2],[]);
  const [cue]=run(g.discardCards(list,p));
  assert.equal(cue.count,4);
  assert.equal(cue.venomCount,2);
  assert.ok(list.every(c=>c.name==='毒'));
  p.hand=g.discard.splice(0);
  p.hand.push(card());
  const again=run(g.drop(p,[...p.hand],{message:'弃置手牌'})).find(c=>c.kind==='move');
  assert.equal(again.venomCount,1);
});
