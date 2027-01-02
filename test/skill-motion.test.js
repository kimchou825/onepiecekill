'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game}=require('../src/js/game');

const card=(name='攻')=>({name,suit:'♠',rank:'7'});
function table(general) {
  const g=new Game({general,role:'主',random:()=>.42});
  for (const t of g.players) {
    t.hand=[];
    if (t.id) {
      t.skills=[];
      t.tags=[];
      t.hp=t.max=4;
      t.armor=0;
    }
  }
  g.phase='出牌';
  g.pile=Array.from({length:30},()=>card('闪'));
  return [g,...g.players];
}
const first=r=>r.options[0];
function events(stream,answer=first) {
  const result=[];
  let step=stream.next();
  while (!step.done) {
    const req=step.value;
    if (req.type==='event') result.push(req);
    step=stream.next(req.type==='event' ? undefined : answer(req));
  }
  return result;
}

test('乱打只标记每次发动的追击，包括丈八蛇矛合成的普通杀',()=>{
  const [g,p,q]=table('蒙奇·D·路飞');
  p.gear=[card('丈八蛇矛')];
  p.hand=[card(),card(),card('闪'),card('闪')];
  q.hand=[card('闪'),card('闪')];
  const attacks=events(g.play(p,p.hand[0],[q])).filter(e=>e.cue?.kind==='attack');
  assert.deepEqual(attacks.map(e=>e.cue.skill),[undefined,'乱打','乱打']);
  for (const e of attacks.slice(1)) {
    assert.deepEqual(e.cue,{kind:'attack',skill:'乱打',source:p.id,targets:[q.id],name:'攻'});
  }
  assert.equal(q.hp,3);
});

test('乱打被防具挡下也能连续追击，每次都保留实际杀的种类',()=>{
  const [g,p,q]=table('蒙奇·D·路飞');
  q.gear=[card('仁王盾')];
  p.hand=[card(),card('雷攻'),card('刺攻'),{...card('炎攻'),suit:'♥'}];
  const list=events(g.play(p,p.hand[0],[q]));
  const follow=list.filter(e=>e.cue?.skill==='乱打').map(e=>e.cue.name);
  assert.deepEqual(follow,['雷攻','刺攻','炎攻']);
  assert.equal(q.hp,3);
});

test('乱打弃两张或失去体力只在付完代价后标记补伤，取消不触发',()=>{
  for (const action of ['弃置','失去','取消','放弃']) {
    const [g,p,q]=table('蒙奇·D·路飞');
    p.hand=[card(),card('闪'),card('闪')];
    q.hand=[card('闪')];
    const list=events(g.play(p,p.hand[0],[q]),r=>{
      if (r.title!=='乱打') return first(r);
      if (r.type==='multi') return action==='取消' ? null : r.options;
      return r.options.find(o=>o.startsWith(action==='取消'?'弃置':action));
    });
    const hits=list.filter(e=>e.cue?.skill==='乱打');
    const paid=action==='弃置' || action==='失去';
    assert.equal(hits.length,Number(paid));
    assert.equal(q.hp,4-Number(paid));
    if (!paid) continue;
    assert.equal(hits[0].card,null);
    assert.deepEqual(hits[0].cue,{kind:'use',source:p.id,targets:[q.id],skill:'乱打'});
    assert.deepEqual(list.slice(-3).map(e=>e.cue.kind),[action==='弃置'?'move':'loss','use','loss']);
  }
});

test('大话区分首次声明与每回合分牌，欺君只在首死时公开一次预言结果',()=>{
  for (const correct of [true,false]) {
    const [g,p,q,r,target,s]=table('蒙布朗·诺兰度');
    const [claim]=events(g.declare(p),req=>req.p===p ? target : [q,r].includes(req.p)?'相信':'怀疑');
    assert.equal(claim.focus,target);
    assert.deepEqual(claim.cue,{kind:'status',label:'大话',source:p.id});
    g.phase='摸牌';
    const gifts=events(g.distributeClaim(p));
    assert.deepEqual(gifts.map(e=>e.cue),[
      {kind:'status',label:'大话'},
      {kind:'draw',count:3},
      {kind:'move',skill:'大话',from:p.id,to:q.id,count:1},
      {kind:'move',skill:'大话',from:p.id,to:r.id,count:1},
      {kind:'status',label:'护甲 +1',skill:'大话'}
    ]);
    assert.ok(gifts.every(e=>!e.card));
    const deaths=events(g.die(correct?target:s,null)).concat(events(g.die(q,null)));
    assert.deepEqual(deaths.filter(e=>e.cue?.label==='欺君').map(e=>e.cue.correct),[correct]);
  }
});

test('门门判红弃牌防御时标出移动，主动开启、取消和普通弃牌不误触',()=>{
  const [g,p,q]=table('布鲁诺');
  p.hand=[card(),card()];
  g.pile.push({...card(),suit:'♥'});
  const active=events(g.offerDoor(p));
  assert.equal(active[0].cue.skill,undefined);
  assert.deepEqual(active.at(-1).cue,{kind:'status',label:'门门'});
  g.active=q;
  assert.deepEqual(events(g.avoidCard(p,q,'单挑'),()=>null),[]);
  g.pile.push({...card(),suit:'♥'});
  const defense=events(g.single(q,p,'单挑'));
  assert.deepEqual(defense.filter(e=>e.cue.kind!=='judge').map(e=>e.cue),[{kind:'move',from:p.id,to:undefined,count:1,skill:'门门'}]);
  assert.equal(p.hp,p.max);
});

test('酒保只标记黑牌转酒的使用、响应和濒死自救，实体酒与饮酒不触发',()=>{
  const [g,p,q]=table('布鲁诺');
  p.hand=[card('单挑'),card('闪'),card(),card('酒')];
  const use=events(g.play(p,p.hand[0],[],'酒保'));
  const reply=events(g.reply(p,'酒','测试',q));
  p.hp=1;
  const rescue=events(g.loseHp(p,1,'测试'));
  assert.equal(p.hp,1);
  for (const list of [use,reply,rescue]) {
    const marked=list.filter(e=>e.cue?.skill==='酒保');
    assert.equal(marked.length,1);
    assert.equal(marked[0].cue.kind,'use');
    assert.equal(marked[0].cue.source,p.id);
  }
  assert.equal(events(g.reply(p,'酒','测试',q))[0].cue.skill,undefined);
  const [other,whitebeard]=table('爱德华·纽盖特');
  whitebeard.hand=[card()];
  assert.equal(events(other.play(whitebeard,whitebeard.hand[0],[],'饮酒'))[0].cue.skill,undefined);
});

test('寂静范围外不公开暗杀追击、乱打收尾和酒保转化',()=>{
  const [g,,p,q]=table('布鲁诺');
  g.active=p;
  g.silence={owner:p,group:[p,q]};
  p.skills=['乱打','酒保'];
  p.hand=[card('单挑'),card(),card()];
  q.hand=[card('闪'),card('闪')];
  const list=events(g.play(p,p.hand[0],[],'酒保')).concat(events(g.play(p,p.hand[0],[q])));
  assert.equal(q.hp,3);
  assert.ok(list.every(e=>!e.card && !e.cue?.skill && e.cue?.kind!=='attack'));
});

test('黑炭大蛇只按实际扣血发出 loss，假死不重复扣血，船医抵消后无 loss',()=>{
  const [g,p,q]=table('黑炭大蛇');
  const losses=stream=>events(stream).filter(e=>e.focus===p && e.cue?.kind==='loss').map(e=>e.cue.amount);
  p.armor=2;
  assert.deepEqual(losses(g.damage(p,q)),[]);
  assert.deepEqual(losses(g.damage(p,q,3)),[2]);
  assert.deepEqual(losses(g.loseHp(p,1,'测试')),[1]);
  assert.deepEqual(losses(g.activate(p,'假死',p)),[1]);
  assert.equal(p.hp,p.max-4);
  q.skills=['船医'];
  q.hand=[card()];
  assert.deepEqual(losses(g.activate(p,'假死',p)),[]);
  assert.equal(p.hp,p.max-4);
});

test('筹款始终署名发动者，移除技能后只给受益人播放收金，四种奖励保留原结算',()=>{
  const [recharge,restore,grow,draw]=require('../src/js/game').skillOptions.筹款;
  for (const reward of [recharge,restore,grow,draw]) {
    for (const killed of [true,false]) {
      const [g,p,q,t]=table('偎取');
      t.skills=['黄泉'];
      t.used.add('黄泉');
      t.lostSkills=new Set(['铁拳']);
      const cues=events(g.charity(p,killed?q:null),r=>r.p===p ? t : r.options.includes(reward) ? reward : first(r))
        .filter(e=>e.cue?.label==='筹款');
      assert.deepEqual(cues.map(e=>e.focus.id),killed?[q.id,t.id]:[t.id]);
      assert.equal(cues.filter(e=>!e.cue.followUp).length,1);
      assert.ok(cues.every(e=>e.cue.ownerName===p.name));
      assert.equal(cues.at(-1).cue.kind,reward===grow?'recover':reward===draw?'draw':'status');
    }
  }
});

test('暴食后执念摸牌带上花瓣标记，同时触发光合时仍保留芽',()=>{
  const [g,p]=table('巴伦大男爵&莉莉康乃馨');
  g.round=2;
  g.gainSkill(p,'铁拳');
  const [loss,draw]=events(g.gluttony(p));
  assert.equal(loss.cue.lost,'铁拳');
  assert.deepEqual(draw.cue,{kind:'draw',count:1,skill:'执念'});
  assert.deepEqual(events(g.drawCards(p,1))[0].cue,{kind:'draw',count:1});
  g.gainSkill(p,'光合');
  g.active=p;
  g.phase='摸牌';
  const [both]=events(g.afterSkillLoss(p,['橡胶']));
  assert.deepEqual(both.cue,{kind:'draw',count:1,skill:'执念',bud:true});
  assert.ok(g.hasBud(p.hand.at(-1)));
});

test('逃亡得牌从实际牌堆飞出，找不到生命归还时没有飞牌',()=>{
  for (const zone of ['pile','discard',null]) {
    const [g,p,q]=table('偎取');
    const c=card('生命归还');
    if (zone) g[zone].push(c);
    const gains=events(g.escape(p,q)).filter(e=>e.cue?.label==='逃亡得牌');
    assert.equal(gains.length,zone ? 1 : 0);
    if (zone) {
      assert.equal(gains[0].cue.fromDiscard,zone==='discard');
      assert.equal(gains[0].card,c);
      assert.equal(p.hand.at(-1),c);
    }
  }
});

test('生命归还对所有使用者显示相同牌名，额外封锁效果仍按归还技能结算',()=>{
  const [g,p,q]=table('偎取');
  g.run().next();
  for (const user of [p,q]) {
    g.active=user;
    g.phase='出牌';
    const [life]=g.pile.splice(g.pile.findIndex(c=>c.name==='生命归还'),1);
    user.hand.push(life);
    const result=events(g.play(user,life,[]),()=>null).find(e=>e.text.includes('下一张牌无距离限制'));
    assert.equal(result.focus,user);
    assert.deepEqual(result.cue,{kind:'status',label:'生命归还'});
    assert.equal(result.text.includes('锁定技失效'),user===p);
  }
});

test('日奈的羽槛标出转化，黒槛只在横置后指向实际目标，黑枪区分普通杀与火杀',()=>{
  const [g,p,q]=table('日奈');
  for (const linked of [false,true]) {
    p.hand=[{...card('驳令'),suit:'♣'}];
    q.linked=linked;
    const steps=events(g.play(p,p.hand[0],[q]),()=>null);
    assert.equal(steps[0].cue.cage,'连营');
    const draws=steps.filter(e=>e.cue?.skill==='黒槛');
    assert.deepEqual(draws.map(e=>[e.focus.id,e.cue.linkedSeat]),linked?[]:[[p.id,q.id]]);
  }
  for (const slash of ['攻','炎攻']) {
    const [hit]=events(g.damage(q,p,1,slash==='攻'?'普通':'火',{slash}));
    assert.equal(hit.cue.gunner,slash==='攻'?p.id:undefined);
  }
});

test('灵魂之王首次濒死黄泉只播一次，出窍标记和魄各自结算',()=>{
  const [g,p,q]=table('布鲁克【灵魂之王】');
  p.hp=0;
  assert.equal(events(g.dying(p,q)).filter(e=>e.cue?.skill==='黄泉').length,1);
  assert.deepEqual(events(g.cardTraits(p,card(),true,true)).map(e=>e.cue.delta),[1]);
  const red=events(g.cardTraits(p,{...card(),suit:'♥'},true,true));
  assert.deepEqual(red.map(e=>[e.cue.skill,e.cue.delta]),[['魂汲',undefined],['出窍',-1]]);
});

test('魂汲判红或取消不播消耗，判黑区分回复和体力流失',()=>{
  for (const branch of ['红','取消','回复','流失']) {
    const [g,p,q]=table('布鲁克【灵魂之王】');
    p.hp--;p.soulMarks=1;
    g.pile.push({...card(),suit:branch==='红'?'♥':'♣'});
    const ev=events(g.damage(q,p),r=>r.options.length===1 ? first(r) :
      branch==='取消' ? null : r.options[Number(branch==='流失')]);
    const cost=ev.filter(e=>e.cue?.skill==='魂汲');
    assert.deepEqual(cost.map(e=>e.cue.drain),branch==='回复'?[null]:branch==='流失'?[q.id]:[]);
  }
});

test('门门防御判黑只标记一次关门，判红放弃弃牌时不关门',()=>{
  for(const red of [true,false]) {
    const [g,p,q]=table('布鲁诺');
    g.active=q; g.round=2; p.hand=[card()];
    g.pile.push({...card(),suit:red?'♥':'♠'});
    const ev=events(g.avoidCard(p,q,'攻'),r=>r.options.includes('发动')?'发动':null);
    assert.deepEqual(ev.filter(e=>e.cue?.skill==='门门').map(e=>e.cue.kind),red?[]:['status']);
  }
});

test('服毒转桃飞向实际目标，庸医和服毒的毒标记按结算顺序区分',()=>{
  const [g,p,t]=table('希鲁鲁克');
  g.pile.push({...card('闪'),suit:'♦'});
  p.poisonMarks=1;
  t.hp=2;
  p.hand=[card('毒')];
  const list=events(g.play(p,p.hand[0],[t])).filter(e=>e.cue?.skill);
  assert.deepEqual(list.map(({focus,cue})=>[focus.id,cue.skill,cue.label]),[
    [1,'服毒','桃'],[0,'庸医','毒 −1'],[0,'庸医','毒 +1'],[1,'庸医','+1'],[0,'服毒','毒 +1']
  ]);
  assert.equal(list[0].cue.healer,p.id);
  assert.equal(list[3].cue.healer,p.id);
});

test('庸医救治、失血和弃牌只在各自确实结算时出现',()=>{
  const [g,p,t]=table('希鲁鲁克');
  t.hp=0;
  g.pile.push({...card('闪'),suit:'♥'});
  const saved=events(g.usePeach(p,t));
  assert.deepEqual(saved.filter(e=>e.cue?.skill==='庸医').map(e=>e.cue?.label),['+2','+1']);
  g.pile.push(card('闪'));
  const loss=events(g.usePeach(p,t));
  assert.deepEqual(loss.filter(e=>e.cue?.skill==='庸医').map(e=>e.cue?.kind),['loss','recover']);
  g.pile.push({...card('闪'),suit:'♣'});
  t.hand=[card()];
  const paid=events(g.usePeach(p,t),r=>r.options[0]);
  assert.equal(paid.find(e=>e.cue?.kind==='move').cue.skill,'庸医');
  assert.ok(!events(g.heal(t)).some(e=>e.cue?.skill));
});

test('残生多枚毒只加伤一点，转移后只标记最终目标，反噬后再减一枚毒',()=>{
  const [g,p,t,proxy,other]=table('希鲁鲁克');
  p.poisonMarks=2;
  g.entrustment={owner:p,ward:t,proxy};
  proxy.linked=other.linked=true;
  proxy.armor=2;
  const hits=events(g.damage(t,p,1,'火')).filter(e=>e.cue?.poisonBonus);
  assert.deepEqual(hits.map(({focus,cue})=>[focus.id,cue.poisoner,cue.poisonBonus,cue.absorbed]),[[proxy.id,p.id,1,2]]);
  assert.equal(other.hp,2);
  t.skills=['橡胶'];
  assert.ok(!events(g.damage(t,p,1,'雷')).some(e=>e.cue?.poisonBonus));
  const feedback=events(g.turn(p),()=>null).filter(e=>e.cue?.skill==='残生');
  assert.deepEqual(feedback.map(({focus,cue})=>[focus.id,cue.kind,cue.amount ?? cue.label]),[
    [p.id,'loss',2],[p.id,'status','毒 −1']
  ]);
  assert.equal(p.poisonMarks,1);
});

test('书室只在拼点获胜且实际翻面时加印，平点收明书，烧书和同意复原分开',()=>{
  const [g,p,t]=table('夏洛特·蒙多尔');
  const compare=rank=>{
    const top={...card('闪'),rank}, drawn={...card(),rank:'8'};
    g.pile.push(top,drawn);
    const steps=events(g.study(p,t),r=>r.optional?'发动':r.options[0]);
    const [draw,reveal,duel]=steps;
    assert.deepEqual([draw.focus.id,draw.cue.kind,draw.cue.skill,draw.cue.count],[t.id,'draw','书室',1]);
    assert.deepEqual([reveal.focus.id,reveal.cue.kind,reveal.cue.skill],[p.id,'reveal','书室']);
    assert.equal(reveal.card,top);
    assert.equal(duel.cue.kind,'compare');
    assert.deepEqual(duel.cue.cards,[top,drawn]);
    return steps;
  };
  t.skills=['佛陀'];
  assert.ok(!compare('K').some(e=>e.cue?.flip || e.cue?.kind==='status' && e.cue?.skill==='书室'));
  t.skills=[];
  assert.ok(compare('K').some(e=>e.focus===t && e.cue?.flip && e.cue?.skill==='书室'));
  const entry=compare('8').find(e=>e.cue?.kind==='move');
  assert.equal(entry.card,p.books[0]);
  assert.equal(entry.cue.skill,'书室');
  const burned=events(g.burnBooks(p),()=>'发动').filter(e=>e.cue?.skill==='书室');
  assert.deepEqual(burned.map(({focus,cue})=>[focus.id,cue.kind,cue.label]),[[p.id,'move',undefined],[t.id,'status','复原']]);
});

test('寂静范围外看不到书室翻开的牌、拼点牌和入书牌面',()=>{
  const [g,viewer,p,t]=table('夏洛特·蒙多尔');
  p.skills=['书室'];
  g.active=p;
  g.silence={owner:t,group:[p,t]};
  const top={...card('毒'),rank:'2'};
  g.pile.push(top,card());
  const steps=events(g.study(p,t));
  assert.ok(steps.every(e=>!e.card && !e.cue?.cards && e.cue?.kind!=='reveal'));
  assert.equal(p.books[0],top);
  assert.ok(g.isHidden(top,viewer));
});

test('文书暗存和移书只公开数量，重复记录不带虚拟牌牌名',()=>{
  const [g,p]=table('夏洛特·蒙多尔');
  p.hand=[card('攻'),card('毒')];
  const [place]=events(g.writing(p),r=>r.options.slice());
  assert.equal(place.card,null);
  assert.deepEqual(place.cue,{kind:'move',skill:'文书',from:p.id,to:p.id,count:2});
  p.writtenNames.add('闪');
  const [spend,repeat]=events(g.writeCard(p,{name:'闪',writing:true}));
  assert.equal(spend.card,null);
  assert.deepEqual(spend.cue,{kind:'move',skill:'文书',from:p.id,to:undefined,count:2});
  assert.deepEqual(repeat.cue,{kind:'status',label:'重复',skill:'文书'});
});

test('魅惑给牌与回赠方向相反，花魁只展示首次摸牌和实际弃牌，伪装只暴露公开身份',()=>{
  const [g,p,t]=table('小紫');
  t.gender='男';
  p.hand=[card()];
  const charm=events(g.charm(p,t),r=>r.p===p ? r.options[0] : r.options.slice());
  assert.deepEqual(charm.map(({cue})=>[cue.skill,cue.kind,cue.from,cue.to,cue.returned]),[
    ['魅惑','move',0,1,undefined],['魅惑','move',1,0,true],['魅惑','loss',undefined,undefined,undefined]
  ]);
  const wine={...card('酒'),suit:'♣'};
  p.hand=[wine];
  const oiran=events(g.play(p,wine,[]),r=>[r.options[0]]).filter(e=>e.cue?.skill==='花魁');
  assert.deepEqual(oiran.map(e=>e.cue?.kind),['draw','move']);
  assert.ok(!events(g.cardTraits(p,wine,true)).some(e=>e.cue?.skill==='花魁'));
  t.hand=[card(),card()];
  const death=events(g.die(p,t));
  assert.deepEqual(death.find(e=>e.cue?.label==='伪装').cue,{kind:'status',label:'伪装'});
  const cost=death.find(e=>e.cue?.skill==='伪装');
  assert.equal(cost.focus,t);
  assert.equal(cost.cue.count,2);
});

const gear5='蒙奇·D·路飞【五档】';

test('自由摸牌后仅在确实使用锦囊时标出施放者和目标',()=>{
  for (const use of [false,true]) {
    const [g,p,t]=table(gear5);
    p.hand=[card()];
    const list=events(g.drop(p,p.hand.slice()),r=>{
      if (r.options[0]?.freedom) return use ? r.options.find(c=>c.name==='单挑') : null;
      return r.type==='multi' ? [t] : first(r);
    });
    const marked=list.filter(e=>e.cue?.skill==='自由');
    assert.deepEqual(marked.map(e=>e.cue.kind),use?['status','use']:['status']);
    if (use) assert.deepEqual(marked[1].cue,{kind:'use',skill:'自由',source:p.id,targets:[t.id]});
  }
});

test('笑颜区分补血、补牌、免疫和体力流失，不标记常规摸牌',()=>{
  const [g,p,t]=table(gear5);
  p.hp=1;
  const list=events(g.turn(p),r=>r.type==='discard' ? p.hand.slice(0,r.count) : null);
  const smile=list.filter(e=>e.cue?.skill==='笑颜');
  assert.deepEqual(smile.map(({cue})=>[cue.kind,cue.amount ?? cue.count]),[
    ['recover',p.max-1],['draw',p.max-2],['loss',p.max-1]
  ]);
  const [immune]=events(g.damage(p,t,2));
  assert.deepEqual(immune.cue,{kind:'status',skill:'笑颜',label:'免疫'});
});

test('信念空手和弃装备分别标出减伤值',()=>{
  const [g,p,t]=table(gear5);
  g.active=t;
  p.gear=[card('青釭剑'),card('八卦阵')];
  const block=events(g.damage(p,t,3),r=>r.type==='multi' ? r.options.slice() : first(r));
  assert.deepEqual(block.map(({cue})=>[cue.skill,cue.kind,cue.amount ?? cue.count]),[
    ['信念','status',1],['信念','move',2]
  ]);
});

test('护伴仅在支付后指向被保护者',()=>{
  const [g,p,t,ally]=table(gear5);
  g.active=t;
  ally.tags=['草帽一伙'];
  p.hand=[card(),card()];
  assert.deepEqual(events(g.protectCrew(ally,'翻面'),()=>null),[]);
  const [save]=events(g.mass(t,'连营',[ally]));
  assert.deepEqual(save.cue,{kind:'move',skill:'护伴',from:p.id,to:undefined,count:1,protectedSeat:ally.id});
});

test('幽灵造成伤害时红黑均得灵，判黑标出被保护者，受伤后只给伤害来源加灵',()=>{
  const [g,p,t]=table('佩罗娜');
  const [,guard,black]=events(g.damage(t,p));
  assert.deepEqual(guard.cue,{kind:'status',skill:'幽灵',label:'无效',protectedSeat:t.id});
  g.pile.push({...card(),suit:'♥'});
  const [,red]=events(g.damage(t,p));
  for (const gain of [black,red]) {
    assert.equal(gain.focus,p);
    assert.deepEqual(gain.cue,{kind:'status',skill:'幽灵',label:'灵 +1'});
  }
  const [hit,gift]=events(g.damage(p,t));
  assert.equal(hit.cue.kind,'loss');
  assert.equal(gift.focus,t);
  assert.deepEqual(gift.cue,{kind:'status',skill:'幽灵',label:'灵 +1',sender:p.id});
});

test('炸弹转移灵时无判定、无伤害，仅在实际失去幽灵时标出失技',()=>{
  for (const ghost of [true,false]) {
    const [g,p,,,t]=table('佩罗娜');
    p.spirits=1;
    if (!ghost) p.skills=['炸弹'];
    const list=events(g.activate(p,'炸弹',t));
    assert.equal(list.length,ghost ? 2 : 1);
    assert.equal(list[0].focus,t);
    assert.deepEqual(list[0].cue,{kind:'status',skill:'炸弹',label:'灵 +1',sender:p.id});
    if (ghost) {
      assert.equal(list[1].focus,p);
      assert.deepEqual(list[1].cue,{kind:'status',label:'炸弹',lostSkills:['幽灵']});
    }
  }
});

test('消极按有效花色封手或触发火伤，幽灵抵消不命中，护甲、转移和传导只标记实际目标一次',()=>{
  for (const mode of ['封手','抵消','失感','吸收','转移']) {
    const [g,p,t,u,owner]=table('佩罗娜');
    g.active=t;
    t.spirits=1;
    t.linked=u.linked=true;
    t.armor=Number(mode==='吸收');
    if (mode==='转移') g.entrustment={owner,ward:t,proxy:u};
    if (mode==='失感') t.skills=['失感'];
    const red=()=>({...card(),suit:'♦'});
    g.pile.push(red(),red(),mode==='抵消' ? card() : red(),['封手','失感'].includes(mode) ? card() : red());
    const list=events(g.playPhase(t),()=>null);
    assert.deepEqual(list[0].cue,{kind:'judge',label:'消极',passed:mode!=='封手'});
    if (mode==='封手') assert.deepEqual(list[1].cue,{kind:'status',skill:'消极',label:'消极'});
    const hits=list.filter(e=>e.cue?.negativeSource!==undefined);
    const victim=mode==='转移' ? u : t;
    const expected=['封手','抵消'].includes(mode) ? [] : [[victim.id,p.id,mode==='吸收'?'status':'loss']];
    assert.deepEqual(hits.map(({focus,cue})=>[focus.id,cue.negativeSource,cue.kind]),expected);
  }
});

test('寂静范围外不通过消极特效公开判定结果与火伤来源',()=>{
  const [g,viewer,p,t]=table('佩罗娜');
  viewer.skills=[];
  g.active=t;
  g.silence={owner:p,group:[p,t]};
  p.skills=['消极'];
  t.spirits=1;
  g.pile.push({...card(),suit:'♥'});
  const [judge,hit]=events(g.playPhase(t),()=>null);
  assert.equal(judge.card,null);
  assert.deepEqual(judge.cue,{kind:'judge',label:'暗牌'});
  assert.deepEqual(hit.cue,{kind:'loss',amount:1});
});

test('火拳区分转化杀、原生火杀与义愤胜负，其他角色的火杀不附带火拳',()=>{
  for (const [name,level] of [['攻','normal'],['炎攻','strong'],['雷攻',undefined]]) {
    const [g,p,q]=table('波特卡斯·D·艾斯');
    p.hand=[card(name)];
    const attack=events(g.play(p,p.hand[0],[q])).find(e=>e.cue?.kind==='attack');
    assert.equal(attack.cue.fireFist,level);
    assert.equal(q.hp,level==='strong'?2:3);
  }
  const [g,p,q]=table('波特卡斯·D·艾斯');
  assert.equal(events(g.indignantSlash(p,q,true))[0].cue.fireFist,'strong');
  assert.equal(events(g.indignantSlash(q,p))[0].cue.fireFist,undefined);
});

test('求援交牌和空手转移都指向实际接手者，空手时不生成飞牌',()=>{
  for (const count of [0,2]) {
    const [g,p,q,r]=table('波特卡斯·D·艾斯');
    p.delays=[card('围城')];
    p.hand=Array.from({length:count},()=>card('闪'));
    const list=events(g.offerAppeal(p,q,'攻'),req=>req.options?.includes(r)?r:null);
    const cue=list.find(e=>e.cue?.skill==='求援').cue;
    assert.deepEqual([cue.from,cue.to,cue.kind,cue.count],[p.id,r.id,count?'move':'status',count||undefined]);
  }
});

test('镜世记录所有开镜席位，单目标改指与多目标护镜只标出实际涉及的席位',()=>{
  const [g,b,p,q,r,s]=table('夏洛特·布蕾');
  assert.deepEqual(g.run().next().value.cue.mirrorTargets,g.players.map(t=>t.id));
  b.hand=[card(),card()];
  g.phase='出牌';
  g.active=p;
  const choose=req=>req.options?.includes(r)?r:first(req);
  const redirect=events(g.retarget(p,'攻',q),choose).find(e=>e.cue?.label==='反射');
  assert.deepEqual([redirect.cue.mirrorFrom,redirect.cue.mirrorTo],[q.id,r.id]);
  g.round++;
  r.mirror=false;
  const shield=events(g.reflected(p,'箭雨',[q,r,s])).find(e=>e.cue?.label==='反射');
  assert.deepEqual(shield.cue.mirrorTargets,[q.id,s.id]);
});

test('护甲全抵也碎镜，补镜后再受伤仍然碎镜，流失体力不碎镜',()=>{
  const [g,b,p,q]=table('夏洛特·布蕾');
  q.mirror=true;
  q.armor=1;
  assert.ok(!events(g.loseHp(q,1,'测试')).some(e=>e.cue?.mirrorBreak));
  const [firstHit]=events(g.damage(q,p)).filter(e=>e.cue?.mirrorBreak);
  assert.equal(firstHit.cue.absorbed,1);
  b.hand=[card()];
  const set=events(g.activate(b,'镜镜',q)).find(e=>e.cue?.label==='镜镜');
  assert.equal(set.cue.sender,b.id);
  const second=events(g.damage(q,p));
  assert.equal(second.find(e=>e.cue?.mirrorBreak).cue.amount,1);
  assert.ok(!second.some(e=>e.cue?.kind==='draw'));
});

test('百影开局、弃牌和阵亡分别吸收；暴风保护到一枚后不多播',()=>{
  const [g,p,q,r]=table('噩梦路飞');
  const opening=g.run().next().value;
  assert.equal(opening.cue.skill,'百影');
  assert.equal(opening.cue.delta,1);
  const gains=it=>events(it).filter(e=>e.cue?.skill==='百影').map(e=>[e.focus.id,e.cue.shadowFrom,e.cue.delta]);
  p.hand=[card()];
  q.hand=[card(),card()];
  r.hand=[card()];
  assert.deepEqual(gains(g.drop(p,p.hand.slice())),[[p.id,p.id,2]]);
  assert.deepEqual(gains(g.drop(q,q.hand.slice())),[[p.id,q.id,4]]);
  assert.deepEqual(gains(g.die(r,null)),[[p.id,r.id,2],[p.id,r.id,r.max]]);
  p.stormTurn=true;
  const delta=1-p.shadowMarks;
  assert.equal(events(g.changeShadows(p,-99,'暴走'))[0].cue.delta,delta);
  assert.deepEqual(events(g.changeShadows(p,-1,'暴走')),[]);
});

test('寂静组外的百影仍吸收但不指向来源，暗置火杀不泄露火拳',()=>{
  const [g,,p,q]=table('噩梦路飞');
  g.active=p;
  g.silence={owner:p,group:[p,q]};
  p.skills=['火拳'];
  p.hand=[card('炎攻'),card('闪')];
  const cue=events(g.drop(p,[p.hand[1]])).find(e=>e.cue?.skill==='百影').cue;
  assert.equal(cue.delta,2);
  assert.equal(cue.shadowFrom,undefined);
  assert.ok(!events(g.play(p,p.hand[0],[q])).some(e=>e.cue?.fireFist));
});

test('泰格只对实际复原的座位断链，原有翻面与摸牌次数保留',()=>{
  const [g,p,q,r,s]=table('费舍尔·泰格');
  q.faceDown=true;
  r.linked=true;
  const list=events(g.offerLiberation(p),()=>[q,r,s]);
  const restored=list.filter(e=>e.cue?.skill==='解放');
  assert.deepEqual(restored.map(e=>[e.focus.id,e.cue.flip]),[[q.id,true],[r.id,false]]);
  assert.equal(list.find(e=>e.cue?.label==='解放').cue.restored,2);
  assert.equal(list.find(e=>e.cue?.kind==='draw').cue.count,2);
  assert.equal(events(g.restore(s,p,'解放')).length,0);
});

test('失爱支付、增伤与最终扣血依次演出，放弃时不发动',()=>{
  const [g,p,q]=table('费舍尔·泰格');
  q.tags=['人类'];
  q.faction='军';
  assert.equal(events(g.damage(q,p),()=>null).some(e=>e.cue?.skill==='失爱'),false);
  const list=events(g.damage(q,p),r=>r.title==='失爱'?'发动':null);
  assert.deepEqual(list.filter(e=>e.cue?.skill==='失爱').map(e=>[e.focus.id,e.cue.kind,e.cue.sender]),
    [[p.id,'loss',undefined],[q.id,'status',p.id]]);
  assert.equal(list.find(e=>e.focus===q && e.cue?.kind==='loss').cue.amount,2);
});

test('不屈区分桃被挡回和濒死加成，普通回复不带水流',()=>{
  const [g,p,q]=table('费舍尔·泰格');
  p.hp=-1;
  q.tags=['人类'];
  assert.equal(events(g.usePeach(q,p))[0].cue.skill,'不屈');
  assert.equal(p.hp,-1);
  q.tags=['鱼人'];
  const save=events(g.usePeach(q,p)).find(e=>e.cue?.kind==='recover');
  assert.deepEqual([save.cue.defiant,save.cue.label,p.hp],[true,'+2',1]);
  assert.equal(events(g.usePeach(q,p))[0].cue.defiant,undefined);
});

test('镜世只在其他角色首次碎镜并摸牌时回流，自身弃牌补镜才拼合',()=>{
  const [g,b,q,r]=table('夏洛特·布蕾');
  const hit=(t,answer)=>{t.mirror=true;return events(g.damage(t,r),answer);};
  const reward=hit(q).find(e=>e.cue?.kind==='draw');
  assert.deepEqual([reward.focus.id,reward.cue.count,reward.cue.mirrorFrom],[b.id,1,q.id]);
  const second=hit(q);
  assert.ok(second.some(e=>e.cue?.mirrorBreak));
  assert.ok(!second.some(e=>e.cue?.kind==='draw'));
  assert.ok(!hit(b,()=>null).some(e=>e.cue?.kind==='draw' || e.cue?.skill==='镜世'));
  const repair=hit(b);
  assert.ok(!repair.some(e=>e.cue?.kind==='draw'));
  assert.equal(repair.find(e=>e.cue?.label==='镜').cue.skill,'镜世');
  assert.ok(b.mirror);
});
