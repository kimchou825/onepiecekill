'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,bot}=require('../src/js/game');

const card=name=>({name,suit:'♣',rank:'7'});
function table(ability='特',role='忠') {
  const g=new Game({general:'宾兹',role,random:()=>.42});
  const [p,q]=g.players;
  for (const t of g.players) {
    t.hand=[];
    if (t===p) continue;
    t.skills=[];
    t.hp=t.max=4;
    t.armor=0;
  }
  q.ability=ability;
  g.active=q;
  g.phase='出牌';
  return [g,...g.players];
}
function run(gen,answer=()=>null) {
  let step=gen.next();
  while (!step.done) step=gen.next(step.value.type==='event' ? undefined : answer(step.value));
  return step.value;
}

for (const [ability,normal] of [['射',0],['斩',2],['特',1]]) {
  test('茂盛对“'+ability+'”角色仅区分普通杀，雷杀免疫，火杀仅火伤加一，刺杀和决斗照常',()=>{
    for (const [name,loss] of [['攻',normal],['雷攻',0],['炎攻',2],['刺攻',1],['单挑',1]]) {
      const [g,p,q]=table(ability);
      const c=card(name);
      q.hand=[c];
      assert.ok(g.plan(q,c).targets.includes(p));
      run(g.play(q,c,[p]));
      assert.deepEqual([p.hp,g.attacks,g.hurtThisTurn.has(p),g.dealtThisTurn.has(q)],
        [3-loss,Number(name!=='单挑'),loss>0,loss>0],name);
      assert.deepEqual(g.discard,[c]);
    }
  });
}

test('茂盛特效区分自身免疫、火伤、斩系普通杀和其他实际扣血',()=>{
  for (const [element,slash,armor,kind,growth] of [
    ['雷','雷攻',0,'status','guard'],
    ['火','炎攻',1,'loss','fire'],
    ['普通','攻',0,'loss','slash'],
    ['普通','刺攻',0,'loss','hit']
  ]) {
    const [g,p,q]=table('斩');
    p.armor=armor;
    const events=[...g.damage(p,q,1,element,{slash})].filter(e=>e.cue?.growth);
    assert.deepEqual(events.map(e=>[e.focus.id,e.cue.kind,e.cue.growth]),[[p.id,kind,growth]],slash);
  }
});

test('其他技能免疫、护甲完全抵消、茂盛被封及体力流失均不触发茂盛特效',()=>{
  const [g,p,,r]=table();
  p.skills=[...p.skills,'橡胶'];
  p.armor=2;
  r.skills=['坦克'];
  for (const stream of [g.damage(p,null,1,'雷'),g.damage(p,null,1,'火'),g.damage(p,r),g.loseHp(p,1,'毒')]) {
    for (const event of stream) assert.equal(event.cue?.growth,undefined);
  }
  assert.deepEqual([p.hp,p.armor],[1,0]);
});

test('普通杀仅转化伤害属性时仍按射斩结算，转为雷伤时免疫优先',()=>{
  for (const [ability,skill,loss] of [['射','黑枪',0],['斩','黑枪',2],['斩','电气',0]]) {
    const [g,p,q]=table(ability);
    q.skills=[skill];
    q.hand=[card('攻')];
    run(g.play(q,q.hand[0],[p]));
    assert.equal(p.hp,3-loss);
  }
});

test('茂盛按结算牌名判断，桃视为普通杀时看射斩，羽扇转火杀后只结算火焰增伤',()=>{
  for (const [ability,normal] of [['射',0],['斩',2]]) {
    for (const fire of [true,false]) {
      const [g,p,q]=table(ability);
      g.peachesChanged=true;
      q.gear=[card('朱雀羽扇')];
      q.hand=[card('药')];
      run(g.play(q,q.hand[0],[p]),req=>fire && req.title==='朱雀羽扇' ? '发动' : null);
      assert.equal(p.hp,3-(fire ? 2 : normal));
    }
  }
});

test('借刀杀人按持刀者的能力判断茂盛，青釭剑无视防具但不无视锁定技',()=>{
  for (const [ability,borrower,loss] of [['射','斩',0],['斩','射',2]]) {
    const [g,p,q,r]=table(ability);
    g.active=r;
    r.ability=borrower;
    r.hand=[card('借势')];
    q.gear=[card('青釭剑')];
    q.hand=[card('攻')];
    p.gear=[card('藤甲')];
    run(g.play(r,r.hand[0],[q,p]),req=>req.type==='reply' ? req.options[0] : null);
    assert.deepEqual([p.hp,q.hand.length,q.gear.length],[3-loss,0,1]);
  }
});

test('茂盛按最终伤害属性判断，电气转雷免疫，黑枪转属性和体力流失照常',()=>{
  const [g,p,q]=table();
  p.armor=1;
  p.mirror=true;
  run(g.damage(p,null,3,'雷',{trick:true}));
  q.skills=['电气'];
  q.hand=[card('攻')];
  run(g.play(q,q.hand[0],[p]));
  assert.deepEqual([p.hp,p.armor,p.mirror,g.hurtThisTurn.has(p)],[3,1,true,false]);
  q.skills=['黑枪'];
  run(g.damage(p,q,1,'普通',{slash:'攻'}));
  assert.deepEqual([p.hp,p.armor,p.mirror],[3,0,false]);
  run(g.loseHp(p,1,'毒'));
  assert.equal(p.hp,2);
});

test('茂盛免疫传导来的火焰及无名属性伤害，保留横置，不妨碍其他横置角色结算',()=>{
  for (const nature of ['火','属性']) {
    const [g,p,q,r,s]=table();
    p.linked=r.linked=s.linked=true;
    run(g.damage(r,q,1,nature));
    assert.deepEqual([p.hp,p.linked,r.hp,r.linked,s.hp,s.linked],[3,true,3,false,3,false]);
    assert.equal(g.hurtThisTurn.has(p),false);
  }
});

test('茂盛对直接火焰伤害加一并按增加后的伤害传导，转移与改目标不视为传导',()=>{
  const [g,p,q,r]=table('射');
  p.linked=r.linked=true;
  run(g.damage(p,q,1,'火',{trick:true}));
  assert.deepEqual([p.hp,p.linked,r.hp,r.linked],[1,false,2,false]);
  for (const options of [{transferred:true},{redirected:true},{splash:true}]) {
    const [game,target,source]=table();
    run(game.damage(target,source,1,'普通',options));
    assert.equal(target.hp,2);
  }
});

test('茂盛的火伤加成与藤甲叠加，白银狮子最后限伤，无视防具不移除茂盛',()=>{
  for (const [gear,ignore,loss] of [['藤甲',false,3],['白银狮子',false,1],['白银狮子',true,2]]) {
    const [g,p]=table();
    p.gear=[card(gear)];
    run(g.damage(p,null,1,'火',{ignore}));
    assert.deepEqual([p.hp,p.alive],[3-loss,loss<3]);
  }
});

test('手术替换伤害先于茂盛，坦克远距、暗水命中前可使茂盛失效',()=>{
  const [g,p,q,r]=table('斩');
  q.skills=['手术'];
  g.room=p;
  run(g.damage(p,q,1,'雷',{slash:'雷攻'}));
  assert.deepEqual([p.hp,p.slaughterMarks],[3,1]);
  r.skills=['坦克'];
  run(g.damage(p,r,1,'雷'));
  assert.equal(p.hp,2);
  assert.ok(p.skills.includes('茂盛'));
  q.skills=['暗水'];
  q.ability='特';
  q.hand=[card('雷攻')];
  run(g.play(q,q.hand[0],[p]));
  assert.deepEqual([p.hp,p.skills],[1,[]]);
  g.resetTurn();
  run(g.damage(p,null,1,'雷'));
  assert.equal(p.hp,1);
});

test('射系人机仅有宾兹可攻击时，普通杀和雷杀不喝酒，刺杀和火杀可喝酒',()=>{
  for (const name of ['攻','雷攻','刺攻','炎攻']) {
    const [g,,q]=table('射','主');
    q.role='反';
    for (const t of g.players.slice(2)) t.alive=false;
    q.hand=[card('酒'),card(name)];
    const action=bot(g,{type:'play',p:q});
    assert.equal(action?.card?.name,['攻','雷攻'].includes(name)?undefined:'酒',name);
  }
});

test('人机避开茂盛能免疫的杀，宾兹保留闪应对有伤害的杀',()=>{
  for (const [ability,name,immune] of [['射','攻',true],['斩','雷攻',true],['射','炎攻',false],['射','刺攻',false],['斩','攻',false]]) {
    const [g,p,q]=table(ability,'主');
    q.role='反';
    for (const t of g.players.slice(2)) t.alive=false;
    q.hand=[card(name)];
    p.hand=[card('闪')];
    const action=bot(g,{type:'play',p:q});
    if (immune) assert.ok(!action);
    else assert.deepEqual(action.targets,[p]);
    run(g.play(q,q.hand[0],[p]),req=>bot(g,req));
    assert.deepEqual([p.hp,p.hand.length],[p.max,Number(immune)]);
  }
});
