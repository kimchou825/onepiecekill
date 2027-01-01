'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,bot}=require('../src/js/game');

const general='安普里奥·伊万科夫';
const card=(name='闪',suit='♠')=>({name,suit,rank:'7'});
function table() {
  const g=new Game({general,role:'主',random:()=>.42});
  for (const p of g.players) {
    p.hand=[];
    if (!p.id) continue;
    p.skills=[];
    p.gender=p.id===2 ? '女' : '男';
    p.hp=p.max=4;
    p.armor=0;
  }
  g.active=g.players[0];
  g.phase='出牌';
  g.room=null;
  g.pile=Array.from({length:24},()=>card());
  return [g,...g.players];
}
function run(stream,answer=()=>null,events) {
  const prompts=[];
  let step=stream.next();
  while (!step.done) {
    const r=step.value;
    if (r.type!=='event') prompts.push(r);
    else if (r.cue) events?.push(r);
    step=stream.next(r.type==='event' ? undefined : answer(r));
  }
  return prompts;
}
const activate=r=>r.title==='激素' ? '发动' : null;

function transformations(stream,answer=activate) {
  const events=[];
  run(stream,answer,events);
  return events.filter(({cue})=>cue.kind==='status' && cue.label==='激素')
    .map(({focus,cue})=>[focus.id,cue]);
}

test('激素变性动画区分施术者和变性者，携带变化前后的性别',()=>{
  const [g,p,m,f,other]=table();
  const cue=(injector,before,gender)=>({kind:'status',label:'激素',skill:'激素',injector,before,gender});
  assert.deepEqual(transformations(g.playPhase(p),r=>r.title==='激素'?'女':null),
    [[p.id,cue(p.id,'人妖','女')]]);
  other.skills=['激素'];
  g.pile.push(card('攻','♥'));
  assert.deepEqual(transformations(g.damage(m,other)),[[m.id,cue(other.id,'男','女')]]);
  g.resetTurn();
  assert.deepEqual(transformations(g.damage(other,f)),[[f.id,cue(other.id,'女','男')]]);
});

test('激素保持原性别、放弃、免疫、移动女装和获得炼均不播放变性动画',()=>{
  const [g,p,m]=table();
  assert.deepEqual(transformations(g.changeGender(p,p.gender)),[]);
  assert.deepEqual(transformations(g.offerHormones(p,m),()=>null),[]);
  g.pile.push(card('女装'),card('攻','♥'),card());
  assert.deepEqual(transformations(g.offerHormones(p,m)),[]);
  assert.equal(m.gear[0].name,'女装');
  g.resetTurn();
  assert.deepEqual(transformations(g.offerHormones(p,m)),[]);
  assert.ok(m.trialPassed && m.trialMarks===1);
  g.resetTurn();
  g.pile.push(card('攻','♥'));
  assert.deepEqual(transformations(g.offerHormones(p,m)),[]);
  assert.equal(m.gender,'男');
});

test('伊万科夫以人妖身份入场，月步是衍生技，可以单独重现',()=>{
  const [g,p]=table();
  assert.deepEqual([p.name,p.alias,p.faction,p.baseHp,p.gender,p.ability],[general,'人妖王','革',4,'人妖','特']);
  assert.deepEqual(p.tags,['革命军','卡玛巴卡王国','人类','原天龙人奴隶','能力者']);
  assert.deepEqual(p.skills,['人妖','激素','桃色','试炼']);
  assert.deepEqual(p.derived,['月步']);
  const pool=g.reproductionPool();
  assert.ok(pool.includes('月步') && p.skills.every(s=>!pool.includes(s)));
});

test('每个出牌阶段可选性别，实际切换时人妖摸一张，不触发自己的桃色或重置激素伤害分支',()=>{
  const [g,p]=table();
  p.hand=[card()];
  p.hormoneUsed=true;
  for (const gender of ['人妖','男','女','女','男','人妖','人妖','女','人妖']) {
    const changed=p.gender!==gender;
    const expected=changed ? p.hand.concat(g.pile.at(-1)) : p.hand.slice();
    const events=[];
    const [ask,play]=run(g.playPhase(p),r=>r.title==='激素' ? gender : null,events);
    assert.equal(ask.title,'激素');
    assert.deepEqual(ask.options,['人妖','男','女']);
    assert.ok(!ask.optional);
    assert.equal(play.type,'play');
    assert.deepEqual([p.gender,p.hand,p.hormoneUsed],[gender,expected,true]);
    const draws=events.filter(e=>e.cue.kind==='draw');
    assert.equal(draws.length,Number(changed));
    if (changed) assert.match(draws[0].text,/【人妖】/);
    g.extraPlay=true;
  }
});

test('激素改变他人性别时仅变性者的【人妖】摸牌，试炼免疫时不摸',()=>{
  const [g,p,m]=table();
  m.skills=['人妖'];
  m.trialMarks=1;
  run(g.checkTrial());
  assert.ok(m.trialPassed);
  run(g.changeGender(m,'女',p));
  assert.deepEqual([m.gender,m.hand.length,p.hand.length],['男',0,0]);
  m.trialMarks=0;
  run(g.checkTrial());
  assert.ok(!m.trialPassed);
  g.pile.push(card('攻','♥'));
  const events=[];
  run(g.offerHormones(p,m),activate,events);
  const draws=events.filter(e=>e.cue.kind==='draw');
  assert.deepEqual(draws.map(e=>[e.focus.id,e.cue.count]),[[m.id,1]]);
  assert.equal(m.gender,'女');
  assert.equal(p.hand.length,0);
});

test('人妖被封锁时仍能用激素改性别但不摸牌，解封后再次改变才摸牌',()=>{
  const [g,p]=table();
  run(g.sealLockedSkills([p]));
  run(g.playPhase(p),r=>r.title==='激素' ? '男' : null);
  assert.deepEqual([p.gender,p.hand.length],['男',0]);
  g.restoreTurnSkills();
  run(g.changeGender(p,'男'));
  assert.equal(p.hand.length,0);
  run(g.changeGender(p,'人妖'));
  assert.equal(p.hand.length,1);
});

test('人妖不触发雌雄双股剑、女装、好色、硬汉和魅惑，改为女性后正常参与性别结算',()=>{
  const [g,p,m,f]=table();
  p.hormoneUsed=true;
  p.skills=p.skills.concat('魅惑','硬汉');
  p.hand=[card('攻')];
  p.gear=[card('女装')];
  m.skills=['好色'];
  m.gear=[card('雌雄双股剑')];
  assert.deepEqual(g.skillTargets(p,'魅惑'),[]);
  assert.deepEqual(run(g.strike(m,p,'攻',1,card('攻'))),[]);
  assert.deepEqual([p.max-p.hp,g.discard.length],[1,0]);
  run(g.die(f,null));
  assert.equal(p.toughCount,0);
  run(g.changeGender(p,'女'));
  assert.ok(g.skillTargets(p,'魅惑').includes(m));
  assert.ok(run(g.strike(m,p,'攻',1,card('攻'))).some(r=>r.title==='雌雄双股剑'));
  assert.equal(p.max-p.hp,3);
});

test('人机切为女解除对手的月步，若改回人妖时无人能通过试炼，就恢复双倍桃色',()=>{
  const [g,p,m,f]=table();
  const decide=()=>run(g.playPhase(p),r=>r.title==='激素' ? bot(g,r) : null);
  decide();
  assert.equal(p.gender,'人妖');
  run(g.changeGender(f,'男'));
  assert.ok(m.trialPassed);
  decide();
  assert.equal(p.gender,'女');
  assert.ok(!m.trialPassed);
  for (const t of g.living) if (t!==p) t.trialMarks=1;
  run(g.checkTrial());
  assert.ok(m.trialPassed);
  decide();
  assert.equal(p.gender,'人妖');
  assert.ok(!p.trialPassed && !m.trialPassed);
  m.hand=[card(),card()];
  run(g.changeGender(m,'女'));
  assert.equal(m.hand.length,0);
  const before=p.hand.length;
  run(g.changeGender(m,'男'));
  assert.equal(p.hand.length-before,2);
});

test('人机在没有男性符合试炼条件时保留人妖，即便切为女可以让友方获得月步',()=>{
  const [g,p,m]=table();
  m.support=3;
  m.trialMarks=2;
  for (const gender of ['女','男','人妖']) {
    run(g.changeGender(p,gender));
    assert.equal(m.trialPassed,gender==='女');
    run(g.playPhase(p),r=>r.title==='激素' ? bot(g,r) : null);
    assert.equal(p.gender,'人妖');
    assert.ok(!m.trialPassed);
  }
});

test('试炼只给其他男性，伊万选男后仍可再次选择形态，选女计入女性人数',()=>{
  for (const women of [0,1]) {
    const [g,p,m,f]=table();
    if (!women) f.gender='男';
    const before=p.tags.slice();
    p.trialMarks=m.trialMarks=women;
    const choose=gender=>run(g.playPhase(p),r=>r.title==='激素' ? gender : null);
    choose('男');
    assert.equal(p.gender,'男');
    assert.ok(m.trialPassed && m.skills.includes('月步'));
    assert.ok(!p.trialPassed && !p.skills.includes('月步'));
    assert.deepEqual(p.tags,before);
    assert.ok(choose('女').some(r=>r.title==='激素'));
    assert.equal(p.gender,'女');
    assert.ok(!m.trialPassed);
    choose('人妖');
    assert.equal(p.gender,'人妖');
    assert.ok(m.trialPassed);
  }
});

test('托付转移后激素只处理最终目标，原目标不变性也不弃牌',()=>{
  const [g,p,m,f]=table();
  m.hand=[card()];
  g.entrustment={owner:m,ward:m,proxy:f};
  run(g.damage(m,p),activate);
  assert.deepEqual([m.hp,m.hand.length,m.gender,f.hp,f.gender,p.hand.length],[4,1,'男',3,'男',2]);
});

test('激素可先放弃，造成和受到伤害共用本回合一次，人妖的桃色弃牌和摸牌均翻倍',()=>{
  const [g,p,m]=table();
  const hand=card(),gear=card('八卦阵'),red=card('攻','♦');
  m.hand=[hand];
  m.gear=[gear];
  g.pile.push(red);
  const [ask]=run(g.damage(p,m));
  assert.ok(ask.optional && ask.p===p && ask.title==='激素');
  assert.ok(!p.hormoneUsed && g.pile.at(-1)===red);
  run(g.damage(m,p),activate);
  assert.deepEqual([m.gender,m.hand.length,m.gear.length,p.hormoneUsed],['女',0,0,true]);
  assert.equal(p.hand.length,0,'改变他人的性别不会触发自己的【人妖】');
  assert.ok([hand,gear,red].every(c=>g.discard.includes(c)));
  assert.deepEqual(run(g.damage(p,m),activate),[]);
  assert.equal(m.gender,'女');
  g.active=m;
  g.resetTurn();
  run(g.damage(p,m),activate);
  assert.deepEqual([m.gender,p.hand.length,p.hormoneUsed],['男',2,true]);
});

test('桃色在男女形态只结算一份，弃牌由变性者选择，变为人妖和重复选同一性别不触发',()=>{
  const [g,p,m]=table();
  p.gender='女';
  const hand=card(),gear=card('八卦阵');
  m.hand=[hand];
  m.gear=[gear];
  const [choice]=run(g.changeGender(m,'女'),()=>[gear]);
  assert.ok(choice.p===m && choice.count===1);
  assert.ok(g.discard.includes(gear) && m.hand.includes(hand));
  run(g.changeGender(m,'女'));
  run(g.changeGender(m,'男'));
  run(g.changeGender(m,'人妖'));
  assert.deepEqual([p.hand.length,m.hand.length],[1,1]);
});

test('男性先黑后红移动场上女装，替换原防具结算白银狮子，不复制或弃置女装',()=>{
  const [g,p,m,f]=table();
  const dress=card('女装','♥'),lion=card('白银狮子');
  f.gear=[dress];
  m.gear=[lion];
  m.hp=2;
  g.pile.push(card('攻','♥'),card('攻','♣'));
  run(g.damage(m,p),activate);
  assert.deepEqual([m.gender,m.hp,m.trialMarks,f.gear.length],['男',2,0,0]);
  assert.ok(m.gear.length===1 && m.gear[0]===dress);
  assert.ok(g.discard.includes(lion) && !g.discard.includes(dress));
});

test('激素也能从牌堆或弃牌堆找女装，保持其余牌序，不插入使用牌流程',()=>{
  for (const name of ['pile','discard']) {
    const [g,p,m]=table();
    const dress=card('女装','♥'),first=card(),next=card('闪','♦');
    g[name].push(dress,card('攻'));
    const original=g.pile.filter(c=>c!==dress);
    g.pile.push(next,first);
    run(g.offerHormones(p,m),activate);
    assert.ok(m.gear.length===1 && m.gear[0]===dress);
    assert.deepEqual(g.pile,original);
    assert.ok(!g.discard.includes(dress) && g.discard.includes(first) && g.discard.includes(next));
  }
});

test('没有可用女装时不取他人手牌，不重复装入已有女装，仍消耗本回合次数',()=>{
  const [g,p,m,f]=table();
  const dress=card('女装');
  for (const zone of [f.hand,m.gear]) {
    g.resetTurn();
    zone.push(dress);
    g.pile.push(card('闪','♦'),card());
    run(g.offerHormones(p,m),activate);
    assert.ok(p.hormoneUsed && zone.includes(dress));
    assert.deepEqual([m.gear.length,m.trialMarks,m.gender],[Number(zone===m.gear),0,'男']);
    assert.ok(!g.discard.includes(dress));
    zone.pop();
  }
});

test('激素按伊万科夫的有效花色判定，失感使黑牌视为红色，不修改实体牌',()=>{
  const [g,p,m]=table();
  p.skills=p.skills.concat('失感');
  const first=card('攻','♣'),second=card();
  g.pile.push(second,first);
  run(g.damage(m,p),activate);
  assert.deepEqual([m.gender,first.suit,m.trialMarks],['女','♣',0]);
  assert.ok(g.pile.at(-1)===second && g.discard.includes(first));
});

test('无来源、体力流失、被免疫的伤害和无性别对方均不消耗激素，护甲抵消伤害仍可触发',()=>{
  const [g,p,m]=table();
  run(g.damage(p,null),activate);
  run(g.loseHp(p,1,'测试'),activate);
  m.skills=['橡胶'];
  run(g.damage(m,p,1,'雷'),activate);
  m.gender='无性别';
  run(g.damage(p,m),activate);
  assert.ok(!p.hormoneUsed && !g.discard.length);
  m.gender='男';
  m.armor=1;
  run(g.damage(m,p),activate);
  assert.deepEqual([m.hp,m.armor,p.hormoneUsed],[4,0,true]);
});

test('男性双黑得炼，人数相等时通过试炼，月步双向修正距离且不突破固定距离',()=>{
  const [g,p,m,,near,far]=table();
  m.tags=['人类','见闻色'];
  assert.equal(g.distance(m,far),3);
  run(g.damage(m,p),activate);
  assert.deepEqual([m.trialMarks,m.trialPassed,p.trialMarks,g.discard.length],[1,true,0,2]);
  run(g.checkTrial());
  assert.deepEqual(m.skills,['月步']);
  assert.deepEqual(m.tags,['人类','见闻色','武装色']);
  assert.deepEqual([g.distance(m,p),g.distance(p,m),g.distance(m,far),g.distance(far,m)],[1,2,2,4]);
  assert.equal(g.distance(m,near,[]),2);
  m.gear=[card('驽马')];
  assert.equal(g.distance(far,m),1);
  run(g.changeGender(m,'女'));
  assert.equal(m.gender,'男');
});

test('女性红判无效果，仍消耗一次机会。下回合黑判转为男性，按剩余女性人数检查试炼',()=>{
  const [g,p,,f,another]=table();
  another.gender='女';
  g.pile.push(card('闪','♥'));
  run(g.damage(p,f),activate);
  assert.deepEqual([f.gender,f.trialMarks,f.trialPassed,p.hormoneUsed,g.discard.length],['女',0,false,true,1]);
  g.resetTurn();
  run(g.damage(f,p),activate);
  assert.deepEqual([f.gender,f.trialPassed,f.skills,p.hand.length],['男',false,[],2]);
});

test('开局没有女性时，零枚炼的男性均通过试炼，人妖与无性别角色不参与',()=>{
  const [g,p,m,f]=table();
  f.gender='无性别';
  const match=g.run();
  for (let step=match.next(); !step.done && step.value.type==='event'; step=match.next()) {}
  assert.ok(m.trialPassed && !p.trialPassed && !f.trialPassed);
  assert.ok(g.players.filter(t=>t.gender==='男').every(t=>t.trialPassed && t.skills.includes('月步')));
  match.return();
});

test('试炼要求数量恰好相等，伊万自己变性、女性真正阵亡都会重新授予或撤销',()=>{
  const [g,p,m,f,other]=table();
  m.trialMarks=2;
  other.trialMarks=1;
  run(g.checkTrial());
  assert.ok(!m.trialPassed && other.trialPassed);
  run(g.changeGender(p,'女'));
  assert.ok(m.trialPassed && !other.trialPassed);
  f.skills=['契约'];
  run(g.loseHp(f,f.hp,'测试'));
  assert.ok(f.alive && m.trialPassed && !other.trialPassed);
  f.skills=[];
  run(g.die(f,null));
  assert.ok(!f.alive && !m.trialPassed && other.trialPassed);
  assert.deepEqual(other.skills,['月步']);
});

test('炼数量变化会取消试炼和转性免疫，撤回时保留原有的标签与单独获得的月步',()=>{
  const [g,p,m,,t]=table();
  m.tags=['人类','武装色'];
  t.tags=['人类','见闻色'];
  g.gainSkill(t,'月步');
  m.trialMarks=t.trialMarks=1;
  run(g.checkTrial());
  assert.ok(m.trialPassed && t.trialPassed);
  run(g.damage(m,p),activate);
  assert.deepEqual([m.trialMarks,m.trialPassed,m.skills,m.tags],[2,false,[],['人类','武装色']]);
  run(g.changeGender(m,'女'));
  assert.equal(m.gender,'女');
  assert.deepEqual([t.trialPassed,t.skills,t.tags],[false,['月步'],['人类','见闻色']]);
  run(g.changeGender(m,'男'));
  assert.ok(t.trialPassed && !m.trialPassed);
  assert.deepEqual(t.skills,['月步']);
});

test('单独获得月步不附赠试炼奖励，封锁期间获得的月步在解封后生效且不重复',()=>{
  const [g,p,m,,t]=table();
  const before=t.tags.slice();
  g.gainSkill(t,'月步');
  run(g.changeGender(t,'女'));
  assert.deepEqual([t.gender,t.tags,t.trialPassed],['女',before,false]);
  run(g.sealLockedSkills([m]));
  m.trialMarks=2;
  run(g.checkTrial());
  assert.ok(m.trialPassed && !m.skills.includes('月步') && m.sealedSkills.includes('月步'));
  assert.equal(g.distance(p,m),1);
  g.restoreTurnSkills();
  assert.equal(g.distance(p,m),2);
  run(g.sealLockedSkills([m]));
  run(g.changeGender(p,'女'));
  assert.ok(!m.trialPassed && !m.sealedSkills.includes('月步'));
  g.restoreTurnSkills();
  assert.ok(!m.skills.includes('月步'));
  assert.equal(g.distance(p,m),1);
});

test('最后一名持有者失去试炼时撤回奖励并结算执念，重现获得试炼时立即重新检查',()=>{
  const [g,p,m,,t]=table();
  const tags=m.tags.slice();
  m.skills=['执念'];
  m.trialMarks=1;
  run(g.checkTrial());
  assert.ok(m.trialPassed && m.skills.includes('月步'));
  run(g.replaceSkills(p,['试炼']));
  assert.deepEqual([m.trialPassed,m.skills,m.tags,m.hand.length],[false,['执念'],tags,1]);
  t.skills=['重现'];
  t.trialMarks=1;
  t.hand=[card()];
  g.active=t;
  const pool=g.reproductionPool();
  assert.ok(pool.includes('试炼'));
  g.random=()=>(pool.indexOf('试炼')+.5)/pool.length;
  run(g.recreate(t),r=>r.options[0]);
  assert.ok(t.skills.includes('试炼') && m.trialPassed && m.skills.includes('月步'));
  assert.ok(!t.trialPassed && !t.skills.includes('月步'),'重现获得试炼的角色也不能通过自己的试炼');
  run(g.stripSkills(t));
  assert.deepEqual([m.trialPassed,m.skills,m.tags,m.hand.length],[false,['执念'],tags,2]);
});
