'use strict';

const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,bot}=require('../src/js/game');

const card=(name='闪',suit='♠',rank='7')=>({name,suit,rank});
function table(role='主') {
  const g=new Game({general:'光月御田',role,random:()=>0.32});
  const [p,q,r,s]=g.players;
  for (const t of g.players) {
    t.hand=[];
    if (t===p) continue;
    t.skills=[];
    t.tags=[];
    t.hp=t.max=4;
  }
  g.pile=Array.from({length:30},()=>card());
  g.active=p;
  g.phase='出牌';
  return {g,p,q,r,s};
}

function run(stream,respond=()=>null) {
  let step=stream.next(),count=0;
  while (!step.done) {
    assert.ok(++count<200,'重复触发');
    step=stream.next(respond(step.value));
  }
  return step.value;
}

test('御田不再在出牌结束时放烹，已有的烹跨回合保留',()=>{
  const {g,p}=table();
  assert.deepEqual([p.pack,p.faction,p.alias,p.gender,p.ability,p.baseHp,p.hp],['幻','幻','千熬百煮','男','斩',4,5]);
  assert.deepEqual(p.tags,['和之国','光月家','人类']);
  p.hand=[card()];
  run(g.playPhase(p),req=>{assert.notEqual(req.title,'烹刑');return null;});
  assert.equal(p.hand.length,1);
  assert.deepEqual(p.cooking,[]);
  const marks=[card('药','♥','A'),card()];
  p.cooking.push(...marks);
  p.faceDown=true;
  run(g.turn(p));
  run(g.turn(p));
  assert.deepEqual(p.cooking,marks);
  assert.equal(g.discard.length,0);
});

test('烹刑先受火伤再弃烹，御田选人并决定回血或摸牌，九侠自动共享同一项',()=>{
  for (const scabbard of [false,true]) for (const action of ['回复体力','摸牌']) {
    const {g,p,r}=table();
    p.gear=[card('藤甲')];
    const mark=card('攻','♥','K');
    p.cooking.push(mark);
    r.hp=1;
    r.openingRound=g.round; // 单独验证烹刑，不重复触发开国
    if (scabbard) r.tags=['赤鞘九侠'];
    const c=card('酒','♥','3');
    p.hand=[c];
    let choices=0;
    run(g.play(p,c,[]),req=>{
      if (req.cue?.kind==='loss') assert.equal(p.cooking.at(-1),mark);
      if (req.title!=='烹刑') return;
      assert.equal(req.p,p);
      assert.equal(p.hp,3);
      assert.ok(!p.cooking.length && g.discard.includes(mark));
      if (choices++===0) {
        assert.ok(req.optional && req.options.includes(r) && !req.options.includes(p));
        return r;
      }
      assert.equal(req.optional,false);
      assert.deepEqual(req.options,['回复体力','摸牌']);
      return action;
    });
    assert.equal(choices,2);
    const heal=action==='回复体力';
    assert.deepEqual([p.hp,p.hand.length],[3+Number(scabbard && heal),Number(scabbard && !heal)]);
    assert.deepEqual([r.hp,r.hand.length],[1+Number(heal),Number(!heal)]);
    assert.equal(g.discard.filter(x=>x===mark).length,1);
  }
});

test('反射不能把烹刑改给御田，按最终目标的体力与九侠标签结算',()=>{
  const {g,p,q,r,s}=table();
  p.cooking=[card()];
  p.mirror=q.mirror=r.mirror=true;
  r.hp=2;
  r.tags=['赤鞘九侠'];
  s.skills=['反射'];
  const cost=card('攻');
  s.hand=[cost];
  run(g.triggerCooking(p,card()),req=>{
    if (req.title==='烹刑') return req.optional ? q : '回复体力';
    if (req.title==='反射') {
      if (req.options.includes(cost)) return cost;
      assert.deepEqual(req.options,[r]);
      return r;
    }
  });
  assert.deepEqual([p.hp,q.hand.length,r.hp,s.hand.length],[p.max,0,3,0]);
});

test('烹刑按使用者的有效花色匹配，失感将黑桃视为红桃',()=>{
  const {g,p}=table();
  p.skills=['失感'];
  const heart=card('攻','♥','K'),spade=card('闪','♠','2');
  p.cooking.push(heart,spade);
  p.hand=[card('酒','♠','8')];
  run(g.play(p,p.hand[0],[]));
  assert.deepEqual(p.cooking,[spade]);
  assert.ok(g.discard.includes(heart));
  assert.equal(p.hp,p.max-1);
});

test('其他角色使用同花色同点数的牌和御田重铸不触发，御田在寂静中使用同点数牌仍触发',()=>{
  const {g,p,q,r}=table();
  g.active=q;
  const mark=card('闪','♥','7');
  p.cooking.push(mark);
  q.hand=[card('酒','♥','7')];
  run(g.play(q,q.hand[0],[]));
  assert.deepEqual(p.cooking,[mark]);
  g.active=p;
  const [chain,blade]=p.hand=[card('连营','♥','7'),card('青釭剑','♣','7')];
  run(g.play(p,chain,[]));
  assert.deepEqual(p.cooking,[mark]);
  g.silence={owner:r,group:[r,p]};
  run(g.play(p,blade,[]));
  assert.equal(p.hp,4);
  assert.deepEqual(p.cooking,[]);
});

test('御田回合外使用的牌匹配花色或点数会触发烹刑，单纯打出不触发',()=>{
  for (const [suit,rank] of [['♦','7'],['♠','8'],['♦','8']]) for (const [need,context,uses] of [
    ['闪',{},false],['闪',{useDodge:true},true],['攻',{},false],['攻',{forced:true,borrowed:true},true],
    ['药',{rescue:true},true],['驳令',{},true]
  ]) {
    const {g,p,q,r}=table();
    g.active=q;
    const mark=card();
    p.cooking=[mark];
    const response=card(need,suit,rank);
    p.hand=[response];
    r.hp=0;
    const result=run(g.reply(p,need,'响应',r,context),req=>req.type==='reply'?response:null);
    assert.equal(result,response);
    const triggered=uses && (suit===mark.suit || rank===mark.rank);
    assert.equal(p.hp,p.max-Number(triggered));
    assert.deepEqual(p.cooking,triggered?[]:[mark]);
  }
});

test('烹刑插入濒死，同花色救援牌不重复触发，阵亡时清理标记牌',()=>{
  for (const save of [true,false]) {
    const {g,p,r}=table();
    const mark=card();
    p.cooking.push(mark);
    p.hp=1;
    r.hp=1;
    if (save) p.hand=[card('药')];
    const blade=card('青釭剑');
    p.hand.push(blade);
    run(g.play(p,blade,[]),req=>{
      if (req.type==='reply') return req.options[0];
      if (req.title==='烹刑') return req.optional ? r : '回复体力';
    });
    assert.equal(p.alive,save);
    assert.equal(g.discard.filter(c=>c===mark).length,1);
    assert.equal(r.hp,1+Number(save));
    assert.equal(r.hand.length,0);
    assert.equal(g.log.filter(e=>e.text.includes('【烹刑】触发')).length,1);
  }
});

test('开国每轮每名其他角色首次回合外获牌时强制发动，回合内获牌不占用',()=>{
  const {g,p,q,r}=table();
  g.active=q;
  const give=req=>{
    if (req.title!=='开国') return;
    assert.equal(req.optional,false);
    return req.options[0];
  };
  run(g.drawCards(q,1),give);
  assert.equal(q.openingRound,undefined);
  g.active=p;
  run(g.drawCards(q,2),give);
  run(g.drawCards(q,1),give);
  run(g.drawCards(r,1),give);
  assert.deepEqual([p.hand.length,q.hand.length,r.hand.length,p.cooking.length],[3,5,2,2]);
  g.round++;
  run(g.drawCards(q,1),give);
  assert.deepEqual([p.hand.length,q.hand.length,p.cooking.length],[6,7,3]);
});

test('开国以当前体力减一为上限，已有的烹保留，错过首次获牌不能在同轮补发',()=>{
  const {g,p,q,r,s}=table();
  const marks=[card(),card('酒'),card('攻')];
  p.cooking.push(...marks);
  run(g.loseHp(p,3,'测试'));
  assert.equal(p.hp,2);
  run(g.drawCards(q,1));
  assert.deepEqual(p.cooking,marks);
  run(g.heal(p));
  run(g.drawCards(r,1));
  assert.equal(p.cooking.length,3);
  run(g.heal(p));
  run(g.heal(p));
  run(g.drawCards(q,1));
  run(g.drawCards(r,1));
  assert.deepEqual([q.hand.length,r.hand.length,p.hand.length],[2,2,0]);
  run(g.drawCards(s,1));
  assert.deepEqual([s.hand.length,p.hand.length,p.cooking.length],[2,4,4]);
  assert.deepEqual(p.cooking.slice(0,3),marks);
});

test('开国先放牌堆顶的烹，以放置后的烹数加一摸牌，再交牌或装备',()=>{
  for (const equip of [false,true]) {
    const {g,p,q}=table();
    const old=[card(),card()];
    p.cooking.push(...old);
    const gift=card(equip?'青釭剑':'闪'), mark=card('毒','♣','2');
    g.pile.push(card(),card(),card(),gift,mark);
    run(g.offerOpening(q),req=>{
      if (req.title==='开国') {
        assert.equal(req.optional,false);
        assert.equal(p.hand.length,4);
        assert.deepEqual(p.cooking,[...old,mark]);
        return gift;
      }
      assert.notEqual(req.title,'摸到毒');
    });
    assert.deepEqual(p.cooking,[...old,mark]);
    assert.equal(p.hand.length,3);
    assert.deepEqual(equip?q.gear:q.hand,[gift]);
    assert.equal(p.hp,p.max);
  }
});

test('烹刑可以命中较早放置的烹，未匹配的保留',()=>{
  const {g,p,r}=table();
  const earlier=card('闪','♥','A'),latest=card('酒','♦','2');
  p.cooking.push(earlier,latest);
  g.active=r;
  run(g.triggerCooking(p,card('攻','♥','3')),req=>req.title==='烹刑' ? r : null);
  assert.deepEqual(p.cooking,[latest]);
  assert.deepEqual(g.discard,[earlier]);
  assert.deepEqual([p.hp,r.hand.length],[4,1]);
});

test('御田自己在回合外获得手牌不触发开国',()=>{
  const {g,p,q}=table();
  g.active=q;
  const c=card('青釭剑');
  g.pile.push(c);
  run(g.drawCards(p,1),req=>assert.notEqual(req.title,'开国'));
  assert.deepEqual(p.hand,[c]);
  assert.deepEqual(p.cooking,[]);
  assert.deepEqual(p.gear,[]);
  assert.equal(p.openingRound,undefined);
});

test('信鸽转交触发开国，御田摸牌不会额外触发，交出的装备不经过手牌',()=>{
  const {g,p,q,r}=table();
  g.active=r;
  r.hand=[card()];
  const blade=card('青釭剑');
  p.hand=[blade];
  let picks=0;
  run(g.send(r,r.hand[0],q,'信鸽'),req=>{
    if (req.title!=='开国') return;
    assert.equal(req.optional,false);
    picks++;
    return blade;
  });
  assert.deepEqual([picks,p.hand.length,q.hand.length],[1,2,1]);
  assert.equal(p.cooking.length,1);
  assert.deepEqual(q.gear,[blade]);
});

test('愚君只在船长生效，御田自己受伤不计，其他和之国角色共享每回合的首次机会',()=>{
  for (const role of ['主','反']) {
    const {g,p,q,r,s}=table(role);
    q.tags=r.tags=['和之国'];
    let offers=0;
    const hit=t=>run(g.damage(t,s),req=>{if (req.title==='愚君') offers++});
    hit(p);
    assert.equal(offers,0);
    hit(q);hit(r);
    assert.equal(offers,role==='主'?1:0);
    g.resetTurn();
    hit(r);
    assert.equal(offers,role==='主'?2:0);
  }
});

test('愚君零张置底也可转移，保留属性及伤害来源，加伤仅一次',()=>{
  const {g,p,q,r}=table();
  q.tags=['和之国'];
  r.skills=['残生'];
  r.poisonMarks=1;
  r.inspired=1;
  p.gear=[card('藤甲')];
  run(g.damage(q,r,1,'火'),req=>req.type==='multi'?[]:'发动');
  assert.deepEqual([q.hp,p.hp,r.inspired],[4,1,0]);
});

test('愚君可混选装备和手牌，按点选顺序摸到，置底后比较并取消伤害',()=>{
  const {g,p,q,r}=table();
  q.tags=['和之国'];
  q.hand=[card()];
  const [a,b]=p.hand=[card(),card('药')];
  const [c]=p.gear=[card('白银狮子')];
  p.hp=3;
  g.pile=[];
  run(g.damage(q,r),req=>req.type==='multi' ? [b,c,a] : '发动');
  assert.deepEqual([p.hp,q.hp,p.hand.length,p.gear.length],[4,4,0,0]);
  assert.deepEqual([g.top(),g.top(),g.top()],[b,c,a]);
});

test('御田属于光月家，担任船长时可以在自己流失体力后发动愚君',()=>{
  for (const role of ['主','忠']) {
    const {g,p}=table(role);
    p.hand=[card()];
    run(g.loseHp(p,1,'测试'),req=>{
      if (req.title==='愚君') return req.type==='multi' ? req.options : '发动';
    });
    assert.deepEqual([p.hp,p.hand.length],role==='主' ? [p.max,0] : [p.max-1,1]);
  }
});

test('愚君救治先处理濒死，救活后再摸一弃二，阵亡不再询问',()=>{
  for (const save of [true,false]) {
    const {g,p,q}=table();
    q.tags=['光月家'];
    q.hp=1;
    p.hand=[card()];
    if (save) q.hand=[card('药')];
    let offered=false;
    run(g.loseHp(q,1,'测试'),req=>{
      if (req.type==='reply') return req.options[0];
      if (req.title!=='愚君') return;
      assert.equal(q.hp,1);
      offered=true;
      return req.type==='multi'?req.options:'发动';
    });
    assert.equal(offered,save);
    assert.deepEqual([q.alive,q.hp,p.hand.length],save?[true,2,0]:[false,0,1]);
  }
});

test('愚君可以零张置底后取消伤害，也可以放弃取消',()=>{
  for (const prevent of [true,false]) {
    const {g,p,q,r}=table();
    p.hand=[card()];
    q.hand=[card(),card()];
    q.tags=['和之国'];
    let checked=false;
    const hit=run(g.damage(q,r),req=>{
      if (req.type==='multi') {
        assert.equal(req.min,0);
        return [];
      }
      if (req.reason?.includes('令此伤害无效')) {
        checked=true;
        return prevent?'发动':null;
      }
      return '发动';
    });
    assert.ok(checked);
    assert.equal(hit,!prevent);
    assert.deepEqual([p.hp,q.hp,p.hand.length],[prevent?5:4,4,1]);
  }
});

test('御田置底毒不属于公开移出',()=>{
  const {g,p,q,r}=table();
  const poison=card('毒');
  p.hand=[poison];
  q.tags=['和之国'];
  q.hand=[card()];
  run(g.damage(q,r),req=>req.type==='multi'?[poison]:'发动');
  assert.equal(g.pile[0],poison);
  assert.deepEqual([p.hp,q.hp],[5,4]);
});

test('同花色、同点数的烹各结算一次，同时匹配花色和点数也只算一次',()=>{
  const {g,p,r,s}=table();
  const rank=card('闪','♥','7'),second=card('酒','♠','3'),both=card(),other=card('闪','♦','J');
  p.cooking.push(rank,second,both,other);
  r.hp=s.hp=1;
  p.hand=[card('酒')];
  const recipients=[r,s,null];
  let hits=0;
  run(g.play(p,p.hand[0],[]),req=>{
    if (req.title!=='烹刑') return;
    if (!req.optional) return '回复体力';
    assert.equal(p.hp,4-hits);
    assert.equal(p.cooking.length,3-hits);
    return recipients[hits++];
  });
  assert.equal(hits,3);
  assert.deepEqual([p.hand.length,r.hp,r.hand.length,s.hp,s.hand.length],[0,2,0,2,0]);
  assert.deepEqual(p.cooking,[other]);
  for (const mark of [rank,second,both]) assert.equal(g.discard.filter(c=>c===mark).length,1);
});

test('烹刑单挑也能放弃选人，先受火伤并弃烹，人机不会给对手送牌',()=>{
  const {g,p}=table('反');
  const enemy=g.lord;
  for (const t of g.players) t.alive=t===p || t===enemy;
  enemy.hp=1;
  const mark=card();
  p.cooking.push(mark);
  let asked=false;
  run(g.triggerCooking(p,card()),req=>{
    if (req.title!=='烹刑') return;
    asked=true;
    assert.equal(req.optional,true);
    assert.deepEqual(req.options,[enemy]);
    assert.equal(p.hp,p.max-1);
    assert.deepEqual(g.discard,[mark]);
    assert.equal(bot(g,req),null);
    return null;
  });
  assert.ok(asked);
  assert.deepEqual(p.cooking,[]);
  assert.deepEqual([enemy.hp,enemy.hand.length,p.hand.length],[1,0,0]);
});

test('烹刑每张烹独立决定是否选人，放弃第一张后仍能救助队友',()=>{
  const {g,p,r}=table();
  const marks=[card('攻','♠','6'),card('闪','♠','7')];
  p.cooking.push(...marks);
  r.support=3;
  r.hp=1;
  let asks=0;
  run(g.triggerCooking(p,card()),req=>{
    if (req.title!=='烹刑') return;
    if (!req.optional) {
      assert.equal(bot(g,req),'回复体力');
      return '回复体力';
    }
    assert.equal(r.hand.length,0);
    if (++asks===1) return null;
    assert.equal(bot(g,req),r);
    return r;
  });
  assert.equal(asks,2);
  assert.deepEqual([p.hp,p.hand.length,r.hp,r.hand.length],[p.max-2,0,2,0]);
  assert.deepEqual(g.discard,marks.slice().reverse());
});

test('满体力只能选摸牌，御田人机优先帮助满体力的九侠队友',()=>{
  for (const scabbard of [false,true]) {
    const {g,p,q,r}=table();
    g.active=r;
    r.support=3;
    if (scabbard) {
      r.tags=['赤鞘九侠'];
      q.support=3;
    }
    p.cooking=[card()];
    run(g.triggerCooking(p,card()),req=>{
      if (req.title!=='烹刑') return;
      assert.ok(!req.options.includes('回复体力'));
      const choice=bot(g,req);
      assert.equal(choice,r);
      return choice;
    });
    assert.deepEqual([p.hp,p.hand.length,r.hp,r.hand.length],[p.max-1,Number(scabbard),r.max,1]);
    assert.equal(p.openingRound,undefined);
    assert.equal(p.cooking.length,0);
  }
});

test('九侠回合外摸牌引发开国，御田再同步摸一张；回血不占用本轮开国',()=>{
  for (const action of ['回复体力','摸牌']) {
    const {g,p,r}=table();
    r.hp=2;
    r.tags=['赤鞘九侠'];
    p.cooking=[card()];
    const mark=g.pile.at(-2);
    run(g.triggerCooking(p,card()),req=>{
      if (req.title==='烹刑') return req.optional ? r : action;
      return req.suggested;
    });
    if (action==='回复体力') {
      assert.deepEqual([p.hp,r.hp,p.hand.length,r.hand.length,r.openingRound],[p.max,3,0,0,undefined]);
      assert.equal(p.cooking.length,0);
    } else {
      assert.deepEqual([p.hp,r.hp,p.hand.length,r.hand.length],[p.max-1,2,2,2]);
      assert.equal(p.cooking[0],mark);
      assert.equal(r.openingRound,g.round);
    }
    run(g.drawCards(r,1),req=>req.suggested);
    assert.equal(p.cooking.length,1);
    assert.equal(r.hand.length,action==='回复体力'?2:3);
  }
});

test('多张烹插入救援后继续，救援用的同花色桃不重复触发',()=>{
  const {g,p,r}=table();
  const first=card('闪'),second=card('攻');
  p.cooking.push(first,second);
  p.hp=1;
  p.hand=[card('药'),card('药','♥','Q')];
  r.hp=1;
  let hits=0;
  run(g.triggerCooking(p,card()),req=>{
    if (req.type==='reply') return req.options[0];
    if (req.title==='烹刑' && !req.optional) return '回复体力';
    if (req.title==='烹刑') {
      assert.equal(req.options.includes(r),hits===0);
      return hits++===0 ? r : null;
    }
    return null;
  });
  assert.deepEqual([hits,p.hp,p.alive,r.hp,r.hand.length],[2,1,true,2,0]);
  assert.equal(g.pendingCooking.size,0);
  assert.deepEqual(p.cooking,[]);
});

test('烹刑每回合按最终受益人计次，免伤或转移仍弃烹但不能选人',()=>{
  for (const rule of ['护甲','免伤','转移']) {
    const {g,p,r,s}=table();
    p.cooking=[card()];
    if (rule==='免伤') p.skills=['笑颜'];
    if (rule==='护甲') p.armor=1;
    if (rule==='转移') g.entrustment={owner:s,ward:p,proxy:s};
    r.hp=1;
    const help=req=>req.title==='烹刑' ? req.optional ? r : '回复体力' : null;
    run(g.triggerCooking(p,card()),help);
    assert.equal(r.hp,rule==='护甲'?2:1);
    assert.deepEqual(p.cooking,[]);
    assert.equal(p.hp,p.max);
    g.resetTurn();
    p.skills=['烹刑'];
    p.cooking=[card()];
    run(g.triggerCooking(p,card()),help);
    assert.equal(r.hp,rule==='护甲'?3:2);
  }
});

test('烹刑奖励摸毒转交触发开国，新放的同花色烹不追溯结算',()=>{
  const {g,p,r,s}=table();
  r.tags=['赤鞘九侠'];
  const old=card(),fresh=card('攻'),gift=card('闪','♦'),poison=card('毒','♣');
  p.cooking=[old];
  const extra=card('闪','♥','A');
  const bonus=card('攻','♦','Q');
  g.active=r;
  g.pile.push(bonus,extra,gift,fresh,poison);
  run(g.triggerCooking(p,card()),req=>{
    if (req.title==='烹刑') return r;
    if (req.title==='摸到毒') return s;
    if (req.title==='开国') return gift;
  });
  assert.equal(p.hp,p.max-1);
  assert.deepEqual(p.cooking,[fresh]);
  assert.deepEqual(g.discard,[old]);
  assert.deepEqual(s.hand,[poison,gift]);
  assert.deepEqual(p.hand,[extra,bonus]);
  assert.equal(g.pendingCooking.size,0);
});

test('开国在烹达到上限时停发，消耗后可对本轮尚未在回合外获牌的人发动',()=>{
  const {g,p,q,s}=table();
  p.hp=3;
  p.cooking=[card(),card('闪','♥','3')];
  run(g.drawCards(q,1));
  assert.equal(q.hand.length,1);
  run(g.heal(p));
  run(g.triggerCooking(p,card()));
  assert.deepEqual([p.hp,p.cooking.length],[3,1]);
  run(g.drawCards(q,1));
  assert.equal(q.hand.length,2);
  run(g.drawCards(s,1));
  assert.deepEqual([s.hand.length,p.hand.length,p.cooking.length],[2,2,2]);
});

test('烹刑致死时所有烹一并弃置，不能触发后续回复和摸牌',()=>{
  const {g,p}=table();
  const marks=[card(),card('攻'),card('药','♦','J')];
  p.cooking.push(...marks);
  p.hp=1;
  run(g.triggerCooking(p,card()),req=>assert.notEqual(req.title,'烹刑'));
  assert.equal(p.alive,false);
  assert.deepEqual(p.cooking,[]);
  assert.deepEqual(g.discard,marks);
});

test('开国摸毒转交时已先置烹，按新的上限判断能否嵌套发动，一体力不开国',()=>{
  for (const hp of [1,2,3]) {
    const {g,p,q,r}=table();
    p.hp=hp;
    const poison=card('毒'), first=card('酒'),second=card('攻');
    g.pile.push(second,card(),poison,first,card());
    run(g.drawCards(q,1),req=>req.title==='摸到毒' ? r : req.options?.[0]);
    assert.deepEqual(p.cooking,[first,second].slice(0,hp-1));
    assert.deepEqual([q.hand.length,r.hand.length,p.hand.length],[[1,0,0],[2,1,0],[2,2,2]][hp-1]);
  }
});

test('人机开国必须交牌，能用折戟替换敌方船长的连弩',()=>{
  const {g,p}=table('反');
  g.lord.gear.push(card('诸葛连弩'));
  const blade=card('折戟');
  p.hand=[card('毒'),blade];
  run(g.offerOpening(g.lord),req=>bot(g,req));
  assert.deepEqual(g.lord.gear,[blade]);
  assert.equal(p.cooking.length,1);
});

test('人机开国受烹刑威胁时保留自救牌，不对自己再次发动',()=>{
  const {g,p,q}=table('忠');
  g.active=q;
  g.lord.hp=1;
  p.hp=2;
  p.gear=[card('藤甲')];
  p.hand=[card('药')];
  run(g.offerOpening(g.lord),req=>bot(g,req));
  assert.ok(p.hand.some(c=>c.name==='药'));
  assert.equal(p.cooking.length,1);
  assert.equal(p.openingRound,undefined);
});

test('御田单纯打出不用避开烹，使用牌时避开会致命的同花色或同点数牌',()=>{
  const {g,p,q}=table();
  p.cooking.push(card('攻','♦','2'),card('酒','♦','7'));
  p.hp=2;
  const [bad,safe]=p.hand=[card(),card('闪','♥','3')];
  assert.equal(bot(g,{type:'reply',need:'闪',p,options:[bad,safe],other:q}),bad);
  assert.equal(bot(g,{type:'reply',need:'闪',p,options:[bad,safe],other:q,useDodge:true}),safe);
  const options=[card('攻','♦','7'),card('攻','♥','3')];
  assert.equal(bot(g,{type:'reply',need:'攻',forced:true,p,options,other:q}),options[1]);
  p.hand=[card('整军','♦','3')];
  assert.equal(bot(g,{type:'play',p}),null);
  p.hand=[card('整军','♥','7')];
  assert.equal(bot(g,{type:'play',p}).card,p.hand[0]);
  p.hp=1;
  assert.equal(bot(g,{type:'play',p}),null);
  p.hand=[card('整军','♥','3')];
  assert.equal(bot(g,{type:'play',p}).card,p.hand[0]);
  p.hand=[card('连营','♦'),card('雷攻','♦')];
  const play=bot(g,{type:'play',p});
  assert.equal(play.card.name,'连营');
  assert.deepEqual(play.targets,[]);
});
