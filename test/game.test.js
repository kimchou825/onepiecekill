'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Game, bot, virtualCopy, validTargets, seatSelection, equipmentSlots, slot, cards, deck, allCards, identities, range, limit } = require('../src/js/game');

function seeded(seed) {
  return () => {
    seed = Math.imul(seed,1664525) + 1013904223 >>> 0;
    return seed / 4294967296;
  };
}

function exhaust(stream, answer = () => null) {
  let item = stream.next();
  let ticks = 0;
  while (!item.done) {
    assert.ok(++ticks < 20000, '对局未能结算');
    item = stream.next(answer(item.value));
  }
  return item.value;
}

function setup() {
  const g = new Game({role:'主', random:seeded(5)});
  for (const p of g.players) {
    p.hand = [];
    p.skills = [];
    p.armor = 0;
    p.hp = p.max = p === g.lord ? 5 : 4;
  }
  return g;
}
const card = name => ({ name, rank: '5', suit: '♠' });
const reply = r => r.options?.[0];

test('最后一张牌离堆即改变所有实体桃，放回牌顶或重复洗牌不重置，新对局恢复',()=>{
  const g=setup(),[p,q]=g.players;
  const [held,last,stored]=deck.filter(c=>c.name==='药');
  p.hp--;
  p.hand=[held]; q.cargo=[stored];
  g.pile=[last,card('闪')];
  g.top();
  assert.equal(g.plan(p,held).healing,true);
  assert.equal(g.draw(p,1),1);
  assert.equal(g.pile.length,0);
  assert.equal(g.peachesChanged,true);
  for (const [owner,c] of [[p,held],[p,last],[q,stored]]) {
    assert.equal(g.plan(owner,c).min,1);
    assert.equal(g.playName(owner,c),'攻');
    assert.equal(c.name,'药');
  }
  g.pile.push(card('攻'));
  assert.equal(g.playName(p,last),'攻');
  g.discard.push(card('攻'),card('闪'));
  g.draw(q,3);
  g.resetTurn();
  assert.equal(g.playName(p,held),'攻');
  assert.equal(g.log.filter(e=>e.text.includes('牌堆首次耗尽')).length,1);
  assert.equal(setup().peachesChanged,false);
});

test('耗尽后桃当普通杀使用，限制距离次数，保留实体花色，能用朱雀羽扇转火杀',()=>{
  const g=setup(),[p,q,r]=g.players;
  const peach=deck.find(c=>c.name==='药');
  g.pile=[peach];g.draw(p,1);
  p.hp--; p.skills=['庸医'];
  const before=p.hp;
  assert.ok(!g.plan(p,peach).targets.includes(r));
  assert.ok(!validTargets(g.plan(p,peach),[]));
  q.gear=[card('藤甲')];
  p.gear=[card('朱雀羽扇')];
  assert.ok(validTargets(g.plan(p,peach),[q]));
  assert.equal(g.plan(p,peach).blocked.get(q),'藤甲');
  assert.ok(g.plan(p,peach,'朱雀羽扇').targets.includes(q));
  exhaust(g.play(p,peach,[q],'朱雀羽扇'));
  assert.equal(q.hp,q.max-2);
  assert.equal(p.hp,before);
  assert.equal(g.attacks,1);
  assert.match(g.plan(p,card('药')).reason,/次数/);
  assert.equal(g.discard.at(-1),peach);
  assert.ok(g.log.some(e=>e.cardId===peach.id && e.text.includes('桃（视为火杀）')));
});

test('耗尽后实体桃不能救援，普通酒可自救，手牌和木牛存牌都能按需打出杀或闪',()=>{
  for (const need of ['攻','闪']) {
    const g=setup(),[p,q]=g.players;
    g.pile=[card('攻')];g.top();
    const peach=card('药'),stored=card('药');
    p.hand=[peach];p.cargo=[stored];
    assert.equal(exhaust(g.reply(p,'药','救援',q),reply),false);
    assert.equal(exhaust(g.reply(p,'药','救援',p),reply),false);
    for (const c of [stored,peach]) {
      assert.equal(exhaust(g.reply(p,need,'响应',q),req=>req.type==='reply'?c:null),c);
      assert.equal(g.discard.at(-1),c);
      assert.match(g.log.at(-1).text,need==='攻'?/桃（视为杀）/:/桃（视为闪）/);
    }
    p.hand=[card('药'),card('酒')];
    q.hp=1;
    exhaust(g.damage(q,null),reply);
    assert.ok(!q.alive);
    p.hp=1;
    exhaust(g.damage(p,null),reply);
    assert.ok(p.alive && p.hp===1);
    assert.deepEqual(p.hand.map(c=>c.name),['药']);
  }
});

test('耗尽后借刀杀人与青龙偃月刀用桃出杀时按普通杀结算',()=>{
  const g=setup(),[p,q,r]=g.players;
  g.pile=[card('闪')];g.top();
  q.gear=[card('青龙偃月刀')];
  q.hand=[card('药'),card('药')];
  r.hand=[card('闪')];
  const attacks=[];
  exhaust(g.single(p,q,'借势',r),req=>{
    if (req.cue?.kind==='attack') attacks.push(req.cue.name);
    if (req.type==='reply') return reply(req);
  });
  assert.deepEqual(attacks,['攻','攻']);
  assert.equal(r.hp,r.max-1);
  assert.equal(q.hand.length,0);
  assert.equal(g.discard.filter(c=>c.name==='药').length,2);
});

test('耗尽后鼓舞的酒转桃仍可救人，自陨手牌和木牛中的桃都只作闪',()=>{
  const prior=setup(),[a,b]=prior.players;
  prior.pile=[card('攻')];prior.top();
  a.skills=['鼓舞'];a.hand=[card('酒')]; b.hp=1;
  exhaust(prior.damage(b,null),reply);
  assert.ok(b.alive && b.hp===1);
  assert.equal(a.hand.length,0);
  const g=escortGame(),[p,q]=g.players;
  p.dodgeConversion=true;
  const stored=card('药'),held=card('药');
  p.cargo=[stored];g.pile=[held];g.draw(p,1);
  assert.match(g.plan(p,held).reason,/视为闪/);
  assert.match(g.plan(p,stored).reason,/视为闪/);
  assert.equal(exhaust(g.reply(p,'攻','南蛮入侵',q),reply),false);
  assert.equal(exhaust(g.reply(p,'闪','万箭齐发',q),reply),held);
  assert.equal(exhaust(g.reply(p,'闪','万箭齐发',q),reply),stored);
});

test('庸医判定取走最后一张牌，已发动的桃继续回血，此后不能再用实体桃治疗',()=>{
  const g=doctorGame('♥'),p=g.players[0];
  p.hp=1;p.hand=[card('药'),card('药')];
  exhaust(g.play(p,p.hand[0],[]));
  assert.equal(g.peachesChanged,true);
  assert.equal(p.hp,3);
  assert.equal(g.plan(p,p.hand[0]).min,1);
  assert.equal(exhaust(g.reply(p,'药','救援',p),reply),false);
});

test('五谷丰登耗尽牌堆后，人机能主动使用桃攻击并遵守出杀次数',()=>{
  const g=setup(),[p]=g.players;
  const peach=card('药');
  p.hp--;
  g.pile=[peach];
  exhaust(g.mass(p,'分粮',[],[p]),reply);
  const move=bot(g,{type:'play',p});
  assert.equal(move.card,peach);
  assert.equal(move.targets.length,1);
  const target=move.targets[0];
  exhaust(g.play(p,peach,move.targets));
  assert.equal(target.hp,target.max-1);
  assert.equal(p.hp,p.max-1);
  p.hand=[card('药')];
  assert.equal(bot(g,{type:'play',p}),null);
});

test('空手进入出牌阶段或只有闪时，均等待玩家结束回合',()=>{
  for (const hand of [[],[card('闪')]]) {
    const g=setup(), p=g.players[0];
    p.delays.push(card('断粮'));
    g.pile.push(card('闪'));
    p.hand=hand;
    let prompts=0;
    exhaust(g.turn(p),req=>{
      if (req.type!=='play') return;
      assert.equal(g.phase,'出牌');
      assert.equal(req.p,p);
      prompts++;
      return null;
    });
    assert.equal(prompts,1);
    assert.equal(g.phase,'结束');
  }
});

test('用完最后一张牌仍有出牌操作，电脑可自行结束空手回合',()=>{
  const g=setup(), [p,q]=g.players;
  p.delays.push(card('断粮'));
  g.pile.push(card('闪'));
  const last=card('诸葛连弩');
  p.hand=[last];
  const counts=[];
  exhaust(g.turn(p),req=>{
    if (req.type!=='play') return;
    counts.push(p.hand.length);
    return p.hand.length ? {card:last,targets:[]} : null;
  });
  assert.deepEqual(counts,[1,0]);
  q.skills=[];
  exhaust(g.turn(q),req=>bot(g,req));
  assert.equal(g.phase,'结束');
});

test('乐不思蜀跳过出牌阶段时无需手动结束',()=>{
  const g=setup(), p=g.players[0];
  p.delays=[card('围城')];
  g.pile=[card('闪')];
  exhaust(g.turn(p),req=>assert.notEqual(req.type,'play'));
  assert.equal(g.skipPlay,true);
});

test('摸牌提示只含实际张数，重铸和首回合摸牌沿用相同事件', () => {
  const g = setup();
  const [p,q] = g.players;
  g.pile = [card('闪')];
  const drawn = g.drawCards(q,1).next().value;
  assert.equal(drawn.focus,q);
  assert.deepEqual(drawn.cue,{kind:'draw',count:1});
  assert.equal(drawn.card,null);
  assert.ok(!drawn.text.includes('闪'));
  p.hand.push(card('连营'));
  const recast = g.play(p,p.hand[0],[]);
  recast.next();
  assert.deepEqual(recast.next().value.cue,{kind:'draw',count:1});
  const first = new Game({role:'主',general:'贝尔梅尔',random:seeded(4)});
  const stream = first.run();
  let cur = stream.next().value;
  while (cur.cue?.kind !== 'draw') cur = stream.next(cur.type === 'event' ? undefined : bot(first,cur)).value;
  assert.deepEqual(cur.cue,{kind:'draw',count:2});
  cur = stream.next().value;
  while (cur.type !== 'play') cur = stream.next(cur.type === 'event' ? undefined : bot(first,cur)).value;
  assert.equal(cur.type,'play');
});

test('所有可主动使用的牌都按印刷牌名宣告，并提供出牌或攻击提示', () => {
  for (const [name,def] of Object.entries(cards)) {
    if (def.passive || def.reply) continue;
    const g = setup();
    const [p,q] = g.players;
    if (name==='生命归还') g.deck=allCards;
    const print = allCards.find(c => c.name === name);
    p.hand.push(print);
    p.hp--;
    q.hand.push(card('闪'));
    q.gear.push(card('诸葛连弩'));
    const plan = g.plan(p,print);
    assert.equal(plan.reason,undefined,def.label);
    const targets = plan.victims ? [q,plan.victims.get(q)[0]] : plan.targets.slice(0,plan.min);
    const event = g.play(p,print,targets).next().value;
    assert.equal(event.card,print);
    assert.ok(event.text.includes('「'+print.label+'」'));
    assert.equal(event.cue.kind,def.attack ? 'attack' : 'use');
    assert.equal(event.cue.source,p.id);
    if (def.replyWith) assert.deepEqual(event.cue.targets,[1,2,3,4,5,6,7]);
  }
});

test('按对方手牌位置拆取，首张、中间、末张均准确，存牌不占位置',()=>{
  for (const name of ['拆营','夺粮','互市','寒冰剑','藏子']) {
    for (const handIndex of [0,2,4]) {
      const g=setup(), [p,q]=g.players;
      g.random=()=>assert.fail('选定位置后不能再随机抽牌');
      const hand=['攻','闪','药','闪','酒'].map(card);
      q.hand=hand.slice();
      q.cargo=[card('毒')];
      q.gear=[card('木牛流马')];
      q.delays=[card('围城')];
      const gain=['夺粮','互市'].includes(name);
      const take=g.take(p,q,name);
      const req=take.next().value;
      assert.equal(req.handCount,5);
      assert.equal(req.action,gain?'获得':'弃置');
      assert.deepEqual(req.visible,name==='寒冰剑'?q.gear:[...q.gear,...q.delays]);
      const event=take.next({handIndex}).value;
      assert.equal((gain?p.hand:g.discard)[0],hand[handIndex]);
      assert.deepEqual(q.hand,hand.filter((_,i)=>i!==handIndex));
      assert.equal(q.cargo.length,1);
      assert.equal(event.card,gain?null:hand[handIndex]);
      if(gain)assert.match(event.text,/一张手牌/);
    }
  }
});

test('连续选牌按剩余顺序重新编号，推心置腹有牌时至少取一张',()=>{
  const g=setup(), [p,q]=g.players;
  const [a,b,c,d]=q.hand=['攻','药','闪','酒'].map(card);
  for (const n of [4,3]) {
    exhaust(g.take(p,q,'寒冰剑'),req=>{
      if (req.type==='take') {
        assert.equal(req.handCount,n);
        return {handIndex:1};
      }
    });
  }
  assert.deepEqual(g.discard,[b,c]);
  assert.deepEqual(q.hand,[a,d]);
  assert.throws(()=>exhaust(g.single(p,q,'互市'),req=>{
    if (req.type==='take') {
      assert.equal(req.optional,false);
      return [];
    }
  }),/选牌数量无效/);
  assert.deepEqual(q.hand,[a,d]);
});

test('无效位置不改取别的手牌，公开区域可直接选定装备或判定牌',()=>{
  const g=setup(), [p,q]=g.players;
  const hand=card('闪'), gear=card('诸葛连弩'), delay=card('断粮');
  q.hand=[hand]; q.gear=[gear]; q.delays=[delay];
  for (const pick of [null,hand,{handIndex:-1},{handIndex:1},{handIndex:0.5}]) {
    assert.throws(()=>exhaust(g.take(p,q,'夺粮'),()=>pick),/手牌位置无效/);
  }
  exhaust(g.take(p,q,'拆营'),()=>delay);
  exhaust(g.take(p,q,'夺粮'),()=>gear);
  assert.deepEqual(q.hand,[hand]);
  assert.deepEqual(g.discard,[delay]);
  assert.deepEqual(p.hand,[gear]);
});

test('趁火打劫只选手牌，展示并交出所选位置的同一张牌',()=>{
  const g=setup(), [p,q]=g.players;
  const [a,b,c]=q.hand=['攻','药','闪'].map(card);
  q.gear=[card('诸葛连弩')];
  p.hand=[card('索贡')];
  let shown;
  exhaust(g.play(p,p.hand[0],[q]),req=>{
    if(req.type==='take'){
      assert.deepEqual(req.visible,[]);
      assert.equal(req.action,'展示');
      assert.equal(req.handCount,3);
      return {handIndex:1};
    }
    if(req.text?.includes('展示'))shown=req.card;
    if(req.type==='pick')return '交出此牌';
  });
  assert.equal(shown,b);
  assert.deepEqual(p.hand,[b]);
  assert.deepEqual(q.hand,[a,c]);
});

test('趁火打劫展示毒后交牌不触发毒，拒交时引蜂衣仍增加锦囊伤害',()=>{
  for (const choice of ['交出此牌','承受伤害']) {
    const g=setup(), [p,q]=g.players;
    const [poison]=q.hand=[card('毒')];
    q.gear=[card('引蜂衣')];
    exhaust(g.single(p,q,'索贡'),req=>{
      if (req.type==='take') return {handIndex:0};
      if (req.type==='pick') return choice;
    });
    const given=choice==='交出此牌';
    assert.equal(q.hp,given?q.max:q.max-2);
    assert.deepEqual(p.hand,given?[poison]:[]);
    assert.deepEqual(q.hand,given?[]:[poison]);
  }
});

test('顺手牵羊选牌仍能看公开区域，转移和回放对旁观者隐藏所有牌面',()=>{
  for (const [zone,name] of [['hand','毒'],['gear','八卦阵'],['delays','围城']]) {
    const g=setup(), [,p,q]=g.players;
    const taken=deck.find(c=>c.name===name);
    q[zone]=[taken];
    p.hand=[deck.find(c=>c.name==='夺粮')];
    const before=g.log.length;
    let moved=false;
    exhaust(g.play(p,p.hand[0],[q]),req=>{
      if (req.type==='take') {
        assert.deepEqual(req.visible,zone==='hand'?[]:[taken]);
        return zone==='hand'?{handIndex:0}:taken;
      }
      if (req.cue?.kind==='move') {
        moved=true;
        assert.equal(req.card,null);
        assert.deepEqual(req.cue,{kind:'move',from:q.id,to:p.id,count:1});
      }
    });
    assert.ok(moved);
    assert.deepEqual(p.hand,[taken]);
    assert.deepEqual(q[zone],[]);
    assert.equal(q.hp,q.max);
    for (const entry of g.log.slice(before)) {
      assert.notEqual(entry.cardId,taken.id);
      assert.ok(!entry.text.includes(taken.label));
      assert.ok(!entry.discardIds?.includes(taken.id));
    }
  }
});

test('顺手牵羊、信鸽用牌背转移手牌，公开赠予展示牌面', () => {
  const g = setup();
  const [p,q] = g.players;
  const secret = deck.find(c => c.label === '桃' && c.gift);
  q.hand.push(secret);
  const take = g.take(p,q,'夺粮');
  take.next();
  const gain = take.next({handIndex:0}).value;
  assert.deepEqual(gain.cue,{kind:'move',from:1,to:0,count:1});
  assert.equal(gain.card,null);
  assert.ok(!gain.text.includes(secret.label));
  const sent = g.send(p,secret,q,'信鸽').next().value;
  assert.deepEqual(sent.cue,{kind:'move',from:0,to:1,count:1});
  assert.equal(sent.card,null);
  const gift = g.send(q,secret,p,'赠予').next().value;
  assert.equal(gift.card,secret);
  assert.ok(gift.text.includes('「桃」'));
});

test('多目标攻击、闪和扣血分别发出提示，伤害数值按防具结算', () => {
  const g = setup();
  const [p,q,r,s] = g.players;
  p.gear.push(card('方天画戟'));
  p.hand.push(card('炎攻'));
  q.hand.push(card('闪'));
  r.gear.push(card('藤甲'));
  s.gear.push(card('白银狮子'));
  g.addWine(p);
  const cues = [];
  exhaust(g.play(p,p.hand[0],[q,r,s]),event => {
    if (event.cue) cues.push([event.focus.id,event.cue]);
    return reply(event);
  });
  assert.deepEqual(cues,[
    [1,{kind:'attack',source:0,targets:[1,2,3],name:'炎攻'}],
    [1,{kind:'dodge'}],
    [2,{kind:'loss',amount:3}],
    [3,{kind:'loss',amount:1}]
  ]);
});

test('借势与追击从实际出牌者连线，单挑响应和赠予不连线', () => {
  const g = setup();
  const [p,q,r] = g.players;
  q.skills=[]; // Keep the attack animation fixture independent of random hero skills.
  p.hand.push(card('借势'));
  q.gear.push(card('青龙偃月刀'));
  q.hand.push(card('攻'),card('雷攻'));
  r.hand.push(card('闪'));
  const attacks = [];
  const answer = event => {
    if (event.cue?.kind === 'attack') attacks.push(event.cue);
    return event.type === 'pick' ? r : reply(event);
  };
  exhaust(g.play(p,p.hand[0],[q,r]),answer);
  p.hand.push(card('单挑'));
  q.hand.push(card('攻'));
  exhaust(g.play(p,p.hand[0],[q]),answer);
  p.hand.push({...card('攻'),gift:true});
  exhaust(g.play(p,p.hand[0],[q],'赠予'),answer);
  assert.deepEqual(attacks,[
    {kind:'attack',source:1,targets:[2],name:'攻'},
    {kind:'attack',source:1,targets:[2],name:'雷攻'}
  ]);
});

test('军八身份、起手牌、船长加体力与首回合', () => {
  for (const role of ['主','忠','内','反','随机']) {
    const g = new Game({role,random:seeded(11)});
    if (role !== '随机') assert.equal(g.players[0].role,role);
    assert.deepEqual(g.players.map(p=>p.role).sort(),identities.slice().sort());
    assert.ok(g.players.every(p => p.hand.length === 4 && p.hp === (p.initialHp ?? p.baseHp) + Number(p === g.lord)));
    assert.equal(new Set(g.players.map(p=>p.name)).size,8);
    // Test the base turn independent of start-of-game and extra draw skills.
    for (const p of g.players) p.skills=[];
    const it = g.run();
    let state = it.next();
    while (state.value.type !== 'play') state = it.next(null);
    assert.equal(state.value.p,g.lord);
    assert.equal(g.lord.hand.length,6);
    const discard = it.next(null).value;
    if (g.lord.hp>=6) {
      assert.notEqual(discard.type,'discard');
      assert.equal(g.lord.hand.length,6);
      continue;
    }
    assert.equal(discard.type,'discard');
    assert.equal(discard.count,6 - g.lord.hp);
    it.next(g.lord.hand.filter(c => c.name !== '毒').slice(0,discard.count));
    assert.equal(g.lord.hand.length,g.lord.hp);
  }
});

test('距离沿存活座位计算，装备替换、出攻次数和目标选择', () => {
  const g = setup();
  const [p,,q] = g.players;
  const basic = card('攻');
  assert.deepEqual(g.plan(p,basic).targets,[g.players[1],g.players[7]]);
  g.players[1].alive = false;
  assert.equal(g.distance(p,q),1);
  q.gear.push(card('绝影'));
  assert.equal(g.distance(p,q),2);
  p.gear.push(card('赤兔'));
  assert.equal(g.distance(p,q),1);
  p.gear.push(card('方天画戟'));
  assert.equal(range(p),4);
  p.hand.push(basic,card('诸葛连弩'));
  exhaust(g.play(p,basic,[q]));
  assert.ok(g.plan(p,basic).reason);
  exhaust(g.play(p,p.hand[0],[]));
  assert.equal(limit(p),Infinity);
  assert.equal(range(p),1);
  assert.equal(p.gear.length,2);
  assert.equal(g.plan(p,basic).reason,undefined);
});

test('闪抵消攻击，酒加伤，属性伤害沿连营只传递一遍', () => {
  const g = setup();
  const [p,q,t,u] = g.players;
  p.hand.push(...['攻','酒','雷攻'].map(card));
  q.hand.push(card('闪'));
  q.linked = t.linked = u.linked = true;
  exhaust(g.play(p,p.hand[0],[q]),reply);
  assert.equal(q.hp,4);
  assert.equal(q.hand.length,0);
  g.resetTurn();
  exhaust(g.play(p,p.hand[0],[]));
  exhaust(g.play(p,p.hand[0],[q]));
  assert.ok([q,t,u].every(x => x.hp === x.max-2 && !x.linked));
  assert.equal(g.hasWine(p),false);
});

test('连续驳令消耗目标最后一张手牌，取牌安全结束', () => {
  const g = setup();
  const [p,q] = g.players;
  p.hand.push(card('夺粮'));
  q.hand.push(card('驳令'));
  g.players[2].hand.push(card('驳令'));
  exhaust(g.play(p,p.hand[0],[q]),r => {
    assert.notEqual(r.type,'take');
    return reply(r);
  });
  assert.equal(q.hand.length,0);
  assert.equal(g.discard.length,3);
});

test('延时牌按后进先出顺序判定，断粮失败后跳过摸牌', () => {
  const g = setup();
  const p = g.lord;
  p.delays.push(card('断粮'),card('围城'));
  g.pile.push(card('攻'),{ ...card('药'), suit:'♥' });
  exhaust(g.turn(p));
  assert.equal(p.delays.length,0);
  assert.equal(g.skipPlay,false);
  assert.equal(g.skipDraw,true);
  assert.equal(p.hand.length,0);
});

test('负体力允许连续救援，击败反贼摸三张，误杀忠臣清空手牌与装备', () => {
  const g = setup();
  const p = g.lord;
  const rebel = g.players.find(q=>q.role === '反');
  const loyal = g.players.find(q=>q.role === '忠');
  rebel.hp = 1;
  p.hand.push(card('药'),card('药'));
  exhaust(g.damage(rebel,p,2),req=>req.type==='reply' ? reply(req) : null);
  assert.equal(rebel.hp,1);
  assert.equal(p.hand.length,0);
  exhaust(g.damage(rebel,p));
  assert.equal(rebel.alive,false);
  assert.equal(p.hand.length,3);
  p.gear.push(card('赤兔'));
  p.delays.push(card('围城'));
  exhaust(g.damage(loyal,p,4));
  assert.equal(p.hand.length+p.gear.length,0);
  assert.equal(p.delays.length,1);
});

test('主忠、反贼及内奸的胜利条件', () => {
  for (const win of ['主忠','反','内']) {
    const g = setup();
    const spy = g.players.find(q=>q.role === '内');
    if (win === '主忠') {
      for (const p of g.players.filter(p=>p.role==='反')) p.alive = false;
      exhaust(g.damage(spy,g.lord,4));
    } else {
      if (win === '内') for (const p of g.players) p.alive = p === spy || p === g.lord;
      exhaust(g.damage(g.lord,spy,5));
    }
    assert.equal(g.winner,win);
  }
});

test('500 局可复现模拟均正常结算，牌的总数与唯一性保持不变', () => {
  const wins = new Set();
  assert.equal(Object.values(cards).reduce((n,c)=>n+c.count,0),allCards.length);
  for (let i=1; i<=500; i++) {
    const g = new Game({ random:seeded(i) });
    wins.add(exhaust(g.run(),request=>bot(g,request)));
    for (const p of g.seats) {
      assert.ok(p.gear.every(c=>equipmentSlots.includes(cards[c.name].slot)));
      assert.ok(p.fortress.every(c=>!cards[c.name].slot));
      const limited=p.gear.map(c=>cards[c.name].slot).filter(key=>key!=='武器' || !p.skills.includes('头目'));
      assert.equal(new Set(limited).size,limited.length);
    }
    const all = [...g.pile, ...g.discard, ...g.removed, ...g.seats.flatMap(p=>[...p.hand,...p.gear.filter(c=>!virtualCopy(c)),...p.delays.filter(c=>!virtualCopy(c)),...p.cargo,...p.cooking,...p.books,...p.souls,...p.medicine,...p.fortress,...p.gold])];
    assert.equal(all.length,g.deck.length);
    assert.deepEqual(all.map(c=>c.id).sort((a,b)=>a-b),g.deck.map(c=>c.id));
  }
  assert.deepEqual(new Set([...wins].filter(result=>result!=='平局')),new Set(['主忠','内','反']));
});

test('213 张保留原牌序，按印刷花色点数补入标准 EX 和军争木牛流马', () => {
  const base = deck.slice(0,208);
  assert.deepEqual(deck.slice(208).map(c=>[c.pack,c.suit+c.rank,c.label]),[
    ['标准','♠2','寒冰剑'],['标准','♣2','仁王盾'],['标准','♥Q','闪电'],
    ['标准','♦Q','无懈可击'],['军争','♦5','木牛流马']
  ]);
  assert.deepEqual(['标准','军争','用间'].map(pack=>deck.filter(c=>c.pack===pack).length),[108,53,52]);
  assert.equal(deck.length,213);
  assert.equal(new Set(deck.map(c => c.id)).size,213);
  assert.equal(new Set(deck.map(c => c.label)).size,58);
  for (const suit of '♠♥♣♦') {
    for (const rank of 'A 2 3 4 5 6 7 8 9 10 J Q K'.split(' ')) {
      const prints = base.filter(c => c.suit === suit && c.rank === rank);
      assert.deepEqual(prints.map(c => c.pack).sort(),['标准','标准','军争','用间'].sort());
    }
  }
  assert.deepEqual(['基本','锦囊','延时','装备'].map(kind =>
    deck.filter(c => cards[c.name].kind === kind).length),[114,58,7,34]);
  assert.equal(deck.filter(c => c.gift).length,22);
  assert.ok(deck.every(c => !c.gift || c.pack === '用间'));
  assert.deepEqual(deck.filter(c=>c.label === '闪电').map(c=>c.suit+c.rank),['♠A','♥Q']);
  assert.deepEqual(deck.filter(c=>c.suit === '♦' && c.rank === 'Q').map(c=>c.label),['方天画戟','桃','火攻','闪','无懈可击']);
  assert.deepEqual(deck.filter(c=>c.suit === '♦' && c.rank === '9').map(c=>c.label),['杀','闪','酒','推心置腹']);
  assert.deepEqual(deck.filter(c=>c.suit === '♦' && c.rank === '2').map(c=>[c.label,c.gift]),
    [['闪',false],['闪',false],['桃',false],['闪',false]]);
  assert.deepEqual(deck.filter(c=>c.label==='闪' && c.gift).map(c=>c.suit+c.rank),['♥2']);
  assert.deepEqual(deck.filter(c=>c.label === '刺杀').map(c=>c.suit+c.rank),
    ['♠6','♠7','♠8','♣2','♣6','♣7','♣8','♣9','♣10','♦K']);
  for (const role of ['主','忠','反','内','随机']) {
    const g = new Game({role,random:seeded(16)});
    if (role!=='随机') assert.equal(g.players[0].role,role);
    assert.ok(g.players.every(p=>p.hand.length===4));
    const all = g.players.flatMap(p=>p.hand.concat(p.medicine)).concat(g.pile);
    assert.deepEqual(all.sort((a,b)=>a.id-b.id),deck);
    assert.ok(g.pile.every(c => g.cardsById[c.id] === c && deck[c.id] !== c));
  }
});

test('用间女装、折戟和驽马沿用本项目牌名、编号、花色点数和赠予标记', () => {
  for (const [id,print,name] of [
    [87,'♥9','女装'],[107,'♣A','折戟'],[155,'♣K','驽马']
  ]) {
    const c=deck[id];
    assert.deepEqual([c.id,c.pack,c.suit+c.rank,c.name,c.label,c.gift],[id,'用间',print,name,name,true]);
    assert.equal(cards[name].label,name);
  }
});

test('用间女装可赠予，男性成为杀的目标时判黑加伤，判定记录使用正式牌名',()=>{
  for (const [gender,suit,damage] of [['男','♠',2],['男','♥',1],['女','♠',1]]) {
    const g=setup(), [p,q]=g.players;
    const uniform=deck.find(c=>c.label==='女装'), slash=card('攻');
    p.hand=[uniform,slash];
    q.gender=gender;
    g.pile.push({...card('闪'),suit});
    exhaust(g.play(p,uniform,[q],'赠予'));
    assert.ok(q.gear.includes(uniform));
    exhaust(g.play(p,slash,[q]));
    assert.equal(q.hp,q.max-damage);
    assert.equal(g.log.some(e=>e.text.includes('女装判定')),gender==='男');
  }
});

test('用间折戟和驽马可以自行装备，攻击范围与两个方向的距离分别计算',()=>{
  const g=setup(), [p,,,q]=g.players;
  const sword=deck.find(c=>c.label==='折戟'), donkey=deck.find(c=>c.label==='驽马');
  p.hand=[sword,donkey];
  for (const c of [sword,donkey]) {
    assert.ok(g.modes(p,c).includes('赠予'));
    assert.ok(validTargets(g.plan(p,c),[]));
    exhaust(g.play(p,c,[]));
  }
  assert.deepEqual(p.gear,[sword,donkey]);
  assert.deepEqual([range(p),g.distance(p,q),g.distance(q,p)],[0,2,1]);
});

test('刺攻被闪避后，有剩余手牌才需要追加弃牌', () => {
  for (const [remaining,decline,hp] of [[true,true,3],[true,false,4],[false,true,4]]) {
    const g = setup();
    const [p,q] = g.players;
    p.hand.push(card('刺攻'));
    q.hand.push(card('闪'));
    if (remaining) q.hand.push(card('攻'));
    let asked = false;
    exhaust(g.play(p,p.hand[0],[q]),r=>{
      if (r.type === 'pick') {
        asked = true;
        if (decline) return null;
      }
      return reply(r);
    });
    assert.equal(asked,remaining);
    assert.equal(q.hp,hp);
    assert.equal(q.hand.length,Number(remaining && decline));
  }
});

test('毒的安全转交、公开弃置、引蜂衣和解毒分开结算', () => {
  const g = setup();
  const [p,q] = g.players;
  const poison = card('毒');
  g.pile.push(poison);
  exhaust(g.drawCards(p,1),r => r.type === 'pick' ? q : null);
  assert.deepEqual(q.hand,[poison]);
  assert.equal(p.hp,5);
  q.gear.push(card('引蜂衣'));
  q.linked = true;
  exhaust(g.drop(q,[poison]));
  assert.equal(q.hp,2);
  assert.ok(q.linked);
  q.hand.push(card('毒'));
  p.hand.push(card('解毒'));
  assert.ok(g.plan(p,p.hand[0]).targets.includes(q));
  exhaust(g.play(p,p.hand[0],[q]),reply);
  assert.equal(q.hp,3);
  assert.equal(q.hand.length,0);
});

test('引蜂衣按每次失去体力增加一点，同批弃两张毒共失去三点，分两批共四点',()=>{
  for (const together of [false,true]) {
    const g=setup(), [p]=g.players;
    p.gear=[card('引蜂衣')];
    const [first,second,other]=p.hand=['毒','毒','闪'].map(card);
    exhaust(g.drop(p,[other]));
    assert.equal(p.hp,p.max);
    if (together) exhaust(g.drop(p,[first,second]));
    else for (const poison of [first,second]) exhaust(g.drop(p,[poison]));
    assert.equal(p.hp,p.max-(together?3:4));
    assert.equal(g.log.filter(e=>e.text.includes('因毒失去')).length,together?1:2);
  }
});

test('不能反复转交同一张起手毒，信鸽能暗中交牌且每回合限一次', () => {
  const g = setup();
  const [p,q] = g.players;
  const poison = card('毒');
  p.hand.push(poison);
  const run = g.run();
  assert.equal(run.next().value.title,'摸到毒');
  assert.equal(run.next(q).value.type,'event');
  assert.equal(run.next().value.type,'event');
  assert.deepEqual(q.hand,[poison]);
  q.gear.push(card('信鸽'));
  assert.deepEqual(g.modes(q,poison),['信鸽']);
  exhaust(g.play(q,poison,[p],'信鸽'));
  assert.equal(p.hand.at(-1),poison);
  assert.equal(q.hp,4);
  assert.deepEqual(g.modes(q,poison),[]);
});

test('赠予按实体牌标记，战象阻挡，装备直接进入装备区并触发效果', () => {
  const g = setup();
  const [p,q] = g.players;
  const gift = deck.find(c=>c.label === '七星宝刀');
  const poison = deck.find(c=>c.gift && c.name === '毒');
  const plain = deck.find(c=>!c.gift && c.name === '毒');
  p.hand.push(gift,poison,plain);
  assert.ok(g.plan(p,plain,'赠予').reason);
  assert.ok(g.plan(p,gift,'赠予').targets.includes(q));
  q.gear.push(card('战象'));
  exhaust(g.play(p,poison,[q],'赠予'));
  assert.equal(p.hp,4);
  assert.deepEqual(q.hand,[]);
  assert.ok(g.discard.includes(poison));
  q.hp = 3;
  q.gear = ['白银狮子','赤兔','诸葛连弩','信鸽','绝影'].map(card);
  q.delays.push(card('围城'));
  exhaust(g.play(p,gift,[q],'赠予'));
  assert.deepEqual(q.gear,[gift]);
  assert.deepEqual(q.delays,[]);
  assert.equal(q.hp,4);
  q.gear.push(card('折戟'));
  q.gear.shift();
  assert.equal(range(q),0);
  assert.ok(g.plan(q,card('攻')).reason);
});

test('火计要求同花色，藤甲、白银狮子分别调整火伤，青釭剑忽略防具', () => {
  const g = setup();
  const [p,q,r] = g.players;
  q.gear.push(card('藤甲'));
  r.gear.push(card('白银狮子'));
  const before = r.hp;
  q.linked = r.linked = true;
  q.hand.push(card('攻'));
  p.hand.push(card('火计'),{...card('闪'),suit:'♦'},card('闪'));
  exhaust(g.play(p,p.hand[0],[q]),reply);
  assert.deepEqual(p.hand.map(c => c.suit),['♦']);
  assert.equal(q.hp,2);
  assert.equal(r.hp,before-1);
  p.hand.push(card('攻'),card('攻'));
  exhaust(g.play(p,p.hand[1],[q]));
  assert.equal(q.hp,2);
  p.gear.push(card('青釭剑'));
  exhaust(g.play(p,p.hand[1],[q]));
  assert.equal(q.hp,1);
});

test('落雷判定失效时流转，命中时造成无来源雷伤害', () => {
  const g = setup();
  const [p,q] = g.players;
  const c = card('落雷');
  p.hand.push(c);
  exhaust(g.play(p,c,[]));
  g.pile.push({...card('闪'),rank:'10'});
  exhaust(g.resolveDelay(p,p.delays.pop()));
  assert.deepEqual(q.delays,[c]);
  g.pile.push({...card('攻'),rank:'2'});
  exhaust(g.resolveDelay(q,q.delays.pop()));
  assert.equal(q.hp,1);
  assert.ok(g.discard.includes(c));
  q.hp = 1;
  exhaust(g.damage(q,null,3,'雷'));
  assert.equal(q.alive,false);
  assert.equal(p.hand.length,0);
});

test('互市等量交还，易装弃装备额外摸牌，索贡可选择受伤', () => {
  const g = setup();
  const [p,q] = g.players;
  q.gear.push(card('赤兔'));
  q.hand.push(card('攻'));
  p.hand.push(card('互市'),card('毒'),card('药'));
  exhaust(g.play(p,p.hand[0],[q]),r => r.type === 'take' ? [r.visible[0],{handIndex:0}] : r.type==='multi' ? r.options.slice(0,2) : reply(r));
  assert.deepEqual(p.hand.map(c=>c.name),['赤兔','攻']);
  assert.deepEqual(q.hand.map(c=>c.name),['毒','药']);
  assert.equal(p.hp,5);
  p.hand.unshift(card('易装'));
  g.pile.push(card('药'),card('攻'),card('闪'));
  exhaust(g.play(p,p.hand[0],[]),reply);
  assert.equal(p.hand.length,3);
  p.hand.unshift(card('索贡'));
  exhaust(g.play(p,p.hand[0],[q]),r => r.type === 'take' ? {handIndex:1} : r.type === 'pick' ? '承受伤害' : null);
  assert.equal(q.hp,3);
  assert.equal(q.hand.length,2);
});

test('树上开花默认只对自己结算，有牌必弃第一张，第二张可以放弃',()=>{
  const g=setup(), [p,q]=g.players;
  const [bloom,first,second]=p.hand=['易装','闪','酒'].map(card);
  const drawn=card('药');
  g.pile.push(drawn);
  assert.equal(validTargets(g.plan(p,bloom),[q]),false);
  const prompts=[];
  exhaust(g.play(p,bloom,[]),req=>{
    if (req.title!=='树上开花') return null;
    prompts.push(req.optional);
    assert.equal(req.p,p);
    return null;
  });
  assert.deepEqual(prompts,[false,true]);
  assert.deepEqual(p.hand,[second,drawn]);
  assert.ok(g.discard.includes(first));
  assert.deepEqual(q.hand,[]);
});

test('树上开花无可弃牌时不摸牌，只有装备区有牌时须弃并额外摸一张',()=>{
  for (const hasGear of [false,true]) {
    const g=setup(), [p]=g.players;
    const [bloom]=p.hand=[card('易装')];
    const gear=card('朱雀羽扇');
    if (hasGear) p.gear=[gear];
    p.cargo=[card('酒')];
    g.pile.push(card('闪'),card('攻'));
    exhaust(g.play(p,bloom,[]));
    assert.deepEqual(p.gear,[]);
    assert.equal(p.cargo.length,1);
    assert.equal(p.hand.length,hasGear?2:0);
    assert.equal(g.discard.includes(gear),hasGear);
  }
});

test('丈八蛇矛消耗两张牌作一次攻击，方天画戟只对最后一张手牌开放多目标', () => {
  const g = setup();
  const [p,q,r,s] = g.players;
  p.gear.push(card('丈八蛇矛'));
  p.hand.push(card('闪'),card('药'));
  assert.deepEqual(g.modes(p,p.hand[0]),['丈八蛇矛']);
  exhaust(g.play(p,p.hand[0],[q],'丈八蛇矛'),reply);
  assert.equal(p.hand.length,0);
  assert.equal(g.discard.length,2);
  assert.equal(q.hp,3);
  assert.equal(g.attacks,1);
  g.resetTurn();
  p.gear = [card('方天画戟')];
  p.hand.push(card('攻'),card('闪'));
  assert.equal(g.plan(p,p.hand[0]).max,1);
  p.hand.pop();
  assert.equal(g.plan(p,p.hand[0]).max,3);
  exhaust(g.play(p,p.hand[0],[q,r,s]));
  assert.deepEqual([q.hp,r.hp,s.hp],[q.max-2,r.max-1,s.max-1]);
});

function expansion(role = '忠') {
  const g = new Game({general:'唐吉诃德·罗西南迪',role,random:seeded(17)});
  for (const p of g.players) p.hand = [];
  g.active = g.players[0];
  g.phase = '出牌';
  return g;
}

test('扩展包、势力、人物标签和能力随所选角色入局，船长加一点体力', () => {
  const {generals,factions} = require('../src/js/game');
  assert.deepEqual(factions,['军','贼','民','革','政','幻']);
  assert.ok(generals.every(h=>h.pack && factions.includes(h.faction)));
  assert.ok(generals.length >= 8);
  const g = expansion();
  const p = g.players[0];
  assert.equal(new Set(g.players.map(t=>t.name)).size,8);
  assert.deepEqual([p.name,p.pack,p.faction,p.hp,p.max,p.ability],['唐吉诃德·罗西南迪','燃烧生命','军',4,4,'射']);
  assert.equal(p.alias,'柯拉松');
  assert.equal(p.portrait,'assets/generals/rosinante.jpg');
  assert.ok(require('node:fs').existsSync(require('node:path').join(__dirname,'..',p.portrait)));
  assert.deepEqual(p.tags,['海军','能力者','人类']);
  assert.deepEqual(p.skills,['寂静','寻医','藏孤']);
  assert.equal(expansion('主').lord.max,5);
});

test('每名角色的性别配置均带入对局', () => {
  const {generals} = require('../src/js/game');
  for (const hero of generals) {
    assert.ok(['男','女','人妖','无性别'].includes(hero.gender),hero.name);
    const g = new Game({general:hero.name,role:'主',random:seeded(15)});
    assert.equal(g.players[0].gender,hero.gender,hero.name);
  }
  assert.equal(expansion().players[0].gender,'男');
  assert.equal(supportGame().players[0].gender,'女');
});

test('雌雄双股剑只对异性询问发动，双向生效，目标可弃手牌或让使用者摸牌', () => {
  const {generals} = require('../src/js/game');
  const male = generals.find(h=>h.skills.includes('寂静'));
  const female = generals.find(h=>h.skills.includes('鼓舞'));
  const base = name => generals.find(h=>h.name===name);
  for (const [user,target,action] of [
    [male,female,'弃牌'], [female,male,'摸牌'], [male,female,'空手'],
    [female,male,'放弃'], [male,base('佩德洛'),'不触发'], [female,base('贝尔梅尔'),'不触发']
  ]) {
    const g = setup(), [p,q] = g.players;
    Object.assign(p,user);
    Object.assign(q,target);
    const hit=card('攻'), cost=card('酒'), draw=card('闪');
    p.gear.push(card('雌雄双股剑'));
    p.hand.push(hit);
    if (action!=='空手') q.hand.push(cost);
    g.pile=[draw];
    const asked=[];
    exhaust(g.play(p,hit,[q]),req=>{
      if (req.type!=='pick') return;
      assert.equal(req.title,'雌雄双股剑');
      asked.push(req.p.id);
      if (req.p===p) return action==='放弃' ? null : '发动';
      return action==='弃牌' ? cost : null;
    });
    assert.deepEqual(asked,action==='不触发' ? [] : ['放弃','空手'].includes(action) ? [p.id] : [p.id,q.id]);
    assert.deepEqual(p.hand,['摸牌','空手'].includes(action) ? [draw] : []);
    assert.deepEqual(q.hand,['弃牌','空手'].includes(action) ? [] : [cost]);
    assert.equal(g.discard.includes(cost),action==='弃牌');
  }
});

test('寂静自动标记本人，不占体力名额，跳过自己和死亡座位连接上下家', () => {
  const g=expansion(), [p,q,r,,,,,last]=g.players;
  const ids=()=>g.silenceGroups(p).map(group=>group.map(t=>t.id).join('')).sort();
  assert.deepEqual(ids(),['1','7','71']);
  exhaust(g.offerSilence(p));
  assert.equal(g.silence,null);
  p.hp=2;
  q.alive=false;
  assert.deepEqual(ids(),['2','7','72']);
  p.hp=1;
  assert.deepEqual(ids(),['2','7']);
  p.gear.push(card('麒麟弓'));
  assert.equal(ids().length,6);
  exhaust(g.offerSilence(p),req=>seatSelection(req,[r])?.answer);
  assert.deepEqual(g.silence.group,[p,r]);
  assert.ok(!g.hasSilence(last));
  g.turn(p).next();
  assert.equal(g.silence,null);
});

test('三人残局可标记两名反贼，两人仍能对船长用杀，整组选项不重复',()=>{
  const g=expansion('主'), [p,q,r,...rest]=g.players;
  for (const t of rest) t.alive=false;
  p.hp=2;
  q.role=r.role='反';
  // 使用基础攻击范围为 1 的普通角色，隔离【反射】和【头目】等随机技能。
  for (const t of [q,r]) t.skills=[];
  assert.deepEqual(g.silenceGroups(p),[[q],[q,r],[r]]);
  exhaust(g.offerSilence(p),req=>bot(g,req));
  assert.deepEqual(g.silence.group,[p,q,r]);
  for (const t of [q,r]) {
    g.active=t;
    assert.ok(g.plan(t,card('攻')).targets.includes(p));
  }
});

test('单挑可发动寂静，双方互相可选且互见，下一回合开始解除',()=>{
  const g=expansion('主'), [p,q,...rest]=g.players;
  for (const t of rest) t.alive=false;
  q.role='反';
  q.skills=[]; // 单挑双方均按基础攻击范围 1 验证寂静。
  p.hp=1;
  const pending=g.offerSilence(p), req=pending.next().value;
  assert.equal(req.title,'寂静');
  assert.deepEqual(req.options,[[q]]);
  assert.equal(g.silence,null);
  pending.next(req.options[0]);
  assert.deepEqual(g.silence.group,[p,q]);
  for (const [from,to] of [[p,q],[q,p]]) {
    g.active=from;
    assert.ok(g.quietPlay);
    assert.ok(!g.quietFor(to));
    assert.deepEqual(g.plan(from,card('攻')).targets,[to]);
  }
  g.turn(p).next();
  assert.equal(g.silence,null);
  assert.deepEqual(g.silenceGroups(p),[[q]]);
});

test('寂静的出牌限制和可见范围包含发动者，未选角色仍可对其用牌',()=>{
  const g=expansion(),[p,q,r]=g.players;
  q.skills = []; // 普通目标，不受佛陀等额外限制。
  exhaust(g.offerSilence(p),req=>seatSelection(req,[q])?.answer);
  assert.deepEqual(g.silence.group,[p,q]);
  for (const [from,to] of [[p,q],[q,p]]) {
    g.active=from;
    assert.ok(g.canTarget(from,to));
    assert.ok(!g.canTarget(from,r));
    assert.deepEqual(g.massTargets(from,'分粮'),[p,q]);
    const c=card('青釭剑');
    from.hand=[c];
    exhaust(g.play(from,c,[]));
    assert.ok(g.isHidden(c,r));
    assert.ok(!g.isHidden(c,to));
  }
  g.active=r;
  assert.ok(g.canTarget(r,p));
  assert.ok(g.canTarget(r,q));
});

test('寂静确认时会拒绝已阵亡目标和超过当前体力值的选择',()=>{
  const g=expansion(), [p,q,r,...rest]=g.players;
  for (const t of rest) t.alive=false;
  const run=g.offerSilence(p), choice=seatSelection(run.next().value,[q,r]).answer;
  assert.ok(choice);
  p.hp=1;
  assert.ok(run.next(choice).done);
  assert.equal(g.silence,null);
  const next=g.offerSilence(p), target=seatSelection(next.next().value,[r]).answer;
  r.alive=false;
  assert.ok(next.next(target).done);
  assert.equal(g.silence,null);
});

test('寂静逐人核对攻击距离，不能越过范围外的角色拼接连续组，确认时重新校验',()=>{
  const g=expansion(), [p,q,r,s]=g.players;
  p.gear=[card('青釭剑')];
  r.skills=[]; // 本例只测试船只距离，排除随机抽到的【穿梭】。
  r.gear=[card('绝影')];
  s.gear=[card('驽马')];
  assert.deepEqual([g.distance(p,q),g.distance(p,r),g.distance(p,s)],[1,3,1]);
  const choices=g.offerSilence(p).next().value;
  assert.ok(choices.options.some(group=>group.includes(s)));
  assert.ok(choices.options.every(group=>!group.includes(r)));
  assert.ok(!seatSelection(choices,[q]).targets.includes(s));
  assert.equal(seatSelection(choices,[q,r,s]).answer,undefined);
  assert.ok(!bot(g,choices)?.includes(r));

  p.gear.push(card('赤兔'));
  const run=g.offerSilence(p), request=run.next().value;
  const answer=seatSelection(request,[s,r,q]).answer;
  assert.deepEqual(answer,[q,r,s]);
  p.gear.pop();
  assert.ok(run.next(answer).done);
  assert.equal(g.silence,null);

  p.gear=[card('折戟')];
  assert.deepEqual(g.silenceGroups(p),[]);
  assert.ok(g.offerSilence(p).next().done);
});

test('回放按发生顺序保留回合、阶段、牌面和伤害后的体力，后续变化不改写历史',()=>{
  const g=setup(), [p,q]=g.players;
  g.active=p;
  g.phase='出牌';
  const slash=deck.find(c=>c.name==='攻');
  p.hand=[slash];
  exhaust(g.play(p,slash,[q]));
  const [used,damage]=g.log.slice(-2);
  assert.equal(used.cardId,slash.id);
  assert.match(used.text,/使用「杀」/);
  assert.equal(damage.health,'3 / 4');
  g.round++;
  g.active=q;
  g.phase='准备';
  g.silence={owner:q,group:[q]};
  g.conceal(slash);
  exhaust(g.heal(q));
  assert.deepEqual([used.round,used.turn,used.phase,used.cardId],[1,p.name,'出牌',slash.id]);
  assert.equal(damage.health,'3 / 4');
  assert.equal(g.log.at(-1).health,'4 / 4');
});

test('回放不会因洗牌或解除寂静暴露暗牌，暗中转交手牌也不记录牌面',()=>{
  const g=setup(), [me,p,q]=g.players;
  g.active=p;
  g.phase='出牌';
  g.silence={owner:p,group:[p,q]};
  const slash=deck.find(c=>c.name==='攻'), judge=deck.find(c=>c.name==='酒');
  p.hand=[slash];
  g.pile=[judge];
  const start=g.log.length;
  exhaust(g.play(p,slash,[q]));
  exhaust(g.judge(p,'八卦阵',()=>false));
  const entries=g.log.slice(start);
  assert.match(entries[0].text,/暗牌/);
  assert.match(entries.at(-1).text,/判定为 暗牌/);
  g.silence=null;
  g.draw(me,2);
  assert.ok(!g.isHidden(slash) && !g.isHidden(judge));
  assert.ok(entries.every(e=>e.cardId===undefined));
  exhaust(g.send(me,slash,p,'信鸽'));
  assert.equal(g.log.at(-1).cardId,undefined);
});

test('静只在本人出牌阶段限制用牌，涵盖群体、赠予及借刀的第二目标', () => {
  const g = expansion();
  const [p,q,r] = g.players;
  q.skills = []; // 普通目标，不受佛陀等额外限制。
  g.silence={owner:p,group:[p,q]};
  q.gear.push(card('麒麟弓'));
  assert.deepEqual(g.plan(p,card('攻')).targets,[q]);
  assert.deepEqual(g.plan(p,{...card('药'),gift:true},'赠予').targets,[q]);
  assert.deepEqual(g.inReach(q,p),[p]);
  assert.deepEqual(g.massTargets(p,'分粮'),[p,q]);
  assert.deepEqual(g.massTargets(p,'伏兵'),[q]);
  assert.throws(()=>g.play(p,card('攻'),[r]).next(),/不能指定/);
  g.active=q;
  assert.ok(!g.canTarget(q,r));
  assert.ok(g.canTarget(p,r));
  g.phase='判定';
  assert.ok(g.canTarget(q,r));
});

test('静的牌面按观看者隔离，换装、弃牌、失去标记后仍暗置，重洗后清除', () => {
  const g = expansion();
  const [outside,p,q] = g.players;
  g.active=p;
  g.silence={owner:outside,group:[p,q]};
  p.skills=[]; // 隔离随机角色的用牌判定（如八岐）。
  const armor=card('白银狮子'), other=card('藤甲'), cost=card('药');
  p.hand.push(armor,other,cost);
  p.hp=p.max-1; // 随机角色的初始体力可能低于上限。
  for (const c of [armor,other]) {
    exhaust(g.play(p,c,[]),e=>{
      assert.ok(!e.card);
      assert.doesNotMatch(e.text,/白银狮子|藤甲/);
    });
    assert.ok(p.gear.includes(c));
    assert.ok(g.isHidden(c,outside));
    assert.ok(!g.isHidden(c,p) && !g.isHidden(c,q));
  }
  assert.equal(p.hp,p.max);
  g.phase='弃牌';
  exhaust(g.drop(p,[cost]));
  g.silence=null;
  exhaust(g.drop(p,[other]));
  assert.deepEqual(g.discard,[armor,cost,other]);
  assert.ok(g.discard.every(c=>g.isHidden(c) && !g.isHidden(c,q)));
  g.silence={owner:outside,group:[outside]};
  assert.ok(g.isHidden(armor));
  g.pile=[];
  for (let i=0;i<3;i++) assert.ok(!g.isHidden(g.top()));
});

test('同组能看到明细，组外无懈可击提示、记录和动画不暴露暗牌', () => {
  const g=setup();
  const [me,p,q]=g.players;
  me.skills=['寂静'];
  g.active=p;
  g.phase='出牌';
  g.silence={owner:me,group:[p,q]};
  me.hand.push(card('驳令'));
  p.hand.push(card('单挑'));
  exhaust(g.play(p,p.hand[0],[q]),e=>{
    if (e.type==='reply') {
      assert.match(e.reason,/暗牌/);
      assert.equal(e.trick,null);
      return e.options[0];
    }
    assert.doesNotMatch(e.text,/决斗/);
    if (e.focus===q && /暗牌结算/.test(e.text)) {
      assert.equal(e.card,null);
      assert.equal(e.cue.kind,'move');
    }
  });
  assert.ok(g.isHidden(g.discard.at(-1)));
  g.silence={owner:me,group:[me,p]};
  const c=card('麒麟弓');
  p.hand.push(c);
  const event=g.play(p,c,[]).next().value;
  assert.equal(event.card,c);
  assert.match(event.text,/麒麟弓/);
  assert.ok(g.isHidden(c,q));
});

test('静组内其他角色打出的无懈可击随暗牌结算，组外看不到牌名、动画牌面或回放编号',()=>{
  for (const inside of [true,false]) {
    const g=setup(),[viewer,actor,owner]=g.players;
    g.active=actor;
    g.phase='出牌';
    g.silence={owner,group:inside?[actor,owner,viewer]:[actor,owner]};
    const duel=deck.find(c=>c.name==='单挑'),counter=deck.find(c=>c.name==='驳令');
    actor.hand=[duel];
    owner.hand=[counter];
    let response;
    exhaust(g.play(actor,duel,[owner]),req=>{
      if (req.type==='reply') return req.options[0];
      if (req.focus===owner && (req.cue?.source ?? req.cue?.from)===owner.id) response=req;
    });
    assert.equal(owner.hp,owner.max);
    assert.ok(g.discard.includes(counter));
    assert.equal(g.isHidden(counter,viewer),!inside);
    assert.equal(g.isHidden(counter,actor),false);
    assert.equal(g.isHidden(counter,owner),false);
    assert.equal(g.log.some(entry=>entry.text.includes('无懈可击')),inside);
    assert.equal(g.log.some(entry=>entry.cardId===counter.id),inside);
    if (inside) assert.equal(response.card,counter);
    else {
      assert.ok(g.log.some(entry=>entry.text.startsWith(owner.name+' · 静 · 暗牌结算')));
      assert.equal(response.card,null);
      assert.equal(response.cue.kind,'move');
    }
    g.silence=null;
    assert.equal(g.isHidden(counter,viewer),!inside);
  }
});

test('寂静仅在有静角色的出牌阶段暗置同组响应，普通回合与组外响应不受影响',()=>{
  for (const [phase,marked,activeMarked,hidden] of [
    ['出牌',true,true,true],['判定',true,true,false],['出牌',false,true,false],['出牌',true,false,false]
  ]) {
    const g=setup(),[,actor,other]=g.players;
    g.active=actor;
    g.phase=phase;
    g.silence={owner:actor,group:[...(activeMarked?[actor]:[]),...(marked?[other]:[])]};
    const dodge=card('闪');
    other.hand=[dodge];
    const events=[];
    exhaust(g.reply(other,'闪','响应',actor),req=>{
      if (req.type==='reply') return dodge;
      events.push(req);
    });
    assert.equal(g.isHidden(dodge),hidden);
    assert.equal(events[0].card,hidden ? null : dodge);
    assert.equal(events[0].cue.kind,hidden ? 'move' : 'dodge');
  }
});

test('寻医与藏孤每局各限一次，目标离场和换回合不恢复，重开后可再发动', () => {
  const g = expansion();
  const [p,q,r] = g.players;
  q.hp = r.hp = 1;
  for (const skill of ['寻医','藏孤']) {
    assert.ok(g.skillTargets(p,skill).includes(q));
    exhaust(g.activate(p,skill,q));
    assert.throws(()=>g.activate(p,skill,r).next(),/无效/);
  }
  q.alive = false;
  g.removeEffects(q);
  assert.equal(g.treatment,null);
  assert.equal(g.guard,null);
  g.resetTurn();
  g.phase = '出牌';
  g.active = p;
  const next = expansion();
  const [owner,target] = next.players;
  target.hp = 1;
  for (const skill of ['寻医','藏孤']) {
    assert.deepEqual(g.skillTargets(p,skill),[]);
    assert.throws(()=>g.activate(p,skill,r).next(),/无效/);
    exhaust(next.activate(owner,skill,target));
  }
});

test('寻医限定一次，按下家至自己翻牌，黑牌入手、红桃和方块均可回复或加上限', () => {
  const g=expansion();
  const [p,q]=g.players;
  q.hp=1;
  q.max=2;
  assert.deepEqual(g.skillTargets(p,'寻医'),[q]);
  exhaust(g.activate(p,'寻医',q));
  assert.throws(()=>g.activate(p,'寻医',q).next(),/无效/);
  const order=[...g.players.slice(1),p];
  // Isolate 寻医 from start-of-turn and discard triggers in random lineups.
  for (const t of g.players.slice(1)) t.skills=[];
  assert.deepEqual(g.treatment.pending,order);
  const top=[...'♠♣♦♦♥♥♦♥'].map(suit=>({...card('闪'),suit}));
  g.pile=top.slice().reverse();
  for (const [i,t] of order.entries()) {
    const turn=g.turn(t);
    const first=turn.next().value;
    assert.equal(first.card,top[i]);
    assert.equal(g.phase,'准备');
    assert.equal(g.beforeJudgment(t).next().done,true);
  }
  assert.deepEqual([q.hp,q.max],[4,5]);
  assert.deepEqual(q.hand,top.slice(0,2));
  assert.deepEqual(g.discard,top.slice(2));
  assert.equal(g.treatment,null);
});

test('藏孤只能选体力为一或空手的其他人，阻挡第三方用牌，施术者阵亡时解除', () => {
  const g=expansion();
  const [p,q,r,s]=g.players;
  p.hp=1;
  q.hp=1;
  q.hand.push(card('药'));
  s.hand.push(card('攻'));
  const choices=g.skillTargets(p,'藏孤');
  assert.ok(choices.includes(q) && choices.includes(r) && !choices.includes(p) && !choices.includes(s));
  assert.throws(()=>g.activate(p,'藏孤',p).next(),/无效/);
  exhaust(g.activate(p,'藏孤',q));
  assert.deepEqual(g.skillTargets(p,'藏孤'),[]);
  assert.ok(!g.plan(s,card('单挑')).targets.includes(q));
  assert.ok(!g.massTargets(r,'分粮').includes(q));
  assert.ok(!g.massTargets(r,'伏兵').includes(q));
  assert.ok(g.canTarget(q,q) && g.canTarget(p,q));
  assert.ok(g.plan(p,card('攻')).targets.includes(q));
  assert.ok(g.massTargets(p,'伏兵').includes(q));
  assert.ok(g.massTargets(q,'分粮').includes(q));
  assert.ok(g.protected(q));
  exhaust(g.damage(p,null,1));
  assert.ok(!p.alive && !g.guard && g.canTarget(r,q));
});

test('可指定有防具的目标，按实际花色和牌名提示抵挡，不影响赠予',()=>{
  const g=setup(), [p,q,,,,,,r]=g.players;
  q.gear=[card('仁王盾')];
  r.gear=[card('藤甲')];
  for (const name of ['攻','刺攻','炎攻','雷攻']) for (const suit of ['♠','♣','♥','♦']) {
    const slash={...card(name),suit,gift:true};
    p.hand=[slash];
    const plan=g.plan(p,slash);
    const red=['♥','♦'].includes(suit);
    assert.ok(validTargets(plan,[q]));
    assert.ok(validTargets(plan,[r]));
    assert.equal(plan.blocked?.get(q),red ? undefined : '仁王盾');
    assert.equal(plan.blocked?.get(r),name==='攻' ? '藤甲' : undefined);
    assert.deepEqual(g.plan(p,slash,'赠予').targets,g.players.slice(1));
  }
  p.skills=['失感'];
  assert.equal(g.plan(p,card('攻')).blocked.has(q),false);
  p.skills=[];
  p.gear=[card('青釭剑')];
  for (const t of [q,r]) assert.ok(validTargets(g.plan(p,card('攻')),[t]));
  p.gear=[card('方天画戟')];
  p.hand=[{...card('攻'),suit:'♥'}];
  const multi=g.plan(p,p.hand[0]);
  assert.equal(multi.max,3);
  assert.ok(validTargets(multi,[q,g.players[2]]));
  assert.ok(validTargets(multi,[q,r]));
  exhaust(g.play(p,p.hand[0],[q,r]));
  assert.deepEqual([q.hp,r.hp,g.attacks],[3,4,1]);
});

test('寂静暗置防具只向能看见的出牌人提示，组外不泄露且结算时仍抵挡',()=>{
  for (const name of ['仁王盾','藤甲']) {
    const g=setup(),[viewer,target,attacker]=g.players;
    const gear=card(name), slash=card('攻');
    target.gear=[gear];
    g.concealed.set(gear,[viewer,target]);
    assert.ok(validTargets(g.plan(viewer,slash),[target]));
    assert.equal(g.plan(viewer,slash).blocked.get(target),name);
    const plan=g.plan(attacker,slash);
    assert.equal(plan.blocked,undefined);
    assert.ok(validTargets(plan,[target]));
    attacker.hand=[slash];
    exhaust(g.play(attacker,slash,[target]));
    assert.equal(target.hp,target.max);
  }
});

test('组外玩家可以对暗置藤甲或仁王盾使用黑色普通杀，消耗杀但不泄露防具名',()=>{
  for (const name of ['藤甲','仁王盾']) {
    const g=setup(),[p,q,r]=g.players;
    g.phase='出牌';
    g.active=q;
    g.silence={owner:r,group:[q,r]};
    exhaust(g.equip(q,card(name)));
    g.active=p;
    const slash=card('攻');
    p.hand=[slash];
    const plan=g.plan(p,slash);
    assert.ok(validTargets(plan,[q]));
    assert.equal(plan.blocked,undefined);
    exhaust(g.play(p,slash,[q]));
    assert.equal(q.hp,q.max);
    assert.equal(g.attacks,1);
    assert.deepEqual(g.discard,[slash]);
    assert.ok(g.log.some(e=>e.text.includes('暗置装备挡下')));
    assert.ok(!g.log.some(e=>e.text.includes(name)));
  }
});

test('只有藤甲目标时南蛮、万箭仍能指定角色和触发仁义，结算时无需响应',()=>{
  for (const name of ['伏兵','箭雨']) for (const hidden of [false,true]) {
    const g=setup(),[p,q]=g.players;
    for (const t of g.players.slice(2)) t.alive=false;
    const armor=card('藤甲'),trick=card(name);
    p.hand=[trick];
    q.gear=[armor];
    if (hidden) g.concealed.set(armor,[q]);
    p.skills=['仁义'];
    q.hand=[card('攻'),card('闪')];
    assert.deepEqual(g.massTargets(p,name),[q]);
    assert.ok(!g.plan(p,trick).reason);
    const titles=[];
    exhaust(g.play(p,trick,[]),r=>{
      if (r.type!=='event') titles.push(r.title);
    });
    assert.deepEqual(titles,['仁义']);
    assert.equal(q.hand.length,2);
    assert.equal(q.hp,q.max);
    assert.deepEqual(g.discard,[trick]);
  }
});

test('朱雀羽扇先转火杀可选藤甲，保留原颜色，确认后不重复询问',()=>{
  const g=setup(),[p,q,,,,,,r]=g.players;
  p.gear=[card('朱雀羽扇')];
  q.gear=[card('藤甲')];
  r.gear=[card('仁王盾')];
  const slash=card('攻');
  p.hand=[slash];
  assert.equal(g.plan(p,slash).blocked.get(q),'藤甲');
  const fire=g.plan(p,slash,'朱雀羽扇');
  assert.ok(validTargets(fire,[q]));
  assert.ok(validTargets(fire,[r]));
  assert.equal(fire.blocked.get(q),undefined);
  assert.equal(fire.blocked.get(r),'仁王盾');
  assert.ok(g.plan(p,card('刺攻'),'朱雀羽扇').reason);
  exhaust(g.play(p,slash,[q],'朱雀羽扇'),req=>assert.notEqual(req.title,'朱雀羽扇'));
  assert.equal(q.hp,q.max-2);
  assert.equal(g.attacks,1);
  assert.deepEqual(g.discard,[slash]);
});

test('丈八可指定防具角色，可选任意合法第二张，优先推荐能命中的组合',()=>{
  const g=setup(),[p,q,,,,,,r]=g.players;
  p.gear=[card('丈八蛇矛')];
  q.gear=[card('仁王盾')];
  r.gear=[card('藤甲')];
  const a=card('闪'),b=card('闪'),c={...card('药'),suit:'♥'},d={...card('酒'),suit:'♦'};
  p.hand=[a,b];
  const plan=()=>g.plan(p,a,'丈八蛇矛');
  assert.ok(validTargets(plan(),[q]));
  assert.equal(plan().blocked.get(q),'仁王盾');
  p.hand.push(c,d);
  assert.ok(validTargets(plan(),[q]));
  assert.ok(validTargets(plan(),[r]));
  assert.equal(plan().blocked.get(q),undefined);
  assert.equal(plan().blocked.get(r),'藤甲');
  const play=g.play(p,a,[q],'丈八蛇矛');
  const pick=play.next().value;
  assert.deepEqual(pick.options,[b,c,d]);
  assert.ok([c,d].includes(pick.suggested));
  play.next(c);
  exhaust(play);
  assert.equal(q.hp,q.max-1);
  assert.deepEqual(p.hand,[b,d]);
});

test('仁王盾按实际颜色抵挡杀，红色杀和青釭剑可命中，黑色追击也会被挡', () => {
  for (const [name,suit,w,hit] of [
    ['攻','♣',null,false],['雷攻','♠',null,false],['刺攻','♣',null,false],
    ['刺攻','♦',null,true],['攻','♥',null,true],['雷攻','♣','青釭剑',true]
  ]) {
    const g=setup(), [p,q]=g.players, c={...card(name),suit};
    p.hand.push(c);
    if (w) p.gear.push(card(w));
    q.gear.push(card('仁王盾'));
    exhaust(g.play(p,c,[q]));
    assert.equal(q.hp,q.max-Number(hit));
  }
  const g=setup(),[p,q]=g.players;
  p.gear.push(card('青龙偃月刀'));
  p.hand.push({...card('攻'),suit:'♥'},card('雷攻'));
  q.gear.push(card('仁王盾'));
  q.hand.push(card('闪'));
  exhaust(g.play(p,p.hand[0],[q]),reply);
  assert.equal(p.hand.length,0);
  assert.equal(q.hp,q.max);
});

test('防具在雌雄双股剑之后挡下攻击，消耗出杀次数但无需出闪',()=>{
  for (const armor of ['仁王盾','藤甲']) {
    const g=setup(),[p,q]=g.players;
    p.gender='男'; q.gender='女';
    p.gear=[card('雌雄双股剑')];
    q.gear=[card(armor)];
    const slash=card('攻'),cost=card('酒'),dodge=card('闪');
    p.hand=[slash]; q.hand=[cost,dodge];
    assert.ok(validTargets(g.plan(p,slash),[q]));
    exhaust(g.play(p,slash,[q]),r=>{
      if (r.type==='event') return;
      assert.equal(r.title,'雌雄双股剑');
      return r.p===p ? '发动' : cost;
    });
    assert.deepEqual(q.hand,[dodge]);
    assert.ok(g.discard.includes(cost) && g.discard.includes(slash));
    assert.deepEqual([q.hp,g.attacks],[4,1]);
  }
});

test('丈八蛇矛可混用手牌和木牛存牌，空手也可用两张存牌响应',()=>{
  for (const firstStored of [true,false]) {
    const g=setup(),[p,q]=g.players;
    const a=card('闪'),b={...card('闪'),suit:'♥'};
    p.gear=[card('丈八蛇矛'),card('木牛流马')];
    p.hand=[a]; p.cargo=[b];
    q.gear=[card('仁王盾')];
    const first=firstStored ? b : a;
    assert.ok(g.modes(p,first).includes('丈八蛇矛'));
    assert.ok(validTargets(g.plan(p,first,'丈八蛇矛'),[q]));
    exhaust(g.play(p,first,[q],'丈八蛇矛'),reply);
    assert.deepEqual([q.hp,g.attacks,p.hand.length,p.cargo.length],[3,1,0,0]);
    assert.ok(g.discard.includes(a) && g.discard.includes(b));
    p.cargo=[card('闪'),card('闪')];
    assert.equal(exhaust(g.reply(p,'攻','决斗',q),reply).name,'攻');
    assert.deepEqual([p.cargo.length,g.discard.length,g.attacks],[0,4,1]);
  }
});

test('丈八蛇矛不使用坚城和存金，铁拳和垂击不能使用木牛存牌',()=>{
  const g=setup(),[p,q]=g.players;
  const hand=card('闪'),special=card('闪');
  p.gear=[card('丈八蛇矛'),card('木牛流马')];
  p.skills=['铁拳','垂击','存金'];
  p.hand=[hand]; p.fortress=[special]; p.gold=[card('闪')];
  for (const c of [hand,special,...p.gold]) assert.ok(!g.modes(p,c).includes('丈八蛇矛'));
  assert.equal(exhaust(g.reply(p,'攻','决斗',q),reply),false);
  p.cargo=[card('闪')];
  for (const mode of ['铁拳','垂击']) {
    assert.ok(g.plan(p,hand,mode).reason);
    assert.ok(g.plan(p,p.cargo[0],mode).reason);
  }
  assert.throws(()=>exhaust(g.play(p,special,[q],'丈八蛇矛')),/不能用/);
  assert.deepEqual(p.fortress,[special]);
});

test('方天画戟对用尽手牌的转化杀增加两个目标，混用存牌不能获得加成',()=>{
  for (const mode of ['铁拳','垂击','丈八蛇矛']) {
    const g=setup(),[p,q,r,s]=g.players;
    const a=card('闪'),b=card('闪'),stored=card('闪');
    p.hand=[a,b]; p.cargo=[stored];
    p.gear=[card('方天画戟'),card('木牛流马')];
    if (mode==='丈八蛇矛') {
      p.skills=['头目'];
      p.gear.push(card('丈八蛇矛'));
      assert.equal(g.plan(p,stored,mode).max,1);
      p.hand=[a];
      assert.equal(g.plan(p,a,mode).max,1);
      p.hand.push(b);
    } else p.skills=[mode];
    assert.ok(validTargets(g.plan(p,a,mode),[q,r,s]));
    exhaust(g.play(p,a,[q,r,s],mode),()=>stored);
    assert.deepEqual(p.hand,[]);
    assert.deepEqual(p.cargo,[stored]);
    assert.ok([q,r,s].every(t=>t.hp===(mode==='铁拳'?2:3)));
    assert.equal(g.attacks,1);
  }
});

test('仁王盾遇丈八蛇矛按两张牌的颜色判定，混色杀仍命中', () => {
  for (const suit of ['♣','♥']) {
    const g=setup(),[p,q]=g.players;
    p.gear.push(card('丈八蛇矛'));
    q.gear.push(card('仁王盾'));
    p.hand.push(card('闪'),{...card('药'),suit});
    exhaust(g.play(p,p.hand[0],[q],'丈八蛇矛'),reply);
    assert.equal(q.hp,q.max-Number(suit==='♥'));
  }
});

test('寒冰剑可防止全部伤害，依次弃置至多两张，不能选择判定牌', () => {
  for (const n of [0,1,2,3]) {
    const g=setup(),[p,q,r]=g.players;
    p.gear.push(card('寒冰剑'));
    p.hand.push(card('雷攻'));
    g.addWine(p);
    q.linked=r.linked=true;
    q.delays.push(card('围城'));
    if (n) q.gear.push(card('八卦阵'));
    for (let i=1;i<n;i++) q.hand.push(card('药'));
    let takes=0;
    exhaust(g.play(p,p.hand[0],[q]), req=>{
      if (req.type==='take') {
        assert.equal(req.action,'弃置');
        assert.ok(!req.visible.includes(q.delays[0]));
        takes++;
        return req.visible[0] || {handIndex:0};
      }
      if (req.title==='寒冰剑') return '发动';
    });
    assert.equal(takes,Math.min(2,n));
    assert.equal(q.hp,n ? q.max : q.max-2);
    assert.equal(r.hp,n ? r.max : r.max-2);
    assert.equal(q.hand.length+q.gear.length,Math.max(0,n-2));
    assert.equal(q.delays.length,1);
  }
});

test('五种装备可同时使用，装满后换装只弃同栏旧牌，判定区不占装备栏',()=>{
  const g=setup(), p=g.players[0], q=g.players[3];
  assert.deepEqual(equipmentSlots,['武器','防具','进攻船','防御船','宝具']);
  assert.deepEqual(new Set(Object.values(cards).filter(c=>c.kind==='装备').map(c=>c.slot)),new Set(equipmentSlots));
  const delay=card('围城');
  p.delays.push(delay);
  const wear=c=>{
    p.hand.push(c);
    assert.ok(validTargets(g.plan(p,c),[]));
    exhaust(g.play(p,c,[]));
  };
  for (const c of ['信鸽','绝影','青釭剑','赤兔','仁王盾'].map(card)) wear(c);
  assert.equal(p.gear.length,5);
  assert.deepEqual(g.discard,[]);
  assert.equal(range(p),2);
  assert.equal(g.distance(p,q),2);
  assert.equal(g.distance(q,p),4);
  exhaust(g.attackTargets(q,[p],'攻',1,card('攻')));
  assert.equal(p.hp,p.max);
  assert.ok(g.modes(p,card('闪')).includes('信鸽'));
  for (const c of ['木牛流马','的卢','丈八蛇矛','大宛','八卦阵'].map(card)) {
    const key=cards[c.name].slot, old=slot(p,key);
    const rest=p.gear.filter(item=>item!==old);
    wear(c);
    assert.equal(slot(p,key),c);
    assert.deepEqual(p.gear,[...rest,c]);
    assert.equal(g.discard.at(-1),old);
  }
  assert.deepEqual(p.delays,[delay]);
  assert.equal(g.discard.length,5);
});

test('麒麟弓可从两艘船中指定一艘弃置，另一艘及其他三栏继续生效',()=>{
  for (const key of ['进攻船','防御船']) {
    const g=setup(), p=g.players[0], q=g.players[3];
    p.gear=['信鸽','绝影','青釭剑','赤兔','仁王盾'].map(card);
    q.gear=[card('麒麟弓')];
    const ship=slot(p,key), rest=p.gear.filter(c=>c!==ship);
    exhaust(g.damage(p,q,1,'普通',{bow:true}),req=>{
      if (req.title==='麒麟弓') {
        assert.deepEqual(req.options,[slot(p,'防御船'),slot(p,'进攻船')]);
        return ship;
      }
    });
    assert.deepEqual(g.discard,[ship]);
    assert.deepEqual(p.gear,rest);
    assert.equal(g.distance(p,q),key==='进攻船'?3:2);
    assert.equal(g.distance(q,p),key==='防御船'?3:4);
  }
});

test('麒麟弓只能选择对射手可见的船，暗船仍修正距离',()=>{
  const g=setup(), [p,q,r]=g.players;
  const hidden=card('绝影'),visible=card('赤兔');
  q.gear=[hidden,visible];
  g.concealed.set(hidden,[q,r]);
  assert.equal(g.distance(p,q),2);
  exhaust(g.damage(q,p,1,'普通',{bow:true}),req=>{
    if (req.title==='麒麟弓') {
      assert.deepEqual(req.options,[visible]);
      return visible;
    }
  });
  assert.deepEqual(q.gear,[hidden]);
  exhaust(g.damage(q,p,1,'普通',{bow:true}),req=>assert.notEqual(req.title,'麒麟弓'));
  assert.equal(g.distance(p,q),2);
});

test('木牛流马限存一次，转移携带存牌，不能占用已有宝具的装备栏，存牌可打出', () => {
  const g=setup(), [p,q,r]=g.players;
  const ox=card('木牛流马'),dodge={...card('闪'),gift:true},heal=card('药');
  p.gear.push(ox);
  const gear=['青釭剑','仁王盾','赤兔','绝影'].map(card);
  q.gear.push(...gear);
  r.gear.push(card('信鸽'));
  p.hand.push(dodge,heal);
  exhaust(g.play(p,dodge,[],'木牛流马'));
  assert.deepEqual(p.cargo,[dodge]);
  assert.deepEqual(g.modes(p,dodge),[]);
  assert.ok(!g.modes(p,heal).includes('木牛流马'));
  assert.throws(()=>g.play(p,heal,[],'木牛流马').next(),/不能存牌/);
  assert.ok(g.log.every(e=>!e.text.includes('闪')));
  g.resetTurn();
  exhaust(g.play(p,heal,[],'木牛流马'),req=>{
    if (req.type==='pick') {
      assert.ok(req.options.includes(q) && !req.options.includes(r) && !req.options.includes(p));
      return q;
    }
  });
  assert.deepEqual([p.cargo,p.gear,p.hand],[[],[],[]]);
  assert.deepEqual(q.gear,[...gear,ox]);
  assert.deepEqual(q.cargo,[dodge,heal]);
  assert.equal(q.hand.length,0);
  assert.equal(exhaust(g.reply(q,'闪','测试',p),reply),dodge);
  q.hp--;
  exhaust(g.play(q,heal,[]));
  assert.equal(q.hp,q.max);
  assert.deepEqual(q.cargo,[]);
  assert.deepEqual(g.discard,[dodge,heal]);
});

test('木牛流马被取走、替换或拆除时弃置存毒不扣血，阵亡时只清理一次', () => {
  for (const kind of ['夺粮','拆营','替换','阵亡']) {
    const g=setup(), [p,q]=g.players, ox=card('木牛流马'),poison=card('毒');
    q.gear.push(ox);
    q.hand.push(poison);
    g.active=q;
    exhaust(g.play(q,poison,[],'木牛流马'));
    assert.equal(q.hp,q.max);
    if (kind==='阵亡') exhaust(g.damage(q,null,q.hp));
    else if (kind==='替换') exhaust(g.equip(q,card('信鸽')));
    else exhaust(g.take(p,q,kind),req=>req.visible?.[0]);
    assert.deepEqual(q.cargo,[]);
    assert.equal(q.hp,kind==='阵亡' ? 0 : q.max);
    assert.equal(g.discard.filter(c=>c===poison).length,1);
    assert.equal(p.hand.includes(ox),kind==='夺粮');
  }
});

test('木牛流马下多张毒暗存、转移、公开弃置均不触发毒或引蜂衣',()=>{
  const g=setup(), [p,q]=g.players;
  const ox=card('木牛流马'), poisons=deck.filter(c=>c.name==='毒').slice(0,2);
  p.gear=[ox]; p.hand=[poisons[0]];
  q.gear=[card('引蜂衣')]; q.hp=q.max=5;
  exhaust(g.play(p,poisons[0],[],'木牛流马'),req=>req.type==='pick'?q:null);
  assert.deepEqual(q.cargo,[poisons[0]]);
  assert.deepEqual([p.hp,q.hp],[p.max,q.max]);
  g.active=q;
  q.hand=[poisons[1]];
  exhaust(g.play(q,poisons[1],[],'木牛流马'));
  assert.equal(q.hp,5);
  exhaust(g.drop(q,[ox]));
  assert.deepEqual([p.hp,q.hp],[p.max,q.max]);
  const discarded=g.log.findIndex(e=>e.text.includes('张存牌'));
  assert.deepEqual(g.log[discarded].discardIds,poisons.map(c=>c.id));
  assert.ok(!g.log.some(e=>e.text.includes('因毒失去')));
});

test('寂静暗弃木牛存牌不扣血，同组可见、组外不可见',()=>{
  const g=setup(), [p,q,r]=g.players;
  const [ox]=q.gear=[card('木牛流马')];
  const [poison]=q.cargo=[deck.find(c=>c.name==='毒')];
  g.phase='出牌'; g.active=q; g.silence={owner:q,group:[q,r]};
  exhaust(g.drop(q,[ox]));
  assert.equal(q.hp,q.max);
  assert.ok(g.isHidden(poison,p));
  assert.ok(!g.isHidden(poison,r));
  assert.deepEqual(g.log.at(-1).discardIds,[null]);
});

test('一血时换下存毒的木牛流马直接装备新宝具，无需救援',()=>{
  const g=setup(), [p,q]=g.players;
  const ox=card('木牛流马'), next=card('信鸽'), poison=card('毒');
  q.hp=1; q.gear=[ox]; q.cargo=[poison]; q.hand=[next];
  p.hand=[card('药')];
  exhaust(g.play(q,next,[]),req=>assert.notEqual(req.need,'药'));
  assert.equal(q.hp,1);
  assert.deepEqual(q.gear,[next]);
  assert.deepEqual(q.cargo,[]);
  assert.ok(!g.discard.includes(next));
  assert.equal(g.discard.filter(c=>c===poison).length,1);
});

test('推心置腹取走木牛流马，存毒随之弃置，一血的对方仍可收到交还的牌',()=>{
  const g=setup(), [p,q]=g.players;
  const [ox]=q.gear=[card('木牛流马')];
  const [cost]=p.hand=[card('攻')];
  q.hp=1; q.cargo=[card('毒')];
  exhaust(g.single(p,q,'互市'),req=>{
    if (req.type==='take') return [ox];
    if (req.type==='multi') return [cost];
  });
  assert.equal(q.hp,1);
  assert.deepEqual(p.hand,[ox]);
  assert.deepEqual(q.hand,[cost]);
});

test('木牛存牌可在空手时使用，不能重铸、赠予或当作方天画戟的最后手牌', () => {
  const g=setup(),[p,q]=g.players;
  const hit={...card('攻'),gift:true},chain=card('连营');
  p.gear.push(card('木牛流马'),card('方天画戟'));
  p.cargo.push(hit,chain);
  p.hand.push(card('药'));
  assert.equal(g.plan(p,hit).max,1);
  assert.ok(g.plan(p,hit,'赠予').reason);
  assert.equal(g.plan(p,chain).min,1);
  p.hand=[];
  p.delays.push(card('断粮'));
  g.pile.push(card('闪'));
  const stream=g.turn(p);
  let tick=stream.next();
  while(!tick.done && tick.value.type!=='play') tick=stream.next(null);
  assert.equal(tick.value.type,'play');
  assert.equal(p.hand.length,0);
  assert.equal(stream.next({card:hit,targets:[q]}).value.card,hit);
  exhaust(stream);
  assert.equal(q.hp,q.max-1);
});

function supportGame() {
  const hero = require('../src/js/game').generals.find(h=>h.skills.includes('鼓舞'));
  const g = new Game({general:hero.name,role:'忠',random:seeded(41)});
  // Keep random seats from reacting to 服药's health loss or the last hand card.
  for (const t of g.players) {
    t.hand=[];
    if (t.id!==0) {
      t.skills=[];
      t.hp=t.max; // 鼓舞用例默认其他座位满体力，隔离随机选到的非满血角色。
    }
  }
  g.active=g.players[1];
  g.phase='出牌';
  return g;
}

test('燃烧生命新增民势力知系角色，鼓舞将自己的酒视为桃，可连续回复和救援他人', () => {
  const g=supportGame(),[p,q]=g.players;
  assert.deepEqual([p.name,p.pack,p.faction,p.max,p.ability,p.gender],['文斯莫克·索拉','燃烧生命','民',4,'知','女']);
  assert.equal(p.portrait,'assets/generals/sora.jpg');
  assert.ok(require('node:fs').existsSync(require('node:path').join(__dirname,'..',p.portrait)));
  assert.equal(p.rarity,'稀有');
  assert.equal(p.alias,'杰尔马的希望');
  assert.deepEqual(p.tags,['杰尔马王国','文斯莫克家族','人类']);
  assert.deepEqual(p.skills,['鼓舞','服药']);
  g.active=p;
  p.hp=2;
  p.hand.push(card('酒'),card('酒'),card('酒'));
  for (let i=0;i<2;i++) {
    const c=p.hand[0];
    assert.equal(g.plan(p,c).healing,true);
    exhaust(g.play(p,c,[]),req=>assert.notEqual(req.type,'pick'));
    assert.ok(!g.wineTargets.size && !p.drank);
  }
  assert.equal(p.hp,4);
  assert.ok(g.plan(p,p.hand[0]).reason);
  q.hp=1;
  exhaust(g.damage(q,null),reply);
  assert.equal(q.hp,1);
  assert.equal(p.hand.length,0);
});

test('其他人的酒只强化受赠者本回合下一次杀，借刀可消耗，不回血也不救援', () => {
  const g=supportGame(),[p,q]=g.players,r=g.players[7];
  r.skills=[]; // Isolate the wine bonus from the randomly seated target’s defenses.
  const wine=card('酒'),knife=card('借势');
  q.hand.push(wine,knife);
  p.gear.push(card('青釭剑'));
  p.hand.push(card('攻'));
  assert.deepEqual(g.plan(q,wine).targets,[p]);
  p.hp=2;
  exhaust(g.play(q,wine,[p]),req=>assert.notEqual(req.type,'pick'));
  assert.equal(p.hp,2);
  assert.ok(g.hasWine(p) && !g.hasWine(q));
  assert.ok(g.plan(q,card('酒')).reason);
  const hp=r.hp;
  exhaust(g.play(q,knife,[p,r]),reply);
  assert.equal(r.hp,hp-2);
  assert.ok(!g.wineTargets.size);
  q.hand.push(card('酒'));
  p.hp=1;
  exhaust(g.damage(p,null),reply);
  assert.equal(p.alive,false);
  assert.equal(q.hand.length,1);
});

test('桃可指定回合外受伤的鼓舞角色，静和藏孤仍限制目标，酒可指定满血角色', () => {
  const g=supportGame(),[p,q]=g.players;
  const peach=card('药');
  assert.ok(g.plan(q,peach).reason);
  p.hp--;
  assert.deepEqual(g.plan(q,peach).targets,[p]);
  assert.equal(g.plan(q,peach).min,1);
  q.hp--;
  assert.equal(g.plan(q,peach).min,0);
  g.silence={owner:p,group:[q]};
  assert.deepEqual(g.plan(q,peach).targets,[]);
  g.silence=null;
  g.guard={owner:q,target:p};
  assert.deepEqual(g.plan(q,card('酒')).targets,[p]);
  assert.deepEqual(g.plan(q,peach).targets,[p]);
  assert.deepEqual(g.plan(g.players[2],peach).targets,[]);
  assert.deepEqual(g.plan(g.players[2],card('酒')).targets,[]);
  g.guard=null;
  g.active=p;
  assert.deepEqual(g.plan(q,peach).targets,[]);
});

test('鼓舞先由技能持有者决定，再由回复来源选择奖励，也可拒绝', () => {
  const rewards=['回复一点体力','摸2张牌','本回合下一次造成的伤害+1'];
  assert.deepEqual(require('../src/js/game').skillOptions.鼓舞,rewards);
  for (const reward of [null,...rewards]) {
    const g=supportGame(),[p,q]=g.players;
    const peach=card('药'),draw=[card('闪'),card('攻')];
    q.hand.push(peach);
    g.pile=draw.slice().reverse();
    p.hp--;q.hp--;
    const who=[];
    exhaust(g.play(q,peach,[p]),req=>{
      if(req.type!=='pick') return;
      assert.equal(req.title,'鼓舞');
      who.push(req.p.id);
      if(req.p===p) return reward ? '发动' : null;
      assert.deepEqual(req.options,rewards);
      return reward;
    });
    assert.deepEqual(who,reward ? [p.id,q.id] : [p.id]);
    assert.equal(p.hp,p.max);
    assert.equal(q.hp,q.max-Number(reward!=='回复一点体力'));
    assert.deepEqual(q.hand,reward==='摸2张牌' ? draw : []);
    assert.equal(q.inspired,Number(reward==='本回合下一次造成的伤害+1'));
  }
});

test('鼓舞可由群体、刮骨疗毒、寻医和连续濒死救援触发，满体力加上限不触发', () => {
  for(const name of ['休整','解毒','寻医','救援','上限']) {
    const g=supportGame(),[p,q,r]=g.players;
    p.hp=name==='上限' ? p.max : 1;
    g.active=r;
    const owners=[];
    const choose=req=>{
      if(req.type==='reply') return req.options[0];
      if(req.title==='鼓舞') {
        if(req.p===p) return '发动';
        owners.push(req.p.id);
        assert.ok(!req.options.includes('回复一点体力'));
        return '本回合下一次造成的伤害+1';
      }
    };
    if(name==='寻医'||name==='上限') {
      g.treatment={owner:q,target:p,pending:[r]};
      g.pile=[{...card('闪'),suit:'♥'}];
      exhaust(g.beforeJudgment(r),choose);
    } else if(name==='救援') {
      q.hand.push(card('药'),card('药'));
      exhaust(g.damage(p,null,2),choose);
    } else {
      const c=card(name);
      q.hand.push(c);
      exhaust(g.play(q,c,name==='解毒'?[p]:[]),choose);
    }
    assert.deepEqual(owners,name==='上限' ? [] : name==='救援' ? [q.id,q.id] : [q.id]);
    assert.equal(q.inspired,owners.length);
  }
});

test('鼓舞只在实际造成伤害时消耗，可强化锦囊，体力流失不消耗，回合结束清空', () => {
  const g=supportGame(),[p,q,r]=g.players;
  q.inspired=1;
  q.hand.push(card('攻'),card('单挑'));
  r.hand.push(card('闪'));
  exhaust(g.play(q,q.hand[0],[r]),reply);
  assert.equal(q.inspired,1);
  exhaust(g.poison(r,1));
  assert.equal(q.inspired,1);
  const hp=r.hp;
  exhaust(g.play(q,q.hand[0],[r]));
  assert.equal(r.hp,hp-2);
  assert.equal(q.inspired,0);
  const stream=g.turn(q);
  stream.next();
  p.inspired=1;
  exhaust(stream,req=>req.type==='discard' ? req.p.hand.slice(0,req.count) : null);
  assert.equal(p.inspired,0);
});

test('服药先失去体力再移动，能移走自己将要判定的牌，排除原位置和重复牌', () => {
  const g=supportGame(),[p,q,r]=g.players;
  const c=card('围城');
  assert.equal(g.offerMedicine(p).next().done,true);
  p.delays.push(c);
  q.delays.push(card('围城'));
  r.delays.push(card('断粮'));
  const stream=g.turn(p);
  const ask=stream.next().value;
  assert.equal(ask.title,'服药');
  assert.equal(p.hp,4);
  assert.equal(stream.next('发动').value.cue.kind,'loss');
  assert.equal(p.hp,3);
  const pick=stream.next().value;
  assert.equal(pick.options.length,3);
  const move=stream.next(pick.options[0]).value;
  assert.ok(!move.options.includes(p) && !move.options.includes(q) && move.options.includes(r));
  assert.equal(stream.next(r).value.card,c);
  assert.deepEqual(p.delays,[]);
  assert.equal(r.delays.at(-1),c);
  assert.equal(stream.next().value.cue.kind,'draw');
});

test('服药可放弃，1 体力时先求救，存活才移动，失去体力不受伤害加成', () => {
  for (const action of ['放弃','阵亡','自救']) {
    const g=supportGame(), [p,q,r]=g.players, c=card('落雷');
    g.active=p;
    p.hp=1;
    p.inspired=1;
    q.delays.push(c);
    if(action==='自救') p.hand.push(card('酒'));
    exhaust(g.offerMedicine(p),req=>{
      if(req.type==='reply') return req.options[0];
      if(req.type!=='pick') return;
      if(req.optional) return action==='放弃' ? null : '发动';
      assert.equal(p.hp,1);
      return r;
    });
    assert.equal(p.alive,action!=='阵亡');
    assert.equal(p.inspired,1);
    assert.equal(r.delays.includes(c),action==='自救');
    assert.equal(q.delays.includes(c),action!=='自救');
  }
});

test('鼓舞摸两张的动画与手牌一致，第二张为毒时也能安全转交', () => {
  const g=supportGame(),[p,q,r]=g.players;
  const poison=card('毒'),dodge=card('闪');
  p.hp--;
  g.pile=[poison,dodge];
  const draws=[];
  exhaust(g.heal(p,q),req=>{
    if(req.cue?.kind==='draw') draws.push([req.focus.id,req.cue.count]);
    if(req.title==='鼓舞') return req.p===p ? '发动' : '摸2张牌';
    if(req.title==='摸到毒') return r;
  });
  assert.deepEqual(draws,[[q.id,2]]);
  assert.deepEqual(q.hand,[dodge]);
  assert.deepEqual(r.hand,[poison]);
  assert.equal(q.hp,q.max);
});

test('服药保持暗置状态，移动前后不向组外泄露牌面', () => {
  const g=supportGame(),[p,q,r]=g.players;
  const delay=card('断粮');
  g.silence={owner:q,group:[q]};
  g.conceal(delay);
  q.delays.push(delay,card('围城'));
  exhaust(g.offerMedicine(p),req=>{
    if(req.optional) return '发动';
    if(req.options?.includes(r)) return r;
    if(req.labels) {
      assert.match(req.labels[0],/暗牌/);
      assert.doesNotMatch(req.labels[0],/兵粮寸断|♠/);
      return req.options[0];
    }
    if(req.cue?.kind==='move') assert.equal(req.card,null);
  });
  assert.equal(r.delays[0],delay);
  assert.ok(g.isHidden(delay,p));
  assert.ok(!g.isHidden(delay,q));
});

function escortGame(role='主') {
  const hero = require('../src/js/game').generals.find(h=>h.skills.includes('护航'));
  const g = new Game({general:hero.name, role, random:seeded(19)});
  for (const t of g.players) {
    t.hand=[];
    if (t.id) { t.skills=[]; t.armor=0; t.max=t.hp=4; }
  }
  g.active=g.players[0];
  g.phase='出牌';
  g.pile=[];
  return g;
}

test('护航可在他人换船、收到赠船或自己装备船只时摸牌，可放弃，非船只不触发',()=>{
  const g=escortGame(), [p,q]=g.players;
  assert.deepEqual([p.name,p.pack,p.faction,p.baseHp,p.ability,p.rarity,p.gender],['佩德洛','燃烧生命','贼',4,'斩','稀有','男']);
  assert.equal(p.portrait,'assets/generals/pedro.jpg');
  assert.ok(require('node:fs').existsSync(require('node:path').join(__dirname,'..',p.portrait)));
  assert.equal(require('../src/js/game').roles.主.name,'船长');
  assert.deepEqual(p.tags,['佐乌','毛茸茸公国','侠客团','毛皮族']);
  assert.deepEqual(p.skills,['护航','自陨']);
  g.pile=Array.from({length:9},()=>card('闪'));
  const old=card('赤兔');
  q.gear.push(old);
  exhaust(g.equip(q,card('大宛')),reply);
  assert.ok(g.discard.includes(old));
  assert.deepEqual([p.hand.length,q.hand.length],[1,1]);
  const gift=card('战象');
  p.hand.push(gift);
  exhaust(g.send(p,gift,q,'赠予'),reply);
  assert.deepEqual([p.hand.length,q.hand.length],[2,2]);
  exhaust(g.equip(p,card('绝影')),reply);
  exhaust(g.equip(p,card('赤兔')));
  exhaust(g.equip(p,card('木牛流马')),reply);
  assert.deepEqual([p.hand.length,q.hand.length],[4,2]);
});

test('寂静中护航摸牌只看新船对护航者是否可见，含换船和赠船',()=>{
  for (const sameGroup of [false,true]) for (const gift of [false,true]) {
    const g=escortGame(), [guard,wearer,sender,owner]=g.players;
    g.active=gift ? sender : wearer;
    g.silence={owner,group:sameGroup ? [guard,wearer,sender] : [wearer,sender]};
    const ship=card(gift ? '战象' : '赤兔');
    if (!gift) wearer.gear.push(card('大宛'),card('绝影'));
    g.active.hand.push(ship);
    g.pile=[card('闪'),card('攻')];
    const prompts=[];
    exhaust(g.play(g.active,ship,gift ? [wearer] : [],gift ? '赠予' : null),req=>{
      if (req.title==='护航') prompts.push(req.p);
      return reply(req);
    });
    assert.ok(wearer.gear.includes(ship));
    assert.equal(g.isHidden(ship,guard),!sameGroup);
    assert.deepEqual(prompts,sameGroup ? [guard] : []);
    assert.deepEqual([guard.hand.length,wearer.hand.length],sameGroup ? [1,1] : [0,0]);
    assert.equal(g.log.some(e=>e.text.includes('发动护航')),sameGroup);
  }
});

test('护航按技能拥有者的视角判断船只，代闪时至少要有一艘可见的船',()=>{
  const g=escortGame(), [viewer,wearer,guard,owner]=g.players;
  viewer.skills=[];
  guard.skills=['护航'];
  guard.hand=[card('闪')];
  g.active=wearer;
  g.silence={owner,group:[viewer,wearer]};
  const ship=card('赤兔');
  assert.ok(g.equip(wearer,ship).next().done);
  assert.equal(g.isHidden(ship,viewer),false);
  assert.equal(g.isHidden(ship,guard),true);
  const ask=()=>g.reply(wearer,'闪','测试',owner,{useDodge:true}).next().value;
  assert.equal(ask(),false);
  g.silence=null;
  assert.equal(ask(),false);
  wearer.gear.push(card('绝影'));
  assert.equal(ask().p,guard);
  wearer.gear.pop();
  g.silence={owner,group:[wearer,guard]};
  assert.equal(ask(),false);
  const prompt=g.equip(wearer,card('大宛')).next().value;
  assert.equal(prompt.p,guard);
  assert.equal(prompt.title,'护航');
  g.silence=null;
  assert.equal(ask().p,guard);
});

test('护航只消耗佩德洛的闪，不嵌套代闪，摸二后可把旧手牌暗置于牌堆顶',()=>{
  const g=escortGame(), [p,q,r]=g.players;
  const dodge=card('闪'), old=card('药'), spare=card('闪');
  p.hand.push(dodge,old);
  p.gear.push(card('赤兔'),card('八卦阵'));
  q.hand.push(spare);
  q.skills=['狂死'];
  q.gear.push(card('赤兔'),card('绝影'));
  const next=card('攻'), first=card('连营'), second=card('酒');
  g.pile=[next,second,first];
  const events=[];
  exhaust(g.strike(r,q,'攻',1,card('攻')),req=>{
    if (req.type==='event') { events.push(req);return; }
    assert.equal(req.p,p);
    assert.notEqual(req.title,'八卦阵');
    if (req.type==='reply') {
      assert.ok(req.escort && req.useDodge);
      return dodge;
    }
    return req.options.includes(old) ? old : '发动';
  });
  assert.equal(q.hp,4);
  assert.deepEqual(q.hand,[spare]);
  assert.deepEqual(p.hand,[first,second]);
  assert.deepEqual(g.discard,[dodge]);
  assert.equal(g.top(),old);
  assert.equal(g.top(),next);
  assert.ok(events.some(e=>e.cue?.toPile && !e.card && !e.text.includes('桃')));
});

test('护航替别人使用闪时由佩德洛过八岐、获得魄并触发烹刑，也可放弃摸牌',()=>{
  const g=escortGame(),[p,q,r]=g.players;
  const dodge={...card('闪'),suit:'♥'},judge={...card('攻'),rank:'K'};
  g.active=r;
  g.pile=[card('酒'),judge];
  p.skills=[...p.skills,'八岐','魂汲'];
  p.hand=[dodge];
  p.cooking=[card('攻')];
  q.skills=['八岐','魂汲'];
  q.cooking=[card('攻')];
  q.gear=[card('赤兔')];
  let offers=0;
  exhaust(g.strike(r,q,'攻',1,card('攻')),req=>{
    if(req.type==='reply') {
      assert.equal(req.p,p);
      assert.ok(req.escort && req.useDodge);
      return dodge;
    }
    if (req.title==='护航' && ++offers===1) return '发动';
  });
  assert.equal(offers,2);
  assert.deepEqual([p.hp,p.soulMarks,p.cooking.length,p.hand.length],[p.max-1,1,0,0]);
  assert.deepEqual([q.hp,q.soulMarks,q.cooking.length,g.pile.length],[4,0,1,1]);
  assert.ok(g.discard.includes(judge));
  assert.ok(g.log.some(e=>e.text.includes('护航') && e.text.includes('使用「闪」')));
});

test('人机不推荐用致命的闪护航，手动代用触发烹刑阵亡仍抵消杀且不再询问摸牌',()=>{
  const g=escortGame('忠'),[p,q,r]=g.players;
  g.active=r;
  p.hp=1;
  p.hand=[card('闪')];
  q.gear=[card('赤兔')];
  q.support=6;
  const ask=g.reply(q,'闪','测试',r,{useDodge:true}).next().value;
  assert.equal(bot(g,ask),'发动');
  p.cooking=[card('攻')];
  const prompts=[];
  exhaust(g.strike(r,q,'攻',1,card('攻')),req=>{
    if (req.type==='event') return;
    prompts.push(req.title || req.need);
    assert.equal(req.p,p);
    if (req.title==='护航') assert.equal(bot(g,req),null);
    return reply(req);
  });
  assert.deepEqual(prompts,['护航','闪']);
  assert.ok(!p.alive && !g.winner);
  assert.equal(q.hp,q.max);
});

test('护航可放弃代闪让原角色响应，无船或杀不可响应时不询问护航',()=>{
  const g=escortGame(), [p,q,r]=g.players;
  p.hand.push(card('闪'));q.hand.push(card('闪'));
  q.gear.push(card('绝影'));
  exhaust(g.strike(r,q,'攻',1,card('攻')),req=>req.escort ? null : reply(req));
  assert.equal(q.hp,4);
  assert.equal(p.hand.length,1);
  assert.equal(q.hand.length,0);
  const noPrompt=req=>assert.equal(req.type,'event');
  exhaust(g.strike(r,q,'攻',1,card('攻'),true,true),noPrompt);
  assert.equal(q.hp,3);
  q.gear=[];
  assert.equal(exhaust(g.reply(q,'闪','测试',r,{useDodge:true}),noPrompt),false);
});

test('万箭齐发只要求打出闪，有船也不能护航',()=>{
  const g=escortGame(),[p,q,r]=g.players;
  p.hand=[card('闪')];
  q.hand=[card('闪')];
  q.gear=[card('绝影')];
  for (const hp of [4,3]) {
    exhaust(g.mass(r,'箭雨',[],[q]),req=>{
      if (req.type==='event') return;
      assert.equal(req.p,q);
      assert.equal(req.type,'reply');
      assert.ok(!req.useDodge && !req.escort);
      return reply(req);
    });
    assert.deepEqual([q.hp,q.hand.length,p.hand.length],[hp,0,1]);
  }
});

test('人机佩德洛先正常出杀，次数用完后再发动自陨',()=>{
  const g=escortGame(), [p,t]=g.players;
  t.support=-6;
  t.hp=3;
  p.hp=4;
  p.hand=[card('攻')];
  const first=bot(g,{type:'play',p});
  assert.equal(first.card,p.hand[0]);
  assert.deepEqual(first.targets,[t]);
  exhaust(g.play(p,first.card,first.targets));
  assert.equal(g.attacks,1);
  assert.deepEqual(bot(g,{type:'play',p}),{skill:'自陨',target:t});
});

test('自陨锁定发动时体力，无距离和次数限制的火杀逐张计次，受伤者也只回复一点',()=>{
  const g=escortGame(), [p,ally,,,q]=g.players;
  p.hp=4;ally.hp=2;g.attacks=1;
  q.hand.push(card('闪'));
  assert.ok(g.distance(p,q)>1);
  assert.ok(g.skillTargets(p,'自陨').includes(q));
  assert.ok(!g.skillTargets(p,'自陨').includes(p));
  const attacks=[];
  exhaust(g.activate(p,'自陨',q),req=>{
    if (req.cue?.kind==='attack') {
      assert.equal(p.hp,4);
      assert.equal(req.card,null);
      attacks.push(req.cue.name);
    }
    if (req.title==='自陨') return ally;
    if (req.type==='reply') return req.options[0];
  });
  assert.deepEqual(attacks,['炎攻','炎攻','炎攻']);
  assert.equal(g.attacks,4);
  assert.equal(q.hp,2);
  assert.deepEqual([ally.hp,ally.max],[3,5]);
  assert.deepEqual([p.hp,p.max],[1,1]);
  assert.equal(p.tags.includes('侠客'),false);
  assert.throws(()=>g.activate(p,'自陨',ally).next(),/无效/);
  assert.ok(!g.discard.some(c=>c.name==='炎攻'));
});

test('自陨火杀结算后只能选择其他存活角色，放弃后仍降上限并转换桃酒',()=>{
  const g=escortGame(), [p,q]=g.players;
  p.hp=2;
  let asked=false;
  exhaust(g.activate(p,'自陨',q),req=>{
    if (req.title!=='自陨') return;
    asked=true;
    assert.ok(req.optional);
    assert.deepEqual(seatSelection(req,[]).targets,g.living.filter(t=>t!==p));
    assert.equal(seatSelection(req,[p]).answer,undefined);
    assert.equal(seatSelection(req,[q]).answer,q);
    return null;
  });
  assert.ok(asked);
  assert.deepEqual([q.hp,q.max],[3,4]);
  assert.deepEqual([p.hp,p.max,p.dodgeConversion],[1,1,true]);
});

test('自陨一点体力时不造成自伤也不出火杀，仍能选择其他角色并消耗限定次数',()=>{
  const g=escortGame('反'),[p,q,r]=g.players;
  p.hp=1;
  p.linked=r.linked=true;
  exhaust(g.activate(p,'自陨',q),req=>{
    assert.notEqual(req.cue?.kind,'attack');
    if (req.title==='自陨') return r;
  });
  assert.ok(p.used.has('自陨') && p.linked && r.linked);
  assert.equal(g.attacks,0);
  assert.deepEqual([q.hp,r.hp,r.max,p.max],[4,5,5,1]);
});

test('自陨两点体力时先使用一张火杀后受到一点火伤，满体力者只回复一点',()=>{
  const g=escortGame('忠'), [p,q,r]=g.players;
  p.hp=2;
  exhaust(g.activate(p,'自陨',q),req=>{
    assert.notEqual(req.title,'侠客');
    if(req.title==='自陨')return r;
  });
  assert.equal(p.hp,1);
  assert.equal(q.hp,3);
  assert.deepEqual([r.hp,r.max],[5,5]);
  assert.equal(p.max,1);
  assert.ok(!p.tags.includes('侠客'));
});

test('自陨目标阵亡停止追加火杀，发动者因火焰伤害阵亡则中止后续结算',()=>{
  const g=escortGame(), [p,q]=g.players;
  g.pile=[card('攻'),card('攻'),card('攻')]; // 击败反贼的摸牌奖励
  q.hp=1;
  let attacks=0;
  exhaust(g.activate(p,'自陨',q),req=>{
    if (req.cue?.kind==='attack') attacks++;
    if (req.title==='自陨') assert.ok(!req.options.includes(q));
  });
  assert.equal(attacks,1);
  assert.equal(g.attacks,1);
  assert.ok(!g.canAttackAgain(p));
  assert.ok(!q.alive);
  assert.equal(p.max,1);
  const h=escortGame(), [owner,other]=h.players;
  owner.hp=3;
  owner.gear.push(card('藤甲'));
  const ally=h.players[2];
  exhaust(h.activate(owner,'自陨',other),req=>{
    if (req.title==='自陨') {
      assert.deepEqual([other.hp,owner.hp],[2,3]);
      return ally;
    }
  });
  assert.deepEqual([ally.hp,ally.max],[5,5]);
  assert.ok(!owner.alive && !owner.dodgeConversion);
  assert.equal(owner.max,5);
  assert.equal(other.hp,2);
});

test('自陨后手牌和存牌的桃酒均视为闪，不能治疗或救援，也能护航',()=>{
  const g=escortGame(), [p,q,r]=g.players;
  const peach=card('药'), wine=card('酒'), stored=card('药');
  p.hand.push(peach);
  p.hp=2;
  exhaust(g.activate(p,'自陨',q));
  g.resetTurn();
  g.pile.push(card('攻'),wine);g.draw(p,1);
  assert.ok(g.plan(p,peach).reason);
  assert.ok(g.plan(p,wine).reason);
  assert.equal(exhaust(g.reply(p,'药','救援',p),reply),false);
  assert.equal(exhaust(g.reply(p,'药','救援',q),reply),false);
  const storedWine=card('酒');
  p.cargo.push(stored,storedWine);
  assert.equal(exhaust(g.reply(p,'药','救援',q),reply),false);
  assert.equal(exhaust(g.reply(p,'药','救援',p),reply),false);
  assert.equal(exhaust(g.reply(p,'酒','使用',p),reply),false);
  assert.equal(exhaust(g.reply(p,'闪','测试',q),reply),peach);
  assert.equal(exhaust(g.reply(p,'闪','测试',q),()=>stored),stored);
  assert.equal(exhaust(g.reply(p,'闪','测试',q),()=>storedWine),storedWine);
  q.gear.push(card('赤兔'));
  assert.equal(exhaust(g.reply(q,'闪','测试',r,{useDodge:true}),req=>req.escort ? wine : req.reason?.includes('可替') ? '发动' : null),wine);
  assert.equal(p.hand.length,0);
  assert.deepEqual(g.discard.map(c=>c.name),['药','药','酒','酒']);
});

test('自陨的火伤先结算濒死，救活后才降上限并转化桃酒',()=>{
  const g=escortGame(), [p,q]=g.players;
  p.hp=2;
  p.gear.push(card('藤甲'));
  const wine=card('酒');
  p.cargo=[wine];
  exhaust(g.activate(p,'自陨',q),req=>{
    if (req.type==='reply' && req.need==='药') {
      assert.deepEqual([q.hp,p.hp,p.max],[3,0,5]);
      assert.ok(!p.dodgeConversion);
      return wine;
    }
  });
  assert.deepEqual([p.alive,p.hp,p.max,p.dodgeConversion,p.cargo.length],[true,1,1,true,0]);
});

test('静和藏限制自陨的目标，船长自陨后不再改变距离',()=>{
  const g=escortGame(), [p,q,r,s]=g.players;
  g.silence={owner:s,group:[p,q,r]};
  g.guard={owner:s,target:r};
  assert.deepEqual(g.skillTargets(p,'自陨'),[q]);
  p.hp=2;s.tags.push('毛皮族');
  const before=g.distance(q,p);
  exhaust(g.activate(p,'自陨',q),req=>assert.notEqual(req.title,'侠客'));
  assert.equal(g.distance(q,p),before);
  assert.deepEqual(p.skills,['护航','自陨']);
});

test('自陨自伤按火焰连环结算，酒仅强化首张火杀，回复一点触发一次鼓舞',()=>{
  const g=escortGame('忠'),[p,q,r,s]=g.players;
  p.hp=3;p.linked=r.linked=true;
  q.hp=q.max=6;
  s.skills=['鼓舞'];s.hp=2;
  g.addWine(p);
  let asked=0;
  exhaust(g.activate(p,'自陨',q),req=>{
    if (req.title==='自陨') return s;
    if (req.title==='鼓舞') { assert.equal(req.p,s); asked++; }
  });
  assert.equal(asked,1);
  assert.equal(q.hp,3);
  assert.deepEqual([r.hp,r.linked,p.linked],[2,false,false]);
  assert.deepEqual([s.hp,s.max],[3,5]);
  assert.equal(g.hasWine(p),false);
});

function shelterGame() {
  const g=new Game({general:'波特卡斯·D·露玖',role:'忠',random:seeded(30)});
  for (const p of g.players) {
    p.hand=[];
    if (p.id) { p.skills=[]; p.hp=p.max; }
  }
  g.pile=[];
  g.phase='出牌';
  return g;
}

test('燃烧生命的露玖资料与立绘随所选角色入局，时标记按局独立',()=>{
  const p=shelterGame().players[0];
  assert.deepEqual([p.alias,p.pack,p.faction,p.baseHp,p.gender,p.ability,p.rarity],
    ['温慈母亲','燃烧生命','民',4,'女','知','稀有']);
  assert.deepEqual(p.skills,['藏子']);
  assert.deepEqual(p.tags,['人类','巴特利拉']);
  assert.equal(p.portrait,'assets/generals/rouge.jpg');
  assert.ok(require('node:fs').existsSync(require('node:path').join(__dirname,'..',p.portrait)));
  p.timeMarks=3;
  assert.equal(shelterGame().players[0].timeMarks,0);
});

test('藏子先正常响应，闪避或防具挡下时不询问，放弃后照常受伤',()=>{
  const g=shelterGame(),[p,q]=g.players;
  p.hand.push(card('闪'));
  const choices=[];
  const answer=req=>{
    if(req.type==='reply') { choices.push(req.need);return reply(req); }
    if(req.type==='pick') choices.push(req.title);
  };
  exhaust(g.strike(q,p,'攻',1,card('攻')),answer);
  p.gear.push(card('仁王盾'));
  exhaust(g.strike(q,p,'攻',1,card('攻')),answer);
  assert.deepEqual(choices,['闪']);
  p.gear=[];
  exhaust(g.strike(q,p,'攻',1,card('攻')),answer);
  assert.deepEqual(choices,['闪','藏子']);
  assert.deepEqual([p.hp,p.timeMarks],[3,0]);
});

test('藏子按整次伤害值获得等量时，保留连环、鼓舞与未触发的装备效果',()=>{
  const g=shelterGame(),[p,q,r]=g.players;
  p.linked=r.linked=true;
  p.gear.push(card('绝影'));
  q.gear.push(card('麒麟弓'));
  q.inspired=1;
  p.hand.push(card('闪'));
  const choices=[];
  exhaust(g.strike(q,p,'炎攻',2,card('炎攻')),req=>{
    if(req.type==='reply') {choices.push(req.need);return null;}
    if(req.type==='pick') {choices.push(req.title);assert.match(req.reason,/3 点伤害.*获得 3 枚「时」/);return '发动';}
    if(req.type==='take')return q.gear[0];
  });
  assert.deepEqual(choices,['闪','藏子']);
  assert.deepEqual([p.hp,p.timeMarks,p.linked,r.linked,q.inspired,p.gear.length],[4,3,true,true,1,1]);
  assert.equal(q.gear.length,0);
});

test('藏子按白银狮子减伤后的数值累计，清算时不补牌',()=>{
  const g=shelterGame(),[p,q]=g.players;
  p.timeMarks=1;
  p.gear.push(card('白银狮子'));
  const labels=[];
  exhaust(g.strike(q,p,'攻',3,card('攻')),req=>{
    if(req.title==='藏子'){
      assert.match(req.reason,/1 点伤害.*获得 1 枚「时」.*当前有 1 枚/);
      return '发动';
    }
    if(req.cue?.kind==='status')labels.push(req.cue.label);
  });
  assert.ok(labels.includes('时 +1'));
  assert.deepEqual([p.hp,p.timeMarks],[4,2]);
  g.pile=[card('闪'),card('药')];
  exhaust(g.settleTime(p));
  assert.deepEqual([p.hp,p.timeMarks,p.hand.length,g.pile.length],[2,0,0,2]);
});

test('藏子可选手牌、装备或判定牌，每次只弃一张，来源无牌也可防伤并累计时',()=>{
  const g=shelterGame(),[p,q]=g.players;
  const hand=card('闪'), gear=card('白银狮子'), delay=card('围城');
  q.hand.push(hand);q.gear.push(gear);q.delays.push(delay);q.hp--;
  for(const toDrop of [gear,hand,delay,null]){
    let asked=false;
    exhaust(g.strike(q,p,'攻',1,card('攻')),req=>{
      if(req.title==='藏子')return '发动';
      if(req.type!=='take')return;
      asked=true;
      assert.equal(req.p,p);assert.equal(req.target,q);assert.equal(req.action,'弃置');
      assert.deepEqual(req.visible,[...q.gear,...q.delays]);
      assert.equal(req.handCount,q.hand.length);
      assert.equal(req.count,1);
      if(toDrop===hand)return {handIndex:0};
      assert.ok(req.visible.includes(toDrop));
      return toDrop;
    });
    assert.equal(asked,!!toDrop);
  }
  assert.deepEqual(g.discard,[gear,hand,delay]);
  assert.deepEqual(q.delays,[]);
  assert.deepEqual([p.hp,p.timeMarks,q.hp],[4,4,q.max]);
});

test('藏子按原始目标数判断，多目标、连环传导、体力流失和本人回合均不触发',()=>{
  const g=shelterGame(),[p,q,r]=g.players;
  const noSkill=req=>{assert.notEqual(req.title,'藏子');};
  exhaust(g.attackTargets(q,[p,r],'攻',1,card('攻')),noSkill);
  exhaust(g.mass(q,'箭雨',[]),noSkill);
  p.hp=p.max;
  p.linked=r.linked=true;
  exhaust(g.attackTargets(q,[r],'雷攻',1,card('雷攻')),noSkill);
  assert.equal(p.hp,3);
  exhaust(g.poison(p,1),noSkill);
  g.active=p;
  exhaust(g.strike(q,p,'攻',1,card('攻')),noSkill);
  assert.deepEqual([p.hp,p.timeMarks],[1,0]);
});

test('藏子可防决斗、火攻和仅剩一个目标的群攻，火攻未支付时不触发',()=>{
  const g=shelterGame(),[p,q]=g.players;
  p.hand.push(card('闪'));
  const apply=req=>req.title==='藏子'?'发动':null;
  exhaust(g.single(q,p,'单挑'),apply);
  q.hand.push(card('闪'));
  exhaust(g.single(q,p,'火计'),apply);
  assert.equal(p.timeMarks,1);
  exhaust(g.single(q,p,'火计'),reply);
  assert.equal(p.timeMarks,2);
  g.active=q;g.silence={owner:q,group:[p,q]};
  exhaust(g.mass(q,'伏兵',[]),apply);
  assert.deepEqual([p.hp,p.timeMarks],[4,3]);
});

test('藏子仅在实际进入出牌阶段时失去体力并清空，不额外摸牌，跳过则保留',()=>{
  const g=shelterGame(),[p]=g.players;
  p.timeMarks=2;
  p.delays.push(card('围城'));
  g.pile=Array.from({length:8},()=>card('闪'));
  exhaust(g.turn(p));
  assert.deepEqual([p.timeMarks,p.hp,p.hand.length],[2,4,2]);
  const phases=[];
  exhaust(g.turn(p),req=>{
    if(req.type==='event'&&req.cue)phases.push([g.phase,req.cue.kind,req.cue.count||req.cue.amount,p.timeMarks]);
    if(req.type==='play')assert.deepEqual([p.hp,p.hand.length,p.timeMarks],[2,4,0]);
    if(req.type==='discard')return p.hand.slice(0,req.count);
  });
  assert.deepEqual(phases.slice(0,3),[['摸牌','draw',2,2],['出牌','loss',2,2],['出牌','status',undefined,0]]);
  assert.deepEqual([p.hp,p.timeMarks],[2,0]);
});

test('藏子清算时若濒死先救援，获救后移去标记，不摸牌也不触发阵亡效果',()=>{
  const g=shelterGame(),[p]=g.players;
  p.hp=p.timeMarks=1;
  p.hand.push(card('药'));g.pile.push(card('闪'));
  exhaust(g.settleTime(p),req=>{assert.notEqual(req.title,'藏子');return reply(req);});
  assert.deepEqual([p.hp,p.timeMarks,p.alive],[1,0,true]);
  assert.equal(p.hand.length,0);
  assert.deepEqual(g.pile,[card('闪')]);
});

test('藏子失去体力阵亡不摸牌，指定同一名角色回复并获得全部遗留手牌，排除装备、判定、木牛存牌',()=>{
  const g=shelterGame(),[p,q]=g.players;
  p.hp=1;p.timeMarks=2;q.hp--;
  const hand=[card('闪'),card('毒')], other=[card('木牛流马'),card('围城'),card('攻')];
  p.hand=hand.slice();p.gear.push(other[0]);p.delays.push(other[1]);p.cargo.push(other[2]);
  g.pile.push(card('单挑'));
  exhaust(g.settleTime(p),req=>{
    if(req.type==='pick') {
      assert.equal(req.p,p);assert.equal(req.title,'藏子');assert.ok(!req.optional);
      assert.ok(!req.options.includes(p));assert.equal(p.alive,false);return q;
    }
  });
  assert.deepEqual([p.alive,p.timeMarks,q.hp,g.pile.length],[false,0,q.max,1]);
  assert.deepEqual(q.hand,hand);
  assert.deepEqual(new Set(g.discard),new Set(other));
});

test('藏子阵亡时没有手牌也回复，受赠者满体力也能收牌',()=>{
  for(const full of [false,true]){
    const g=shelterGame(),[p,q]=g.players;
    if(full)p.hand.push(card('闪'));else q.hp--;
    exhaust(g.damage(p,null,p.hp),req=>req.title==='藏子'?q:null);
    assert.equal(q.hp,q.max);
    assert.equal(q.hand.length,Number(full));
  }
});

function orangeGame() {
  const g=new Game({general:'贝尔梅尔',role:'忠',random:seeded(31)});
  for (const t of g.players) {
    t.hand=[];
    if (t.id) { t.skills=[]; t.armor=0; t.hp=t.max=4; }
  }
  g.pile=[];
  g.phase='出牌';
  g.active=g.players[0];
  return g;
}

test('贝尔梅尔随燃烧生命入局，赎女仅自己出牌阶段可用且每局一次',()=>{
  const g=orangeGame(),[p,q]=g.players;
  assert.deepEqual([p.alias,p.pack,p.faction,p.baseHp,p.gender,p.ability,p.rarity],
    ['橘子守护','燃烧生命','民',4,'女','知','普通']);
  assert.deepEqual(p.tags,['人类','东海','可可亚西村']);
  assert.deepEqual(p.skills,['橘园','赎女']);
  assert.equal(p.portrait,'assets/generals/bellemere.jpg');
  assert.ok(require('node:fs').existsSync(require('node:path').join(__dirname,'..',p.portrait)));
  g.phase='摸牌';
  assert.deepEqual(g.skillTargets(p,'赎女'),[]);
  g.phase='出牌';
  assert.throws(()=>exhaust(g.activate(p,'赎女',q)),/无效/);
  exhaust(g.activate(p,'赎女',p));
  g.resetTurn();
  assert.throws(()=>exhaust(g.activate(p,'赎女',p)),/无效/);
  assert.ok(!orangeGame().players[0].used.has('赎女'));
});

test('橘园按杀的实际伤害决定上限，可少选，仅体力为 1 时可选自己',()=>{
  const g=orangeGame(),[p,q,r,t]=g.players;
  p.hp=r.hp=t.hp=2;
  p.inspired=1;
  q.gear.push(card('藤甲'));
  let calls=0;
  exhaust(g.strike(p,q,'炎攻',1,card('炎攻')),req=>{
    if (req.type!=='multi') return;
    calls++;
    assert.deepEqual([req.title,req.min,req.count,q.hp],['橘园',1,3,q.max-3]);
    assert.ok(!req.options.includes(p));
    return [r,t];
  });
  assert.deepEqual([r.hp,t.hp,p.hp,calls],[3,3,2,1]);
  p.hp=1;
  r.gear.push(card('白银狮子'));
  exhaust(g.strike(p,r,'雷攻',3,card('雷攻')),req=>{
    if(req.type==='multi') {
      assert.equal(req.count,1);
      assert.ok(req.options.includes(p));
      return [p];
    }
  });
  assert.deepEqual([p.hp,r.hp],[2,2]);
});

test('橘园可放弃，闪避、防止伤害和非杀伤害均不询问，连环只计对他人造成的伤害',()=>{
  const g=orangeGame(),[p,q,r]=g.players;
  const never=req=>{assert.notEqual(req.title,'橘园');return reply(req);};
  q.hand=[card('闪')];
  exhaust(g.strike(p,q,'攻',1,card('攻')),never);
  q.skills=['藏子'];
  exhaust(g.strike(p,q,'刺攻',1,card('刺攻')),never);
  assert.equal(q.timeMarks,1);
  exhaust(g.damage(q,p,1,'火',{trick:true}),never);
  q.skills=[];
  p.linked=q.linked=r.linked=true;
  let count=0;
  exhaust(g.strike(p,q,'雷攻',1,card('雷攻')),req=>{if(req.title==='橘园')count++;});
  assert.equal(count,2);
  assert.deepEqual([p.hp,q.hp,r.hp],[3,q.max-2,r.max-1]);
});

test('赎女人机在两血有自救牌且不分牌时可以提前发动，仍保留自救牌',()=>{
  const g=orangeGame(),p=g.active;
  const play=()=>bot(g,{type:'play',p});
  p.hp=2;
  assert.equal(play(),null);
  p.hand=[card('药')];
  assert.equal(play().skill,'赎女');
  g.pile=Array.from({length:16},()=>card('闪'));
  exhaust(g.activate(p,'赎女',p),req=>bot(g,req));
  assert.equal(p.hand.length,10);
  assert.equal(play(),null);
  exhaust(g.settleRansom(p),req=>bot(g,req));
  assert.equal(p.hp,1);
  assert.equal(p.hand.length,11);
});

test('赎女人机利用可用的船医救援两名队友，船医留给阶段末的致命流失',()=>{
  const g=orangeGame(),p=g.active;
  const doctor=g.players.find(t=>t!==p && t!==g.lord);
  doctor.role='忠';doctor.support=3;doctor.skills=['船医'];doctor.hand=[card('闪')];
  const play=()=>bot(g,{type:'play',p});
  assert.equal(play(),null);
  doctor.hp=g.lord.hp=1;p.hp=3;
  doctor.shipDoctorUsed=true;
  assert.equal(play(),null);
  doctor.shipDoctorUsed=false;
  assert.equal(play().skill,'赎女');
  g.pile=Array.from({length:20},()=>card('闪'));
  exhaust(g.activate(p,'赎女',p),req=>bot(g,req));
  assert.deepEqual([doctor.hp,g.lord.hp,p.hand.length],[2,2,0]);
  exhaust(g.loseHp(g.lord,1,'毒'),req=>bot(g,req));
  assert.equal(doctor.shipDoctorUsed,false);
  exhaust(g.settleRansom(p),req=>bot(g,req));
  assert.deepEqual([doctor.shipDoctorUsed,p.hp,p.hand.length],[true,1,3]);
});

test('赎女只摸足并展示手牌，奇数按选人顺序分配，保留装备和木牛存牌',()=>{
  for (const n of [3,10,11]) {
    const g=orangeGame(),[p,q,r]=g.players;
    p.hand=Array.from({length:n},()=>card('闪'));
    p.gear=[card('木牛流马')];p.cargo=[card('药')];
    q.hp--;r.hp--;
    g.pile=Array.from({length:10},()=>card('攻'));
    let hand,chosen;
    exhaust(g.activate(p,'赎女',p),req=>{
      if(req.cue?.kind==='showHand') {
        hand=req.cue.cards;
        assert.deepEqual(hand,p.hand);
        assert.equal(hand.length,Math.max(n,10));
      }
      if(req.type!=='multi')return;
      if(req.optional) {
        assert.equal(req.count,2);
        assert.ok(!req.options.includes(p));
        return [r,q];
      }
      assert.equal(req.count,5);
      chosen=hand.slice(-5);
      return chosen;
    });
    assert.deepEqual(r.hand,chosen);
    assert.deepEqual(q.hand,hand.slice(0,-5));
    assert.deepEqual([p.hand.length,p.gear.length,p.cargo.length,q.hp,r.hp,g.pile.length],[0,1,1,q.max,r.max,Math.min(10,n)]);
    assert.equal(new Set([...q.hand,...r.hand]).size,hand.length);
  }
});

test('赎女拒绝重复和非法目标、重复选牌或把存牌当手牌分配',()=>{
  for (const bad of ['自己','重复','存牌','同一张牌']) {
    const g=orangeGame(),[p,q,r]=g.players;
    p.hand=Array.from({length:10},()=>card('攻'));
    p.cargo=[card('闪')];
    assert.throws(()=>exhaust(g.activate(p,'赎女',p),req=>{
      if(req.type!=='multi')return;
      if(req.optional)return bad==='自己'?[p,q]:bad==='重复'?[q,q]:[q,r];
      return [...p.hand.slice(0,4),bad==='存牌'?p.cargo[0]:p.hand[0]];
    }),/选择无效/);
    assert.deepEqual([p.hand.length,q.hand.length,r.hand.length],[10,0,0]);
  }
});

test('赎女放弃分牌后可继续行动，按阶段结束时体力扣至濒死，获救再摸原 X 张',()=>{
  const g=orangeGame(),[p]=g.players;
  p.hp=2;
  const peach=card('药');
  p.hand=[peach,card('酒')];
  g.pile=Array.from({length:11},()=>card('闪'));
  const results=[];
  exhaust(g.turn(p),req=>{
    if(req.type==='play') {
      if (!p.used.has('赎女'))return {skill:'赎女',target:p};
      if(p.hand.includes(peach))return {card:peach,targets:[]};
    }
    if(req.type==='multi')return null;
    if(req.cue?.kind==='loss')results.push([g.phase,'失去',req.cue.amount,p.hp]);
    if(req.type==='reply'){results.push([g.phase,'救援',p.hp]);return reply(req);}
    if(req.cue?.kind==='draw' && results.length)results.push([g.phase,'摸牌',req.cue.count,p.hp]);
    if(req.type==='discard')return bot(g,req);
  });
  assert.deepEqual(results,[['出牌','失去',3,0],['出牌','救援',0],['出牌','摸牌',3,1]]);
  assert.deepEqual([p.alive,p.hp,p.hand.length,g.ransomDue],[true,1,1,false]);
});

test('赎女分完手牌等待玩家结束阶段，未获救不摸牌，不进入弃牌阶段',()=>{
  const g=orangeGame(),[p,q,r]=g.players;
  g.pile=Array.from({length:16},()=>card('闪'));
  let ended=false;
  exhaust(g.turn(p),req=>{
    if(req.type==='play'){
      if(!g.ransomDue)return {skill:'赎女',target:p};
      assert.deepEqual([g.phase,p.hand.length,p.hp],['出牌',0,4]);
      ended=true;
      return null;
    }
    if(req.type==='multi')return req.optional?[q,r]:req.options.slice(0,5);
    assert.notEqual(req.type,'discard');
  });
  assert.ok(ended);
  assert.deepEqual([p.alive,p.hand.length,q.hand.length,r.hand.length,g.pile.length],[false,0,5,5,6]);
});

test('静组外看不到赎女展示的牌，组内可见，只有一名其他角色时不能分牌',()=>{
  for(const shared of [false,true]) {
    const g=orangeGame(),[me,p]=g.players;
    for(const t of g.players.slice(2)) t.alive=false;
    g.active=p;
    p.skills=['赎女'];
    p.hand=[card('药'),card('闪')];
    g.silence={owner:me,group:shared?[me,p]:[p]};
    let shown=false;
    exhaust(g.activate(p,'赎女',p),req=>{
      assert.notEqual(req.type,'multi');
      if (req.text?.includes('展示')) {
        shown=true;
        assert.equal(req.text.includes('桃'),shared);
        assert.equal(!!req.cue?.cards,shared);
      }
    });
    assert.ok(shown && g.ransomDue);
  }
});

test('牌桌选择寂静时只高亮能接续的座位，逆序点选也能提交原有连续组',()=>{
  const g=expansion(), [p,q,,,,,,last]=g.players;
  for (const t of g.players.slice(1)) t.skills=[]; // Isolate seat selection from 反射.
  const run=g.offerSilence(p);
  const request=run.next().value;
  const plan=chosen=>seatSelection(request,chosen);
  assert.deepEqual(new Set(plan([]).targets),new Set([last,q]));
  assert.equal(plan([]).max,2);
  assert.deepEqual(new Set(plan([q]).targets),new Set([last,q]));
  assert.equal(plan([p]).answer,undefined);
  assert.equal(plan([q,q]).answer,undefined);
  const answer=plan([q,last]).answer;
  assert.deepEqual(answer,[last,q]);
  assert.ok(request.options.includes(answer));
  assert.equal(g.silence,null);
  run.next(answer);
  assert.deepEqual(g.silence.group,[p,last,q]);
  assert.deepEqual(answer,[last,q]);
});

test('起手多张毒逐张高亮，查看或改选期间不移牌，转交及保留分别结算',()=>{
  const g=setup(), [p,q,r]=g.players;
  const [a,b]=deck.filter(c=>c.name==='毒');
  p.hand=[a,b];
  const run=g.run();
  const first=run.next().value;
  assert.equal(first.promptCard,a);
  assert.ok(!seatSelection(first,[]).targets.includes(p));
  assert.equal(seatSelection(first,[p]).answer,undefined);
  assert.equal(seatSelection(first,[r]).answer,r);
  assert.deepEqual(p.hand,[a,b]);
  run.next(seatSelection(first,[q]).answer);
  const second=run.next().value;
  assert.equal(second.promptCard,b);
  run.next(null);
  assert.ok(p.hand.includes(b));
  assert.deepEqual(q.hand,[a]);
  assert.deepEqual(r.hand,[]);
});

test('牌桌多选保留赎女点选顺序、橘园允许少选，牌和文字保留原有选择方式',()=>{
  const g=orangeGame(),[p,q,r]=g.players;
  const request={type:'multi',options:[q,r],min:2,count:2};
  assert.equal(seatSelection(request,[q]).answer,undefined);
  assert.equal(seatSelection(request,[q,q]).answer,undefined);
  assert.equal(seatSelection(request,[p,r]).answer,undefined);
  assert.deepEqual(seatSelection(request,[r,q]).answer,[r,q]);
  assert.deepEqual(seatSelection({...request,min:1},[r]).answer,[r]);
  assert.equal(seatSelection({...request,options:[card('攻')]},[]),null);
  assert.equal(seatSelection({type:'pick',options:['发动']},[]),null);
  assert.equal(seatSelection({type:'play',p},[]),null);
});

test('借刀杀人出牌前锁定持武器者与其可攻击对象，选错顺序或距离不能消耗牌',()=>{
  const g=setup(), [p,q,r,s]=g.players;
  const trick=card('借势'), weapon=card('诸葛连弩');
  p.hand=[trick];
  p.gear=[card('麒麟弓')];
  assert.ok(g.plan(p,trick).reason);
  q.gear=[weapon];
  const plan=g.plan(p,trick);
  assert.deepEqual([plan.min,plan.max],[2,2]);
  assert.deepEqual(plan.targets,[q]);
  assert.deepEqual(plan.victims.get(q),[p,r]);
  for (const targets of [[],[q],[q,q],[r,q],[p,q],[q,s],[q,p,r]]) {
    assert.equal(validTargets(plan,targets),false);
    assert.throws(()=>g.play(p,trick,targets).next(),/借刀杀人/);
    assert.deepEqual(p.hand,[trick]);
  }
  assert.ok(validTargets(plan,[q,p]));
  assert.ok(validTargets(plan,[q,r]));
  const action=bot(g,{type:'play',p});
  assert.deepEqual(action.targets,[q,r]);
  const hp=r.hp;
  exhaust(g.play(p,trick,action.targets),req=>assert.notEqual(req.type,'pick'));
  assert.deepEqual([r.hp,q.gear.length],[hp,0]);
  assert.deepEqual(p.hand,[weapon]);
  assert.deepEqual(g.discard,[trick]);
});

test('借刀杀人不能用不可见的暗装锁定持武器者，强行出牌不消耗手牌',()=>{
  const g=setup(), [p,q,r,s]=g.players;
  const trick=card('借势'),blade=card('青釭剑');
  g.phase='出牌';
  g.active=q;
  g.silence={owner:r,group:[q,r]};
  exhaust(g.equip(q,blade));
  p.hand=[trick];
  g.active=p;
  assert.ok(g.isHidden(blade,p));
  const plan=g.plan(p,trick);
  assert.ok(plan.reason);
  assert.deepEqual(plan.targets,[]);
  assert.equal(bot(g,{type:'play',p}),null);
  assert.throws(()=>g.play(p,trick,[q,r]).next(),/借刀杀人/);
  assert.deepEqual(p.hand,[trick]);
  assert.deepEqual(q.gear,[blade]);
  const virtual=g.freedomTrick(p).next().value;
  assert.ok(!virtual.options.some(c=>c.name==='借势'));

  // A visible weapon remains legal alongside hidden armor. Hidden weapons
  // do not stop their owners from being the second (Slash) target.
  s.gear=[card('青釭剑'),card('藤甲')];
  g.conceal(s.gear[1]);
  const mixed=g.plan(p,trick);
  assert.deepEqual(mixed.targets,[s]);
  assert.ok(validTargets(mixed,[s,q]));
  assert.equal(bot(g,{type:'play',p}).targets[0],s);
});

test('借刀杀人按出牌者视角判断武器可见性，静结束后仍保留原可见范围',()=>{
  const g=setup(), [p,q,r,s]=g.players;
  const blade=card('诸葛连弩'),trick=card('借势');
  q.gear=[blade];
  g.silence={owner:r,group:[q,r]};
  g.conceal(blade);
  g.phase='出牌';
  g.active=r;
  assert.ok(validTargets(g.plan(r,trick),[q,r]));
  g.silence=null;
  assert.ok(validTargets(g.plan(r,trick),[q,r]));
  assert.ok(g.plan(p,trick).reason);
  g.active=s;
  s.hand=[trick];
  assert.ok(g.plan(s,trick).reason);
  assert.equal(bot(g,{type:'play',p:s}),null);
});

test('借刀杀人第二人可以是使用者，遵守静、藏及船只距离，无懈后不出杀也不交武器',()=>{
  const g=expansion(), [p,q,r]=g.players;
  q.skills = []; // 普通目标，不受佛陀等额外限制。
  const trick=card('借势'),weapon=card('诸葛连弩'),attack=card('攻');
  p.hand=[trick];q.gear=[weapon];q.hand=[attack];
  g.silence={owner:p,group:[p,q]};
  assert.deepEqual(g.plan(p,trick).victims.get(q),[p]);
  g.silence=null;
  g.guard={owner:q,target:r};
  assert.deepEqual(g.plan(p,trick).victims.get(q),[p]);
  p.gear=[card('绝影')];
  assert.ok(g.plan(p,trick).reason);
  g.guard=null;
  assert.deepEqual(g.plan(p,trick).victims.get(q),[r]);
  q.gear.push(card('赤兔'));
  assert.ok(validTargets(g.plan(p,trick),[q,p]));
  const hp=p.hp;
  r.hand=[card('驳令')];
  exhaust(g.play(p,trick,[q,p]),req=>{
    if(req.type==='reply') {
      assert.equal(req.need,'驳令');
      assert.equal(req.other,q);
      return reply(req);
    }
  });
  assert.equal(p.hp,hp);
  assert.deepEqual(q.hand,[attack]);
  assert.equal(q.gear[0],weapon);
});

test('船长记住四次无懈的方向，优先杀阻挠摸牌的角色，避开帮自己恢复无中生有的八号位',()=>{
  const lineup=['牛鬼丸','唐吉诃德·罗西南迪','蒙布朗·诺兰度','贝尔梅尔','希鲁鲁克','乙姬','费舍尔·泰格','斯库亚德']
    .map((general,i)=>({general,role:'主反反忠内反反忠'[i]}));
  const g=new Game({lineup,human:0,random:()=>.4});
  const [lord,first,second,,,,,helper]=g.players;
  g.phase='出牌';
  g.phaseUsed.add('蒙士'); // 只考察牛鬼丸自己出杀，排除借队友出杀的选项。
  const draw=card('整军');
  lord.hand=[draw,card('攻')];
  for (const p of [lord,first,second,helper]) p.hand.push(card('驳令'));
  g.pile=[card('闪'),card('闪'),card('闪')];
  const answers=[];
  exhaust(g.play(lord,draw,[]),req=>{
    const choice=bot(g,req);
    if (req.need==='驳令' && choice) answers.push(req.p.name);
    return choice;
  });
  assert.deepEqual(answers,[first.name,lord.name,second.name,helper.name]);
  assert.equal(lord.hand.length,3);
  const play=()=>bot(g,{type:'play',p:lord});
  const slash=play();
  assert.equal(slash.card.name,'攻');
  assert.equal(slash.targets[0].name,first.name);
  assert.deepEqual([first.support,second.support,helper.support],[-3,-3,3]);
  // 隐藏身份互换不改变判断。唯一能打到的人刚帮过船长时，留杀。
  [helper.role,first.role]=[first.role,helper.role];
  assert.equal(play().targets[0].name,first.name);
  first.gear=[card('战象')];
  assert.equal(play(),null);
});

test('抵消对船长的伤害锦囊属于保护，反无懈恢复伤害属于敌对',()=>{
  const g=setup(),[lord,helper,opponent]=g.players;
  helper.hand=[card('驳令')];
  opponent.hand=[card('驳令')];
  assert.equal(exhaust(g.cancel('箭雨',lord),reply),false);
  assert.deepEqual([helper.support,opponent.support],[3,-3]);
});

test('无懈不根据寂静暗牌、暗置判定牌或收益不明的锦囊推断阵营',()=>{
  const g=setup(),[lord,helper]=g.players;
  const delay=card('围城');
  g.concealed.set(delay,[helper]);
  for (const [name,c] of [['围城',delay],['拆营'],['整军']]) {
    g.phase='出牌';
    if (name==='整军') g.silence={owner:helper,group:[lord,helper]};
    helper.hand=[card('驳令')];
    assert.equal(exhaust(g.cancel(name,lord,c),reply),true);
    assert.equal(helper.support,0);
  }
});

test('跳过其他人仅影响本人的无懈与反无懈，其他角色照常逐人抵消，下一张同名锦囊重新询问',()=>{
  const g=setup(),[p,q,r,s]=g.players;
  const counter=card('驳令'), other=card('驳令');
  p.hand=[counter];
  q.hand=[other];
  for (let i=0;i<2;i++) {
    const trick=card('连营');
    p.hand.push(trick);
    const asks=[];
    exhaust(g.play(p,trick,[r,s]),req=>{
      if (req.type!=='reply') return;
      assert.equal(req.need,'驳令');
      assert.equal(req.canSkipCounters,true);
      asks.push([req.p.id,req.other.id,req.cancelled]);
      if (req.p===p) return 'skipCounters';
      return reply(req);
    });
    assert.deepEqual(asks,i===0 ? [[p.id,r.id,false],[q.id,r.id,false]] : [[p.id,r.id,false]]);
    assert.deepEqual(p.hand,[counter]);
    assert.deepEqual([r.linked,s.linked],i===0 ? [false,true] : [true,false]);
  }
  assert.ok(g.discard.includes(other));
  assert.ok(!g.discard.includes(counter));
});

test('本次放弃不影响反无懈，反制时也可选择跳过其他人',()=>{
  const g=setup(),[p,q,r,s]=g.players;
  const counter=card('驳令');
  p.hand=[counter];
  q.hand=[card('驳令')];
  const asks=[];
  exhaust(g.mass(p,'连营',[r,s]),req=>{
    if (req.type!=='reply') return;
    if (req.p===q) return reply(req);
    asks.push([req.other.id,req.cancelled]);
    return req.cancelled ? 'skipCounters' : null;
  });
  assert.deepEqual(asks,[[r.id,false],[r.id,true]]);
  assert.deepEqual(p.hand,[counter]);
  assert.deepEqual([r.linked,s.linked],[false,true]);
});

test('跳过其他人仍询问自己是否无懈，放弃后能响应万箭、南蛮或领取五谷丰登',()=>{
  for (const name of ['箭雨','伏兵','分粮']) {
    const g=setup(),[me,p]=g.players;
    g.active=p;
    const counter=card('驳令'), defense=card(name==='箭雨'?'闪':'攻');
    me.hand=name==='分粮'?[counter]:[counter,defense];
    g.pile=Array.from({length:8},()=>card('闪'));
    const actions=[];
    exhaust(g.mass(p,name,[]),req=>{
      if (req.p!==me) return req.type==='pick' ? reply(req) : null;
      actions.push(req.need || req.title);
      if (req.need==='驳令' && req.other!==me) return 'skipCounters';
      assert.ok(!req.canSkipCounters);
      if (req.need==='驳令') {
        assert.match(req.reason,/对你的效果/);
        return null;
      }
      return reply(req);
    });
    assert.deepEqual(actions,['驳令','驳令',name==='分粮'?'五谷丰登':defense.name]);
    assert.equal(me.hp,me.max);
    assert.equal(me.hand[0],counter);
    assert.equal(me.hand.length,name==='分粮'?2:1);
  }
});

test('跳过其他人后可以为自己无懈并继续反制，自己之后的目标仍跳过',()=>{
  const g=setup(),[me,after,p,before]=g.players;
  g.active=p;
  const spare=card('驳令');
  me.hand=[card('驳令'),card('驳令'),spare];
  before.hand=[card('驳令')];
  const asked=[];
  exhaust(g.mass(p,'箭雨',[],[before,me,after]),req=>{
    if (req.need!=='驳令') return;
    if (req.p!==me) return req.other===me && req.cancelled ? reply(req) : null;
    asked.push([req.other.id,req.canSkipCounters]);
    if (req.other!==me) return 'skipCounters';
    return req.cancelled ? null : reply(req);
  });
  assert.deepEqual(asked,[[before.id,true],[me.id,false],[me.id,false],[me.id,false]]);
  assert.deepEqual(me.hand,[spare]);
  assert.equal(me.hp,me.max);
  assert.equal(before.hp,before.max-1);
  assert.equal(after.hp,after.max-1);
});

test('单目标锦囊、单人铁索和延时锦囊不显示跳过其他人',()=>{
  const g=setup(),[p,q]=g.players;
  p.hand=[card('驳令')];
  for (const stream of [g.single(p,q,'整军'),g.mass(p,'连营',[q]),g.resolveDelay(q,card('断粮'))]) {
    const req=stream.next().value;
    assert.equal(req.need,'驳令');
    assert.equal(req.canSkipCounters,false);
  }
});

test('五谷丰登依次提供剩余实体牌，最后一张也可以查看',()=>{
  const g=setup(),[p]=g.players;
  g.pile=deck.slice(0,8);
  const seen=[];
  exhaust(g.mass(p,'分粮',[]),req=>{
    if(req.type==='pick') {
      assert.equal(req.title,'五谷丰登');
      assert.equal(req.options.length,8-seen.length);
      const chosen=req.options.at(-1);
      assert.ok(deck.includes(chosen));
      seen.push(chosen);
      return chosen;
    }
  });
  assert.deepEqual(seen,deck.slice(0,8));
  assert.deepEqual(g.players.map(t=>t.hand[0]),seen);
});

test('五谷丰登亮牌位置不变，按实体牌标记领取者，无懈跳过的份额最后弃置',()=>{
  const g=setup(), [p,q,r]=g.players;
  const revealed=deck.filter(c=>c.name==='攻').slice(0,3);
  g.pile=revealed.slice().reverse();
  p.hand=[card('驳令')];
  const owners=[];
  exhaust(g.mass(p,'分粮',[],[p,q,r]),req=>{
    assert.deepEqual([...g.harvest.keys()],revealed);
    if (req.type==='reply' && req.other===q) return req.options[0];
    if (req.type==='pick') {
      assert.notEqual(req.p,q);
      if (req.p===p) return req.options[1];
      assert.deepEqual(req.options,[revealed[0],revealed[2]]);
      return req.options[0];
    }
    if (req.type==='event' && (!owners.length || req.cue?.kind==='move')) {
      owners.push([...g.harvest.values()].map(t=>t?.id ?? null));
    }
  });
  assert.deepEqual(owners,[[null,null,null],[null,p.id,null],[r.id,p.id,null]]);
  assert.equal(g.harvest,null);
  assert.equal(g.discard.at(-1),revealed[2]);
});

test('五谷丰登好牌已被取走，只剩毒时人机不会替对手无懈',()=>{
  const g=setup(),[p,q]=g.players;
  const poison=card('毒'),peach=card('药'),counter=card('驳令');
  p.hand=[counter];
  g.pile=[card('攻'),poison,peach];
  exhaust(g.mass(p,'分粮',[],[p,q]),req=>bot(g,req));
  assert.deepEqual(p.hand,[counter,peach]);
  assert.deepEqual(q.hand,[poison]);
  assert.equal(g.discard.length,0);
});

test('五谷丰登人机只按剩余可选的明牌判断是否值得无懈',()=>{
  const g=setup(),[p,q]=g.players;
  const counter=card('驳令'),poison=card('毒'),peach=card('药');
  const respond=(other,cancelled=false)=>bot(g,{type:'reply',p,other,options:[counter],
    need:'驳令',trick:'分粮',cancelled});
  g.harvest=new Map([[poison,null],[peach,null]]);
  assert.equal(respond(q),counter);
  assert.equal(respond(p,true),counter);
  g.concealed.set(peach,[q]);
  assert.equal(respond(q),null);
  g.concealed.delete(peach);
  g.harvest.set(peach,p);
  assert.equal(respond(q),null);
  assert.equal(respond(q,true),null);
  assert.equal(respond(p,true),null);
  assert.equal(respond(p),counter);
  q.support=3;
  assert.equal(respond(q),counter);
  q.support=0;
  g.harvest.set(card('毒'),null);
  assert.equal(respond(q),null);
  g.harvest.set(card('折戟'),null);
  assert.equal(respond(q),null);
  assert.equal(respond(p,true),null);
  g.harvest.clear();
  assert.equal(respond(q),null);
  assert.equal(respond(p),null);
});

test('寂静中五谷丰登只为可选角色亮牌，组外看不到牌面',()=>{
  const g=setup(), [me,p,q]=g.players;
  g.phase='出牌';
  g.active=p;
  g.silence={owner:me,group:[p,q]};
  exhaust(g.mass(p,'分粮'),req=>{
    assert.equal(g.harvest.size,2);
    for (const c of g.harvest.keys()) {
      assert.ok(g.isHidden(c,me));
      assert.ok(!g.isHidden(c,q));
    }
    if (req.type==='pick') return req.options[0];
    assert.ok(!req.card);
  });
  assert.equal(g.harvest,null);
});

test('护航有可用闪时才先询问发动，放弃后原角色自己响应',()=>{
  const g=escortGame(),[p,q,r]=g.players;
  q.gear=[card('绝影')];
  q.hand=[card('闪')];
  const respond=()=>g.reply(q,'闪','测试',r,{useDodge:true});
  assert.equal(respond().next().value.p,q);
  p.hand=[card('闪')];
  const stream=respond();
  const ask=stream.next().value;
  assert.deepEqual([ask.type,ask.p,ask.title,ask.options,ask.optional],['pick',p,'护航',['发动'],true]);
  const normal=stream.next(null).value;
  assert.deepEqual([normal.type,normal.p,normal.need,normal.useDodge],['reply',q,'闪',true]);
  assert.equal(p.hand.length,1);
  const next=respond();
  next.next();
  const response=next.next('发动').value;
  assert.deepEqual([response.type,response.p,response.escort,response.useDodge],['reply',p,true,true]);
});

function doctorGame(suit='♦') {
  const g=new Game({general:'希鲁鲁克',role:'忠',random:seeded(60)});
  for (const t of g.players) {
    t.hand=[];
    if (t.id) { t.skills=[]; t.hp=t.max; }
  }
  g.active=g.players[0];
  g.phase='出牌';
  g.pile=[{...card('闪'),suit}];
  return g;
}

test('希鲁鲁克随燃烧生命入局，毒标记不跨局，船长加一点体力',()=>{
  const g=doctorGame(),p=g.players[0];
  assert.deepEqual([p.name,p.alias,p.faction,p.pack,p.max,p.gender,p.rarity,p.ability],
    ['希鲁鲁克','庸医','民','燃烧生命',5,'男','史诗','知']);
  assert.deepEqual(p.tags,['磁鼓王国','人类']);
  assert.deepEqual(p.skills,['庸医','服毒','残生']);
  assert.equal(p.portrait,'assets/generals/hiriluk.jpg');
  assert.ok(require('node:fs').existsSync(require('node:path').join(__dirname,'..',p.portrait)));
  assert.equal(p.hp,5);
  p.poisonMarks++;
  const next=new Game({general:p.name,role:'主'});
  assert.deepEqual([next.lord.poisonMarks,next.lord.hp,next.lord.max],[0,6,6]);
});

test('庸医红桃普通回复两点且不溢出，方块叠毒并正常回复，技能回复不判定',()=>{
  for (const [suit,hp,expected] of [['♥',2,4],['♥',4,5],['♦',2,3]]) {
    const g=doctorGame(suit),p=g.players[0];
    const peach=card('药'),judge=g.pile[0];
    p.hand=[peach]; p.hp=hp;
    exhaust(g.play(p,peach,[]),req=>assert.equal(req.type,'event'));
    assert.equal(p.hp,expected);
    assert.equal(p.poisonMarks,Number(suit==='♦'));
    assert.deepEqual(g.discard,[judge,peach]);
    p.hp=1;
    exhaust(g.heal(p));
    assert.equal(p.hp,2);
    assert.equal(g.discard.length,2);
  }
});

test('庸医先移去至多一枚毒再判定，桃和刮骨疗毒均可判红桃多回复或判方块补回标记',()=>{
  for (const name of ['药','解毒']) for (const suit of ['♥','♦']) for (const initial of [0,1,3]) {
    const g=doctorGame(suit),[p,q]=g.players;
    p.hp=1; p.poisonMarks=initial; p.hand=[card(name)];
    const remaining=Math.max(0,initial-1);
    const seen=[];
    exhaust(g.play(p,p.hand[0],name==='药'?[]:[p]),req=>{
      if (req.cue?.kind==='judge') seen.push(p.poisonMarks);
    });
    assert.deepEqual(seen,[remaining]);
    assert.equal(p.hp,suit==='♥'?3:2);
    assert.equal(p.poisonMarks,remaining+Number(suit==='♦'));
    q.hp=q.max=6;
    exhaust(g.damage(q,p));
    assert.equal(q.hp,p.poisonMarks ? 4 : 5);
  }
});

test('刮骨疗毒判梅花时，回复者先弃手牌，再可安全弃毒，使用者移去的是标记',()=>{
  const g=doctorGame('♣'),[p,q]=g.players;
  p.poisonMarks=1; p.hand=[card('解毒')]; q.hp=1;
  const dodge=card('闪'),poison=card('毒');
  q.hand=[dodge,poison];
  const actions=[];
  exhaust(g.play(p,p.hand[0],[q]),req=>{
    if (req.type!=='pick') return;
    assert.equal(req.p,q);
    actions.push([req.title,q.hp,q.hand.length]);
    return reply(req);
  });
  assert.deepEqual(actions,[['庸医',2,2],['刮骨疗毒',2,1]]);
  assert.deepEqual([p.poisonMarks,q.hp,q.hand.length],[0,2,0]);
  assert.ok(g.discard.includes(dodge) && g.discard.includes(poison));
});

test('刮骨疗毒判黑桃先插入濒死，获救后继续回复，阵亡则停止',()=>{
  for (const saved of [true,false]) {
    const g=doctorGame('♠'),[p,q]=g.players;
    p.hand=[card('解毒')]; p.poisonMarks=2; q.hp=1;
    if (saved) q.hand=[card('酒')];
    const flow=[];
    exhaust(g.play(p,p.hand[0],[q]),req=>{
      if (req.focus===q && ['loss','recover'].includes(req.cue?.kind)) flow.push(q.hp);
      return reply(req);
    });
    assert.deepEqual(flow,saved?[0,1,2]:[0]);
    assert.equal(q.alive,saved);
    assert.equal(p.poisonMarks,1);
  }
});

test('刮骨疗毒被无懈可击抵消，使用时已减标记并判定，目标不再受影响',()=>{
  const g=doctorGame('♠'),[p,q]=g.players;
  p.poisonMarks=2; p.hand=[card('解毒')]; q.hp=1;
  q.hand=[card('驳令'),card('毒')];
  const events=[];
  exhaust(g.play(p,p.hand[0],[q]),req=>{
    if (req.cue?.kind==='judge') events.push('判定');
    if (req.type==='reply') events.push(req.need);
    if (req.cue?.kind==='loss') events.push('失去体力');
    return reply(req);
  });
  assert.deepEqual(events,['判定','驳令']);
  assert.deepEqual([p.poisonMarks,q.hp,q.hand.length],[1,1,1]);
});

test('服毒转化桃先减标记，判定后再加服毒标记，残生按最终数量扣血',()=>{
  for (const suit of ['♥','♦']) {
    const g=doctorGame(suit),[p]=g.players;
    p.hand=[card('毒')]; p.poisonMarks=1;
    const marks=[];
    exhaust(g.play(p,p.hand[0],[p]),req=>{
      if (req.cue?.kind==='judge' || req.cue?.label==='毒 +1') marks.push(p.poisonMarks);
    });
    assert.deepEqual(marks,suit==='♥'?[0,1]:[0,1,2]);
    g.pile=[card('闪'),card('闪')];
    exhaust(g.turn(p));
    assert.equal(p.hp,p.max-(suit==='♥'?1:2));
  }
});

test('庸医方块救人由希鲁鲁克获得标记，黑桃扣回复者的体力，均继续结算桃',()=>{
  for (const suit of ['♦','♠']) {
    const g=doctorGame(suit),[p,q]=g.players;
    q.skills=['鼓舞']; q.hp=2;
    p.hand=[card('药')];
    const flow=[];
    exhaust(g.play(p,p.hand[0],[q]),req=>{
      if (req.cue?.kind==='loss'||req.cue?.kind==='recover') flow.push([p.hp,q.hp,p.poisonMarks]);
    });
    assert.deepEqual(flow,suit==='♦' ? [[p.max,3,1]] : [[p.max,1,0],[p.max,2,0]]);
    assert.equal(q.poisonMarks,0);
  }
});

test('庸医自救和救人都先减毒并回复至2，判定后不再重复计算桃的基础回复',()=>{
  for (const self of [true,false]) for (const [suit,hp] of [['♥',3],['♦',2],['♣',2],['♠',1]]) {
    const g=doctorGame(suit),[p,q]=g.players;
    const target=self?p:q;
    target.max=5; target.hp=1;
    p.poisonMarks=1;
    p.hand=[card('药')];
    target.hand.push(card('闪'));
    const flow=[];
    exhaust(g.damage(target,null,3),req=>{
      if (req.cue?.kind==='recover' || req.cue?.kind==='judge')
        flow.push([req.cue.kind,target.hp,p.poisonMarks]);
      if (req.type==='pick') assert.equal(req.p,target);
      return reply(req);
    });
    const expected=[['recover',2,0],['judge',2,0]];
    if (suit==='♥') expected.push(['recover',3,0]);
    assert.deepEqual(flow,expected);
    assert.ok(target.alive);
    assert.deepEqual([target.hp,p.poisonMarks,target.hand.length],[hp,Number(suit==='♦'),Number(suit!=='♣')]);
  }
});

test('庸医黑桃先失去体力，插入濒死救援，然后原桃继续回复',()=>{
  const g=doctorGame('♠'),[p,q]=g.players;
  g.pile.unshift(card('闪'));
  p.hp=1; p.hand=[card('药')]; q.hand=[card('药')];
  const flow=[];
  exhaust(g.play(p,p.hand[0],[]),req=>{
    if(req.cue?.kind==='loss'||req.cue?.kind==='recover') flow.push(p.hp);
    if(req.type==='reply') { assert.equal(req.p,q); flow.push('求救');return reply(req); }
  });
  assert.deepEqual(flow,[0,'求救',1,2]);
  assert.ok(p.alive);
});

test('庸医濒死救援不超过体力上限，黑桃可令体力上限1的角色再次濒死',()=>{
  for (const suit of ['♥','♠']) {
    const g=doctorGame(suit),[p,q]=g.players;
    q.hp=q.max=1; p.hand=[card('药')];
    const flow=[];
    exhaust(g.damage(q,null,4),req=>{
      if (req.cue?.kind==='loss' || req.cue?.kind==='recover') flow.push(q.hp);
      return reply(req);
    });
    assert.deepEqual(flow,suit==='♥'?[-3,1]:[-3,1,0]);
    assert.equal(q.alive,suit==='♥');
    assert.equal(g.discard.filter(c=>c.name==='药').length,1);
  }
});

test('梅花由回复者弃置手牌，不含装备和木牛存牌，先发动鼓舞再弃牌',()=>{
  const g=doctorGame('♣'),[p,q]=g.players;
  q.hp=1; q.skills=['鼓舞'];
  q.gear=[card('木牛流马')]; q.cargo=[card('攻')];
  const a=card('闪'), b=card('酒');
  q.hand=[a,b]; p.hand=[card('药')];
  const prompts=[];
  exhaust(g.play(p,p.hand[0],[q]),req=>{
    if (req.type!=='pick') return;
    prompts.push(req.title);
    if (req.title==='庸医') {
      assert.equal(q.hp,2);
      assert.equal(req.p,q);
      assert.deepEqual(req.options,[a,b]);
      return b;
    }
  });
  assert.deepEqual(prompts,['鼓舞','庸医']);
  assert.deepEqual(q.hand,[a]);
  assert.equal(q.cargo.length,1);
  assert.ok(g.discard.includes(b));
});

test('服毒对自己用毒，桃可给满体力角色，复原时清空判定区，同阶段可重复使用',()=>{
  const g=doctorGame('♣'),[p,q,r]=g.players;
  q.linked=q.faceDown=true;
  q.hand=[card('攻')]; q.gear=[card('赤兔')]; q.delays=[card('围城')];
  g.guard={target:r,owner:q};
  const a=card('毒'),b=card('毒');
  p.hand=[a,b];
  assert.ok(g.plan(p,a).targets.includes(p));
  assert.ok(!g.plan(p,a).targets.includes(r));
  assert.throws(()=>exhaust(g.play(p,a,[])),/合法目标/);
  assert.throws(()=>exhaust(g.play(p,a,[r])),/不能指定/);
  exhaust(g.play(p,a,[q]));
  assert.deepEqual([q.hp,q.linked,q.faceDown,q.hand.length,q.gear.length,q.delays.length],
    [q.max,false,false,1,1,0]);
  assert.ok(g.discard.some(c=>c.name==='围城'));
  assert.deepEqual([p.hp,p.drank,p.poisonMarks],[p.max-1,false,1]);
  assert.ok(g.peachesChanged);
  g.pile=[{...card('攻'),suit:'♥'}];
  exhaust(g.play(p,b,[p]));
  assert.deepEqual([p.hp,p.poisonMarks],[p.max,1]);
  assert.equal(g.discard.filter(c=>c.name==='毒').length,2);
});

test('服毒使用木牛存牌不扣体力，只有实体毒播放出牌动画，虚拟桃指向回复者',()=>{
  const g=doctorGame('♥'),[p,q]=g.players;
  const poison=card('毒');
  p.gear=[card('木牛流马')]; p.cargo=[poison]; q.hp=1;
  const shown=[],peaches=[];
  exhaust(g.play(p,poison,[q]),event=>{
    if (event.cue?.kind==='use') shown.push(event.card);
    if (event.cue?.label==='桃') peaches.push(event.focus);
  });
  assert.deepEqual(shown,[poison]);
  assert.deepEqual(peaches,[q]);
  assert.deepEqual([p.cargo.length,p.hp,p.poisonMarks,q.hp],[0,p.max,1,3]);
});

test('服毒由希鲁鲁克使用桃，触发鼓舞，方块和服毒分别加毒，酒仍然独立',()=>{
  const g=doctorGame('♦'),[p,q]=g.players;
  q.skills=['鼓舞']; q.hp=1;
  p.hand=[card('酒'),card('毒')];
  exhaust(g.play(p,p.hand[0],[]));
  const checkpoints=[];
  exhaust(g.play(p,p.hand[0],[q]),req=>{
    if (req.title==='鼓舞') {
      if (req.p===q) return '发动';
      assert.equal(req.p,p);
      return req.options[0];
    }
    if (req.cue?.label==='毒 +1') checkpoints.push([p.hp,q.hp,p.poisonMarks]);
  });
  assert.deepEqual(checkpoints,[[p.max-1,1,1],[p.max,2,2]]);
  assert.ok(p.drank && g.hasWine(p));
  assert.equal(q.poisonMarks,0);
});

test('服毒公开使用先失去体力，插入濒死获救后判定，失败则不再用桃',()=>{
  for(const saved of [true,false]) {
    const g=doctorGame('♥'),[p,q]=g.players;
    p.hp=1; q.hp=1;
    const poison=card('毒');
    p.hand=saved ? [poison,card('酒')] : [poison];
    exhaust(g.play(p,poison,[q]),reply);
    assert.equal(p.alive,saved);
    assert.equal(q.hp,saved ? 3 : 1);
    assert.equal(p.poisonMarks,Number(saved));
    assert.equal(g.pile.length,Number(!saved));
    assert.equal(g.discard.filter(c=>c===poison).length,1);
  }
});

test('寂静暗用毒不扣血，桃仍受静限制，公开用毒受引蜂衣影响',()=>{
  const g=doctorGame('♦'),[p,q,r]=g.players;
  p.gear=[card('引蜂衣')];
  p.hand=[card('毒'),card('毒')];
  g.silence={owner:q,group:[p,q]};
  assert.deepEqual(g.plan(p,p.hand[0]).targets,[p,q]);
  exhaust(g.play(p,p.hand[0],[q]));
  assert.deepEqual([p.hp,p.poisonMarks],[p.max,2]);
  assert.ok(g.isHidden(g.discard.at(-1),r));
  g.silence=null;
  g.pile=[{...card('闪'),suit:'♣'}];
  exhaust(g.play(p,p.hand[0],[q]));
  assert.deepEqual([p.hp,p.poisonMarks],[p.max-2,2]);
});

test('服毒不影响赠予，非出牌阶段不能使用毒，濒死不能用毒救自己或别人',()=>{
  const g=doctorGame(),[p,q]=g.players;
  const a={...card('毒'),gift:true},b=card('毒');
  p.hand=[a,b];
  exhaust(g.play(p,a,[q],'赠予'));
  assert.ok(q.hand.includes(a));
  assert.deepEqual([p.hp,p.poisonMarks,g.pile.length],[p.max-1,0,1]);
  assert.equal(exhaust(g.reply(p,'药','救援',p),reply),false);
  g.phase='摸牌';
  assert.ok(g.plan(p,b).reason);
  g.phase='出牌';g.active=q;
  assert.ok(g.plan(p,b).reason);
  p.hand.push(card('酒'));
  assert.equal(exhaust(g.reply(p,'药','救援',q),reply),false);
});

test('五谷丰登中希鲁鲁克能主动取毒，残血、毒标记过多或已有毒则优先选闪',()=>{
  const pick=prepare=>{
    const g=doctorGame(),[p,q]=g.players;
    const poison=card('毒'),dodge=card('闪');
    g.pile=[card('攻'),poison,dodge];
    prepare(g,p);
    exhaust(g.mass(p,'分粮',[],[p,q]),req=>bot(g,req));
    return p.hand.at(-1).name;
  };
  assert.equal(pick(()=>{}),'毒');
  assert.equal(pick((g,p)=>p.hp=1),'闪');
  assert.equal(pick((g,p)=>p.poisonMarks=2),'闪');
  assert.equal(pick((g,p)=>p.cargo.push(card('毒'))),'闪');
  assert.equal(pick((g,p)=>p.hp=4),'闪');
  assert.equal(pick((g,p)=>{p.hp=4;p.hand.push(card('攻'));}),'毒');
  assert.equal(pick((g,p)=>{p.hp=4;p.hand.push(card('单挑'),card('箭雨'));}),'毒');
  assert.equal(pick((g,p)=>{p.hp=4;p.hand.push(card('攻'));g.attacks=1;}),'闪');
  assert.equal(pick((g,p)=>{p.hp=4;g.lord.hp--;}),'毒');
  assert.equal(pick((g,p)=>{p.hp=4;g.lord.skills=['船医'];g.lord.hand=[card('闪')];}),'毒');
});

test('五谷丰登最后一张毒，敌人会阻止健康的希鲁鲁克获得，队友能反无懈',()=>{
  for (const protect of [false,true]) {
    const g=doctorGame(),[p,enemy]=g.players;
    const poison=card('毒'),counter=card('驳令');
    g.pile=[card('攻'),poison];
    enemy.hand=[counter];
    p.support=3;
    if (protect) g.lord.hand=[card('驳令')];
    exhaust(g.mass(p,'分粮',[],[p]),req=>bot(g,req));
    assert.ok(g.discard.includes(counter));
    assert.equal(p.hand.includes(poison),protect);
    assert.equal(g.discard.includes(poison),!protect);
    assert.equal(g.lord.hand.length,0);
  }
});

test('人机为希鲁鲁克判断无懈只看可见信息，考虑船医、引蜂衣和残生风险',()=>{
  const g=doctorGame(),[p,enemy,,doctor]=g.players;
  const poison=card('毒'),counter=card('驳令');
  g.harvest=new Map([[poison,null]]);
  const respond=(viewer=enemy)=>bot(g,{type:'reply',p:viewer,other:p,options:[counter],
    need:'驳令',trick:'分粮',cancelled:false});
  p.support=3;
  assert.equal(respond(),counter);
  assert.equal(respond(g.lord),null);
  p.hand=[card('毒')];p.cargo=[card('毒')];p.role='反';
  assert.equal(respond(),counter);
  p.hp=4;
  const armor=card('引蜂衣');
  p.gear=[armor];
  assert.equal(respond(),null);
  g.concealed.set(armor,[p]);
  assert.equal(respond(),counter);
  g.concealed.delete(armor);
  doctor.support=3;doctor.skills=['船医'];doctor.hand=[card('攻')];
  assert.equal(respond(),counter);
  doctor.shipDoctorUsed=true;
  assert.equal(respond(),null);
  p.gear=[];p.hp=1;
  assert.equal(respond(),null);
  assert.equal(respond(g.lord),counter);
  p.hp=5;p.poisonMarks=2;
  assert.equal(respond(),null);
  assert.equal(respond(g.lord),counter);
});

test('希鲁鲁克人机会保留毒并在合适时机发动，体力不足时不冒险',()=>{
  const g=doctorGame(),[p]=g.players;
  const a=card('毒');
  p.hand=[a];
  exhaust(g.offerPoison(p,[a]),req=>bot(g,req));
  assert.ok(p.hand.includes(a));
  p.hand.push(card('攻'));
  assert.deepEqual(bot(g,{p,type:'play'}),{card:a,targets:[p]});
  p.hand.pop();
  p.hp=1;
  assert.equal(bot(g,{p,type:'play'}),null);
});

test('人机优先服用木牛存毒，避免公开移出手牌及引蜂衣的体力损失',()=>{
  const g=doctorGame(),[p]=g.players;
  const held=card('毒'),stored=card('毒');
  p.hand=[held,card('攻')]; p.cargo=[stored];
  p.gear=[card('木牛流马'),card('引蜂衣')];
  assert.equal(g.doseCost(p,held),2);
  assert.equal(g.doseCost(p,stored),0);
  assert.deepEqual(bot(g,{type:'play',p}),{card:stored,targets:[p]});
});

test('希鲁鲁克不为普通伤势空服毒，也不为白银狮子或一点体力的目标叠毒',()=>{
  const g=doctorGame(),p=g.players[0];
  const poison=card('毒'),slash=card('攻');
  const next=()=>bot(g,{type:'play',p});
  p.hp=4;
  p.hand=[poison];
  assert.equal(next(),null);
  p.hp=5;
  p.hand.push(slash);
  const victim=g.plan(p,slash).targets.find(q=>q!==g.lord);
  victim.support=-5;
  victim.gear=[card('白银狮子')];
  assert.equal(next().card,slash);
  victim.gear=[];
  victim.hp=1;
  assert.equal(next().card,slash);
  victim.hp=3;
  assert.equal(next().card,poison);
  p.poisonMarks=1;
  assert.equal(next().card,slash);
});

test('希鲁鲁克先利用残生增伤再用桃减标记，危急时先治疗',()=>{
  const g=doctorGame(),p=g.players[0];
  const peach=card('药'),slash=card('攻');
  const next=()=>bot(g,{type:'play',p});
  p.hp=4;
  p.poisonMarks=1;
  p.hand=[peach,slash];
  assert.equal(next().card,slash);
  p.hp=2;
  assert.equal(next().card,peach);
  p.hand=[peach];
  assert.equal(next().card,peach);
  p.poisonMarks=0;
  assert.equal(next(),null);
  const wine=card('酒');
  p.hp=0;
  p.hand=[wine,peach];
  assert.equal(bot(g,{type:'reply',p,options:p.hand,other:p,need:'药',rescue:true}),peach);
});

test('希鲁鲁克缺少进攻手段时转交毒，有余力优先复原翻面的友方船长',()=>{
  const g=doctorGame(),p=g.players[0],poison=card('毒');
  p.hand=[card('闪'),poison];
  exhaust(g.offerPoison(p,[poison]),req=>bot(g,req));
  assert.ok(!p.hand.includes(poison));
  const another=card('毒');
  p.hand=[another];
  g.lord.faceDown=true;
  assert.deepEqual(bot(g,{type:'play',p}),{card:another,targets:[g.lord]});
  p.hp=3;
  assert.equal(bot(g,{type:'play',p}),null);
});

test('酒不再触发服毒，普通自救不限次数，不判定也不增加毒',()=>{
  const g=doctorGame('♠'),p=g.players[0];
  p.hand=[card('酒'),card('酒'),card('酒')];
  exhaust(g.play(p,p.hand[0],[]));
  assert.ok(g.hasWine(p) && p.drank);
  p.hp=1;
  exhaust(g.damage(p,null,2),req=>{
    assert.notEqual(req.title,'服毒');
    return reply(req);
  });
  assert.deepEqual([p.alive,p.hp,p.poisonMarks,g.pile.length],[true,1,0,1]);
});

test('没有残生时毒标记本身不加伤也不扣血',()=>{
  const g=doctorGame(),[p,q]=g.players;
  p.skills=['庸医','服毒']; p.poisonMarks=2;
  const hp=q.hp;
  exhaust(g.damage(q,p));
  assert.equal(q.hp,hp-1);
  g.pile=[card('闪'),card('闪')];
  exhaust(g.turn(p));
  assert.equal(p.hp,p.max);
});

test('残生多枚毒也只增加一点伤害，传导不重复加成，防具仍有效，体力流失不加成',()=>{
  const g=doctorGame(),[p,q,r,s]=g.players;
  p.poisonMarks=2;
  q.linked=r.linked=true;
  q.hp=r.hp=s.hp=4;
  exhaust(g.damage(q,p,1,'火'));
  assert.deepEqual([q.hp,r.hp],[2,2]);
  g.resetTurn();
  exhaust(g.damage(s,p,1,'普通',{trick:true}));
  assert.equal(s.hp,2);
  s.hp=4;s.gear=[card('白银狮子')];
  exhaust(g.damage(s,p));
  assert.equal(s.hp,3);
  exhaust(g.poison(s,1));
  assert.equal(s.hp,2);
});

test('每次弃牌阶段结束按毒标记失去体力，无需弃牌也结算，之后移去一枚',()=>{
  const g=doctorGame(),p=g.players[0];
  p.poisonMarks=2;p.gear=[card('引蜂衣')];
  g.pile=Array.from({length:10},()=>card('闪'));
  const flow=[];
  for (let i=0;i<2;i++) {
    exhaust(g.turn(p),req=>{
      if(req.type==='discard'){flow.push('弃牌');return bot(g,req);}
      if(req.cue?.kind==='loss')flow.push([g.phase,p.hp,p.hand.length]);
    });
  }
  assert.deepEqual(flow,[['弃牌',3,2],'弃牌',['弃牌',2,3]]);
  assert.equal(p.poisonMarks,0);
  const q=g.players[1],hp=q.hp;
  exhaust(g.damage(q,p));
  assert.equal(q.hp,hp-1);
});

function otohimeGame() {
  const g = new Game({general:'乙姬',role:'忠',random:seeded(53)});
  for (const t of g.players) {
    t.hand = [];
    if (t.id) {
      t.skills = [];
      t.tags = ['人类'];
      t.hp = t.max = 4;
    }
  }
  g.active = g.players[0];
  g.phase = '出牌';
  g.pile = Array.from({length:24},()=>card('闪'));
  return g;
}

test('共处只适用于指定自己的非装备牌，装备、重铸、只指定他人或全场已指定时都不能追加目标',()=>{
  const g=otohimeGame(), [p,q]=g.players;
  assert.equal(p.name,'乙姬');
  assert.equal(p.max,3);
  assert.deepEqual(p.tags,['人鱼','龙宫王国','鱼人岛']);
  assert.deepEqual(p.skills,['感化','共处','遇害']);
  assert.equal(require('../src/js/game').skills.共处,'当你使用非装备牌指定自己为目标时，你可以指定一名不同种族的角色为额外目标。（拥有“人鱼”或“鱼人”标签的角色均视为与你同族）');
  const siege=card('围城');
  q.hp--;
  q.skills=['鼓舞'];
  for (const [c,targets] of [[card('连营'),[]],[card('药'),[q]],[siege,[q]],[card('分粮'),[]]]) {
    p.hand=[c];
    exhaust(g.play(p,c,targets),req=>assert.notEqual(req.title,'共处'));
  }
  assert.deepEqual(q.delays,[siege]);
  assert.equal(q.hp,q.max);
  q.hand=[card('闪')];
  for (const [name,def] of Object.entries(cards)) {
    assert.equal(g.coexist(p,name,[p],true).next().done,def.kind==='装备',name);
    assert.equal(g.coexist(p,name,[q],true).next().done,true,name);
  }
});

test('共处排除人鱼、鱼人及兼具任一种族的角色，鱼人岛属地不算种族',()=>{
  const g=otohimeGame(), [p,mma,fish,empty,mixed,mermaid,hybrid,islander]=g.players;
  mma.tags=['MMA'];
  fish.tags=['鱼人'];
  empty.tags=[];
  mixed.tags=['人类','人鱼'];
  mermaid.tags=['人鱼'];
  hybrid.tags=['鱼人','人类'];
  islander.tags=['鱼人岛','人类'];
  for (const name of ['药','酒','整军','落雷']) {
    const req=g.coexist(p,name,[p],true).next().value;
    assert.equal(req.title,'共处');
    assert.deepEqual(req.options,[mma,empty,islander]);
  }
  for (const t of [mma,empty,islander]) t.tags=['鱼人'];
  assert.equal(g.coexist(p,'整军',[p],true).next().done,true);
});

test('共处排除已有目标、同族和不可指定者，铁索连环可多指定一人',()=>{
  const g=otohimeGame(), [p,q,r,s,t,u]=g.players;
  s.tags=['龙宫王国','人鱼'];
  q.tags=['侠客团','毛皮族'];
  g.guard={owner:s,target:t};
  g.silence={owner:p,group:[p,q,r,s,t]};
  const c=card('连营');
  p.hand=[c,card('闪')];
  exhaust(g.play(p,c,[p,r]),req=>{
    if (req.title==='共处') {
      assert.ok(req.optional);
      assert.deepEqual(seatSelection(req,[]).targets,[q]);
      return seatSelection(req,[q]).answer;
    }
    if (req.type==='reply') return reply(req);
  });
  assert.deepEqual([p,q,r,s,t,u].map(x=>x.linked),[true,true,true,false,false,false]);
});

test('满血异族可成为桃的额外目标，遇害无距离限制且可闪避，先结算杀再回血',()=>{
  const g=otohimeGame(), p=g.active, q=g.players[4];
  p.hp=2;
  const peach=card('药'), dodge=card('闪');
  p.hand=[peach,dodge];
  assert.ok(g.distance(q,p)>range(q));
  let strikes=0;
  exhaust(g.play(p,peach,[]),req=>{
    if (req.title==='共处') return q;
    if (req.cue?.kind==='attack') {
      strikes++;
      assert.equal(req.cue.source,q.id);
      assert.equal(p.hp,2);
    }
    if (req.type==='reply') return reply(req);
    assert.notEqual(req.title,'感化');
  });
  assert.equal(strikes,1);
  assert.equal(p.hp,3);
  assert.equal(q.hp,4);
  assert.equal(g.attacks,0);
  assert.ok(g.discard.includes(dodge));
});

test('共处的虚拟闪电独立判定，不给已持有闪电的角色再放置，也不产生第二张实体牌',()=>{
  const g=otohimeGame(), [p,q,r]=g.players;
  const lightning=card('落雷');
  p.hand=[lightning,card('闪')];
  r.delays=[card('落雷')];
  exhaust(g.play(p,lightning,[]),req=>{
    if (req.title==='共处') {
      assert.ok(req.options.includes(q) && !req.options.includes(r));
      return q;
    }
    if (req.type==='reply') return reply(req);
  });
  assert.equal(p.delays[0],lightning);
  const copy=q.delays.shift();
  assert.ok(virtualCopy(copy));
  assert.deepEqual([copy.name,copy.suit,copy.rank],[lightning.name,'','']);
  g.pile.push(card('攻'));
  exhaust(g.resolveDelay(q,copy));
  assert.equal(q.hp,1);
  assert.ok(!g.discard.includes(copy));
  assert.equal(p.delays[0],lightning);
  exhaust(g.drop(p,[lightning]));
  assert.deepEqual(g.discard.filter(c=>c.name===lightning.name),[lightning]);
});

test('共处增加闪电目标后，门门只抵消副本，不影响乙姬的原牌',()=>{
  const g=otohimeGame(), [p,q]=g.players, c=card('落雷');
  p.hand=[c,card('闪')];
  q.skills=['门门'];
  g.round=1;
  exhaust(g.play(p,c,[]),req=>req.title==='共处' ? q : reply(req));
  assert.equal(q.doorRound,g.round);
  assert.deepEqual(q.delays,[]);
  assert.equal(p.delays[0],c);
  assert.ok(!g.discard.some(x=>x.name===c.name));
});

test('遇害未闪避时感化由伤害来源选择，先摸两张，再分别结算无中生有',()=>{
  const g=otohimeGame(), [p,q]=g.players;
  const c=card('整军');
  p.hand=[c];
  const steps=[];
  exhaust(g.play(p,c,[]),req=>{
    if (req.title==='共处') return q;
    if (req.title!=='感化') return;
    steps.push(req.p.id);
    if (req.p===p) return '发动';
    assert.equal(p.hand.length,0);
    assert.equal(q.hand.length,0);
    assert.equal(req.options.length,3);
    return req.options[1];
  });
  assert.deepEqual(steps,[p.id,q.id]);
  assert.deepEqual([p.hp,p.hand.length,q.hand.length],[3,2,4]);
  assert.equal(g.discard.filter(x=>x===c).length,1);
});

test('感化放弃不耗次数，换伤害来源或额外出牌阶段不刷新，其他角色回合开始时刷新',()=>{
  const g=otohimeGame(), [p,q,r]=g.players;
  const prompts=[];
  const respond=req=>{
    if (req.title!=='感化') return;
    if (req.p!==p) return req.options[0];
    prompts.push(g.active);
    return prompts.length===1 ? null : '发动';
  };
  exhaust(g.damage(p,q),respond);
  exhaust(g.damage(p,q),respond);
  assert.deepEqual(prompts,[p,p]);
  assert.equal(p.hp,2);
  g.extraPlay=true;
  exhaust(g.damage(p,r),respond);
  assert.equal(prompts.length,2);
  assert.equal(p.hp,1);

  const slash=card('攻');
  q.hand=[slash];
  exhaust(g.turn(q),req=>{
    if (req.type==='play' && q.hand.includes(slash)) return {card:slash,targets:[p]};
    return respond(req);
  });
  assert.deepEqual(prompts,[p,p,q]);
  assert.equal(p.hp,1);
});

test('感化取消属性伤害，来源回血，不传导也不消耗鼓舞；可放弃，无来源不询问',()=>{
  const g=otohimeGame(), [p,q,r]=g.players;
  p.linked=r.linked=true;
  q.hp=2;
  q.inspired=1;
  exhaust(g.damage(p,q,1,'火'),req=>req.title==='感化' ? reply(req) : null);
  assert.deepEqual([p.hp,q.hp,r.hp,q.inspired,p.linked],[3,3,4,1,true]);
  exhaust(g.damage(p,null),req=>assert.notEqual(req.title,'感化'));
  exhaust(g.damage(p,r));
  assert.equal(p.hp,1);
});

test('感化选失去体力时先插入来源的濒死救援，再结算原伤害',()=>{
  const g=otohimeGame(), [p,q]=g.players;
  q.hp=1;
  q.hand=[card('酒')];
  let saved=false;
  exhaust(g.damage(p,q),req=>{
    if (req.title==='感化') return req.p===p ? '发动' : req.options[2];
    if (req.type==='reply') {
      assert.deepEqual([p.hp,q.hp],[3,0]);
      saved=true;
      return reply(req);
    }
  });
  assert.ok(saved);
  assert.deepEqual([p.hp,q.hp,q.hand.length],[2,1,0]);
});

test('感化第四项由伤害来源选两张手牌，不能用装备抵扣',()=>{
  const g=otohimeGame(), [p,q]=g.players;
  const a=card('攻'), b=card('药'), c=card('闪');
  q.gear=[card('诸葛连弩')];
  q.hand=[a,b,c];
  exhaust(g.damage(p,q),req=>{
    if (req.title!=='感化') return;
    if (req.p===p) return '发动';
    if (req.type==='multi') {
      assert.equal(p.hp,3);
      assert.deepEqual(req.options,[a,b,c]);
      return [c,a];
    }
    return req.options[3];
  });
  assert.deepEqual(q.hand,[b]);
  assert.equal(p.hp,2);
  exhaust(g.damage(p,q),req=>assert.notEqual(req.title,'感化'));
  assert.equal(p.hp,1);
  g.resetTurn();
  exhaust(g.damage(p,q),req=>{
    if (req.title!=='感化') return;
    if (req.p===p) return '发动';
    assert.equal(req.options.length,3);
    return req.options[0];
  });
  assert.equal(p.hp,1);
});

test('共处在濒死自救时共享桃或酒的回复效果',()=>{
  for (const name of ['药','酒']) {
    const g=otohimeGame(), [p,q]=g.players;
    p.hp=1;
    q.hp=2;
    p.hand=[card(name),card('闪')];
    exhaust(g.damage(p,null),req=>req.title==='共处' ? q : req.type==='reply' ? reply(req) : null);
    assert.deepEqual([p.alive,p.hp,q.hp,g.hasWine(q)],[true,1,3,false]);
  }
});

test('共处共享出牌阶段的酒，两人的加伤分别生效',()=>{
  const g=otohimeGame(), [p,q]=g.players;
  const wine=card('酒');
  p.hand=[wine,card('闪')];
  exhaust(g.play(p,wine,[]),req=>req.title==='共处' ? q : req.type==='reply' ? reply(req) : null);
  assert.deepEqual([g.attackPower(p),g.attackPower(p),g.attackPower(q),g.attackPower(q)],[2,1,2,1]);
});

test('装备不触发共处，使用闪电时可放弃共处，均不触发遇害且只结算原牌',()=>{
  for (const [name,zone] of [['八卦阵','gear'],['落雷','delays']]) {
    const g=otohimeGame(), p=g.active, c=card(name);
    p.hand=[c];
    let asks=0;
    exhaust(g.play(p,c,[]),req=>{
      if (req.title==='共处') {
        assert.ok(req.optional);
        asks++;
      }
      assert.notEqual(req.cue?.kind,'attack');
    });
    assert.equal(asks,zone==='gear' ? 0 : 1);
    assert.equal(p[zone][0],c);
    assert.deepEqual(g.players.flatMap(t=>t[zone]),[c]);
  }
});

test('共处增加锦囊目标后，跳过其他人覆盖追加目标，双方仍正常摸牌',()=>{
  const g=otohimeGame(),[p,q,r]=g.players;
  const trick=card('整军'),counter=card('驳令');
  p.hand=[trick,card('闪')];
  r.hand=[counter];
  const asks=[];
  exhaust(g.play(p,trick,[]),req=>{
    if (req.title==='共处') return q;
    if (req.need==='闪') return reply(req);
    if (req.need==='驳令') {
      asks.push(req.other.id);
      assert.ok(req.canSkipCounters);
      return 'skipCounters';
    }
  });
  assert.deepEqual(asks,[p.id]);
  assert.deepEqual(r.hand,[counter]);
  assert.deepEqual([p.hand.length,q.hand.length],[2,2]);
});

test('共处的额外目标可单独被无懈可击抵消',()=>{
  const g=otohimeGame(), [p,q,r]=g.players;
  const c=card('整军'), counter=card('驳令');
  p.hand=[c,card('闪')];
  r.hand=[counter];
  exhaust(g.play(p,c,[]),req=>{
    if (req.title==='共处') return q;
    if (req.type==='reply' && (req.need==='闪' || req.other===q)) return reply(req);
  });
  assert.ok(g.discard.includes(counter));
  assert.deepEqual([p.hand.length,q.hand.length],[2,0]);
});

test('共处让树上开花的额外目标自己选牌弃置并摸牌',()=>{
  const g=otohimeGame(), [p,q]=g.players;
  const c=card('易装'), equipment=card('诸葛连弩');
  p.hand=[c,card('闪')];
  q.gear=[equipment];
  exhaust(g.play(p,c,[]),req=>{
    if (req.title==='共处') return q;
    if (req.type==='reply') return reply(req);
    if (req.title==='树上开花') {
      assert.equal(req.p,q);
      return equipment;
    }
  });
  assert.deepEqual([p.hand.length,q.hand.length,q.gear.length],[0,2,0]);
});

function nolandGame(role='主') {
  const g=new Game({role,general:'蒙布朗·诺兰度',random:seeded(32)});
  for (const p of g.players) {
    p.hand=[];
    if (p.id) {
      p.tags=['人类'];
      p.skills=[];
      p.hp=p.max=4;
    }
  }
  g.pile=Array.from({length:80},()=>card('闪'));
  return g;
}

function makeClaim(g,target,believers,owner=g.players[0]) {
  exhaust(g.declare(owner),req=>{
    if (req.type!=='pick') return;
    if (req.p!==owner) return believers.includes(req.p) ? '相信' : '怀疑';
    assert.ok(seatSelection(req,[]));
    return target;
  });
}

test('诺兰度开局可声明自己首个阵亡，跳过选数字，七名其他角色各表态一次',()=>{
  const g=nolandGame('忠'), [p]=g.players;
  assert.deepEqual([p.alias,p.pack,p.gender,p.faction,p.max,p.ability,p.rarity],
    ['大话王','燃烧生命','男','民',4,'知','稀有']);
  assert.deepEqual(p.tags,['卢布尼尔王国','人类']);
  assert.deepEqual(p.skills,['大话','欺君','金乡']);
  const run=g.run();
  const seats=run.next().value;
  assert.equal(seats.p,p);
  assert.deepEqual(seatSelection(seats,[]).targets,g.players);
  assert.match(seats.reason,/第一个阵亡/);
  assert.match(run.next(p).value.text,/自己将第一个阵亡/);
  let r=run.next(), votes=[];
  while (r.value.type==='pick') {
    assert.deepEqual(r.value.options,['相信','怀疑']);
    assert.match(r.value.reason,/与声明目标的距离互相视为1/);
    assert.match(r.value.reason,/增加1点体力上限.*【杀】并摸一张牌/);
    assert.ok(!r.value.optional);
    votes.push(r.value.p);
    r=run.next(votes.length%2 ? '相信':'怀疑');
  }
  assert.deepEqual(votes,g.players.slice(1));
  const {target,believers,doubters}=g.declaration;
  assert.equal(target,p);
  assert.ok(!('number' in g.declaration));
  assert.deepEqual([believers.size,doubters.size],[4,3]);
});

test('大话人机按公开座次、体力、防御和首死记录加权，既不锁定最低血也不查看暗身份',()=>{
  const g=nolandGame(),[p,q,r]=g.players;
  for (const t of g.players.slice(1)) t.name='新角色';
  function sample() {
    const req=g.declare(p).next().value,counts=g.players.map(()=>0);
    for (let i=0;i<1000;i++) {
      g.random=()=>(i+.5)/1000;
      counts[bot(g,req).id]++;
    }
    return counts;
  }
  const seats=sample();
  assert.equal(seats[0],0);
  assert.ok(seats.slice(1).every(n=>n>0));
  assert.ok(seats[1]>seats[5]);
  [q.role,r.role]=[r.role,q.role];
  q.hand=[card('药'),card('闪')];
  assert.deepEqual(sample(),seats);
  q.hp=3;
  const frail=sample()[1];
  assert.ok(frail>seats[1] && frail<1000);
  q.skills=['感化'];
  assert.ok(sample()[1]<frail);
  q.name='有首死记录的角色';
  g.forecastHistory=new Map([[q.name,{predictions:20,first:15}]]);
  assert.ok(sample()[1]>frail);
  g.forecastHistory.get(q.name).first=0;
  assert.ok(sample()[1]<seats[1]);
});

test('大话预言目标由人机控制时选怀疑，其他角色照常投票',()=>{
  const g=nolandGame(), owner=g.players[0];
  const target=g.players.find(t=>t.role==='忠');
  g.random=()=>0; // 即使其他角色都会相信船长，预言目标也应怀疑。
  exhaust(g.declare(owner),req=>{
    if (req.type==='pick') return req.p===owner ? target : bot(g,req);
  });
  assert.deepEqual([...g.declaration.doubters],[target]);
  assert.equal(g.declaration.believers.size,6);
});

test('大话预言目标可手动选择相信，托管时选怀疑',()=>{
  const g=setup(), [me,owner]=g.players;
  owner.skills=['大话'];
  g.random=()=>0;
  exhaust(g.declare(owner),req=>{
    if (req.type!=='pick') return;
    if (req.p===owner) return me;
    if (req.p!==me) return bot(g,req);
    assert.deepEqual(req.options,['相信','怀疑']);
    assert.equal(bot(g,req),'怀疑');
    return '相信';
  });
  assert.ok(g.declaration.believers.has(me));
});

test('大话双向固定距离为1，不影响其他配对、自己或死亡后的距离',()=>{
  const g=nolandGame('忠'), [p,q,r,,,target]=g.players;
  target.gear=[card('绝影')];
  q.gear.push(card('绝影'));
  makeClaim(g,target,[q,target]);
  assert.equal(g.distance(q,target),1);
  assert.equal(g.distance(target,q),1);
  assert.equal(g.distance(target,target),0);
  assert.ok(g.distance(r,target)>1 && g.distance(p,target)>1);
  p.alive=false;
  assert.ok(g.distance(target,q)>1);
});

test('四号位相信八号位会首死，七号位先阵亡后距离恢复为三，寂静无法选中八号位',()=>{
  const g=setup(), [,tiger,doctor,believer,,owner,first,target]=g.players;
  owner.skills=['大话','欺君','金乡'];
  believer.skills=['寂静'];
  makeClaim(g,target,[tiger,doctor,believer],owner);
  assert.equal(g.claimFixesDistance(believer,target),true);
  assert.equal(g.distance(believer,target),1);
  assert.ok(g.silenceGroups(believer).flat().includes(target));
  exhaust(g.die(first,null));
  assert.equal(g.claimFixesDistance(believer,target),false);
  assert.equal(g.distance(believer,target),3);
  assert.equal(g.distance(target,believer),3);
  assert.ok(!g.silenceGroups(believer).flat().includes(target));
});

test('大话只在自己摸牌前摸存活相信人数加一，依次交牌后仅加一甲，随后正常摸两张',()=>{
  const g=nolandGame(), [p,q,r,s,t]=g.players;
  makeClaim(g,s,[q,r,t]);
  t.alive=false;
  const give=card('药');
  p.hand=[give];
  exhaust(g.turn(s));
  assert.deepEqual([p.hand.length,q.hand.length,s.hand.length],[1,0,2]);
  assert.equal(p.armor,0);
  const events=[];
  exhaust(g.turn(p),req=>{
    if (req.cue?.kind==='draw') events.push(req.cue.count);
    if (req.cue?.label==='护甲 +1') events.push('护甲');
    if (req.title==='大话') {
      assert.equal(req.p,p);
      events.push('交牌');
      return req.options[0];
    }
    if (req.cue?.kind==='move') assert.equal(req.card,null);
  });
  assert.deepEqual(events,[3,'交牌','交牌','护甲',2]);
  assert.equal(p.armor,1);
  assert.equal(q.hand[0],give);
  assert.deepEqual([p.hand.length,r.hand.length,t.hand.length],[4,1,0]);
  p.delays.push(card('断粮'));
  exhaust(g.turn(p),req=>assert.notEqual(req.title,'大话'));
  assert.deepEqual([p.hand.length,q.hand.length,r.hand.length],[4,1,1]);
  assert.equal(p.armor,1);
});

test('无人相信仍获得护甲，多次大话可以累积，失去技能后已有护甲仍可抵挡伤害',()=>{
  const g=nolandGame(), [p,q]=g.players;
  makeClaim(g,q,[]);
  exhaust(g.distributeClaim(p));
  exhaust(g.distributeClaim(p));
  assert.deepEqual([p.hp,p.max,p.armor,p.hand.length],[5,5,2,2]);
  exhaust(g.loseHp(q,4,'测试'));
  assert.ok(!p.skills.includes('大话'));
  exhaust(g.distributeClaim(p));
  assert.deepEqual([p.hp,p.max,p.armor,p.hand.length],[5,6,2,2]);
  exhaust(g.damage(p,null,1));
  assert.deepEqual([p.hp,p.armor],[5,1]);
});

test('获救不计死亡，猜中首死获得故友，发动后正常摸牌改为三张',()=>{
  const g=nolandGame(), [p,q,r]=g.players;
  makeClaim(g,q,[]);
  r.hp=1;
  r.hand=[card('药')];
  exhaust(g.damage(r,null),req=>req.type==='reply'?reply(req):null);
  assert.equal(r.deathOrder,undefined);
  assert.equal(g.declaration.resolution,undefined);
  exhaust(g.loseHp(q,4,'测试'));
  assert.deepEqual([p.hp,p.max],[5,6]);
  assert.deepEqual(g.declaration.resolution,{dead:q,correct:true});
  exhaust(g.loseHp(r,1,'测试'));
  assert.deepEqual([q.deathOrder,r.deathOrder],[1,2]);
  assert.deepEqual([p.hp,p.max],[5,6]);
  assert.equal(g.activeDeclaration,null);
  assert.deepEqual(p.skills,['欺君','金乡','故友']);
  let asks=0;
  exhaust(g.turn(p),req=>{
    if(req.title==='故友') {asks++;assert.ok(req.optional);return '发动';}
  });
  assert.equal(asks,1);
  assert.deepEqual([p.hp,p.hand.length],[5,3]);
});

test('欺君按座次插入不限距离的杀，可逐张闪避，然后相信者失去体力，最后只移除大话',()=>{
  const g=nolandGame(), [p,q,r,s,t,u,v,w]=g.players;
  makeClaim(g,r,[r,s,v,w]);
  p.hand=[card('闪')];
  r.skills=['感化'];
  r.hp=1;
  s.hand=[card('药')];
  assert.ok(g.distance(t,p)>range(t));
  const order=[];
  exhaust(g.loseHp(q,q.hp,'测试'),req=>{
    assert.notEqual(req.title,'感化');
    if (req.cue?.kind==='attack') order.push(req.cue.source);
    if (req.cue?.kind==='draw') order.push('摸'+req.focus.id);
    if (req.cue?.kind==='loss' && req.focus===r) {
      assert.ok(p.skills.includes('大话'));
      order.push('失去体力');
    }
    if (req.type==='reply' && req.other!==q) return reply(req);
  });
  assert.deepEqual(order,[t.id,'摸'+t.id,u.id,'摸'+u.id,'失去体力']);
  assert.deepEqual([q,t,u].map(t=>t.hand.length),[0,1,1]);
  assert.equal(g.attacks,0);
  assert.deepEqual([p.hp,r.hp,s.hp,v.hp,w.hp],[4,1,3,3,3]);
  assert.equal(r.alive,true);
  assert.deepEqual(p.skills,['欺君','金乡']);
  assert.ok(!g.activeDeclaration);
  exhaust(g.turn(p));
  assert.equal(p.hand.length,2);
  assert.ok(nolandGame().players[0].skills.includes('大话'));
});

test('诺兰度首个阵亡且猜错，怀疑者不能对阵亡者出杀但仍摸牌，相信者仍失去体力',()=>{
  const g=nolandGame('忠'), [p,q]=g.players;
  makeClaim(g,q,[q]);
  exhaust(g.loseHp(p,p.hp,'测试'),req=>assert.notEqual(req.cue?.kind,'attack'));
  assert.ok(g.players.slice(2).every(t=>t.hand.length===1));
  assert.equal(p.alive,false);
  assert.equal(q.hp,3);
  assert.ok(!g.activeDeclaration);
});

test('船长诺兰度首死仍结算欺君，相信者中途阵亡不打断后续流失',()=>{
  const g=nolandGame(),[owner,a,b,...doubters]=g.players;
  makeClaim(g,b,[a,b]);
  a.hp=1;
  exhaust(g.die(owner,null),req=>{
    assert.equal(g.winner,null);
    assert.notEqual(req.cue?.kind,'attack');
  });
  assert.equal(g.winner,'反');
  assert.equal(g.declaration.resolution.correct,false);
  assert.ok(!owner.skills.includes('大话'));
  assert.ok(doubters.every(t=>t.hand.length===1));
  assert.equal(a.deathOrder,2);
  assert.equal(b.hp,3);
  assert.equal(g.log.filter(e=>e.text.includes('声明落空')).length,1);
});

test('船长诺兰度被欺君的杀击倒，跳过后续杀并完成摸牌和体力流失才判胜负',()=>{
  const g=nolandGame(),[owner,dead,believer,...doubters]=g.players;
  makeClaim(g,believer,[believer]);
  owner.hp=1;
  let attacks=0;
  exhaust(g.die(dead,null),req=>{
    if (req.cue?.kind==='attack') attacks++;
  });
  assert.equal(attacks,1);
  assert.equal(owner.deathOrder,2);
  assert.equal(dead.hand.length,0);
  assert.ok(doubters.every(t=>t.hand.length===1));
  assert.equal(believer.hp,3);
  assert.equal(g.winner,'反');
});

test('金乡仅限船长，空岛和咚塔塔一族均生效，同一次交牌不重复摸',()=>{
  for (const role of ['主','忠']) {
    const g=nolandGame(role), [p,q,r,s,t]=g.players;
    q.tags.push('空岛');
    r.tags.push('咚塔塔一族');
    s.tags.push('空岛','咚塔塔一族');
    makeClaim(g,t,[q,r,s,t]);
    const draws=[];
    exhaust(g.distributeClaim(p),req=>{
      if (req.cue?.kind==='draw') draws.push(req.cue.count);
      if (req.type==='pick') return reply(req);
    });
    assert.deepEqual(draws,role==='主'?[5,1,1,1]:[5]);
    assert.deepEqual([q,r,s,t].map(t=>t.hand.length),[1,1,1,1]);
  }
});

test('金乡也结算信鸽、赠予、毒的转交和交还手牌，战象阻止的赠予与被取走不触发',()=>{
  const g=nolandGame(), [p,q]=g.players;
  q.tags.push('空岛');
  const gift=card('攻'), poison=card('毒'), pigeon=card('闪'), blocked=card('药');
  p.hand=[gift,poison,pigeon,blocked];
  let draws=0;
  const count=req=>{
    if (req.cue?.kind==='draw') draws++;
    if (req.title==='摸到毒') return q;
    if (req.type==='multi') return req.suggested;
    if (req.type==='take') return {handIndex:0};
    if (req.type==='pick') return reply(req);
  };
  exhaust(g.send(p,pigeon,q,'信鸽'),count);
  exhaust(g.send(p,gift,q,'赠予'),count);
  exhaust(g.offerPoison(p,[poison]),count);
  assert.equal(draws,3);
  q.gear=[card('战象')];
  exhaust(g.send(p,blocked,q,'赠予'),count);
  exhaust(g.take(q,p,'夺粮'),count);
  assert.equal(draws,3);
  exhaust(g.single(p,q,'互市'),count);
  assert.equal(draws,4);
});

function burningGame(general,role='主') {
  const g=new Game({general,role,random:seeded(72)});
  for (const p of g.players) {
    p.hand=[];
    if (p.id) {
      p.skills=[];
      p.tags=['人类'];
      p.hp=p.max=4;
    }
  }
  g.pile=Array.from({length:50},()=>card('闪'));
  g.active=g.players[0];
  g.phase='出牌';
  return g;
}

test('泰格和康家按设定进入燃烧生命，泰格的鱼人标签使其不能成为共处额外目标',()=>{
  const g=burningGame('费舍尔·泰格','忠'),[p,q]=g.players;
  assert.deepEqual([p.alias,p.pack,p.gender,p.baseHp,p.ability,p.faction,p.rarity],
    ['英雄泰格','燃烧生命','男',5,'打','贼','稀有']);
  assert.deepEqual(p.tags,['太阳海贼团','鱼人','原天龙人奴隶']);
  assert.deepEqual(p.skills,['解放','不屈','失爱','除烙']);
  q.skills=['共处'];
  q.tags=['人鱼'];
  assert.equal(exhaust(g.coexist(q,'整军',[q]),req=>{
    assert.ok(!req.options.includes(p));
    return p;
  }),null);
  const y=burningGame('霜月康家').players[0];
  assert.deepEqual([y.alias,y.pack,y.gender,y.baseHp,y.ability,y.faction,y.rarity],
    ['白舞大名','燃烧生命','男',4,'知','民','稀有']);
  assert.deepEqual(y.tags,['和之国','SMILE','人类']);
  assert.deepEqual(y.skills,['爆笑','失感','隐居']);
});

test('复原清空判定区、翻回正面、解除横置，休整不变，同一人只计一次',()=>{
  for (let mask=0;mask<16;mask++) {
    const g=setup(),[p]=g.players;
    const resting=!!(mask&8),changed=!!(mask&7);
    p.resting=resting;
    p.faceDown=!!(mask&4);
    p.linked=!!(mask&2);
    const delays=mask&1 ? [card('落雷'),card('围城')] : [];
    p.delays=delays.slice();
    const before=g.pile.length;
    assert.equal(g.liberationCount([p]),Number(changed));
    assert.equal(exhaust(g.restore(p)),changed);
    assert.deepEqual([p.faceDown,p.linked,p.resting,p.delays.length],[false,false,resting,0]);
    assert.deepEqual(g.discard,delays);
    assert.equal(g.pile.length,before);
    assert.equal(g.liberationCount([p]),0);
    assert.equal(exhaust(g.restore(p)),false);
  }
});

test('复原时虚拟延时锦囊消失，转换牌以原牌进入弃牌堆，卷卷只能获得实体牌',()=>{
  const g=setup(),[p,q,r]=g.players;
  g.active=p;
  const original=card('闪');
  q.delays=[{...card('围城'),delayCost:original},{...card('断粮'),medicineCopy:true},{...card('落雷'),writing:true}];
  r.skills=['卷卷'];
  const cost=card('攻');
  r.hand=[cost];
  const options=[];
  assert.equal(exhaust(g.restore(q,p),req=>{
    if (req.type==='event') return;
    assert.equal(req.title,'卷卷');
    options.push(req.options.slice());
    return req.options[0];
  }),true);
  assert.deepEqual(options,[[original],[cost]]);
  assert.deepEqual([q.delays,r.hand,g.discard],[[],[original],[cost]]);
});

test('解放不能选休整中的其他角色，选到无需复原的角色不摸牌',()=>{
  const g=burningGame('费舍尔·泰格'),[p,q]=g.players;
  q.resting=q.faceDown=true;
  q.delays=[card('围城')];
  const before=p.hand.length;
  exhaust(g.offerLiberation(p),req=>{
    if (req.type==='event') return;
    assert.ok(!req.options.includes(q));
    return [p];
  });
  assert.deepEqual([p.used.has('解放'),p.hand.length,q.resting,q.faceDown,q.delays.length],[true,before,true,true,1]);
});

test('解放在每轮开始可选自己等任意多人，按成功复原人数摸牌，发动一次后不再询问',()=>{
  const g=burningGame('费舍尔·泰格'),[p,q,r,s,t]=g.players;
  const run=g.run(), first=run.next().value;
  assert.equal(first.title,'解放');
  assert.equal(first.min,1);
  assert.equal(first.count,8);
  let state=run.next(null);
  for (let i=0;i<200 && state.value.title!=='解放';i++) state=run.next(state.value.type==='discard'?bot(g,state.value):null);
  assert.equal(g.round,2);
  assert.ok(!p.used.has('解放'));
  p.faceDown=p.linked=q.linked=t.faceDown=true;
  const delays=[card('断粮'),card('围城'),card('落雷')];
  q.delays=delays.slice(0,2);
  r.delays=delays.slice(2);
  t.delays=[card('围城')];
  q.gear=[card('绝影')];
  const answer=seatSelection(state.value,[p,q,r,s]).answer;
  assert.equal(g.liberationCount(answer),3);
  const before=p.hand.length;
  state=run.next(answer);
  while (state.value.cue?.kind!=='draw') state=run.next();
  assert.equal(p.hand.length,before+3);
  assert.ok(delays.every(c=>g.discard.includes(c)));
  assert.deepEqual([p.linked,p.faceDown,q.linked,q.gear.length,q.delays.length,r.delays.length,t.faceDown,t.delays.length],
    [false,false,false,1,0,0,true,1]);
  assert.ok(p.used.has('解放'));
  assert.ok(g.offerLiberation(p).next().done);
});

test('失爱保留原文，泰格基础5体力，船长额外加1',()=>{
  const {skills}=require('../src/js/game');
  assert.equal(skills.失爱,'当你对词条中含“人类”的角色造成伤害时，如果其势力不为民，则你可以失去一点体力，令此伤害+1。');
  for (const role of '主忠反内') {
    const t=new Game({general:'费舍尔·泰格',role,random:seeded(72)}).players[0];
    assert.equal(t.max,role==='主'?6:5);
    assert.equal(t.hp,t.max);
  }
});

test('失爱按目标当前人类标签与势力判断，非致命也可主动选择，且不限次',()=>{
  const g=burningGame('费舍尔·泰格','忠'),[p,q]=g.players;
  let offered=0,accept=false;
  const hit=()=>exhaust(g.damage(q,p),r=>{
    if (r.title!=='失爱') return null;
    assert.ok(r.optional);
    offered++;
    return accept?'发动':null;
  });
  q.hp=q.max=12;
  q.armor=0;
  q.tags=['人类'];q.faction='民';hit();
  q.tags=['鱼人'];q.faction='军';hit();
  assert.equal(offered,0);
  q.tags=['动物','人类'];hit();
  assert.deepEqual([p.hp,q.hp,offered],[5,9,1]);
  accept=true;
  hit(); hit();
  assert.deepEqual([p.hp,q.hp,offered],[3,5,3]);
});

test('失爱先处理体力流失和濒死救援，传导不重复扣血加伤',()=>{
  const g=burningGame('费舍尔·泰格','忠'),[p,q,r]=g.players;
  for (const t of [q,r]) {
    t.linked=true;
    t.faction='贼';
    t.armor=0;
  }
  p.hp=1;
  p.hand=[card('酒')];
  const order=[];
  exhaust(g.damage(q,p,1,'雷'),req=>{
    if (req.title==='失爱') {order.push('发动');return '发动';}
    if (req.type==='reply' && req.p===p) {
      assert.deepEqual([p.hp,q.hp,r.hp],[0,4,4]);
      order.push('自救');
      return req.options[0];
    }
  });
  assert.deepEqual(order,['发动','自救']);
  assert.deepEqual([p.hp,q.hp,r.hp],[1,2,2]);
});

test('失爱人机只对可补刀的敌人发动，考虑护甲、免疫、白银狮子和自身生存',()=>{
  for (const [hp,armor,self,defense,role,expected] of [
    [2,0,2,null,'反',true], [1,1,3,null,'反',true],
    [3,0,5,null,'反',false], [1,0,3,null,'反',false],
    [2,1,5,null,'反',false], [2,0,1,null,'反',false],
    [2,0,5,'白银狮子','反',false], [2,0,5,'橡胶','反',false],
    [2,0,5,null,'忠',false]
  ]) {
    const g=burningGame('费舍尔·泰格',role),p=g.players[0],t=g.lord;
    t.hp=hp;t.armor=armor;t.faction='军';p.hp=self;
    if (defense==='白银狮子') t.gear=[card(defense)];
    if (defense==='橡胶') t.skills=[defense];
    const request=g.damage(t,p,1,'雷').next().value;
    assert.equal(request.title,'失爱');
    assert.equal(bot(g,request),expected?'发动':null);
  }
});

test('不屈只在濒死有效，跳过人类和转化桃，非人类的桃救负体力，酒自救不加成',()=>{
  const g=burningGame('费舍尔·泰格'), [p,q,r,s]=g.players;
  p.hp=1;
  q.hand=[card('药')];
  r.skills=['鼓舞'];
  r.hand=[card('酒')];
  s.tags=['毛皮族'];
  s.hand=[card('药')];
  exhaust(g.damage(p,null,2),req=>{
    if (req.type==='reply') { assert.equal(req.p,s); return reply(req); }
  });
  assert.deepEqual([p.alive,p.hp,q.hand.length,r.hand.length,s.hand.length],[true,1,1,1,0]);
  exhaust(g.usePeach(s,p));
  assert.equal(p.hp,2);
  exhaust(g.usePeach(q,p));
  assert.equal(p.hp,3);
  p.hand=[card('酒')];
  exhaust(g.damage(p,null,3),reply);
  assert.equal(p.hp,1);
  p.hand=[card('药')];
  exhaust(g.damage(p,null),reply);
  assert.equal(p.hp,2);
});

test('除烙两次跳过可分别支付手牌和装备，两个出牌阶段分别可出杀，然后才弃牌',()=>{
  const g=burningGame('费舍尔·泰格'),[p,q]=g.players;
  const cost=card('酒'), gear=card('绝影');
  p.delays=[card('围城'),card('断粮')];
  p.gear=[gear];
  p.hand=[cost,card('攻'),card('攻'),...Array.from({length:p.hp+1},()=>card('闪'))];
  const flow=[];
  exhaust(g.turn(p),req=>{
    if (req.title==='除烙') {
      if (req.options[0]==='发动') { flow.push(g.phase); return '发动'; }
      return g.phase==='摸牌'?cost:gear;
    }
    if (req.type==='play') {
      assert.ok(g.extraPlay);
      if (g.attacks) return null;
      flow.push('额外出牌');
      return {card:p.hand[0],targets:[q]};
    }
    if (req.type==='discard') { flow.push('弃牌'); return bot(g,req); }
  });
  assert.deepEqual(flow,['摸牌','出牌','额外出牌','额外出牌','弃牌']);
  assert.equal(q.hp,2);
  assert.equal(p.hand.length,p.hp);
  assert.ok(g.discard.includes(cost) && g.discard.includes(gear));
});

test('除烙让酒和瞭望重新可用，酒的加伤与卧薪的手牌上限加成均可叠加',()=>{
  for (const skipPlay of [false,true]) {
    const g=burningGame('费舍尔·泰格'),[p,q]=g.players;
    // 分别走正常出牌后追加一次、跳过后连续追加两次。
    p.skills=[...p.skills,'卧薪','瞭望'];
    q.hand=[card('攻')];
    p.delays=skipPlay ? [card('围城'),card('断粮')] : [card('断粮')];
    const costs=p.delays.map(()=>card('闪'));
    const wines=[card('酒'),card('酒')], slash=card('攻');
    p.hand=[...costs,...wines,slash];
    const phases=[];
    exhaust(g.turn(p),req=>{
      if (req.title==='除烙') return req.options[0]==='发动' ? '发动' : costs.shift();
      if (req.type!=='play') return;
      if (g.skillTargets(p,'瞭望').includes(q)) {
        assert.ok(phases.length<2);
        assert.equal(g.wineBonus(p),phases.length);
        phases.push(g.extraPlay);
        assert.equal(p.hp,p.max-phases.length);
        assert.equal(g.handLimit(p),p.hp+2*phases.length);
        return {skill:'瞭望',target:q};
      }
      if (!p.drank) {
        const wine=wines[phases.length-1];
        assert.ok(!g.plan(p,wine).reason);
        return {card:wine,targets:[]};
      }
      assert.ok(g.plan(p,card('酒')).reason);
      if (phases.length===2 && !g.attacks) {
        assert.equal(g.wineBonus(p),2);
        return {card:slash,targets:[q]};
      }
      return null;
    });
    assert.deepEqual(phases,[skipPlay,true]);
    assert.equal(p.hp,p.max-2);
    assert.equal(q.hp,1);
    assert.equal(g.wineBonus(p),0);
    assert.equal(g.handLimit(p),p.hp);
  }
});

test('除烙仅船长为指定标签发动，跳过摸牌后普通出牌在前，可放弃',()=>{
  for (const tag of ['天龙人奴隶','原天龙人奴隶','太阳海贼团','人类']) {
    const accept=tag==='天龙人奴隶' || tag==='原天龙人奴隶';
    let offered=false;
    const g=burningGame('费舍尔·泰格'),[p,q]=g.players;
    p.hand=[card('攻')];
    q.tags=[tag];
    q.delays=[card('断粮')];
    const plays=[];
    exhaust(g.turn(q),req=>{
      if (req.type==='play') plays.push(g.extraPlay);
      if (req.title==='除烙') {
        assert.equal(req.p,p);
        offered=true;
        return accept?'发动':null;
      }
    });
    assert.equal(offered,tag!=='人类',tag);
    assert.deepEqual(plays,accept?[false,true]:[false],tag);
  }
  const g=burningGame('费舍尔·泰格','忠');
  g.players[0].hand=[card('攻')];
  assert.equal(g.offerExtraPlay(g.players[0]).next().value,false);
});

test('爆笑先插入濒死救援，再摸三弃一，可以弃装备，额外阶段刷新',()=>{
  const g=burningGame('霜月康家'),[p,q]=g.players;
  const gear=card('绝影');
  p.hp=1;
  p.gear=[gear];
  q.hand=[card('药')];
  const order=[];
  exhaust(g.activate(p,'爆笑',p),req=>{
    if (req.type==='reply') { order.push('救援'); return reply(req); }
    if (req.cue?.kind==='draw') order.push(req.cue.count);
    if (req.type==='multi') {
      assert.equal(req.count,1);
      assert.ok(req.options.includes(gear));
      order.push('弃牌');
      return [gear];
    }
  });
  assert.deepEqual(order,['救援',3,'弃牌']);
  assert.deepEqual([p.hp,p.hand.length,p.gear.length],[1,3,0]);
  assert.ok(g.discard.includes(gear));
  assert.deepEqual(g.skillTargets(p,'爆笑'),[]);
  g.extraPlay=true;
  exhaust(g.playPhase(p));
  assert.deepEqual(g.skillTargets(p,'爆笑'),[p]);
  g.active=q;
  assert.deepEqual(g.skillTargets(p,'爆笑'),[]);
  g.active=p;
  exhaust(g.activate(p,'爆笑',p),req=>assert.notEqual(req.cue?.kind,'draw'));
  assert.equal(p.alive,false);
});

test('失感让黑杀通过仁王盾、判定视为红桃，不改实体牌和转手后的花色',()=>{
  const g=burningGame('霜月康家'),[p,q]=g.players;
  const slash=card('攻');
  q.gear=[card('仁王盾')];
  p.hand=[slash];
  exhaust(g.play(p,slash,[q]));
  assert.equal(q.hp,3);
  assert.equal(slash.suit,'♠');
  assert.equal(g.suit(q,slash),'♠');
  p.gear=[card('八卦阵')];
  assert.ok(exhaust(g.reply(p,'闪','测试',q),reply));
  exhaust(g.resolveDelay(p,card('围城')));
  assert.ok(!g.skipPlay);
  g.pile.push({...card('闪'),suit:'♣'});
  exhaust(g.resolveDelay(p,card('断粮')));
  assert.ok(g.skipDraw);
  exhaust(g.resolveDelay(p,card('落雷')));
  assert.equal(p.hp,p.max);
  assert.equal(p.delays.length,0);
  assert.equal(q.delays[0].name,'落雷');
  assert.ok(g.log.some(e=>e.text.includes('失感视为♥')));
});

test('火攻展示与弃牌两侧都应用失感',()=>{
  const g=burningGame('霜月康家'),[p,q]=g.players;
  p.hand=[card('闪')];
  q.hand=[{...card('攻'),suit:'♥'}];
  exhaust(g.single(p,q,'火计'),reply);
  assert.equal(q.hp,3);
  p.hand=[card('闪')];
  exhaust(g.single(q,p,'火计'),reply);
  assert.equal(p.hp,p.max-1);
});

test('隐居猜错可放弃或弃置装备，按牌背位置或公开区域获得牌，猜前不泄露真实花色',()=>{
  for (const zone of ['放弃','hand','gear','delays']) {
    const g=burningGame('霜月康家'),[p,q]=g.players;
    const secret=card('闪'),cost=card('绝影');
    p.hand=[secret]; p.gear=[cost];
    q.hand=[card('攻'),card('药')]; q.gear=[card('青釭剑')];q.delays=[card('围城')];
    const take=zone==='放弃'?null:q[zone].at(-1);
    let confirms=0;
    exhaust(g.offerSeclusion(p),req=>{
      if (req.type==='take') {
        assert.equal(req.handCount,2);
        assert.deepEqual(req.visible,[...q.gear,...q.delays]);
        return zone==='hand'?{handIndex:1}:take;
      }
      if (req.type!=='pick') return;
      if (req.p===q) {
        assert.equal(req.promptCard,null);
        assert.ok(!req.reason.includes(secret.suit));
        return '是♥';
      }
      if (req.options[0]==='发动') return ++confirms===2 && !take?null:'发动';
      return req.options.includes(q)?q:cost;
    });
    assert.equal(confirms,2);
    assert.equal(p.hiddenMarks,0);
    assert.deepEqual(p.hand,take?[secret,take]:[secret]);
    assert.equal(g.discard.includes(cost),!!take);
  }
});

test('隐居只看印刷花色，隐等于上限仍存活，超过则直接死亡并计入死亡次序',()=>{
  const g=burningGame('霜月康家','忠'), [p,q]=g.players;
  p.hiddenMarks=p.max-1;
  p.hand=[card('药'),{...card('闪'),suit:'♥'}];
  q.hand=[card('药')];
  const guess=(c,answer)=>exhaust(g.offerSeclusion(p),req=>{
    assert.notEqual(req.type,'reply');
    if (req.type!=='pick') return;
    if (req.p===q) return answer;
    if (req.options[0]==='发动') return '发动';
    return req.options.includes(q)?q:c;
  });
  guess(p.hand[0],'不是♥');
  assert.equal(p.hiddenMarks,p.max);
  assert.equal(p.alive,true);
  guess(p.hand[1],'是♥');
  assert.equal(p.alive,false);
  assert.equal(p.deathOrder,1);
  assert.equal(q.hand.length,1);
});

test('推心置腹一次选两个原始位置，交还等量手牌也只询问一次',()=>{
  const g=setup(), [p,q]=g.players;
  const [a,b,c,d]=q.hand=['攻','闪','酒','药'].map(card);
  const [x,y]=p.hand=['攻','毒'].map(card);
  const prompts=[];
  exhaust(g.single(p,q,'互市'),req=>{
    if (req.type==='take') {
      prompts.push(req.type);
      assert.equal(req.count,2);
      assert.equal(req.handCount,4);
      assert.deepEqual(req.visible,[]);
      return [{handIndex:1},{handIndex:3}];
    }
    if (req.type==='multi') {
      prompts.push(req.type);
      assert.equal(req.title,'推心置腹');
      assert.equal(req.min,2);
      assert.equal(req.count,2);
      assert.deepEqual(req.options,[x,y,b,d]);
      assert.deepEqual(q.hand,[a,c]);
      return [b,y];
    }
    if (req.cue?.kind==='move') assert.equal(req.card,null);
  });
  assert.deepEqual(prompts,['take','multi']);
  assert.deepEqual(q.hand,[a,c,b,y]);
  assert.deepEqual(p.hand,[x,d]);
  assert.equal(p.hp,p.max);
});

test('推心置腹取一张或混选两张，移走装备后只结算一次失去装备',()=>{
  for (const n of [1,2]) {
    const g=setup(), [p,q]=g.players;
    const [armor]=q.gear=[card('白银狮子')];
    const [delay]=q.delays=[card('围城')];
    const [a,b]=p.hand=['闪','药'].map(card);
    q.hp=2;
    let prompts=0;
    exhaust(g.single(p,q,'互市'),req=>{
      if (req.type==='take') return [armor,delay].slice(0,n);
      if (req.type==='multi') {
        prompts++;
        assert.equal(req.count,n);
        return [a,b].slice(0,n);
      }
    });
    assert.equal(prompts,1);
    assert.equal(q.hp,3);
    assert.deepEqual(q.hand,[a,b].slice(0,n));
    assert.deepEqual(p.hand,[a,b].slice(n).concat([armor,delay].slice(0,n)));
  }
});

test('推心置腹可成批交还装备，白银狮子回复、木牛流马卸下存牌，不交出虚拟装备或存牌',()=>{
  const g=setup(), [p,q]=g.players;
  const [armor,ox]=p.gear=[card('白银狮子'),card('木牛流马')];
  const copy={...card('寒冰剑'),writing:true};
  p.gear.push(copy);
  const [poison]=p.cargo=[card('毒')];
  p.hp=2;
  const taken=['药','酒'].map(card);
  q.hand=taken.slice();
  exhaust(g.single(p,q,'互市'),req=>{
    if (req.type==='take') return [{handIndex:0},{handIndex:1}];
    if (req.type==='multi') {
      assert.deepEqual(req.options,[...taken,armor,ox]);
      return [armor,ox];
    }
  });
  assert.equal(p.hp,3);
  assert.deepEqual(p.gear,[copy]);
  assert.deepEqual(p.cargo,[]);
  assert.deepEqual(g.discard,[poison]);
  assert.deepEqual(p.hand,taken);
  assert.deepEqual(q.hand,[armor,ox]);
  assert.deepEqual(q.gear,[]);
});

test('推心置腹混合交还手牌和装备，只有交手牌才触发一次金乡',()=>{
  for (const mixed of [false,true]) {
    const g=setup(), [p,q]=g.players;
    p.skills=['金乡'];
    q.tags.push('空岛');
    const [weapon]=p.gear=[card('青釭剑')];
    const [poison]=p.hand=[card('毒')];
    q.hand=[card('药'),card('闪')];
    const count=mixed?2:1;
    const returned=[weapon,poison].slice(0,count);
    g.pile.push(card('攻'));
    exhaust(g.single(p,q,'互市'),req=>{
      if (req.type==='take') return [{handIndex:0},{handIndex:1}].slice(0,count);
      if (req.type==='multi') return returned;
    });
    assert.equal(g.log.filter(e=>e.text.includes('发动金乡')).length,Number(mixed));
    assert.equal(p.hp,p.max);
    assert.deepEqual(q.hand.slice(-count),returned);
  }
});

test('推心置腹拒绝重复、越界和超过两张的选择，人机不会重复取同一位置',()=>{
  const g=setup(), [p,q]=g.players;
  const hand=['闪','攻','药'].map(card);
  q.hand=hand.slice();
  for (const picks of [[0,0],[1,3],[0,1,2]]) {
    assert.throws(()=>exhaust(g.single(p,q,'互市'),()=>picks.map(handIndex=>({handIndex}))),/无效|重复/);
    assert.deepEqual(q.hand,hand);
    assert.deepEqual(p.hand,[]);
  }
  g.random=()=>0;
  exhaust(g.single(p,q,'互市'),req=>bot(g,req));
  assert.deepEqual(q.hand,[hand[2],hand[1],hand[0]]);
});

test('寂静暗赠毒不扣血，同组可见、组外不可见，被战象拦下也不扣血',()=>{
  for (const blocked of [false,true]) {
    for (const inside of [false,true]) {
      const g=setup(), [me,p,q]=g.players;
      g.active=p;
      g.phase='出牌';
      g.silence={owner:p,group:inside ? [p,q,me] : [p,q]};
      const poison=deck.find(c=>c.gift && c.name==='毒');
      p.hand=[poison];
      p.gear=[card('引蜂衣')];
      if (blocked) q.gear=[card('战象')];
      assert.match(g.plan(p,poison).reason,/不失去体力/);
      exhaust(g.play(p,poison,[q],'赠予'));
      assert.equal(p.hp,p.max);
      assert.equal(g.isHidden(poison,q),false);
      assert.deepEqual(blocked ? g.discard : q.hand,[poison]);
      assert.equal(g.log.at(-1).cardId,inside ? poison.id : undefined);
      if (!inside) assert.doesNotMatch(g.log.at(-1).text,/毒/);
      if (!blocked) {
        g.silence=null;
        g.active=q;
        exhaust(g.play(q,poison,[me],'赠予'));
        assert.equal(q.hp,q.max-1);
        assert.match(g.log.at(-1).text,/因毒失去/);
        assert.equal(g.isHidden(poison),false);
      }
    }
  }
});

test('暗弃的毒不扣血，解除寂静后公开弃置另一张毒照常扣血',()=>{
  const g=setup(),[p,q]=g.players;
  g.phase='弃牌';
  g.silence={owner:p,group:[p]};
  const [a,b]=p.hand=['毒','毒'].map(card);
  exhaust(g.drop(p,[a]));
  assert.equal(p.hp,p.max);
  assert.ok(g.isHidden(a,q));
  g.silence=null;
  exhaust(g.drop(p,[b]));
  assert.equal(p.hp,p.max-1);
  assert.ok(!g.isHidden(b,q));
});

test('延时牌、防具和庸医各翻一张判定牌，翻开后才继续结算',()=>{
  for(const name of ['围城','断粮','落雷','八卦阵','女装','庸医']) {
    const g=setup(), [p,q]=g.players;
    const c=deck.find(c=>c.suit==='♠' && c.rank==='5');
    g.pile=[c];
    p.hp=3;
    p.gender='男';
    p.skills=['庸医'];
    if(name==='女装'||name==='八卦阵') p.gear=[card(name)];
    const stream=name==='庸医' ? g.usePeach(p,p) : name==='八卦阵' ? g.reply(p,'闪','测试',q)
      : name==='女装' ? g.strike(q,p,'攻',1,card('攻')) : g.resolveDelay(p,card(name));
    let flips=0;
    exhaust(stream,req=>{
      if(req.cue?.kind==='judge') {
        flips++;
        assert.equal(req.card,c);
        assert.equal(req.focus,p);
        assert.equal(p.hp,3);
        assert.equal(g.log.at(-1).cardId,c.id);
      }
      return reply(req);
    });
    assert.equal(flips,1);
    assert.equal(g.discard.filter(x=>x===c).length,1);
  }
});

test('寂静组外看不到判定牌、花色和装备名，组内正常翻开',()=>{
  for(const inside of [true,false]) {
    const g=setup(), [me,p]=g.players;
    g.active=p;
    g.phase='出牌';
    g.silence={owner:p,group:inside ? [me,p] : [p]};
    const c=deck.find(c=>c.suit==='♥');
    g.pile=[c];
    assert.ok(exhaust(g.judge(p,'八卦阵',x=>x.suit==='♥'),req=>{
      assert.equal(req.cue.kind,'judge');
      assert.equal(req.card,inside ? c : null);
      if (!inside) assert.doesNotMatch(req.text+req.cue.label,/八卦阵|♥/);
    }));
    assert.equal(g.log.at(-1).cardId,inside ? c.id : undefined);
  }
});

test('弃牌阶段回放按选择顺序记录牌面、花色点数，保留同名牌和编号 0',()=>{
  const g=setup(), p=g.lord;
  const [a,b]=deck.filter(c=>c.name==='攻' && !c.gift);
  const chosen=[b,deck[0],a];
  p.hand=[...chosen,...deck.filter(c=>c.name==='闪').slice(0,p.hp-2)];
  g.pile=[card('闪'),card('闪')];
  exhaust(g.turn(p),req=>req.type==='discard' ? chosen : null);
  const records=g.log.filter(e=>e.discardIds);
  assert.equal(records.length,1);
  assert.equal(records[0].phase,'弃牌');
  assert.deepEqual(records[0].discardIds,chosen.map(c=>c.id));
  assert.ok(records[0].text.includes(chosen.map(c=>c.suit+c.rank+' '+c.label).join('、')));
});

test('弃牌回放按离手时的权限冻结暗牌，组外无法从混合弃牌或洗牌后获知牌面',()=>{
  for (const inside of [true,false]) {
    const g=setup(), [me,p]=g.players;
    const hidden=deck.find(c=>c.name==='赤兔');
    const open=deck.find(c=>c.name==='药');
    p.gear=[hidden]; p.hand=[open];
    g.silence={owner:p,group:inside ? [me,p] : [p]};
    g.conceal(hidden);
    g.silence=null;
    exhaust(g.drop(p,[open,hidden]));
    const record=g.log.at(-1);
    g.pile=[];
    g.draw(me,2);
    assert.ok(!g.isHidden(hidden));
    assert.deepEqual(record.discardIds,[open.id,inside ? hidden.id : null]);
    assert.ok(record.text.includes(open.suit+open.rank+' 桃'));
    assert.equal(record.text.includes('赤兔'),inside);
    assert.equal(record.text.includes('暗牌'),!inside);
    if (!inside) assert.ok(!record.text.includes(hidden.suit+hidden.rank));
  }
});

test('弃牌明细先于毒引发的体力流失，暗弃没有牌名、花色或牌号',()=>{
  const g=setup(), [,p]=g.players;
  const [a,b]=deck.filter(c=>c.name==='毒');
  p.hand=[a,b];
  exhaust(g.drop(p,[a]));
  assert.deepEqual(g.log.at(-2).discardIds,[a.id]);
  assert.match(g.log.at(-1).text,/因毒失去/);
  g.silence={owner:p,group:[p]};
  exhaust(g.drop(p,[b]));
  const record=g.log.at(-1);
  assert.deepEqual(record.discardIds,[null]);
  assert.doesNotMatch(record.text,/毒|[♥♦♠♣]/);
});

test('技能弃牌、拆牌和阵亡清理都有明细，暗中取得手牌不当作弃牌',()=>{
  const g=setup(), [p,q]=g.players;
  const [a,b,c,d]=deck.filter(c=>c.name==='闪');
  const armor=deck.find(c=>c.name==='八卦阵');
  q.hand=[a,b,c,d]; q.gear=[armor];
  exhaust(g.take(p,q,'夺粮'),()=>({handIndex:0}));
  assert.ok(!g.log.at(-1).discardIds && !g.log.at(-1).cardId);
  assert.doesNotMatch(g.log.at(-1).text,/闪|[♥♦♠♣]/);
  const before=g.log.length;
  exhaust(g.take(p,q,'拆营'),()=>({handIndex:0}));
  assert.equal(g.log.length,before+1);
  assert.equal(g.log.at(-1).cardId,b.id);
  assert.ok(g.log.at(-1).text.includes(b.suit+b.rank+' 闪'));
  exhaust(g.single(q,q,'易装'),req=>req.type==='pick' ? req.options[0] : null);
  assert.ok(g.log.some(e=>e.discardIds?.join() === [c.id,d.id].join()));
  exhaust(g.die(q,null));
  assert.ok(g.log.some(e=>e.text.includes('阵亡') && e.discardIds.includes(armor.id)));
});

test('欺君在其他角色先阵亡时立即发动，目标后来阵亡不再结算',()=>{
  const g=nolandGame(), [owner,target,other,doubter,...believers]=g.players;
  makeClaim(g,target,[target,...believers]);
  const attacks=[];
  exhaust(g.die(other,null),req=>{
    if (req.cue?.kind==='attack') attacks.push(req.cue.source);
  });
  assert.equal(target.alive,true);
  assert.deepEqual(attacks,[doubter.id]);
  assert.equal(owner.hp,owner.max-1);
  assert.ok([target,...believers].every(p=>p.hp===p.max-1));
  assert.equal(g.activeDeclaration,null);
  assert.deepEqual(g.declaration.resolution,{dead:other,correct:false});
  exhaust(g.die(target,null));
  assert.equal(g.log.filter(e=>e.text.includes('声明落空')).length,1);
  assert.equal(believers[0].hp,believers[0].max-1);
});

test('欺君令预言目标失去体力阵亡，仍只结算一次',()=>{
  const g=nolandGame(), [owner,target,first,...others]=g.players;
  makeClaim(g,target,g.players.slice(1));
  target.hp=1;
  exhaust(g.die(first,null));
  assert.equal(target.deathOrder,2);
  assert.deepEqual(g.declaration.resolution,{dead:first,correct:false});
  assert.ok(others.every(t=>t.hp===t.max-1));
  assert.equal(g.log.filter(e=>e.text.includes('声明落空')).length,1);
  assert.equal(g.log.filter(e=>e.text.includes('失去【大话】')).length,1);
  assert.ok(!owner.skills.includes('大话'));
});

test('猜中首死后停止分牌，可放弃故友，跳过摸牌阶段时不询问',()=>{
  const g=nolandGame('忠'), [owner]=g.players;
  const [target,believer,doubter]=g.players.filter(t=>t!==g.lord && t!==owner);
  makeClaim(g,target,[believer]);
  owner.hp=2;
  exhaust(g.die(target,null));
  assert.deepEqual([owner.hp,owner.max,believer.hp,doubter.hand.length],[2,5,4,0]);
  assert.equal(g.activeDeclaration,null);
  assert.ok(owner.skills.includes('故友'));
  exhaust(g.distributeClaim(owner),reply);
  assert.deepEqual([owner.hand.length,believer.hand.length],[0,0]);
  let asks=0;
  exhaust(g.turn(owner),req=>{if (req.title==='故友') asks++;});
  assert.equal(asks,1);
  assert.deepEqual([owner.hand.length,believer.hand.length],[2,0]);
  owner.delays.push(card('断粮'));
  exhaust(g.turn(owner),req=>assert.notEqual(req.title,'故友'));
  assert.equal(owner.hand.length,2);
  exhaust(g.die(doubter,null));
  assert.equal(owner.max,5);
  assert.equal(g.log.filter(e=>e.text.includes('声明应验')).length,1);
});

test('诺兰度声明自己首个阵亡且应验，不触发惩罚或复活',()=>{
  const g=nolandGame('忠'), [owner,believer,...others]=g.players;
  makeClaim(g,owner,[believer]);
  exhaust(g.loseHp(owner,owner.hp,'测试'));
  assert.deepEqual(g.declaration.resolution,{dead:owner,correct:true});
  assert.deepEqual([owner.alive,owner.hp,believer.hp],[false,0,4]);
  assert.ok(others.every(t=>!t.hand.length));
});

test('欺君的杀使诺兰度阵亡后，剩下的怀疑者仍各摸一张牌，随后结算相信者',()=>{
  const g=nolandGame('忠'), [owner]=g.players;
  const [first,target]=g.players.filter(t=>t!==g.lord && t!==owner);
  makeClaim(g,target,[target]);
  owner.hp=1;
  const attacks=[];
  exhaust(g.die(first,null),req=>{
    if (req.cue?.kind==='attack') attacks.push(req.cue.source);
  });
  assert.equal(attacks.length,1);
  assert.equal(owner.deathOrder,2);
  assert.ok([...g.declaration.doubters].filter(t=>t.alive).every(t=>t.hand.length===1));
  assert.equal(target.hp,3);
});

test('结算按胜负及存活人数计分，阵亡忠臣共享基础分，误杀只计击杀数',()=>{
  const g=setup(),[a,b]=g.players.filter(t=>t.role==='忠'),spy=g.players.find(t=>t.role==='内');
  const [r1,r2,r3,r4]=g.players.filter(t=>t.role==='反');
  exhaust(g.die(r1,b));
  exhaust(g.die(b,g.lord));
  exhaust(g.die(r2,r3));
  exhaust(g.die(r3,spy));
  exhaust(g.die(r4,g.lord));
  exhaust(g.die(spy,a));
  g.settleScores();
  assert.equal(g.winner,'主忠');
  assert.deepEqual([g.lord.score,g.lord.kills],[7,2]);
  assert.deepEqual([a.score,b.score],[7,7]);
  assert.deepEqual([r3.score,r3.kills,spy.score],[0,1,1]);
});

test('反贼获胜，阵亡反贼同享存活分，最后一击计入，存活内奸得分',()=>{
  const g=setup(),loyal=g.players.find(t=>t.role==='忠'),spy=g.players.find(t=>t.role==='内');
  const [r1,r2,r3]=g.players.filter(t=>t.role==='反');
  exhaust(g.die(loyal,r1));
  exhaust(g.die(r1,null));
  exhaust(g.die(r2,r2));
  exhaust(g.damage(g.lord,r3,9));
  g.settleScores();
  assert.equal(g.winner,'反');
  assert.deepEqual([r1.score,r2.score,r3.score,spy.score],[7,6,8,1]);
  assert.equal(g.players.reduce((n,p)=>n+p.kills,0),2);
});

test('内奸胜利和单挑失败分别结算，船长存活获胜计最后一击',()=>{
  for (const won of [true,false]) {
    const g=setup(),spy=g.players.find(t=>t.role==='内');
    for (const t of g.players.filter(p=>'忠反'.includes(p.role))) exhaust(g.die(t,spy));
    if (won) exhaust(g.die(g.lord,spy));
    else exhaust(g.die(spy,g.lord));
    g.settleScores();
    assert.deepEqual([spy.score,spy.kills,g.lord.score],won?[22,7,1]:[14,6,5]);
  }
});

test('藏孤下本人可以使用桃、酒、装备和无中生有，恢复体力后保护持续',()=>{
  const g=expansion(),[owner,t,other]=g.players;
  t.skills=[];
  t.hp=1;
  exhaust(g.activate(owner,'藏孤',t));
  g.active=t;
  const cards=['药','酒','八卦阵','整军'].map(card);
  t.hand=cards.slice();
  g.pile=[card('攻'),card('闪')];
  for (const c of cards) {
    assert.ok(validTargets(g.plan(t,c),[]),c.name);
    exhaust(g.play(t,c,[]));
  }
  assert.equal(t.hp,2);
  assert.ok(g.hasWine(t));
  assert.deepEqual(t.gear,[cards[2]]);
  assert.equal(t.hand.length,2);
  assert.ok(g.protected(t) && !g.canTarget(other,t));
  assert.ok(g.plan(t,card('攻')).targets.includes(other));
});

test('藏孤濒死时仅本人能用桃酒自救、保护者能出桃救援，其他人不能出桃',()=>{
  for (const mode of ['药','酒','保护者','无人救援']) {
    const g=expansion(),[owner,t,other]=g.players;
    t.skills=[];
    t.hp=1;
    exhaust(g.activate(owner,'藏孤',t));
    g.active=other;
    other.hand=[card('药')];
    if (mode==='保护者') owner.hand=[card('药')];
    else if (mode!=='无人救援') t.hand=[card(mode)];
    const rescuers=[];
    exhaust(g.loseHp(t,1,'测试'),req=>{
      if (req.rescue) {
        rescuers.push(req.p);
        return req.options[0];
      }
    });
    assert.deepEqual(rescuers,mode==='无人救援'?[]:[mode==='保护者'?owner:t]);
    assert.equal(other.hand.length,1);
    assert.equal(t.alive,mode!=='无人救援');
    if (t.alive) assert.ok(t.hp===1 && g.protected(t));
  }
});

test('藏孤按出牌人区分群体锦囊，罗西南迪仍须遵守寂静与正常用牌条件',()=>{
  const g=expansion(),[owner,t,other]=g.players;
  t.skills=[];
  t.hp=1;
  exhaust(g.activate(owner,'藏孤',t));
  g.silence={owner,group:[owner]};
  assert.ok(!g.canTarget(owner,t));
  g.silence=null;
  for (const user of [other,owner]) {
    g.active=user;
    const trick=card('休整');
    user.hand=[trick];
    exhaust(g.play(user,trick,[]));
    assert.equal(t.hp,user===owner?2:1);
  }
  assert.ok(!g.plan(owner,card('药')).targets.includes(t));
  g.active=other;
  assert.throws(()=>g.play(other,card('攻'),[t]).next(),/不能指定/);
  g.active=owner;
  owner.hand=[card('攻')];
  exhaust(g.play(owner,owner.hand[0],[t]));
  assert.equal(t.hp,1);
});

test('需要摸牌且两堆都空才平局，计入实际击杀，所有身份都是零分',()=>{
  for (const left of [0,1]) {
    const g=setup(),p=g.lord;
    const victim=g.players.find(t=>t.role==='反');
    victim.alive=false;
    victim.killedBy=p.id;
    g.pile=left ? [card('毒')] : [];
    assert.equal(exhaust(g.run(),req=>assert.equal(req.type,'event')),'平局');
    assert.equal(p.hand.length,left);
    assert.equal(g.phase,'结算');
    assert.equal(p.kills,1);
    assert.ok(g.players.every(t=>t.score===0));
    assert.ok(g.log.some(e=>e.text.includes('牌堆和弃牌堆均为空')));
  }
});

test('牌堆不足先洗弃牌，刚好摸完不平局，判定取不到牌也不判平',()=>{
  const g=setup(),p=g.lord;
  g.pile=[card('攻')];
  g.discard=[card('药')];
  exhaust(g.drawCards(p,2));
  assert.equal(g.winner,null);
  assert.equal(g.peachesChanged,true);
  assert.equal(g.playName(p,p.hand[1]),'攻');
  assert.equal(g.judgmentCard(),null);
  exhaust(g.drawCards(p,0));
  assert.equal(g.winner,null);
  exhaust(g.drawCards(p,1));
  assert.equal(g.winner,'平局');
});

test('出牌中途无中生有摸不够时立即结算，不执行后续出牌或弃牌',()=>{
  const g=setup(),p=g.lord;
  const trick=card('整军');
  g.pile=[card('闪'),trick,card('闪')];
  let actions=0;
  const result=exhaust(g.run(),req=>{
    if (req.type==='event') return;
    assert.equal(req.type,'play');
    assert.equal(++actions,1);
    return {card:p.hand.find(c=>c.name==='整军'),targets:[]};
  });
  assert.equal(result,'平局');
  assert.equal(actions,1);
  assert.equal(p.hand.length,2);
  assert.deepEqual(g.discard,[trick]);
});

function harvestLoop() {
  const g=setup(),p=g.lord;
  const [a,b]=deck.filter(c=>c.name==='分粮' && !c.gift);
  g.phase='出牌';
  g.peachesChanged=true;
  g.pile=[];
  g.discard=[b];
  p.hand=[a];
  return {g,p,a,b};
}

test('仅剩两张五谷丰登时，无技能人机在局面重复时停手，额外出牌阶段重新判断',()=>{
  const {g,p,a,b}=harvestLoop();
  for (const remaining of [1,0]) {
    const played=[];
    exhaust(g.playPhase(p,remaining),req=>{
      if (req.type==='event') return;
      const move=bot(g,req);
      if (req.type==='play') {
        assert.ok(played.length<=2);
        assert.deepEqual(bot(g,req),move);
        if (move) played.push(move.card);
      }
      return move;
    });
    assert.deepEqual(played,[a,b]);
    assert.deepEqual(p.hand,[a]);
    assert.deepEqual(g.discard,[b]);
    assert.equal(g.winner,null);
  }
});

test('洗牌清芽改变手牌状态时人机仍可继续使用同一张五谷丰登',()=>{
  const {g,p,a,b}=harvestLoop();
  p.skills=['光合','再生','森森'];
  g.buds.add(a);
  const played=[];
  exhaust(g.playPhase(p),req=>{
    if (req.type==='event') return;
    const move=bot(g,req);
    if (req.type==='play' && move) {
      assert.ok(played.length<3);
      played.push(move.card);
    }
    return move;
  });
  assert.deepEqual(played,[a,b,a]);
  assert.ok(!g.hasBud(a));
});

test('手动操作可继续交替使用五谷丰登，切换托管才自动停手',()=>{
  const {g,p,a,b}=harvestLoop();
  const played=[];
  exhaust(g.playPhase(p),req=>{
    if (req.type==='event') return;
    if (req.type==='pick') return req.options[0];
    assert.equal(req.type,'play');
    if (played.length===6) {
      assert.equal(bot(g,req),null);
      return null;
    }
    played.push(p.hand[0]);
    return {card:p.hand[0],targets:[]};
  });
  assert.deepEqual(played,[a,b,a,b,a,b]);
  assert.deepEqual(p.hand,[a]);
  assert.deepEqual(g.discard,[b]);
});

test('人机不反复重铸同一张铁索，玩家仍可重铸，下一回合重置',()=>{
  const g=setup(),p=g.lord,chain=card('连营');
  p.hand=[chain]; g.pile=[];
  assert.equal(bot(g,{type:'play',p}),null);
  exhaust(g.play(p,chain,[]));
  assert.equal(p.hand[0],chain);
  assert.equal(g.winner,null);
  g.pile.push(card('闪'));
  assert.equal(bot(g,{type:'play',p}),null);
  g.resetTurn();
  assert.deepEqual(bot(g,{type:'play',p}),{card:chain,targets:[]});
});

test('先用花童的梅花酒可再饮酒，两次加成只作用于下一张杀',()=>{
  const g=setup(),[p,q]=g.players;
  g.phase='出牌';
  p.skills=['花童'];
  const club={...card('酒'),suit:'♣'}, wine=card('酒'), slash=card('攻');
  p.hand=[club,wine,slash];
  exhaust(g.play(p,club,[]));
  assert.ok(!p.drank && !g.plan(p,wine).reason);
  exhaust(g.play(p,wine,[]));
  assert.ok(p.drank && g.plan(p,card('酒')).reason);
  assert.equal(g.wineBonus(p),2);
  exhaust(g.play(p,slash,[q]));
  assert.equal(q.hp,q.max-3);
  assert.equal(g.wineBonus(p),0);
  assert.equal(g.attackPower(p),1);
});

test('桃园结义指定所有合法角色，结算时只为受伤角色询问无懈并回复体力',()=>{
  const g=setup(),[p,q,r]=g.players;
  const peachGarden=card('休整');
  p.hand=[peachGarden,card('驳令')];
  assert.ok(!g.plan(p,peachGarden).reason);
  q.hp--; r.hp--; r.resting=true;
  assert.deepEqual(g.massTargets(p,'休整'),g.players.filter(t=>t!==r));
  const prompts=[];
  exhaust(g.play(p,peachGarden,[]),req=>{
    if(req.type==='reply') prompts.push(req.other.id);
  });
  assert.deepEqual(prompts,[q.id]);
  assert.equal(q.hp,q.max);
  assert.equal(r.hp,r.max-1);
});

test('闪电可绕回本人，后放先判且本阶段只判一次，其他延时锦囊仍会结算',()=>{
  const g=setup(),[p,q]=g.players;
  const lightning=card('落雷'),siege=card('围城');
  p.delays=[siege,lightning];
  q.delays=[card('落雷')];
  for (const t of g.players.slice(2)) t.resting=true;
  const red=()=>({...card('闪'),suit:'♥'});
  g.pile=[red(),red(),red(),red(),red()];
  exhaust(g.turn(p));
  assert.deepEqual(p.delays,[lightning]);
  assert.equal(p.hand.length,2);
  assert.equal(g.pile.length,1);
  assert.ok(g.discard.includes(siege) && !g.discard.includes(lightning));
});

test('闪电被无懈可击抵消也会绕回，若有下一位合规角色则优先传给该角色',()=>{
  for (const pass of [false,true]) {
    const g=setup(),[p,q,r]=g.players;
    const lightning=card('落雷');
    p.hand=[card('驳令')];
    q.delays=[card('落雷')];
    for (const t of g.players.slice(2)) t.resting=true;
    if (pass) r.resting=false;
    const before=g.pile.length;
    exhaust(g.resolveDelay(p,lightning),reply);
    assert.equal(g.pile.length,before);
    assert.deepEqual((pass?r:p).delays,[lightning]);
    assert.ok(!g.discard.includes(lightning));
  }
});

test('借刀杀人指定首个目标，方天画戟可追加两个角色，也能放弃追加',()=>{
  for (const add of [true,false]) {
    const g=setup(),[p,q,r,s,t,u]=g.players;
    const trick=card('借势'),slash=card('攻');
    p.hand=[trick]; q.hand=[slash]; q.gear=[card('方天画戟')]; u.resting=true;
    let prompted=0;
    exhaust(g.play(p,trick,[q,r]),req=>{
      if (req.type==='reply') return slash;
      if (req.type!=='multi') return;
      prompted++;
      assert.equal(req.title,'借刀杀人');
      assert.ok(req.p===q && req.optional && req.count===2);
      assert.ok([q,r,u].every(x=>!req.options.includes(x)));
      return add?[s,t]:null;
    });
    assert.equal(prompted,1);
    assert.equal(r.hp,r.max-1);
    for (const extra of [s,t]) assert.equal(extra.hp,extra.max-Number(add));
    assert.equal(q.gear.length,1);
    assert.equal(g.discard.filter(c=>c===slash).length,1);
  }
});

test('青龙偃月刀的追杀保留原目标，电气雷杀可追加攻击范围内一人',()=>{
  const g=setup(),[p,q,r,,far]=g.players;
  p.skills=['电气'];
  p.gear=[card('青龙偃月刀')];
  const slash=card('攻'),thunder=card('雷攻');
  p.hand=[slash,thunder];q.hand=[card('闪')];
  exhaust(g.play(p,slash,[q]),req=>{
    if (req.type==='reply') return reply(req);
    if (req.type!=='multi') return;
    assert.equal(req.title,'青龙偃月刀');
    assert.equal(req.count,1);
    assert.ok(!req.options.includes(q) && !req.options.includes(far));
    return [r];
  });
  for(const target of [q,r]) assert.equal(target.hp,target.max-1);
  assert.equal(g.attacks,1);
});
