'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,bot,skills}=require('../src/js/game');
const {haki}=require('../src/js/hero-profiles');

const name='巴伦大男爵&莉莉康乃馨';
const original=['吞食','重现','暴食','交易','执念'];
const card=(name='闪',suit='♣')=>({name,suit,rank:'7'});
function table() {
  const g=new Game({general:name,role:'忠',random:()=>.42});
  const [p]=g.players;
  for (const t of g.players) {
    t.hand=[];
    if (t!==p) t.skills=[];
  }
  g.active=p;
  g.room=null;
  g.phase='出牌';
  g.pile=Array.from({length:24},()=>card());
  return [g,p,...g.players.filter(t=>t!==p && t!==g.lord)];
}
function run(gen,answer=()=>null) {
  let step=gen.next();
  while (!step.done) step=gen.next(step.value.type==='event' ? undefined : answer(step.value));
}

test('男爵组合沿用永恒青绿预告的势力、双能力、立绘、标签和霸气',()=>{
  const [,p]=table();
  assert.deepEqual([p.name,p.pack,p.alias,p.gender,p.faction,p.hp,p.max,p.ability],
    [name,'永恒青绿','永恒的狂欢','男','贼',4,4,'射/特']);
  assert.equal(p.portrait,'assets/generals/baron_and_lily.jpg');
  assert.deepEqual(p.tags,['FILM','狂欢岛','原红箭海贼团','人类','植物']);
  assert.equal(haki[name],'');
  assert.deepEqual(p.skills,original);
  assert.deepEqual(p.acquiredSkills,[]);
  assert.equal(new Game({general:name,role:'主',random:()=>.42}).lord.max,5);
});

test('吞食按阵亡时实际拥有的技能结算，已拥有的不重复获得，不补开局效果',()=>{
  const [g,p,t]=table();
  g.gainSkill(p,'铁拳');
  t.skills=['铁拳','月神','月力','求药','镜世'];
  t.derived=['月狮'];
  run(g.die(t,p));
  assert.ok(!t.alive);
  assert.equal(t.killedBy,p.id);
  assert.deepEqual(p.skills.slice().sort(),[...original,...t.skills].sort());
  assert.deepEqual(p.acquiredSkills.slice().sort(),t.skills.slice().sort());
  assert.equal(p.medicine.length,0);
  assert.ok(g.living.every(q=>!g.hasMirror(q)));
  assert.equal(p.devourRound,g.round);
});

test('其他人击杀或无伤害来源的死亡都不发动吞食',()=>{
  for (const other of [false,true]) {
    const [g,p,t,q]=table();
    t.skills=['铁拳'];
    run(g.die(t,other?q:null));
    assert.deepEqual(p.skills,original);
    assert.deepEqual(p.acquiredSkills,[]);
    assert.notEqual(p.devourRound,g.round);
  }
});

test('重现从全技能表去重后抽取，含衍生技、限定技和觉醒技，排除已拥有的技能',()=>{
  const [g,p]=table();
  g.gainSkill(p,'铁拳');
  const pool=g.reproductionPool();
  assert.deepEqual(pool.slice().sort(),Object.keys(skills).filter(s=>!p.skills.includes(s)).sort());
  for (const skill of ['月神','月狮','护主','屠心']) assert.ok(pool.includes(skill),skill);
});

test('重现可弃手牌或装备，取消保留次数，额外出牌阶段刷新',()=>{
  for (const zone of ['hand','gear']) {
    const [g,p,q]=table();
    const targets=()=>g.skillTargets(p,'重现');
    assert.deepEqual(targets(),[]);
    const cost=card(zone==='hand'?'闪':'青釭剑');
    p[zone].push(cost);
    g.active=q;
    assert.deepEqual(targets(),[]);
    g.active=p;
    g.phase='摸牌';
    assert.deepEqual(targets(),[]);
    g.phase='出牌';
    assert.deepEqual(targets(),[p]);
    run(g.activate(p,'重现',p),req=>{
      assert.equal(req.title,'重现');
      assert.ok(req.optional);
      assert.deepEqual(req.options,[cost]);
      return null;
    });
    assert.ok(!g.phaseUsed.has('重现'));
    assert.deepEqual(p[zone],[cost]);
    assert.deepEqual(p.skills,original);
    const pool=g.reproductionPool();
    run(g.activate(p,'重现',p),()=>cost);
    assert.ok(g.phaseUsed.has('重现'));
    assert.ok(g.discard.includes(cost));
    assert.equal(p.acquiredSkills.length,1);
    const [skill]=p.acquiredSkills;
    assert.ok(pool.includes(skill) && p.skills.includes(skill));
    assert.ok(!g.reproductionPool().includes(skill));
    p.hand.push(card());
    assert.deepEqual(targets(),[]);
    g.extraPlay=true;
    let played=false;
    run(g.playPhase(p),req=>{
      if (req.type==='play' && !played) {
        assert.deepEqual(targets(),[p]);
        played=true;
        return {skill:'重现',target:p};
      }
      if (req.title==='重现') return req.options[0];
      return null;
    });
    assert.ok(played);
    assert.equal(p.acquiredSkills.length,2);
    p.hand.push(card());
    assert.deepEqual(targets(),[]);
    g.resetTurn();
    assert.deepEqual(targets(),[p]);
  }
});

test('重现能获得屠心，无人有“屠”标记时，持有者仍在回合开始时死亡',()=>{
  const [g,p]=table();
  const pool=g.reproductionPool();
  g.random=()=>(pool.indexOf('屠心')+.5)/pool.length;
  const cost=card();
  p.hand.push(cost);
  run(g.activate(p,'重现',p),()=>cost);
  assert.ok(p.skills.includes('屠心'));
  assert.ok(g.players.every(t=>!t.slaughterMarks));
  run(g.turn(p));
  assert.ok(!p.alive);
});

test('暴食首轮跳过，每轮只失去一个获得的技能，执念按实际失去的技能摸牌',()=>{
  const [g,p]=table();
  g.gainSkill(p,'铁拳');
  g.gainSkill(p,'黑枪');
  const first=g.pile.at(-1),second=g.pile.at(-2);
  run(g.gluttony(p));
  assert.equal(p.acquiredSkills.length,2);
  assert.equal(p.hand.length,0);
  g.round++;
  run(g.gluttony(p));
  assert.equal(p.acquiredSkills.length,1);
  assert.deepEqual(p.skills,[...original,...p.acquiredSkills]);
  assert.equal(p.hand.length,1);
  assert.equal(p.hand[0],first);
  g.round++;
  run(g.gluttony(p));
  assert.deepEqual(p.skills,original);
  assert.deepEqual(p.acquiredSkills,[]);
  assert.equal(p.hand.length,2);
  assert.equal(p.hand[1],second);
  g.round++;
  run(g.gluttony(p));
  assert.deepEqual(p.skills,original);
  assert.equal(p.hand.length,2);
});

test('男爵的头目暂时失效时保留全部武器，暴食真正移除头目时仅保留首把武器',()=>{
  const [g,p]=table();
  g.gainSkill(p,'头目');
  const first=card('雌雄双股剑'),armor=card('仁王盾'),second=card('麒麟弓'),third=card('诸葛连弩');
  const gear=[first,armor,second,third];
  for (const c of gear) run(g.equip(p,c));
  run(g.sealLockedSkills([p]));
  assert.ok(!p.skills.includes('头目'));
  assert.deepEqual(p.gear,gear);
  g.restoreTurnSkills();
  assert.ok(p.skills.includes('头目'));
  assert.deepEqual(p.gear,gear);
  g.round++;
  run(g.gluttony(p));
  assert.deepEqual(p.skills,original);
  assert.deepEqual(p.gear,[first,armor]);
  assert.deepEqual(g.discard,[second,third]);
  assert.equal(p.hand.length,1);
});

test('回合外吞食可免下轮暴食，再过一轮没有击杀才失去技能',()=>{
  const [g,p,t,q]=table();
  g.active=q;
  t.skills=['铁拳'];
  run(g.die(t,p));
  const before=p.hand.length;
  g.round++;
  run(g.gluttony(p));
  assert.ok(p.skills.includes('铁拳'));
  assert.equal(p.hand.length,before);
  g.round++;
  run(g.gluttony(p));
  assert.deepEqual(p.skills,original);
  assert.equal(p.hand.length,before+1);
  assert.ok(g.reproductionPool().includes('铁拳'));
});

test('完整对局从第二轮开始，在船长行动前结算暴食和执念',()=>{
  const [g,p]=table();
  g.gainSkill(p,'铁拳');
  const match=g.run();
  let step=match.next();
  while (!step.done && g.round===1) {
    assert.ok(p.skills.includes('铁拳'));
    const req=step.value;
    step=match.next(req.type==='discard'?req.p.hand.slice(0,req.count):null);
  }
  assert.equal(g.round,2);
  assert.equal(g.phase,'轮开始');
  assert.equal(p.hand.length,2);
  while (!step.done && g.phase==='轮开始') step=match.next();
  assert.equal(g.active,g.lord);
  assert.deepEqual(p.skills,original);
  assert.equal(p.hand.length,3);
  match.return();
});

test('一次失去多个技能时执念逐个摸牌，不为未拥有或重复移除的技能摸牌',()=>{
  const [g,p]=table();
  for (const skill of ['铁拳','黑枪']) g.gainSkill(p,skill);
  run(g.replaceSkills(p,['铁拳','黑枪','铁拳','茂盛']));
  assert.deepEqual(p.skills,original);
  assert.equal(p.hand.length,2);
  run(g.replaceSkills(p,['铁拳']));
  assert.equal(p.hand.length,2);
});

test('交易按摸牌时体力决定多摸张数和手牌上限减值，回血不改减值，回合后清除',()=>{
  for (const accept of [false,true]) {
    const [g,p]=table();
    p.hp=3;
    const penalty=accept?3:0;
    const seen=[];
    run(g.turn(p),req=>{
      seen.push(req.title || req.type);
      if (req.title==='交易') {
        assert.equal(g.phase,'摸牌');
        assert.equal(p.hand.length,0);
        assert.ok(req.optional);
        return accept?'发动':null;
      }
      if (req.type==='play') {
        assert.equal(p.hand.length,2+penalty);
        assert.equal(p.contractPenalty,penalty);
        assert.equal(g.handLimit(p),3-penalty);
        p.hp++;
        assert.equal(g.handLimit(p),4-penalty);
      }
      if (req.type==='discard') {
        assert.equal(req.count,4);
        return p.hand.slice(0,req.count);
      }
      return null;
    });
    assert.deepEqual(seen,accept?['交易','play','discard']:['交易','play']);
    assert.equal(p.hand.length,accept?1:2);
    assert.equal(g.handLimit(p),4);
  }
});

test('跳过摸牌阶段不询问交易，也不扣减手牌上限',()=>{
  const [g,p]=table();
  p.delays.push(card('断粮'));
  g.pile.push(card('闪','♥'));
  run(g.turn(p),req=>{assert.notEqual(req.title,'交易');});
  assert.ok(g.skipDraw);
  assert.equal(p.hand.length,0);
  assert.equal(g.handLimit(p),p.hp);
});

test('人机重现优先弃掉负面装备，保留桃和闪，同一出牌阶段不会重复发动',()=>{
  const [g,p]=table();
  const peach=card('药'),dodge=card(),bad=card('折戟');
  p.hand=[peach,dodge];
  p.gear=[bad];
  const action=bot(g,{type:'play',p});
  assert.equal(action?.skill,'重现');
  assert.equal(action.target,p);
  run(g.activate(p,action.skill,action.target),req=>bot(g,req));
  assert.ok(g.discard.includes(bad));
  assert.deepEqual(p.hand,[peach,dodge]);
  assert.equal(p.acquiredSkills.length,1);
  assert.notEqual(bot(g,{type:'play',p})?.skill,'重现');
});

test('人机满体力时可用交易补牌，确定跳过出牌阶段时放弃',()=>{
  for (const skip of [false,true]) {
    const [g,p]=table();
    if (skip) p.delays.push(card('围城'));
    let offered=false;
    run(g.turn(p),req=>{
      if (req.title==='交易') {
        offered=true;
        return bot(g,req);
      }
      if (req.type==='discard') return req.p.hand.slice(0,req.count);
      return null;
    });
    assert.ok(offered);
    assert.equal(g.skipPlay,skip);
    assert.equal(p.hand.length,skip?2:0);
  }
});

test('永生救回目标时不吞食，实际击杀才继承当前技能，限定技次数和标记各自独立',()=>{
  const [g,p,t,q]=table();
  q.skills=['永生'];
  t.skills=['黄泉','月神'];
  t.used.add('黄泉');
  t.fatigue=2;
  run(g.die(t,p),req=>req.title==='永生' ? '发动' : null);
  assert.ok(t.alive);
  assert.equal(p.devourRound,undefined);
  assert.deepEqual(p.skills,original);
  run(g.die(t,p));
  assert.ok(p.skills.includes('黄泉'));
  assert.equal(p.fatigue,0);
  assert.ok(!p.used.has('黄泉'));
  assert.equal(p.devourRound,g.round);
});

test('击杀时已拥有死者全部技能也算吞食，暂时失效的技能仍属于死者',()=>{
  const [g,p,t,q]=table();
  t.darkWaterSkills=['黑枪'];
  run(g.die(t,p));
  assert.deepEqual(p.acquiredSkills,['黑枪']);
  g.round++;
  q.skills=['黑枪'];
  run(g.die(q,p));
  g.round++;
  run(g.gluttony(p));
  assert.deepEqual(p.acquiredSkills,['黑枪']);
});

test('月狮觉醒去重并触发一次执念，失去多个带月技能时逐个摸牌',()=>{
  const [g,p]=table();
  g.gainSkill(p,'月神');
  g.gainSkill(p,'月狮');
  run(g.offerSulong(p),req=>req.suggested);
  assert.deepEqual(p.acquiredSkills,['月神','月力']);
  assert.equal(p.hand.length,1);
  p.fatigue=2;
  run(g.playPhase(p));
  assert.deepEqual(p.skills,original);
  assert.equal(p.hand.length,3);
});

test('单独获得蓝波不赠送怪物，恢复形态时保留之后获得和失去的技能',()=>{
  const [g,p]=table();
  g.gainSkill(p,'蓝波');
  g.gainSkill(p,'黑枪');
  assert.equal(p.rumbleCount,0);
  p.rumbleCount=2;
  const cost=card();
  p.hand.push(cost);
  run(g.activate(p,'蓝波',p),()=>cost);
  assert.equal(p.rumble,'腕力');
  assert.equal(p.rumbleCount,0);
  g.gainSkill(p,'龟龟');
  run(g.replaceSkills(p,['黑枪']));
  p.faceDown=true;
  run(g.turn(p));
  assert.deepEqual(p.acquiredSkills,['蓝波','龟龟']);
  assert.ok(p.tags.includes('人类') && !p.tags.includes('动物'));
  assert.equal(p.hand.length,2);
});

test('假死只恢复男爵实际失去的技能，不会凭空获得八岐和大蛇',()=>{
  for (const names of [[],['大蛇'],['八岐','大蛇']]) {
    const [g,p]=table();
    for (const s of ['假死',...names]) g.gainSkill(p,s);
    run(g.activate(p,'假死',p));
    assert.equal(p.hand.length,names.length);
    assert.deepEqual(p.acquiredSkills,['假死']);
    p.faceDown=true;
    run(g.turn(p));
    assert.deepEqual(p.acquiredSkills.sort(),['假死',...names].sort());
  }
});

test('交易减值最低扣至零，同一张普通杀兼有芽时只豁免一次',()=>{
  const [g,p]=table();
  for (const s of ['橡胶','光合']) g.gainSkill(p,s);
  const slash=card('攻'),leaf=card('闪'),extra=card('雷攻');
  p.hp=1;
  p.contractPenalty=4;
  p.hand=[slash,leaf,extra];
  g.buds.add(slash);
  g.buds.add(leaf);
  assert.equal(g.handLimit(p),2);
  assert.deepEqual(bot(g,{type:'discard',p,count:1}),[extra]);
});

test('获得同名技能后各自结算，原持有者的船医、屠宰和援兄仍然有效',()=>{
  const [g,p,t,q]=table();
  g.active=q;
  t.skills=['船医','屠宰','援兄'];
  for (const s of t.skills) g.gainSkill(p,s);
  p.hand=[card()];
  t.hand=[card()];
  const asked=[],hp=q.hp;
  run(g.loseHp(q,2,'测试'),req=>{
    if (req.title==='船医') asked.push(req.p);
    return req.p===t ? req.options[0] : null;
  });
  assert.equal(q.hp,hp-1);
  assert.deepEqual(asked,[p,t]);
  assert.deepEqual([p.hand.length,t.hand.length],[2,1]);
  assert.ok(g.brotherGuards.has(t) && g.brotherGuards.has(p));
});

test('反射可以用最后一张牌改指书室，保留服毒材料，赎女按支付后手牌分配',()=>{
  for (const skill of ['书室','服毒','赎女']) {
    const [g,p,t,u]=table();
    g.gainSkill(p,skill);
    g.gainSkill(p,'反射');
    t.mirror=true;
    u.mirror=skill!=='赎女';
    t.hand=[card()];
    u.hand=[card()];
    p.hand=skill==='赎女'?Array.from({length:10},()=>card()):[card(skill==='服毒'?'毒':'攻')];
    const it=skill==='服毒'?g.play(p,p.hand[0],[t]):g.activate(p,skill,skill==='赎女'?p:t);
    run(it,req=>{
      if (req.title==='反射') {
        assert.notEqual(skill,'服毒');
        return req.options[0];
      }
      if (req.title==='赎女') {
        if (req.options[0].hand) return [t,u];
        assert.equal(req.options.length,9);
        return req.options.slice(-req.count);
      }
      return req.options?.[0];
    });
    if (skill==='书室') {
      assert.deepEqual([p.hand.length,t.hand.length,u.hand.length],[0,1,1]);
      assert.equal(g.log.some(e=>e.text.includes('将目标由'+t.name+'改为'+u.name)),true);
    }
    if (skill==='赎女') assert.deepEqual([p.hand.length,t.hand.length,u.hand.length],[4,1,6]);
  }
});

test('射和特分别满足茂盛与暗水的防伤条件',()=>{
  const [g,p]=table();
  const t=g.players[1];
  for (const [skill,slash] of [['茂盛','攻'],['暗水','刺攻']]) {
    t.skills=[skill];
    const hp=t.hp;
    run(g.damage(t,p,1,'普通',{slash}));
    assert.equal(t.hp,hp);
  }
});

test('双再生可以轮流收回带芽的无懈可击，人机在一次抵消中只用同一实体牌一次',()=>{
  const [g,p,t]=table();
  t.role='反';
  t.skills=['再生'];
  g.gainSkill(p,'再生');
  const counter=card('驳令');
  p.hand=[counter];
  g.buds.add(counter);
  for (let i=0;i<2;i++) {
    const answers=[];
    run(g.cancel('单挑',g.lord),req=>{
      assert.equal(req.need,'驳令');
      assert.ok(req.options.includes(counter));
      assert.ok(answers.length<3);
      const choice=bot(g,req);
      answers.push(choice?req.p:null);
      return choice;
    });
    assert.deepEqual(answers,[p,t,null]);
    assert.deepEqual(p.hand,[counter]);
    assert.equal(t.hand.length,0);
  }
});

test('同时持有元帅、鼓舞、指梦时，虚拟酒被禁桃限制，响应者仍摸牌',()=>{
  const [g,p,t]=table();
  g.lord=p;
  p.role='主';
  p.hp--;
  for (const s of ['元帅','鼓舞','指梦']) g.gainSkill(p,s);
  const match=card();
  t.hand=[match];
  run(g.offerDream(p),req=>req.p===p?'7':match);
  assert.equal(t.hand.length,1);
  assert.notEqual(t.hand[0],match);
  assert.equal(p.hp,p.max-1);
  assert.ok(!p.drank);
});

test('同时拥有共享技能时，可向任意一位符合条件的持有者交牌',()=>{
  const [g,p,t,u]=table();
  g.gainSkill(p,'收容');
  t.skills=['收容'];
  const gift=card();
  u.hand=[gift];
  g.active=u;
  assert.deepEqual(g.skillTargets(u,'收容'),[p,t]);
  run(g.activate(u,'收容',t),req=>req.type==='multi'?[gift]:null);
  assert.deepEqual(t.hand,[gift]);
  assert.deepEqual(g.skillTargets(u,'收容'),[]);
});

test('借来的技能特效保留发动者姓名，暗水的焦点仍在被封技者身上',()=>{
  const {skillEffectFor}=require('../src/js/hero-profiles');
  const [g,p,t]=table();
  g.gainSkill(p,'暗水');
  t.tags.push('能力者');
  const attack=g.attackTargets(p,[t],'攻',1,card('攻'));
  const event=[...attack].find(req=>req.cue?.label==='暗水');
  assert.equal(event.focus,t);
  assert.equal(event.cue.ownerName,p.name);
  assert.match(skillEffectFor('暗水',event.cue.ownerName).caption,/巴伦大男爵/);
});

test('重现动态排除全场已有技能，暂时失效、休整、已使用的限定技仍不入池，阵亡或真正失去后再入池',()=>{
  const [g,p,t,u,v,w]=table();
  t.skills=['再生','护主'];
  t.used.add('护主');
  u.resting=true;
  u.skills=['月神','再生'];
  u.derived=['月力'];
  v.darkWaterSkills=['铁拳'];
  w.tankSkills=['镜世'];
  g.gainSkill(p,'八岐');
  g.gainSkill(t,'茂盛');
  const excluded=[...p.skills,'再生','护主','月神','铁拳','镜世','茂盛'];
  assert.deepEqual(g.reproductionPool().sort(),Object.keys(skills).filter(s=>!excluded.includes(s)).sort());
  assert.ok(g.reproductionPool().includes('月力'));
  run(g.die(t,null));
  assert.ok(g.reproductionPool().includes('护主'));
  assert.ok(!g.reproductionPool().includes('再生'));
  run(g.replaceSkills(u,['再生']));
  assert.ok(g.reproductionPool().includes('再生'));
});

test('全场技能无剩余时不能支付重现，唯一空缺时必定获得它',()=>{
  const [g,p,t]=table();
  t.skills=Object.keys(skills).filter(s=>!p.skills.includes(s));
  const cost=card();
  p.hand=[cost];
  assert.deepEqual(g.reproductionPool(),[]);
  assert.deepEqual(g.skillTargets(p,'重现'),[]);
  t.skills=t.skills.filter(s=>s!=='月力');
  assert.deepEqual(g.reproductionPool(),['月力']);
  assert.deepEqual(g.skillTargets(p,'重现'),[p]);
  run(g.activate(p,'重现',p),()=>cost);
  assert.deepEqual(p.acquiredSkills,['月力']);
  assert.deepEqual(g.reproductionPool(),[]);
});
