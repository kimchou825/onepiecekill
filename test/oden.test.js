'use strict';

const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game}=require('../src/js/game');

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

test('幻·光月御田的资料和公开的烹，过期清除先于翻面跳过回合',()=>{
  const {g,p}=table();
  assert.deepEqual([p.pack,p.faction,p.alias,p.gender,p.ability,p.baseHp,p.hp],['幻','幻','千熬百煮','男','斩',4,5]);
  assert.deepEqual(p.tags,['和之国','人类']);
  const mark=card();
  p.hand=[mark];
  run(g.playPhase(p),req=>req.title==='烹刑' ? req.options[0] : null);
  assert.equal(p.cooking,mark);
  assert.ok(!p.hand.length && !g.discard.length && !g.isHidden(mark));
  p.faceDown=true;
  run(g.turn(p));
  assert.equal(p.cooking,null);
  assert.deepEqual(g.discard,[mark]);
  assert.equal(p.hp,5);
});

test('烹刑按点数或有效花色匹配使用和打出，先受火伤再弃烹，赤鞘九侠回复两点',()=>{
  for (const reply of [false,true]) {
    const {g,p,q,r}=table();
    g.active=q;
    p.gear=[card('藤甲')];
    const mark=p.cooking=card('攻','♥','K');
    r.hp=1;
    r.tags=['赤鞘九侠'];
    const c=reply ? card('闪','♣','K') : card('酒','♦','3');
    if (!reply) q.skills=['失感'];
    q.hand=[c];
    run(reply ? g.reply(q,'闪','测试',r) : g.play(q,c,[]),req=>{
      if (req.type==='reply') return c;
      if (req.cue?.kind==='loss') assert.equal(p.cooking,mark);
      if (req.title==='烹刑') {
        assert.ok(!p.cooking && g.discard.includes(mark));
        assert.ok(!req.options.includes(p));
        return r;
      }
    });
    assert.deepEqual([p.hp,r.hp,r.hand.length],[3,3,1]);
    assert.equal(g.discard.filter(x=>x===mark).length,1);
  }
});

test('烹刑忽略不匹配的牌、重铸、不可见的暗牌，御田自己的响应可以触发',()=>{
  const {g,p,q,r}=table();
  g.active=q;
  const mark=p.cooking=card();
  const [wine,chain,blade]=q.hand=[card('酒','♥','8'),card('连营'),card('青釭剑')];
  run(g.play(q,wine,[]));
  run(g.play(q,chain,[]));
  g.silence={owner:r,group:[r,q]};
  run(g.play(q,blade,[]));
  assert.equal(p.cooking,mark);
  p.hand=[card()];
  run(g.reply(p,'闪','测试',q),req=>req.type==='reply' ? req.options[0] : null);
  assert.equal(p.hp,4);
  assert.equal(p.cooking,null);
});

test('烹刑插入濒死，同花色救援牌不重复触发，阵亡时清理标记牌',()=>{
  for (const save of [true,false]) {
    const {g,p,q,r}=table();
    g.active=q;
    const mark=p.cooking=card();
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
  assert.deepEqual([offers,p.hand.length,q.hand.length,r.hand.length],[3,3,4,2]);
  g.round++;
  p.cooking=card();
  run(g.drawCards(q,1),answer);
  assert.deepEqual([offers,p.hand.length,q.hand.length],[4,3,6]);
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
    assert.equal(p.hand.length,gear?2:3);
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
  assert.deepEqual([offers,p.hand.length,q.hand.length],[2,4,1]);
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

test('公开放置毒为烹会失去体力，置底毒不属于公开移出',()=>{
  const {g,p,q,r}=table();
  p.hand=[card('毒')];
  run(g.offerCooking(p),req=>req.options?.[0]);
  assert.equal(p.hp,4);
  const poison=card('毒');
  p.hand=[poison];
  q.tags=['和之国'];
  q.hand=[card()];
  run(g.damage(q,r),req=>req.type==='multi'?[poison]:'发动');
  assert.equal(g.pile[0],poison);
  assert.deepEqual([p.hp,q.hp],[4,4]);
});
