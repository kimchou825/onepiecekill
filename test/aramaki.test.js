'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,bot}=require('../src/js/game');

const card=(name='闪',suit='♣')=>({name,suit,rank:'7'});
const game=()=>new Game({general:'荒牧',role:'忠',random:()=>.42});
function table(...buds) {
  const g=game(), [p]=g.players;
  for (const t of g.players) {
    t.hand=[];
    if (t!==p) { t.skills=[]; t.hp=t.max=4; t.armor=0; }
  }
  g.active=p;
  g.phase='摸牌';
  g.pile=Array.from({length:20},()=>card()).concat(buds.reverse());
  if (buds.length) g.draw(p,buds.length);
  g.phase='出牌';
  return [g,...g.players];
}
function run(stream,answer=()=>null) {
  let step=stream.next();
  while (!step.done) step=stream.next(step.value.type==='event' ? undefined : answer(step.value));
  return step.value;
}

test('光合只标记自己摸牌阶段摸到的实体牌，不影响起手、额外获得或其他对局',()=>{
  const g=game(), [p,q]=g.players;
  assert.equal(p.hand.length,4);
  assert.ok(p.hand.every(c=>!g.hasBud(c)));
  g.active=p;
  g.phase='摸牌';
  const top=g.pile.find(c=>c.name==='闪');
  g.pile=[card(),card(),card(),top];
  run(g.drawCards(p,1));
  assert.ok(!game().hasBud(top));
  assert.ok(g.hasBud(top));
  const gift=q.hand[0];
  run(g.giveCard(q,p,gift,'魅惑'));
  assert.ok(!g.hasBud(gift));
  g.active=q;
  run(g.drawCards(p,1));
  assert.ok(!g.hasBud(p.hand.at(-1)));
  g.active=p;
  g.phase='出牌';
  run(g.drawCards(p,1));
  assert.ok(!g.hasBud(p.hand.at(-1)));
});

test('光合特效跟随摸牌阶段的新芽，再生特效只标记回收芽牌的移动',()=>{
  const [g,p,q]=table();
  const skills=stream=>[...stream].filter(e=>e.cue?.skill).map(({cue})=>[cue.kind,cue.skill]);
  assert.deepEqual(skills(g.drawCards(p,1)),[]);
  g.phase='摸牌';
  assert.deepEqual(skills(g.drawCards(p,0)),[]);
  assert.deepEqual(skills(g.drawCards(p,2)),[['draw','光合']]);
  const [plain,own,bud]=p.hand;
  g.phase='出牌';
  assert.deepEqual(skills(g.drop(p,[own])),[]);
  run(g.giveCards(p,q,[plain,bud],'交牌'));
  assert.deepEqual(skills(g.drop(q,[plain,bud])),[['move','再生']]);
  assert.equal(p.hand.length,1);
  assert.equal(p.hand[0],bud);
});

test('森森只用失去其他技能时的状态事件触发森林特效',()=>{
  const {skillEffectFor}=require('../src/js/hero-profiles');
  const [g,p]=table();
  p.hp--;
  const events=[...g.activate(p,'森森',p)].filter(e=>e.cue?.label==='森森');
  assert.deepEqual(events.map(({cue})=>[cue.kind,skillEffectFor(cue.label).theme]),[['status','forest']]);
});

test('两张芽仍是手牌，弃牌阶段只按普通手牌超过体力的张数弃牌',()=>{
  const [g,p]=table();
  p.hand=Array.from({length:4},()=>card('攻'));
  let count;
  run(g.turn(p),r=>{
    if (r.type==='discard') {
      count=r.count;
      assert.equal(p.hand.length,6);
      assert.equal(g.handLimit(p),p.hp+2);
      return [p.hand[0]];
    }
    return null;
  });
  assert.equal(count,1);
  assert.equal(p.hand.filter(c=>g.hasBud(c)).length,2);
  assert.equal(p.hand.length,5);
});

test('荒牧自己使用、重铸、出闪、打出杀和弃牌都不再生，回合外也一样',()=>{
  const slash=card('攻'),chain=card('连营'),dodge=card(),reply=card('雷攻'),cost=card('酒');
  const [g,p,q]=table(slash,chain,dodge,reply,cost);
  run(g.play(p,slash,[q]));
  run(g.play(p,chain,[]));
  g.active=q;
  run(g.reply(p,'闪','测试',q,{useDodge:true}),()=>dodge);
  run(g.reply(p,'攻','测试',q),()=>reply);
  run(g.drop(p,[cost]));
  assert.deepEqual(g.discard,[slash,chain,dodge,reply,cost]);
  assert.ok(g.discard.every(c=>g.hasBud(c)));
  assert.equal(p.hand.length,1);
  assert.equal(g.handLimit(p),p.hp);
});

test('拆桥按弃牌执行者判断，夺牌不触发，夺走的杀使用后才回到荒牧手中',()=>{
  const slash=card('攻');
  const [g,p,q,t]=table(slash);
  const first=()=>({handIndex:0});
  run(g.take(q,p,'拆营'),first);
  assert.equal(p.hand[0],slash);
  run(g.take(q,p,'夺粮'),first);
  assert.equal(p.hand.length,0);
  assert.equal(q.hand[0],slash);
  assert.equal(g.handLimit(q),q.hp);
  g.active=q;
  run(g.play(q,slash,[t]));
  assert.equal(t.hp,3);
  assert.equal(p.hand[0],slash);
  assert.equal(g.handLimit(p),p.hp+1);
  run(g.take(q,p,'夺粮'),first);
  run(g.take(p,q,'拆营'),first);
  assert.deepEqual(p.hand,[]);
  assert.deepEqual(g.discard,[slash]);
});

test('洗牌前再生按实体识别，不回收同花色点数的另一张牌',()=>{
  const bud=card(),twin=card();
  const [g,p,q]=table(bud);
  run(g.giveCard(p,q,bud,'魅惑'));
  q.hand.push(twin);
  run(g.drop(q,[bud,twin]));
  assert.equal(p.hand.length,1);
  assert.equal(p.hand[0],bud);
  assert.equal(g.discard.length,1);
  assert.equal(g.discard[0],twin);
});

test('取完最后一张牌不清芽，洗牌后各处旧芽均失效，恢复计入手牌上限且不再生',()=>{
  const own=card(),given=card('攻'),weapon=card('诸葛连弩'),spent=card('酒');
  const [g,p,q]=table(own,given,weapon,spent);
  run(g.giveCard(p,q,given,'魅惑'));
  run(g.play(p,weapon,[]));
  run(g.drop(p,[spent]));
  g.active=q;
  g.pile=[card()];
  g.draw(q,1);
  const old=[own,given,weapon,spent];
  assert.ok(old.every(c=>g.hasBud(c)));
  assert.equal(g.handLimit(p),p.hp+1);
  g.draw(q,1);
  assert.equal(q.hand.at(-1),spent);
  assert.ok(old.every(c=>!g.hasBud(c)));
  assert.equal(g.handLimit(p),p.hp);
  run(g.drop(q,[given,spent]));
  run(g.drop(p,[own,weapon],{by:q}));
  assert.deepEqual(p.hand,[]);
  assert.deepEqual(g.discard,[given,spent,own,weapon]);
});

test('摸牌跨过洗牌时，洗牌前摸到的牌失去芽，洗牌后重新摸到的旧牌获得新芽',()=>{
  const before=card('酒'),after=card('攻');
  const [g,p,q]=table(after);
  run(g.drop(p,[after]));
  g.pile=[before];
  g.phase='摸牌';
  run(g.drawCards(p,2));
  assert.deepEqual(p.hand,[before,after]);
  assert.ok(!g.hasBud(before) && g.hasBud(after));
  assert.equal(g.handLimit(p),p.hp+1);
  run(g.drop(p,[before,after],{by:q}));
  assert.deepEqual(p.hand,[after]);
  assert.equal(g.top(),before);
  assert.ok(!g.hasBud(after));
});

test('他人使用带芽的五谷丰登，亮牌触发洗牌后，结算中的牌入弃牌堆不再生',()=>{
  const harvest=card('分粮'),spent=card('攻');
  const [g,p,q]=table(harvest,spent);
  run(g.giveCard(p,q,harvest,'魅惑'));
  run(g.drop(p,[spent]));
  g.active=q;
  g.pile=[];
  run(g.play(q,harvest,[]),r=>r.options[0]);
  assert.deepEqual(q.hand,[spent]);
  assert.deepEqual(p.hand,[]);
  assert.deepEqual(g.discard,[harvest]);
  assert.ok(!g.hasBud(harvest) && !g.hasBud(spent));
});

test('赠予顶替芽装备，按赠予者判断是否再生',()=>{
  for (const self of [true,false]) {
    const weapon=card('诸葛连弩'),gift=card('折戟');
    const [g,p,q]=table(weapon);
    const [sender,wearer]=self?[p,q]:[q,p];
    if (self) run(g.giveCard(p,q,weapon,'魅惑'));
    g.active=wearer;
    run(g.play(wearer,weapon,[]));
    assert.deepEqual(wearer.gear,[weapon]);
    g.active=sender;
    sender.hand.push(gift);
    run(g.send(sender,gift,wearer,'赠予'));
    assert.deepEqual(wearer.gear,[gift]);
    assert.deepEqual(p.hand,self?[]:[weapon]);
    assert.deepEqual(g.discard,self?[weapon]:[]);
  }
});

test('再生先于卷卷，批量回收与卷卷获牌各触发一次背刺询问',()=>{
  const a=card(),b=card('酒'),other=card('攻'),cost=card('药');
  const [g,p,q,t]=table(a,b);
  run(g.giveCards(p,q,[a,b],'交牌'));
  g.active=q;
  q.skills=['背刺'];
  q.hand.push(other,card());
  t.skills=['卷卷'];
  t.hand=[cost];
  const stabs=[];
  run(g.drop(q,[a,b,other]),r=>{
    if (r.title==='背刺') { stabs.push(r.reason); return null; }
    assert.equal(r.title,'卷卷');
    if (r.options.includes(cost)) return cost;
    assert.deepEqual(r.options,[other]);
    return other;
  });
  assert.equal(stabs.length,2);
  assert.ok(stabs[0].startsWith(p.name));
  assert.ok(stabs[1].startsWith(t.name));
  assert.deepEqual(p.hand,[a,b]);
  assert.deepEqual(t.hand,[other]);
  assert.deepEqual(g.discard,[cost]);
});

test('木牛流马暗存不回收，其他角色用存牌响应后回收，穿越移出不回收',()=>{
  const bud=card();
  const [g,p,q]=table(bud);
  p.gear=[card('木牛流马')];
  run(g.store(p,bud),()=>q);
  assert.deepEqual(p.hand,[]);
  assert.deepEqual(q.cargo,[bud]);
  run(g.reply(q,'闪','测试',p,{useDodge:true}),()=>bud);
  assert.deepEqual(q.cargo,[]);
  assert.deepEqual(p.hand,[bud]);
  q.skills=['穿越'];
  run(g.take(q,p,'拆营'),()=>({handIndex:0}));
  assert.deepEqual(p.hand,[]);
  assert.deepEqual(g.discard,[]);
  assert.deepEqual(g.removed,[bud]);
});

test('拼点分别判断双方的操作，时间转化芽牌后只回收原牌',()=>{
  const own=card('攻'),other=card();
  const [g,p,q]=table(own,other);
  run(g.giveCard(p,q,other,'魅惑'));
  run(g.compare(q,p,'夺刀'),r=>r.options[0]);
  assert.deepEqual(g.discard,[own]);
  assert.deepEqual(p.hand,[other]);
  run(g.giveCard(p,q,other,'魅惑'));
  g.active=q;
  q.skills=['时间','穿越'];
  q.lastHandName='酒';
  const [copy]=g.timeCards(q);
  run(g.play(q,copy,[]));
  assert.equal(p.hand[0],other);
  assert.deepEqual(g.removed,[]);
  assert.deepEqual(g.discard,[own]);
});

test('救援按实际使用桃的角色判断再生，荒牧用桃救人不能收回',()=>{
  for (const self of [true,false]) {
    const peach=card('药');
    const [g,p,q,t]=table(peach);
    if (!self) run(g.giveCard(p,q,peach,'魅惑'));
    g.active=t;
    t.hp=0;
    run(g.dying(t,null),r=>r.type==='reply'?peach:null);
    assert.equal(t.hp,1);
    assert.deepEqual(p.hand,self?[]:[peach]);
    assert.deepEqual(g.discard,self?[peach]:[]);
  }
});

test('暗弃的芽牌回收后可见，寂静期间的弃牌记录不公开牌面',()=>{
  const bud=card('毒');
  const [g,p,q]=table(bud);
  run(g.giveCard(p,q,bud,'魅惑'));
  g.active=q;
  g.silence={owner:q,group:[q]};
  run(g.drop(q,[bud],{message:'暗弃'}));
  assert.equal(p.hand[0],bud);
  assert.ok(!g.isHidden(bud,p));
  assert.deepEqual(g.log.find(e=>e.summary==='暗弃').discardIds,[null]);
  assert.ok(g.log.every(e=>!e.text.includes('毒')));
});

test('判定和他人阵亡清场可触发再生，灵魂保留的判定牌和藏子遗牌不重复获得',()=>{
  const a=card(),b=card('攻'),c=card('酒'),d=card('药');
  const [g,p]=table(a,b,c);
  const [q,t]=g.players.filter(x=>x!==p && x!==g.lord);
  run(g.drop(p,[a,b]));
  g.pile=[...g.discard.splice(0)];
  run(g.judge(q,'灵魂'));
  assert.equal(q.souls[0],b);
  assert.deepEqual(p.hand,[c]);
  run(g.judge(p,'八卦阵'));
  assert.deepEqual(p.hand,[c,a]);
  run(g.giveCard(p,q,c,'魅惑'));
  q.hand.push(d);
  q.skills=['藏子'];
  run(g.die(q,null),()=>t);
  assert.deepEqual(p.hand,[a,c,b]);
  assert.deepEqual(t.hand,[d]);
  assert.deepEqual(g.discard,[]);
});

test('荒牧沿用图鉴资料，军势力三体力，船长加一',()=>{
  const {haki,previewPacks}=require('../src/js/hero-profiles');
  const p=game().players[0];
  assert.deepEqual([p.name,p.alias,p.pack,p.faction,p.rarity,p.ability,p.hp,p.max],
    ['荒牧','绿牛','永恒青绿','军','史诗','特',3,3]);
  assert.deepEqual(p.tags,['海军','大将','人类','能力者']);
  assert.deepEqual(p.skills,['光合','再生','森森']);
  assert.equal(haki[p.name],'见武');
  assert.ok(!previewPacks.some(pack=>pack.heroes.some(h=>h.name===p.name)));
  assert.equal(new Game({general:p.name,role:'主'}).players[0].max,4);
});

test('出牌阶段发动森森回复至当前上限，其他技能永久失去，已有芽保留但不再生效',()=>{
  const a=card(),b=card('酒');
  const [g,p,q]=table(a,b);
  assert.deepEqual(g.skillTargets(p,'森森'),[]);
  p.hp=1;
  p.max=5;
  g.active=q;
  assert.deepEqual(g.skillTargets(p,'森森'),[]);
  g.active=p;
  g.phase='摸牌';
  assert.deepEqual(g.skillTargets(p,'森森'),[]);
  g.phase='出牌';
  assert.deepEqual(g.skillTargets(p,'森森'),[p]);
  assert.notEqual(bot(g,{type:'play',p})?.skill,'森森');
  g.gainSkill(p,'脚力');
  run(g.activate(p,'森森',p));
  assert.equal(p.hp,5);
  assert.deepEqual(p.skills,['森森']);
  assert.ok(p.used.has('森森'));
  assert.ok(g.hasBud(a) && g.hasBud(b));
  assert.equal(g.handLimit(p),5);
  run(g.drop(p,[a],{by:q}));
  assert.equal(g.discard[0],a);
  g.resetTurn();
  p.hp--;
  assert.throws(()=>g.activate(p,'森森',p).next(),/无效/);
  g.phase='摸牌';
  g.draw(p,1);
  assert.ok(!g.hasBud(p.hand.at(-1)));
});

test('森森可在负体力时先于求桃发动，回满后不再询问，下次濒死按正常顺序求救',()=>{
  const [g,p,q]=table();
  g.active=q;
  q.hand=[card('药')];
  const asked=[];
  run(g.damage(p,q,5),r=>{
    asked.push(r.title);
    assert.equal(p.hp,-2);
    return bot(g,r);
  });
  assert.deepEqual(asked,['森森']);
  assert.equal(p.hp,3);
  assert.equal(q.hand.length,1);
  run(g.loseHp(p,3,'测试'),r=>{
    assert.equal(r.type,'reply');
    return r.options[0];
  });
  assert.equal(p.hp,1);
  assert.equal(q.hand.length,0);
});

test('放弃濒死森森不消耗限定技，获救后仍可在出牌阶段发动',()=>{
  const [g,p,q]=table();
  q.hand=[card('药')];
  const request=[];
  run(g.loseHp(p,3,'测试'),r=>{
    request.push(r.type);
    return r.type==='pick'?null:r.options[0];
  });
  assert.deepEqual(request,['pick','reply']);
  assert.equal(p.hp,1);
  assert.ok(!p.used.has('森森'));
  assert.deepEqual(g.skillTargets(p,'森森'),[p]);
  assert.deepEqual(p.skills,['光合','再生','森森']);
});

test('坦克结算完不会恢复森森失去的技能，暗水封锁期间不能发动森森',()=>{
  const [g,p,,t]=table();
  t.skills=['坦克'];
  g.active=t;
  assert.ok(g.distance(t,p)>1);
  run(g.damage(p,t,3),r=>{
    assert.ok(p.tankMuted);
    assert.equal(r.title,'森森');
    return r.options[0];
  });
  assert.equal(p.hp,3);
  assert.deepEqual(p.skills,['森森']);
  assert.ok(!p.tankSkills);
  const [g2,b,q]=table();
  b.darkWaterSkills=b.skills;
  b.skills=[];
  q.hand=[card('药')];
  run(g2.damage(b,q,3),r=>{
    assert.equal(r.type,'reply');
    return r.options[0];
  });
  assert.equal(b.hp,1);
  g2.resetTurn();
  assert.deepEqual(g2.skillTargets(b,'森森'),[b]);
});

test('失去木牛流马时按操作人回收芽存牌，寂静下不泄露存牌牌面',()=>{
  for (const self of [true,false]) {
    const bud=card('毒'),gear=card('木牛流马');
    const [g,p,q]=table(bud);
    p.gear=[gear];
    p.cargo=p.hand.splice(0);
    g.active=self?p:q;
    g.silence={owner:q,group:[q]};
    run(g.drop(p,[gear],self?{}:{by:q}));
    assert.equal(p.cargo.length,0);
    assert.deepEqual(p.hand,self?[]:[bud]);
    assert.ok(g.discard.includes(bud)===self);
    if (!self) assert.deepEqual(g.log.find(e=>e.summary?.includes('存牌')).discardIds,[null]);
  }
});

test('决斗中人机不反复打出同一张带芽的杀，下一次决斗可再用，玩家仍能选择',()=>{
  const slash=card('攻');
  const [g,p,q]=table(slash);
  q.skills=['再生'];
  for (let i=0;i<2;i++) {
    let replies=0;
    run(g.single(q,p,'单挑'),r=>{
      if (r.type==='reply' && r.need==='攻') {
        assert.ok(++replies<=3);
        assert.ok(r.options.includes(slash));
        assert.equal(bot(g,r),replies===3?null:slash);
      }
      return bot(g,r);
    });
    assert.equal(replies,3);
    assert.ok(p.hand.includes(slash));
  }
});
