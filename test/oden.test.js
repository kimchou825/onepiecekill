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

test('烹刑按花色触发，先受火伤再弃烹，目标回复一点，御田随后摸一张或两张',()=>{
  for (const scabbard of [false,true]) {
    const {g,p,r}=table();
    p.gear=[card('藤甲')];
    const mark=card('攻','♥','K');
    p.cooking.push(mark);
    r.hp=1;
    if (scabbard) r.tags=['赤鞘九侠'];
    const c=card('酒','♥','3');
    p.hand=[c];
    run(g.play(p,c,[]),req=>{
      if (req.cue?.kind==='loss') assert.equal(p.cooking.at(-1),mark);
      if (req.cue?.kind==='draw') assert.equal(r.hp,2);
      if (req.title==='烹刑') {
        assert.ok(!p.cooking.length && g.discard.includes(mark));
        assert.ok(!req.options.includes(p));
        return r;
      }
    });
    assert.deepEqual([p.hp,p.hand.length,r.hp,r.hand.length],[3,scabbard?2:1,2,0]);
    assert.equal(g.discard.filter(x=>x===mark).length,1);
  }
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
    run(g.play(p,blade,[]),req=>req.type==='reply' ? req.options[0] : req.title==='烹刑' ? r : null);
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
  assert.deepEqual([p.hand.length,q.hand.length,r.hand.length,p.cooking.length],[1,5,2,2]);
  g.round++;
  run(g.drawCards(q,1),give);
  assert.deepEqual([p.hand.length,q.hand.length,p.cooking.length],[3,7,3]);
});

test('开国以当前体力为上限，已有的烹保留，错过首次获牌不能在同轮补发',()=>{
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
  run(g.drawCards(q,1));
  run(g.drawCards(r,1));
  assert.deepEqual([q.hand.length,r.hand.length,p.hand.length],[2,2,0]);
  run(g.drawCards(s,1));
  assert.deepEqual([s.hand.length,p.hand.length,p.cooking.length],[2,3,4]);
  assert.deepEqual(p.cooking.slice(0,3),marks);
});

test('开国以交牌前的烹数加一摸牌，交出普通牌或装备后才置入牌堆顶的烹',()=>{
  for (const equip of [false,true]) {
    const {g,p,q}=table();
    const old=[card(),card()];
    p.cooking.push(...old);
    const gift=card(equip?'青釭剑':'闪'), mark=card('毒','♣','2');
    g.pile.push(mark,card(),card(),gift);
    run(g.offerOpening(q),req=>{
      if (req.title==='开国') {
        assert.equal(req.optional,false);
        assert.equal(p.hand.length,3);
        assert.deepEqual(p.cooking,old);
        return gift;
      }
      assert.notEqual(req.title,'摸到毒');
    });
    assert.deepEqual(p.cooking,[...old,mark]);
    assert.equal(p.hand.length,2);
    assert.deepEqual(equip?q.gear:q.hand,[gift]);
    assert.equal(p.hp,p.max);
  }
});

test('烹刑可以命中较早放置的烹，未匹配的保留',()=>{
  const {g,p,r}=table();
  const earlier=card('闪','♥','A'),latest=card('酒','♦','2');
  p.cooking.push(earlier,latest);
  run(g.triggerCooking(p,card('攻','♥','3')),req=>req.title==='烹刑' ? r : null);
  assert.deepEqual(p.cooking,[latest]);
  assert.deepEqual(g.discard,[earlier]);
  assert.deepEqual([p.hp,r.hand.length],[4,0]);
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
  assert.deepEqual([picks,p.hand.length,q.hand.length],[1,1,1]);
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
    assert.equal(p.hp,4-hits);
    assert.equal(p.cooking.length,3-hits);
    return recipients[hits++];
  });
  assert.equal(hits,3);
  assert.deepEqual([p.hand.length,r.hp,r.hand.length,s.hp,s.hand.length],[2,2,0,2,0]);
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
    assert.equal(req.optional,true);
    assert.equal(r.hand.length,0);
    if (++asks===1) return null;
    assert.equal(bot(g,req),r);
    return r;
  });
  assert.equal(asks,2);
  assert.deepEqual([p.hp,p.hand.length,r.hp,r.hand.length],[p.max-2,1,2,0]);
  assert.deepEqual(g.discard,marks.slice().reverse());
});

test('烹刑无人需要治疗时人机可选满体力角色摸牌，优先赤鞘九侠',()=>{
  for (const scabbard of [false,true]) {
    const {g,p,r}=table();
    if (scabbard) r.tags=['赤鞘九侠'];
    p.cooking=[card()];
    run(g.triggerCooking(p,card()),req=>{
      if (req.title!=='烹刑') return;
      const choice=bot(g,req);
      if (scabbard) assert.equal(choice,r);
      assert.equal(choice.hp,choice.max);
      return choice;
    });
    assert.equal(p.hand.length,scabbard?2:1);
    assert.equal(r.hand.length,0);
  }
});

test('满血的赤鞘九侠仍可选，只有御田摸两张，回合外也不会触发自身开国',()=>{
  const {g,p,q,r}=table();
  g.active=q;
  p.cooking=[card()];
  r.tags=['赤鞘九侠'];
  run(g.triggerCooking(p,card()),req=>{
    assert.notEqual(req.title,'开国');
    if (req.title==='烹刑') {
      assert.ok(!req.options.includes(p));
      return r;
    }
  });
  assert.deepEqual([p.hp,p.hand.length,r.hp,r.hand.length],[p.max-1,2,r.max,0]);
  assert.equal(p.openingRound,undefined);
  assert.equal(r.openingRound,undefined);
  assert.equal(p.cooking.length,0);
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
    if (req.title==='烹刑') { hits++; return r; }
    return null;
  });
  assert.deepEqual([hits,p.hp,p.alive,r.hp,r.hand.length],[2,1,true,3,0]);
  assert.equal(g.pendingCooking.size,0);
  assert.deepEqual(p.cooking,[]);
});

test('烹刑奖励摸毒转交触发开国，新放的同花色烹不追溯结算',()=>{
  const {g,p,r,s}=table();
  r.tags=['赤鞘九侠'];
  const old=card(),fresh=card('攻'),gift=card('闪','♦'),poison=card('毒','♣');
  p.cooking=[old];
  const extra=card('闪','♥','A');
  g.pile.push(fresh,gift,extra,poison);
  run(g.triggerCooking(p,card()),req=>{
    if (req.title==='烹刑') return r;
    if (req.title==='摸到毒') return s;
    if (req.title==='开国') return gift;
  });
  assert.equal(p.hp,p.max-1);
  assert.deepEqual(p.cooking,[fresh]);
  assert.deepEqual(g.discard,[old]);
  assert.deepEqual(s.hand,[poison,gift]);
  assert.deepEqual(p.hand,[extra]);
  assert.equal(g.pendingCooking.size,0);
});

test('开国在烹达到上限时停发，消耗后可对本轮尚未在回合外获牌的人发动',()=>{
  const {g,p,q,r,s}=table();
  p.hp=2;
  p.cooking=[card(),card('闪','♥','3')];
  run(g.drawCards(q,1));
  assert.equal(q.hand.length,1);
  run(g.heal(p));
  run(g.triggerCooking(p,card()),req=>req.title==='烹刑' ? r : null);
  assert.deepEqual([p.hp,p.cooking.length],[2,1]);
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

test('开国摸毒转交时插入结算，放烹时再检查上限',()=>{
  for (const hp of [1,2]) {
    const {g,p,q,r}=table();
    p.hp=hp;
    p.hand=[card('酒')];
    const poison=card('毒');
    g.pile.push(poison,card());
    run(g.drawCards(q,1),req=>req.title==='摸到毒' ? r : req.options?.[0]);
    assert.equal(p.cooking.length,hp);
    assert.equal(q.hand.length,2);
    assert.equal(r.hand.length,2);
    assert.equal(p.hand.length,0);
    assert.equal(g.pendingOpenings,0);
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
  p.hp=1;
  p.hand=[card('药')];
  run(g.offerOpening(g.lord),req=>bot(g,req));
  assert.ok(p.hand.some(c=>c.name==='药'));
  assert.equal(p.cooking.length,1);
  assert.equal(p.openingRound,undefined);
  assert.equal(g.pendingOpenings,0);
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
