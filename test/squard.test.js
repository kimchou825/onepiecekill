'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,bot,generals}=require('../src/js/game');
const general='斯库亚德';
const card=(name='攻')=>({name,suit:'♥',rank:'7'});

function table() {
  const g=new Game({general,role:'忠',random:()=>.42});
  for(const t of g.players) {
    t.hand=[];
    if(t.id) {
      t.skills=[];
      t.tags=[];
      t.hp=t.max=4;
    }
  }
  g.active=g.players[1];
  g.phase='出牌';
  g.pile=Array.from({length:30},()=>card());
  return [g,...g.players];
}
function run(stream,answer=()=>null) {
  let s=stream.next(),n=0;
  while(!s.done) {
    assert.ok(++n<300,'结算未结束');
    s=stream.next(s.value.type==='event' ? null : answer(s.value));
  }
  return s.value;
}

test('斯库亚德属于答案回答，白胡子可以用父爱救援',()=>{
  const [g,p]=table();
  assert.deepEqual([p.name,p.alias,p.pack,p.faction,p.hp,p.max,p.rarity,p.ability],
    [general,'大涡蜘蛛','答案回答','贼',4,4,'稀有','斩']);
  assert.deepEqual(p.tags,['大涡蜘蛛海贼团','白胡子海贼团旗下','人类']);
  assert.deepEqual(p.skills,['蒙士','悔意']);
  assert.deepEqual(p.derived,['奋起']);
  g.lord.skills=['父爱'];
  p.hp=0;
  run(g.dying(p,null),r=>r.options[0]);
  assert.equal(p.hp,1);
});

test('蒙士只在其他角色的出牌阶段开放，取消不计次，交牌者可以指定自己',()=>{
  const [g,p,a,b]=table();
  const gift=card();
  a.hand=[gift];
  p.hand=[card('药')];
  assert.deepEqual(g.skillTargets(p,'蒙士'),[]);
  assert.deepEqual(g.skillTargets(b,'蒙士'),[]);
  g.phase='摸牌';
  assert.deepEqual(g.skillTargets(a,'蒙士'),[]);
  g.phase='出牌';
  p.resting=true;
  assert.deepEqual(g.skillTargets(a,'蒙士'),[]);
  p.resting=false;
  assert.deepEqual(g.skillTargets(a,'蒙士'),[p]);
  run(g.activate(a,'蒙士',p));
  assert.ok(!g.phaseUsed.has('蒙士'));
  assert.deepEqual(a.hand,[gift]);
  const picks=[];
  g.attacks=1;
  run(g.activate(a,'蒙士',p),r=>{
    picks.push(r.p);
    if(r.options[0].hand) {
      assert.ok(!r.options.includes(p) && r.options.includes(a) && !r.options.includes(b));
      return a;
    }
    assert.ok(r.options.includes(gift));
    return gift;
  });
  assert.deepEqual(picks,[a,a,p]);
  assert.ok(g.discard.includes(gift));
  assert.deepEqual([p.hand.length,a.hand.length,a.hp,g.attacks,p.misledDamage],[2,1,3,1,true]);
  assert.deepEqual(g.skillTargets(a,'蒙士'),[]);
  run(g.playPhase(a));
  assert.deepEqual(g.skillTargets(a,'蒙士'),[p]);
  g.active=p;
  assert.deepEqual(g.skillTargets(p,'蒙士'),[]);
});

test('双方均可选择装备，指定目标后弃武器不使已选目标失效',()=>{
  const [g,p,a,b]=table();
  const equipment=card('八卦阵'),weapon=card('古锭刀');
  a.gear=[equipment];
  p.gear=[weapon];
  run(g.activate(a,'蒙士',p),r=>r.options[0].hand ? b : r.p===p ? weapon : equipment);
  assert.ok(p.hand.includes(equipment));
  assert.ok(g.discard.includes(weapon));
  assert.equal(b.hp,3);
  assert.equal(a.gear.length+p.gear.length,0);
});

test('蒙士无视赠牌人的攻击范围，尊重斯库亚德的范围、藏孤、休整和明暗防具',()=>{
  const [g,p,a,b,c]=table(),t=g.players[7];
  c.hand=[card()];
  g.active=c;
  t.resting=true;
  a.gear=[card('藤甲')];
  assert.deepEqual(g.skillTargets(c,'蒙士'),[p]);
  g.concealed.set(a.gear[0],[a]);
  assert.deepEqual(g.misledTargets(p,c),[a]);
  run(g.activate(c,'蒙士',p),r=>r.options[0]);
  assert.deepEqual([a.hp,c.hand.length,p.hand.length,!!p.misledDamage],[4,0,0,false]);
  g.guard={owner:b,target:a};
  assert.deepEqual(g.misledTargets(p,c),[]);
});

test('蒙士被闪抵消不摸牌，藏子防伤仍各摸一张，均不解锁悔意',()=>{
  for(const dodge of [true,false]) {
    const [g,p,a]=table(),t=g.players[7];
    if(dodge) t.hand=[card('闪')];
    else t.skills=['藏子'];
    a.hand=[card()];
    run(g.activate(a,'蒙士',p),r=>r.type==='take' ? bot(g,r) : r.options[0].hand ? t : r.options[0]);
    assert.equal(t.hp,4);
    assert.equal(t.timeMarks,Number(!dodge));
    assert.equal(a.hand.length,Number(!dodge));
    assert.equal(g.log.filter(e=>e.text.includes('因【蒙士】') && e.text.includes('摸了')).length,dodge ? 0 : 2);
    run(g.offerRemorse(p),()=>assert.fail('未造成伤害'));
  }
});

test('悔意只认蒙士实际伤害，可推迟到下一回合，换技后全场失去蒙士入口',()=>{
  const [g,p,a]=table();
  run(g.damage(a,p,1,'普通',{slash:'攻'}));
  run(g.offerRemorse(p),()=>assert.fail('普通杀不能解锁'));
  a.hand=[card()];
  run(g.activate(a,'蒙士',p),r=>r.options[0].hand ? a : r.options[0]);
  assert.equal(p.misledDamage,true);
  p.faceDown=true;
  run(g.turn(p),()=>assert.fail('跳过的回合'));
  let times=0;
  const decide=r=>{
    if(r.title==='悔意') {
      assert.equal(g.phase,'准备');
      return ++times===2 ? '发动' : null;
    }
    if(r.type==='discard') return r.p.hand.slice(0,r.count);
  };
  run(g.turn(p),decide);
  assert.ok(p.skills.includes('蒙士'));
  run(g.turn(p),decide);
  assert.deepEqual(p.skills,['悔意','奋起']);
  assert.ok(generals.find(h=>h.name===general).skills.includes('蒙士'));
  assert.equal(g.sharedOwner(a,'蒙士'),undefined);
  run(g.turn(p),decide);
  assert.equal(times,2);
});

test('奋起先失去体力再加伤，连环与转移均不重复扣血或增伤',()=>{
  const [g,p,a,b]=table();
  p.skills=['悔意','奋起'];
  a.linked=b.linked=true;
  run(g.damage(a,p,1,'火'));
  assert.deepEqual([p.hp,a.hp,b.hp],[3,2,2]);
  run(g.damage(b,p,1,'普通',{transferred:true}));
  assert.deepEqual([p.hp,b.hp],[3,1]);
  a.gear=[card('白银狮子')];
  run(g.damage(a,p));
  assert.deepEqual([p.hp,a.hp],[2,1]);
});
test('奋起导致自身濒死，救活或阵亡后对局未结束都继续加伤',()=>{
  for(const rescue of [true,false]) {
    const [g,p,a]=table();
    p.skills=['悔意','奋起'];
    p.hp=1;
    if(rescue) p.hand=[card('药')];
    run(g.damage(a,p),r=>r.options[0]);
    assert.equal(p.alive,rescue);
    assert.equal(g.winner,null);
    assert.equal(a.hp,2);
  }
});
test('人机可发动蒙士，按自己的敌友关系选择攻击目标',()=>{
  const [g,p,a]=table(),t=g.players[7];
  a.role='忠';
  t.support=-4;
  a.hand=[card('单挑')];
  const action=bot(g,{type:'play',p:a});
  assert.equal(action.skill,'蒙士');
  run(g.activate(a,action.skill,action.target),r=>bot(g,r));
  assert.equal(t.hp,3);
  assert.equal(a.hp,4);
});

test('奋起使船长阵亡导致对局结束时，不再结算伤害',()=>{
  const g=new Game({general,role:'主',random:()=>.42});
  for(const t of g.players) {
    t.hand=[];
    t.skills=[];
  }
  const [p,target]=g.players;
  p.skills=['悔意','奋起'];
  p.hp=1;
  const before=target.hp;
  run(g.damage(target,p));
  assert.ok(g.winner);
  assert.equal(p.alive,false);
  assert.equal(target.hp,before);
});
