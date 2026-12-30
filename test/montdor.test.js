'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,bot,cards}=require('../src/js/game');

const card=(name='闪',rank='8')=>({name,rank,suit:'♦'});
function table(n=0) {
  const g=new Game({general:'夏洛特·蒙多尔',role:'主',random:()=>.32});
  for (const t of g.players) {
    t.hand=[];
    if (t.id) { t.skills=[]; t.hp=t.max=4; }
  }
  g.lord.books=Array.from({length:n},()=>card());
  g.pile=Array.from({length:20},()=>card());
  g.phase='出牌';
  return g;
}
function run(stream,answer=r=>r.suggested) {
  let item=stream.next();
  while (!item.done) item=stream.next(item.value.type==='event' ? null : answer(item.value));
  return item.value;
}
function write(g,name,targets=[]) {
  run(g.activate(g.lord,'文书',g.lord),r=>{
    if (r.type==='multi') return targets;
    if (r.type==='reply') return null;
    if (r.options.includes('移去两张书')) return '移去两张书';
    const card=r.options.find(c=>c.name===name);
    assert.ok(card?.writing,name);
    return card;
  });
}
test('蒙多尔普通身份起始三血，船长四血',()=>{
  for (const role of ['主','忠','反','内']) {
    const {players:[p]}=new Game({general:'夏洛特·蒙多尔',role,random:()=>.32});
    const hp=role==='主' ? 4 : 3;
    assert.deepEqual([p.hp,p.max],[hp,hp]);
  }
});
test('蒙多尔进入异世之旅，书室限一次，赢了可以翻面、放弃或被佛陀阻止',()=>{
  for (const rule of ['发动','放弃','佛陀']) {
    const g=table(),[p,t]=g.players;
    assert.deepEqual([p.alias,p.pack,p.baseHp,p.faction,p.skills],['文书官','异世之旅',3,'贼',['书室','文书']]);
    p.hand=[card('闪','2'),card()];
    g.pile.push(card('闪','K'),card('攻','Q'));
    if (rule==='佛陀') t.skills=['佛陀'];
    assert.deepEqual(g.skillTargets(p,'书室'),g.players.slice(1));
    run(g.activate(p,'书室',t),r=>{
      if (r.optional) return rule==='放弃' ? null : '发动';
      assert.equal(r.title,'书室');
      assert.equal(p.hand.length,2);
      assert.equal(r.p,t);
      assert.equal(t.hand[0].rank,'Q');
      assert.match(r.reason,/K/);
      return r.options[0];
    });
    assert.equal(t.faceDown,rule==='发动');
    assert.equal(g.discard.length,2);
    assert.deepEqual(g.skillTargets(p,'书室'),[]);
    assert.equal(p.books.length,0);
  }
});
test('书室输或平点时只明置自己的拼点牌，不再选择对方的其他牌',()=>{
  for (const rank of ['7','8']) {
    const g=table(),[p,t]=g.players;
    const mine=card('攻',rank),theirs=card(),other=card('毒'),armor=card('白银狮子');
    g.pile.push(mine,other);
    t.hand=[theirs];
    t.gear=[armor];
    t.hp=2;
    run(g.activate(p,'书室',t),r=>{
      if (r.title==='摸到毒') return null;
      assert.equal(r.title,'书室');
      assert.ok(!r.optional && r.type!=='take');
      return r.options[0];
    });
    assert.deepEqual(p.books,[mine]);
    assert.ok(g.players.every(viewer=>!g.isHidden(mine,viewer)));
    assert.deepEqual(g.discard,[theirs]);
    assert.deepEqual(t.hand,[other]);
    assert.deepEqual(t.gear,[armor]);
    assert.equal(t.hp,2);
    assert.ok(!g.disarmLost && !t.faceDown && !g.canWrite(p));
    assert.ok(g.phaseUsed.has('书室'));
  }
});
test('书室从牌堆顶翻毒不扣体力，明书和文书的暗书可一起移去',()=>{
  const g=table(),[p,t]=g.players;
  const poison=card('毒','2'),hidden=card('攻'),theirs=card();
  p.hand=[hidden];
  g.pile.push(poison,card());
  t.hand=[theirs];
  run(g.activate(p,'书室',t),r=>r.options[0]);
  assert.equal(p.hp,p.max);
  assert.deepEqual(p.books,[poison]);
  run(g.activate(p,'文书',p),()=>[hidden]);
  assert.deepEqual(p.books,[poison,hidden]);
  assert.ok(g.players.every(viewer=>!g.isHidden(poison,viewer) && g.isHidden(hidden,viewer)));
  assert.ok(g.canWrite(p));
  write(g,'整军');
  assert.equal(p.hp,p.max);
  assert.deepEqual(p.books,[]);
  assert.deepEqual(g.discard,[theirs,poison,hidden]);
  assert.ok(g.discard.every(c=>!g.isHidden(c)));
});
test('书室对方公开从手牌拼毒时仅对方失去体力',()=>{
  const g=table(),[p,t]=g.players;
  const poison=card('毒','K'),book=card('攻','Q');
  t.hand=[poison];
  g.pile.push(book,card());
  run(g.activate(p,'书室',t),r=>r.options[0]);
  assert.deepEqual([p.hp,t.hp,p.books,g.discard],[p.max,3,[book],[poison]]);
});

test('书室双方空手时人机可发动，先摸后翻，若无牌可翻则结束',()=>{
  const g=table(),[p,t]=g.players;
  t.support=-5;
  assert.deepEqual(bot(g,{type:'play',p}),{skill:'书室',target:t});
  const last=card();
  g.pile=[last];
  run(g.activate(p,'书室',t),()=>assert.fail('无牌不拼点'));
  assert.deepEqual(t.hand,[last]);
  assert.ok(g.phaseUsed.has('书室'));
  assert.equal(p.books.length,0);
});

test('书室目标将唯一的毒转交后无法拼点，翻开的牌弃置且不成为书',()=>{
  const g=table(),[p,t,u]=g.players;
  const poison=card('毒'),top=card('攻');
  g.pile.push(top,poison);
  run(g.activate(p,'书室',t),r=>{
    assert.equal(r.title,'摸到毒');
    return u;
  });
  assert.deepEqual([t.hand,u.hand,p.books,g.discard],[[],[poison],[],[top]]);
  assert.ok(g.phaseUsed.has('书室'));
});

test('寂静中的书室仅对静组展示拼点牌和所得的书',()=>{
  const g=table(),[viewer,p,t]=g.players;
  p.skills=['书室','文书'];
  g.active=p;
  g.silence={owner:t,group:[p,t]};
  const mine=card('毒','2');
  g.pile.push(mine,card());
  run(g.activate(p,'书室',t),r=>r.options[0]);
  assert.equal(p.hp,4);
  assert.deepEqual(p.books,[mine]);
  assert.ok(g.isHidden(mine,viewer) && !g.isHidden(mine,p) && !g.isHidden(mine,t));
  assert.ok(g.log.every(e=>!e.text.includes('毒')));
});
test('文书每阶段只能放一次，至多三张，暗放毒不扣血，移除时正面向上，阶段和回合次数独立',()=>{
  const g=table(),p=g.lord;
  const poison=card('毒'),other=card('攻');
  p.hand=[poison,other,card(),card()];
  run(g.activate(p,'文书',p),r=>{
    assert.deepEqual([r.min,r.count],[1,3]);
    return [poison,other];
  });
  assert.equal(g.bookLimit(p),0);
  assert.ok(p.books.every(c=>g.players.every(t=>g.isHidden(c,t))));
  assert.equal(p.hp,p.max);
  assert.ok(!g.log.some(e=>e.text.includes('毒')));
  assert.equal(g.canWrite(p),true);
  write(g,'整军');
  assert.equal(p.hp,p.max);
  assert.deepEqual(g.discard,[poison,other]);
  assert.ok(g.discard.every(c=>!g.isHidden(c)));
  assert.ok(g.log.some(e=>e.text.includes('毒')));
  assert.equal(p.hand.length,4);
  assert.deepEqual(g.skillTargets(p,'文书'),[]);
  const extra=g.playPhase(p);
  assert.equal(extra.next().value.type,'play');
  assert.equal(g.bookLimit(p),3);
  assert.ok(p.writingUsed);
  assert.equal(g.writingCards(p,'闪').length,0);
});
test('书室一次火伤只弃一本，没有书时翻面角色仍可各自选择复原',()=>{
  const g=table(2),[p,a,b,c]=g.players;
  a.faceDown=b.faceDown=true;
  a.linked=c.linked=true;
  for (const t of [a,b,c]) t.delays=[card('围城')];
  run(g.damage(p,null,2,'火'),r=>r.p===a ? '发动' : null);
  assert.equal(p.books.length,1);
  assert.deepEqual([a.faceDown,a.linked,b.faceDown,c.linked],[false,false,true,true]);
  assert.deepEqual([a,b,c].map(t=>t.delays.length),[0,1,1]);
  run(g.damage(p,null,1,'普通'),()=>assert.fail());
  assert.equal(p.books.length,1);
  p.hp=p.max;
  run(g.damage(p,null,1,'火'),()=>null);
  assert.equal(p.books.length,0);
  assert.equal(b.faceDown,true);
  a.faceDown=true;
  const asked=[];
  run(g.damage(p,null,1,'火'),r=>{
    assert.equal(r.title,'书室');
    asked.push(r.p);
    return r.p===b ? '发动' : null;
  });
  assert.deepEqual(asked,[a,b]);
  assert.deepEqual([a.faceDown,b.faceDown,c.linked],[true,false,true]);
  assert.deepEqual([a,b,c].map(t=>t.delays.length),[0,0,1]);
  assert.equal(g.discard.length,4);
  assert.ok(!g.log.some(e=>e.text.includes('移去 0 张')));
});
test('文书重复先受火伤，即使用完最后两本书也能复原，再结算虚拟牌',()=>{
  for (const remain of [0,1]) {
    const g=table(4+remain),[p,t]=g.players;
    write(g,'整军');
    assert.equal(p.hp,p.max);
    g.resetTurn();
    t.faceDown=true;
    run(g.activate(p,'文书',p),r=>{
      if (r.title==='书室') {
        assert.equal(p.hp,p.max-1);
        assert.equal(p.hand.length,2);
        return '发动';
      }
      return r.options.find(c=>c.name==='整军') || '移去两张书';
    });
    assert.equal(t.faceDown,false);
    assert.deepEqual([p.hp,p.books.length,p.hand.length],[p.max-1,0,4]);
    assert.deepEqual([...p.writtenNames],['整军']);
  }
});
test('文书响应遵循出杀、闪、无懈和濒死时机，每名角色的回合共用一次，虚拟桃不受实体桃耗尽影响',()=>{
  const g=table(10),[p,t]=g.players;
  g.active=t;
  for (const need of ['攻','闪','驳令']) {
    g.resetTurn();
    const result=run(g.reply(p,need,'请求响应',t),r=>r.options.find(c=>c.writing && c.name===need));
    assert.equal(result.name,need);
    assert.equal(run(g.reply(p,'闪','不可响应',t),()=>assert.fail()),false);
  }
  g.resetTurn();
  g.peachesChanged=true;
  t.hp=0;
  run(g.dying(t,null),r=>{
    assert.deepEqual(r.options.map(c=>c.name),['药']);
    return r.options[0];
  });
  assert.equal(t.hp,1);
  g.resetTurn();
  p.hp=0;
  run(g.dying(p,null),r=>r.options.find(c=>c.name==='酒'));
  assert.equal(p.hp,1);
  assert.equal(g.discard.length,10);
  assert.ok(g.discard.every(c=>!c.writing));
});
test('文书不绕过用牌时机、目标和次数，取消选人不扣书',()=>{
  const g=table(4),[p,t]=g.players;
  const names=()=>g.writingCards(p).map(c=>c.name);
  assert.ok(!['毒','闪','驳令','药'].some(c=>names().includes(c)));
  assert.ok(Object.keys(cards).filter(c=>cards[c].slot).every(c=>names().includes(c)));
  assert.ok(!g.plan(p,g.writingCards(p).find(c=>c.name==='攻')).targets.includes(g.players[3]));
  run(g.activate(p,'文书',p),r=>r.type==='multi' ? null : r.options.find(c=>c.name==='攻'));
  assert.deepEqual([p.books.length,p.writtenNames.size,p.writingUsed],[4,0,false]);
  write(g,'炎攻',[t]);
  assert.equal(t.hp,3);
  assert.equal(g.attacks,1);
  g.resetTurn();
  g.attacks=1;
  assert.ok(!names().includes('雷攻'));
});
test('文书装备和延时锦囊在场有效，移出后不进入手牌、牌堆或弃牌堆',()=>{
  const g=table(6),[p,t]=g.players;
  write(g,'藤甲');
  assert.equal(p.gear[0].name,'藤甲');
  run(g.strike(t,p,'攻',1,card('攻')));
  assert.equal(p.hp,p.max);
  run(g.take(t,p,'夺粮'),r=>r.visible[0]);
  assert.equal(p.gear.length+t.hand.length,0);
  g.resetTurn();
  write(g,'围城',[t]);
  assert.equal(t.delays.length,1);
  g.resetTurn();
  run(g.resolveDelay(t,t.delays.shift()),()=>null);
  assert.equal(g.skipPlay,true);
  g.resetTurn();
  write(g,'白银狮子');
  run(g.drop(p,p.gear.slice()));
  assert.ok([...g.discard,...g.pile].every(c=>!c.writing));
});
test('文书人机可将毒背置并优先使用未记录的牌',()=>{
  const g=table(),p=g.lord;
  p.hand=[card('毒'),card('攻'),card('药')];
  for(let i=0;i<2;i++) {
    const action=bot(g,{type:'play',p});
    assert.equal(action.skill,'文书');
    run(g.activate(p,action.skill,action.target),r=>bot(g,r));
  }
  assert.ok(p.writtenNames.has('整军'));
  assert.equal(p.hp,p.max);
});

test('文书重复牌名失去最后一点体力，先插入濒死，未救活不再结算虚拟牌',()=>{
  const g=table(3),p=g.lord;
  p.hp=1;
  p.writtenNames.add('整军');
  write(g,'整军');
  assert.equal(p.alive,false);
  assert.equal(g.discard.length,3);
  assert.equal(g.pile.length,20);
  assert.ok(g.discard.every(c=>!c.writing && !g.isHidden(c)));
});

test('书室只能对静组内角色拼点，暗置文书的牌名不泄露给组外观察者',()=>{
  const g=table(),[viewer,p,t]=g.players;
  p.skills=['书室','文书'];
  p.books=[card(),card()];
  p.writtenNames.clear();
  g.active=p;
  g.silence={owner:t,group:[p,t]};
  viewer.hand=[card()]; t.hand=[card()]; p.hand=[card()];
  assert.deepEqual(g.skillTargets(p,'书室'),[t]);
  const c=g.writingCards(p).find(c=>c.name==='藤甲');
  run(g.useVirtual(p,c));
  assert.ok(p.hiddenWriting.has('藤甲'));
  assert.ok(g.isHidden(c,viewer));
  assert.ok(!g.isHidden(c,t));
  assert.ok(g.log.every(e=>!e.text.includes('藤甲')));
});

test('人机可以用文书收掉空手残血敌人，跳过距离更近的友方',()=>{
  const g=table(2),[p,ally,t]=g.players;
  ally.support=3;
  ally.hp=t.hp=1;
  t.support=-4;
  const action=bot(g,{type:'play',p});
  assert.equal(action.skill,'文书');
  run(g.activate(p,action.skill,p),r=>bot(g,r));
  assert.ok(p.writtenNames.has('单挑'));
  assert.equal(t.alive,false);
  assert.equal(ally.hp,1);
});

test('文书人机有四张书时停止囤书，玩家仍可放三张',()=>{
  const g=table(4),p=g.lord;
  p.hand=[card('攻'),card('攻'),card('攻')];
  p.writingUsed=true;
  assert.equal(g.bookLimit(p),3);
  assert.equal(bot(g,{type:'play',p}).card,p.hand[0]);
});

test('文书人机避免重复牌名导致致命火伤或唤醒翻面的敌人',()=>{
  for (const danger of ['藤甲','翻面','连环']) {
    const g=table(4),[p,t,ally]=g.players;
    t.hp=1;
    p.writtenNames=new Set(Object.keys(cards));
    if (danger==='藤甲') { p.hp=2; p.gear=[card('藤甲')]; }
    if (danger==='翻面') t.faceDown=true;
    if (danger==='连环') { p.linked=ally.linked=true; ally.support=3; }
    assert.equal(bot(g,{type:'play',p}),null);
    assert.equal(bot(g,{type:'reply',need:'闪',p,other:t,options:g.writingCards(p,'闪')}),null);
  }
});
