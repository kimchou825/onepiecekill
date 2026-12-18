'use strict';

const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,bot}=require('../src/js/game');

const card=(name='闪',suit='♠',rank='7')=>({name,suit,rank});
function table(role='主') {
  const g=new Game({general:'幻·光月御田',role,random:()=>0.32});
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
  assert.deepEqual(p.tags,['和之国','人类']);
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

test('烹刑按使用牌的点数触发，先受火伤再弃烹，目标回血、双方各摸一张或两张',()=>{
  for (const scabbard of [false,true]) {
    const {g,p,q,r}=table();
    g.active=q;
    p.gear=[card('藤甲')];
    const mark=card('攻','♥','K');
    p.cooking.push(mark);
    r.hp=1;
    if (scabbard) r.tags=['赤鞘九侠'];
    const c=card('酒','♣','K');
    q.hand=[c];
    run(g.play(q,c,[]),req=>{
      if (req.cue?.kind==='loss') assert.equal(p.cooking.at(-1),mark);
      if (req.title==='烹刑') {
        assert.ok(!p.cooking.length && g.discard.includes(mark));
        assert.ok(!req.options.includes(p));
        return r;
      }
    });
    const count=scabbard ? 2 : 1;
    assert.deepEqual([p.hp,p.hand.length,r.hp,r.hand.length],[3,count,1+count,count]);
    assert.equal(g.discard.filter(x=>x===mark).length,1);
  }
});

test('烹刑按使用者的有效花色匹配，失感将黑桃视为红桃',()=>{
  const {g,p,q}=table();
  g.active=q;
  q.skills=['失感'];
  const heart=card('攻','♥','K'),spade=card('闪','♠','2');
  p.cooking.push(heart,spade);
  q.hand=[card('酒','♠','8')];
  run(g.play(q,q.hand[0],[]));
  assert.deepEqual(p.cooking,[spade]);
  assert.ok(g.discard.includes(heart));
  assert.equal(p.hp,p.max-1);
});

test('烹刑忽略花色点数均不同的牌、重铸和不可见的暗牌，御田自己使用同花色牌会触发',()=>{
  const {g,p,q,r}=table();
  g.active=q;
  const mark=card('闪','♥','7');
  p.cooking.push(mark);
  const [wine,chain,blade]=q.hand=[card('酒','♣','8'),card('连营','♥','8'),card('青釭剑','♥','9')];
  run(g.play(q,wine,[]));
  run(g.play(q,chain,[]));
  g.silence={owner:r,group:[r,q]};
  run(g.play(q,blade,[]));
  assert.equal(p.cooking.at(-1),mark);
  g.active=p;
  p.hand=[card('贯石斧','♥','6')];
  run(g.play(p,p.hand[0],[]));
  assert.equal(p.hp,4);
  assert.deepEqual(p.cooking,[]);
});

test('烹刑区分单纯打出与响应时使用的同花色或同点数牌',()=>{
  for (const [suit,rank] of [['♦','7'],['♠','8']]) for (const [need,context,uses] of [
    ['闪',{},false],['攻',{},false],['攻',{forced:true,borrowed:true},true],
    ['药',{rescue:true},true],['驳令',{},true]
  ]) {
    const {g,p,q,r}=table();
    const mark=card();
    p.cooking=[mark];
    const response=card(need,suit,rank);
    q.hand=[response];
    r.hp=0;
    const result=run(g.reply(q,need,'响应',r,context),req=>req.type==='reply'?response:null);
    assert.equal(result,response);
    assert.equal(p.hp,p.max-Number(uses));
    assert.deepEqual(p.cooking,uses?[]:[mark]);
  }
});

test('烹刑插入濒死，同点数救援牌不重复触发，阵亡时清理标记牌',()=>{
  for (const save of [true,false]) {
    const {g,p,q,r}=table();
    g.active=q;
    const mark=card();
    p.cooking.push(mark);
    p.hp=1;
    if (save) p.hand=[card('药')];
    q.hand=[card('酒')];
    run(g.play(q,q.hand[0],[]),req=>req.type==='reply' ? req.options[0] : req.title==='烹刑' ? r : null);
    assert.equal(p.alive,save);
    assert.equal(g.discard.filter(c=>c===mark).length,1);
    assert.equal(r.hand.length,Number(save));
    assert.equal(g.log.filter(e=>e.text.includes('【烹刑】触发')).length,1);
  }
});

test('开国按轮和获得者计次，自己回合获得牌不触发，放弃不消耗次数',()=>{
  const {g,p,q,r}=table();
  let offers=0;
  function answer(req) {
    if (req.title!=='开国') return;
    if (req.optional) return ++offers===1 ? null : '发动';
    return req.options[0];
  }
  run(g.drawCards(p,1),answer);
  for (let i=0;i<3;i++) run(g.drawCards(q,1),answer);
  run(g.drawCards(r,1),answer);
  assert.deepEqual([offers,p.hand.length,q.hand.length,r.hand.length],[3,2,4,2]);
  assert.equal(p.cooking.length,2);
  g.round++;
  run(g.drawCards(q,1),answer);
  assert.deepEqual([offers,p.hand.length,q.hand.length],[4,4,6]);
  assert.equal(p.cooking.length,3);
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
        if (req.optional) return '发动';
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
  const {g,p,q,r}=table();
  const earlier=card('闪','♥','A'),latest=card('酒','♦','2');
  p.cooking.push(earlier,latest);
  run(g.triggerCooking(q,card('攻','♠','A')),req=>req.title==='烹刑' ? r : null);
  assert.deepEqual(p.cooking,[latest]);
  assert.deepEqual(g.discard,[earlier]);
  assert.deepEqual([p.hp,r.hand.length],[4,1]);
});

test('开国可以对自己发动，交给自己的普通牌留在手里，装备牌直接替换',()=>{
  for (const gear of [false,true]) {
    const {g,p,q}=table();
    g.active=q;
    const c=gear ? card('青釭剑') : card();
    const old=card('折戟');
    p.gear=[old];
    g.pile.push(c);
    run(g.drawCards(p,1),req=>req.optional ? '发动' : c);
    assert.equal(p.hand.length,gear?1:2);
    assert.equal(p.cooking.length,1);
    assert.deepEqual(p.gear,[gear?c:old]);
    assert.equal(g.discard.includes(old),gear);
    assert.equal(p.openingRound,1);
  }
});

test('信鸽转交触发开国，御田回合外摸牌也能插入对自己发动，装备不经过手牌',()=>{
  const {g,p,q,r}=table();
  g.active=r;
  r.hand=[card()];
  const blade=card('青釭剑');
  p.hand=[blade];
  let offers=0;
  run(g.send(r,r.hand[0],q,'信鸽'),req=>{
    if (req.title!=='开国') return;
    if (req.optional) { offers++; return '发动'; }
    return req.reason.includes('交给自己') ? req.options[1] : blade;
  });
  assert.deepEqual([offers,p.hand.length,q.hand.length],[2,2,1]);
  assert.equal(p.cooking.length,2);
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

test('同花色、同点数和两者都相同的烹各结算一次，双方逐次摸牌',()=>{
  const {g,p,q,r,s}=table();
  const rank=card('闪','♥','7'),second=card('酒','♠','3'),both=card(),other=card('闪','♦','J');
  p.cooking.push(rank,second,both,other);
  r.hp=s.hp=1;
  q.hand=[card('酒')];
  const recipients=[r,s,r];
  let hits=0;
  run(g.play(q,q.hand[0],[]),req=>{
    if (req.title!=='烹刑') return;
    assert.equal(p.hp,4-hits);
    assert.equal(p.cooking.length,3-hits);
    return recipients[hits++];
  });
  assert.equal(hits,3);
  assert.deepEqual([p.hand.length,r.hp,r.hand.length,s.hp,s.hand.length],[3,3,2,2,1]);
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
  run(g.triggerCooking(enemy,card()),req=>{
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
  const {g,p,q,r}=table();
  const marks=[card('攻','♥','7'),card('闪','♠','7')];
  p.cooking.push(...marks);
  r.support=3;
  r.hp=1;
  let asks=0;
  run(g.triggerCooking(q,card()),req=>{
    if (req.title!=='烹刑') return;
    assert.equal(req.optional,true);
    assert.equal(r.hand.length,0);
    if (++asks===1) return null;
    assert.equal(bot(g,req),r);
    return r;
  });
  assert.equal(asks,2);
  assert.deepEqual([p.hp,p.hand.length,r.hp,r.hand.length],[p.max-2,1,2,1]);
  assert.deepEqual(g.discard,marks.slice().reverse());
});

test('烹刑先让目标摸牌再由御田摸牌，两人回合外获牌各可触发一次开国',()=>{
  const {g,p,q,r}=table();
  g.active=q;
  p.cooking=[card()];
  const draws=[],offers=[];
  run(g.triggerCooking(q,card()),req=>{
    if (req.title==='烹刑') return r;
    if (req.cue?.kind==='draw') draws.push(req.focus);
    if (req.title==='开国') {
      if (!req.optional) return req.options[0];
      offers.push(req.reason);
      return '发动';
    }
  });
  assert.deepEqual(draws,[r,p,p,p]);
  assert.equal(offers.length,2);
  assert.ok(offers[0].startsWith(r.name));
  assert.ok(offers[1].startsWith('自己'));
  assert.equal(r.openingRound,g.round);
  assert.equal(p.openingRound,g.round);
  assert.equal(p.cooking.length,2);
  assert.equal(g.pendingOpenings,0);
});

test('多张烹插入救援后继续，已匹配的烹不重复触发，期间开国新放的烹不追溯触发',()=>{
  const {g,p,q,r}=table();
  const first=card('闪'),second=card('攻');
  p.cooking.push(first,second);
  p.hp=1;
  p.hand=[card('药'),card('药','♥','Q')];
  const fresh=g.pile.at(-4);
  let hits=0;
  run(g.triggerCooking(q,card()),req=>{
    if (req.type==='reply') return req.options[0];
    if (req.title==='烹刑') { hits++; return r; }
    if (req.title==='开国') return req.optional ? '发动' : req.options.at(-1);
  });
  assert.deepEqual([hits,p.hp,p.alive,r.hand.length],[2,1,true,3]);
  assert.equal(p.cooking.length,1);
  assert.equal(p.cooking[0],fresh);
  assert.equal(g.pendingCooking.size,0);
});

test('满血的赤鞘九侠照常摸两张，不能选择御田自己',()=>{
  const {g,p,q,r}=table();
  p.cooking.push(card());
  r.tags=['赤鞘九侠'];
  run(g.triggerCooking(q,card()),req=>{
    if(req.title==='烹刑') {
      assert.ok(!req.options.includes(p));
      return r;
    }
  });
  assert.deepEqual([p.hp,p.hand.length,r.hp,r.hand.length],[p.max-1,2,r.max,2]);
});

test('烹刑致死时所有烹一并弃置，不能触发后续回复和摸牌',()=>{
  const {g,p,q}=table();
  const marks=[card(),card('攻'),card('药','♦','J')];
  p.cooking.push(...marks);
  p.hp=1;
  run(g.triggerCooking(q,card()),req=>assert.notEqual(req.title,'烹刑'));
  assert.equal(p.alive,false);
  assert.deepEqual(p.cooking,[]);
  assert.deepEqual(g.discard,marks);
});

function wouldOpen(g,t) {
  const request=g.offerOpening(t).next().value;
  assert.equal(request.title,'开国');
  return bot(g,request)==='发动';
}

test('船长御田先观察公开立场，保护受伤队友，不为未知身份冒险',()=>{
  const {g,p,q}=table();
  q.hp=2;
  assert.equal(wouldOpen(g,q),false);
  q.support=3;
  assert.equal(wouldOpen(g,q),true);
  p.cooking.push(card());
  assert.equal(wouldOpen(g,q),true);
  p.gear.push(card('藤甲'));
  assert.equal(wouldOpen(g,q),false);
  p.gear=[];
  p.linked=q.linked=true;
  assert.equal(wouldOpen(g,q),false);
});

test('忠臣御田保船长时计算待放的烹，避免嵌套摸牌透支体力',()=>{
  const {g,p,q}=table('忠');
  g.active=q;
  g.lord.hp=1;
  p.hp=2;
  p.hand=[card('药')];
  const offers=[];
  run(g.offerOpening(g.lord),req=>{
    const answer=bot(g,req);
    if (req.optional) offers.push(answer);
    return answer;
  });
  // A rescue card lets the second activation go through, but must be kept.
  assert.deepEqual(offers,['发动','发动']);
  assert.equal(p.cooking.length,2);
  assert.ok(p.hand.some(c=>c.name==='药'));
  assert.equal(g.pendingOpenings,0);
  assert.equal(g.lord.hand[0].name,'闪');
});

test('没有自救牌时，不为同一次开国追加致命的烹',()=>{
  const {g,p,q}=table('忠');
  g.active=q;
  g.lord.hp=1;
  p.hp=2;
  run(g.offerOpening(g.lord),req=>bot(g,req));
  assert.equal(p.cooking.length,1);
  assert.equal(p.openingRound,undefined);
  assert.equal(g.pendingOpenings,0);
});

test('反贼御田只在能压制敌方装备时向船长开国，单挑不再给对手送收益',()=>{
  const {g,p,q}=table('反');
  q.support=-3;
  g.lord.gear.push(card('诸葛连弩'));
  p.hand=[card('毒')];
  assert.equal(wouldOpen(g,g.lord),false);
  const blade=card('折戟');
  p.hand.push(blade);
  assert.equal(wouldOpen(g,g.lord),true);
  run(g.offerOpening(g.lord),req=>bot(g,req));
  assert.deepEqual(g.lord.gear,[blade]);
  for (const t of g.players) t.alive=t===p || t===g.lord;
  g.active=g.lord;
  assert.equal(wouldOpen(g,p),false);
});

test('内奸御田只在仍有多名对手、船长危急时出手',()=>{
  const {g,p,q}=table('内');
  assert.equal(wouldOpen(g,g.lord),false);
  g.lord.hp=1;
  assert.equal(wouldOpen(g,g.lord),true);
  for (const t of g.players) t.alive=[p,q,g.lord].includes(t);
  assert.equal(wouldOpen(g,g.lord),false);
});

test('御田单纯打出不用避开烹，使用牌时避开会致命的同点数或同花色牌',()=>{
  const {g,p,q}=table();
  p.cooking.push(card('攻','♥','7'),card('酒','♦','7'));
  p.hp=2;
  const [bad,safe]=p.hand=[card(),card('闪','♥','3')];
  assert.equal(bot(g,{type:'reply',need:'闪',p,options:[bad,safe],other:q}),bad);
  const options=[card('攻','♦','7'),card('攻','♥','3')];
  assert.equal(bot(g,{type:'reply',need:'攻',forced:true,p,options,other:q}),options[1]);
  p.hand=[card('整军','♥','3')];
  assert.equal(bot(g,{type:'play',p}).card,p.hand[0]);
  p.hp=1;
  assert.equal(bot(g,{type:'play',p}),null);
  p.hp=2;
  p.hand=[card('整军')];
  assert.equal(bot(g,{type:'play',p}),null);
  p.hand=[card('连营'),card('雷攻')];
  const play=bot(g,{type:'play',p});
  assert.equal(play.card.name,'连营');
  assert.deepEqual(play.targets,[]);
});
