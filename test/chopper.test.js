'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,bot,generals,deck,forms,rumbleSkill}=require('../src/js/game');
const name='托尼·托尼·乔巴';
const card=(rank='5',name='闪')=>({rank,name,suit:'♠'});
function setup(role='主') {
  const g=new Game({general:name,role,random:()=>0.48});
  for (const p of g.players) {
    p.hand=[];
    if (p.id) {
      p.skills=[];
      p.max=p.hp=4;
    }
  }
  g.pile=Array.from({length:40},()=>card());
  g.active=g.players[0];
  g.phase='出牌';
  return g;
}
function run(stream,pick=()=>null) {
  let item=stream.next();
  while (!item.done) {
    const r=item.value;
    item=stream.next(r.type==='discard' ? r.p.hand.slice(0,r.count) : pick(r));
  }
  return item.value;
}
function blue(g,rank) {
  const p=g.players[0],cost=card(rank);
  p.hand.push(cost);
  run(g.activate(p,'蓝波',p),r=>r.title==='蓝波'?cost:null);
  assert.equal(g.pile.at(-1),cost);
  assert.ok(!g.discard.includes(cost));
}

test('人人果实入局资料、开局可选形态、变形不污染其他对局',()=>{
  const g=setup('忠'),[p]=g.players;
  assert.deepEqual([p.name,p.alias,p.pack,p.faction,p.hp,p.gender,p.rarity,p.ability],
    [name,'船医','人人果实','贼',3,'男','稀有','打']);
  assert.deepEqual(p.tags,['草帽一伙','磁鼓王国','动物','能力者']);
  assert.equal(p.derived.length,10);
  assert.ok(require('node:fs').existsSync(require('node:path').join(__dirname,'..',p.portrait)));
  const stream=g.run(),start=stream.next().value;
  assert.equal(start.title,'变形');
  assert.match(start.reason,/游戏开始/);
  assert.equal(start.optional,true);
  assert.deepEqual(start.options,forms);
  stream.next('人类');
  assert.equal(p.form,'人类');
  assert.deepEqual(p.tags,['草帽一伙','磁鼓王国','人类','能力者']);
  assert.deepEqual(generals.find(h=>h.name===name).skills,['变形','蓝波','怪物','船医']);
  assert.equal(setup().lord.hp,4);
  const other=setup();
  run(other.changeForm(other.lord));
  assert.equal(other.lord.form,undefined);
  assert.deepEqual(other.lord.tags,['草帽一伙','磁鼓王国','动物','能力者']);
});

test('变形在回合开始前决定摸牌数量，人兽到出牌阶段才弃手牌，额外阶段不能换形态',()=>{
  const g=setup(),[p,q,r]=g.players;
  run(g.changeForm(p),()=> '人类');
  const gear=card('2','仁王盾');p.gear.push(gear);
  run(g.turn(p),r=>{
    if(r.title==='变形'){
      assert.equal(p.hand.length,0);
      assert.match(r.reason,/你的回合开始前/);
      return '人兽';
    }
    if(r.title==='人兽'){
      assert.equal(g.phase,'出牌');
      assert.equal(r.options.length,3);
      assert.ok(!r.options.includes(gear));
      return r.options[0];
    }
  });
  assert.deepEqual([p.hand.length,p.form,g.distance(p,r),g.distance(q,p)],[2,'人兽',1,1]);
  p.hand=[];
  g.phase='出牌';
  run(g.turn(p),r=>r.title==='变形'?'兽类':null);
  assert.deepEqual([p.hand.length,p.form,g.distance(p,r),g.distance(q,p)],[2,'兽类',1,2]);
  g.phase='出牌';g.extraPlay=true;
  run(g.playPhase(p),r=>assert.notEqual(r.title,'变形'));
  assert.deepEqual([g.distance(p,r),g.distance(q,p),p.form],[1,2,'兽类']);
});

test('变形先于判定，跳过出牌阶段也可从兽类切换到人类并多摸一张',()=>{
  const g=setup(),p=g.lord;
  run(g.changeForm(p),()=> '兽类');
  p.delays=[card('6','围城')];
  const turn=g.turn(p);
  const first=turn.next().value;
  assert.equal(first.title,'变形');
  assert.equal(p.delays.length,1);
  let step=turn.next('人类');
  while(!step.done){
    assert.notEqual(step.value.title,'变形');
    assert.notEqual(step.value.type,'play');
    step=turn.next(null);
  }
  assert.deepEqual([p.form,p.hand.length,g.skipPlay],['人类',3,true]);
});

test('乔巴的对局立绘随形态切换，蓝波期间优先使用临时形态，不改原立绘',()=>{
  const {portraitFor}=require('../src/js/hero-profiles');
  const g=setup(),[p,other]=g.players,hero=generals.find(h=>h.name===name);
  const base='assets/generals/chopper.jpg';
  assert.equal(portraitFor(p),base);
  assert.equal(portraitFor({...other,form:'人类'}),other.portrait);
  for (const [form,file] of [['人兽',base],['人类','assets/generals/chopper_human.jpg'],['兽类','assets/generals/chopper_beast.jpg']]) {
    run(g.changeForm(p),()=>form);
    assert.equal(portraitFor(p),file,form);
  }
  for (const [rumble,file] of Object.entries({重量:'heavy',跳跃:'jump',毛皮:'guard',腕力:'arm',头脑:'brain',鹿角:'horn',脚力:'walk',怪物:'monster'})) {
    assert.equal(portraitFor({...p,rumble}),'assets/generals/chopper_'+file+'.jpg',rumble);
  }
  assert.equal(portraitFor({...p,rumble:'未知'}),base);
  blue(g,'K');
  assert.equal(portraitFor(p),'assets/generals/chopper_walk.jpg');
  run(g.turn(p));
  assert.equal(portraitFor(p),'assets/generals/chopper_beast.jpg');
  assert.equal(p.portrait,base);
  assert.equal(portraitFor(hero),base);
});

test('乔巴的图鉴只收录有独立插画的形态，顺序与变形、蓝波、怪物一致',()=>{
  const {portraitFor,portraitForms}=require('../src/js/hero-profiles');
  const hero=generals.find(h=>h.name===name);
  const gallery=Object.keys(portraitForms[name]);
  assert.deepEqual(gallery,[...hero.derived,'怪物']);
  const paths=gallery.map(form=>portraitFor({...hero,form}));
  assert.equal(paths[0],hero.portrait);
  assert.equal(new Set(paths).size,11);
  for (const file of paths) assert.ok(require('node:fs').existsSync(require('node:path').join(__dirname,'..',file)),file);
  assert.equal(hero.form,undefined);
});

test('蓝波到期先恢复原形态，再选择本回合形态',()=>{
  const g=setup(),p=g.lord;
  run(g.changeForm(p),()=> '兽类');
  blue(g,'K');
  let prompts=0;
  run(g.turn(p),req=>{
    if(req.title!=='变形')return;
    prompts++;
    assert.deepEqual([p.rumble,p.form,p.hand.length],[null,'兽类',0]);
    assert.deepEqual(req.options,['人兽','人类']);
    return '人类';
  });
  assert.deepEqual([prompts,p.form,p.hand.length],[1,'人类',3]);
});

test('蓝波覆盖全部点数，放回暗牌不触发毒，可取消，仅用手牌或装备，每阶段一次',()=>{
  const names=['重量','重量','跳跃','跳跃','毛皮','毛皮','腕力','头脑','头脑','鹿角','鹿角','脚力','脚力'];
  for(const [i,rank] of ['A','2','3','4','5','6','7','8','9','10','J','Q','K'].entries()){
    const g=setup(),p=g.lord;
    blue(g,rank);
    assert.ok(p.skills.includes('船医'));
    assert.equal(p.rumble,names[i]);assert.ok(p.skills.includes(names[i]));
  }
  assert.ok(deck.every(c=>rumbleSkill(c)));
  const g=setup(),p=g.lord,poison=card('5','毒'),equipment=card('2','白银狮子');
  p.hand=[poison];p.gear=[equipment];p.delays=[card('4','断粮')];p.cargo=[card()];
  run(g.activate(p,'蓝波',p),r=>{assert.deepEqual(r.options,[poison,equipment]);return null});
  assert.equal(p.rumbleCount,0);
  run(g.activate(p,'蓝波',p),()=>poison);
  assert.equal(g.top(),poison);
  assert.equal(p.hp,4);
  assert.throws(()=>run(g.activate(p,'蓝波',p)),/无效/);
  p.hp=3;g.extraPlay=true;
  run(g.playPhase(p));
  run(g.activate(p,'蓝波',p),()=>equipment);
  assert.equal(g.top(),equipment);
  assert.deepEqual([p.rumbleCount,p.hp,p.rumble],[2,4,'重量']);
  assert.ok(!p.skills.includes('毛皮'));
});

test('重量必须一次弃两张，手牌和装备可混选，按支付后的距离统一失去或回复体力',()=>{
  for(const recover of [true,false]) {
    const g=setup(),[p,q,r,,,,,s]=g.players;
    q.hp=r.hp=s.hp=3;
    blue(g,'A');
    p.hand=[card()];
    assert.deepEqual(g.skillTargets(p,'重量'),[]);
    const ship=card('5','赤兔');p.gear.push(ship);
    assert.equal(g.distance(p,r),1);
    run(g.activate(p,'重量',p),req=>{
      assert.equal(req.type,'multi');assert.equal(req.count,2);assert.equal(req.min,2);
      assert.deepEqual(req.options,[p.hand[0],ship]);return null;
    });
    assert.ok(!g.phaseUsed.has('重量'));
    assert.throws(()=>run(g.activate(p,'重量',p),()=>[ship]),/无效/);
    run(g.activate(p,'重量',p),req=>{
      if(req.type==='multi')return req.options;
      if(req.title==='重量')return req.options[Number(recover)];
    });
    const expected=recover ? 4 : 2;
    assert.deepEqual([p.hp,q.hp,r.hp,s.hp,g.discard.length],[4,expected,3,expected,2]);
    p.hand=[card(),card()];
    assert.deepEqual(g.skillTargets(p,'重量'),[]);
  }
});

test('跳跃对手牌的杀和距离锦囊生效，保留防具、寂静、攻击次数与存牌限制',()=>{
  const g=setup(),[p,,,t]=g.players;
  blue(g,'4');t.hand=[card()];
  for(const name of ['攻','夺粮','断粮','互市']) {
    const c=card('5',name);
    p.hand=[c];p.cargo=[];
    assert.ok(g.plan(p,c).targets.includes(t));
    p.hand=[];p.cargo=[c];
    assert.ok(!g.plan(p,c).targets.includes(t));
  }
  const hit=card('5','攻');p.hand=[hit];
  assert.equal(g.distance(p,t),3);
  t.gear=[card('2','仁王盾')];
  assert.ok(g.plan(p,hit).targets.includes(t));
  assert.equal(g.plan(p,hit).blocked.get(t),'仁王盾');
  t.gear=[];g.silence={owner:p,group:[p]};assert.ok(!g.plan(p,hit).targets.includes(t));
  g.silence=null;g.attacks=1;assert.ok(!g.plan(p,hit).targets.includes(t));
});

test('毛皮回合内免疫伤害、回合外减一点，失去体力照常且免疫不触发传导',()=>{
  const g=setup(),[p,q]=g.players;
  blue(g,'6');p.linked=q.linked=true;
  run(g.damage(p,q,3,'雷'));
  assert.deepEqual([p.hp,q.hp,p.linked],[4,4,true]);
  run(g.loseHp(p,1,'测试'));
  g.active=q;run(g.damage(p,q));run(g.damage(p,q,2));
  assert.equal(p.hp,2);
});

test('腕力不重复放大连环传导，头脑每次造成伤害后可选择摸一张',()=>{
  const g=setup(),[p,q,r]=g.players;
  blue(g,'7');q.linked=r.linked=true;
  run(g.damage(q,p,1,'火'));
  assert.deepEqual([q.hp,r.hp],[2,2]);
  run(g.playPhase(p));blue(g,'9');
  let prompts=0;
  const choose=req=>{
    if(req.title==='头脑')return ++prompts===1?'发动':null;
  };
  run(g.damage(q,p),choose);run(g.damage(r,p),choose);
  assert.deepEqual([p.hand.length,prompts,q.hp,r.hp],[1,2,1,1]);
});

test('鹿角令邻居自己交手牌或装备，保留判定牌，结算白银狮子，暗交毒不扣血',()=>{
  const g=setup(),[p,q,r,,,,,s]=g.players;
  blue(g,'J');
  const poison=card('3','毒'),lion=card('2','白银狮子'),cost=card();
  p.hand=[cost];q.hand=[poison,card()];q.delays=[card('4','断粮')];
  r.hand=[card()];s.hp=2;s.hand=[card()];s.gear=[lion];
  run(g.activate(p,'鹿角',p),req=>{
    if(req.title!=='鹿角')return;
    if(req.p===p)return cost;
    assert.equal(req.options.length,2);
    return req.p===q ? poison : lion;
  });
  assert.deepEqual(p.hand,[poison,lion]);assert.equal(r.hand.length,1);
  assert.deepEqual([q.hp,q.delays.length,s.hp,s.gear.length],[4,1,3,0]);
  assert.deepEqual(g.skillTargets(p,'鹿角'),[]);
});

test('脚力暂时替换兽类，距离只加一且手牌上限加三，下回合开始恢复原形态',()=>{
  const g=setup(),[p,q,r]=g.players;
  run(g.changeForm(p),()=> '兽类');
  const cost=card('K');p.hand=[cost,...Array.from({length:5},()=>card())];
  run(g.turn(p),req=>{
    if(req.type==='play' && !p.rumble)return {skill:'蓝波',target:p};
    if(req.title==='蓝波')return cost;
  });
  assert.equal(p.hand.length,7);
  assert.deepEqual([g.distance(q,p),g.distance(p,r)],[2,2]);
  assert.ok(!p.skills.includes('变形') && !p.skills.includes('兽类'));
  run(g.turn(p));
  assert.deepEqual([p.hand.length,p.form,g.distance(p,r),g.distance(q,p)],[4,'兽类',1,2]);
  assert.ok(p.skills.includes('变形') && !p.skills.includes('脚力'));
});

test('怪物先加上限和翻面，再摸到新上限，手牌充足时不摸也不弃',()=>{
  for(const n of [0,2,4,5]){
    const g=setup('忠'),p=g.players[0],cost=card('7');
    p.rumbleCount=2;p.hp=1;
    const kept=Array.from({length:n},()=>card('3'));
    p.hand=[cost,...kept];p.gear=[card('2','仁王盾')];p.cargo=[card()];
    const before=g.pile.slice();
    const events=[];
    run(g.activate(p,'蓝波',p),r=>{
      if(r.title==='蓝波')return cost;
      if(r.cue?.kind==='status'){
        assert.deepEqual([p.max,p.hp,p.faceDown,p.hand.length],[4,1,true,n]);
        events.push(r.cue.label);
      }
      if(r.cue?.kind==='draw')events.push(r.cue.count);
    });
    assert.deepEqual(events,n<4?['怪物',4-n]:['怪物']);
    assert.equal(p.hand.length,Math.max(4,n));
    assert.deepEqual(p.hand.slice(0,n),kept);
    if(n<4)assert.equal(p.hand[n],cost);
    else assert.equal(g.pile.at(-1),cost);
    assert.equal(g.pile.length,before.length+1-Math.max(0,4-n));
    assert.equal(g.discard.length,0);
  }
});

test('怪物摸回刚放置的毒时可立即转交，转交后不重复补牌',()=>{
  const g=setup(),[p,q]=g.players,poison=card('5','毒');
  p.rumbleCount=2;p.hand=[poison];
  run(g.activate(p,'蓝波',p),req=>{
    if(req.title==='蓝波')return poison;
    if(req.title==='摸到毒'){
      assert.equal(p.hand.length,5);
      assert.equal(p.hand[0],poison);
      return q;
    }
  });
  assert.equal(q.hand[0],poison);
  assert.deepEqual([p.hp,p.max,p.hand.length],[4,5,4]);
});

test('每三次仅触发怪物，7不叠加腕力，结束先失血再按上限零弃牌，下次轮到时恢复并跳过',()=>{
  const g=setup(),[p,q]=g.players;
  run(g.changeForm(p),()=> '人类');
  for(let cycle=0;cycle<2;cycle++){
    const max=p.max;
    p.hp=max;
    for(let i=1;i<=3;i++){
      const cost=card('7');p.hand=[cost,card()];
      let used=false;
      run(g.turn(p),r=>{
        if(r.type==='play' && !used){used=true;return {skill:'蓝波',target:p}}
        if(r.type==='play' && i===3)assert.equal(p.hand.length,max+1);
        if(r.title==='蓝波')return cost;
      });
      assert.ok(used);assert.equal(p.rumbleCount,i%3);
      if(i<3)assert.equal(p.rumble,'腕力');
    }
    assert.deepEqual([p.rumble,p.hp,p.max,p.faceDown,p.hand.length],['怪物',max-1,max+1,true,0]);
    assert.deepEqual(p.skills,['怪物']);
    q.hp=4;g.active=q;
    run(g.damage(q,p));run(g.damage(p,q,2));
    assert.deepEqual([q.hp,p.hp],[2,max-2]);
    const deckSize=g.pile.length;
    run(g.turn(p),r=>assert.equal(r.type,'event'));
    assert.deepEqual([p.faceDown,p.rumble,g.pile.length],[false,null,deckSize]);
    assert.deepEqual(p.skills,['变形','蓝波','怪物','船医','人类']);
  }
});

test('怪物仅剩一点体力时先用手牌自救，存活后只按上限零弃牌一次',()=>{
  for (const aid of ['药','酒']) {
    const g=setup(),p=g.lord,cost=card('7'),save=card('3',aid);
    p.rumbleCount=2;
    p.hp=1;
    p.hand=[cost,save];
    const stream=g.turn(p),steps=[];
    let item=stream.next();
    while (!item.done) {
      const r=item.value;
      let answer=null;
      if (r.type==='play' && !p.rumble) answer={skill:'蓝波',target:p};
      if (r.title==='蓝波') answer=cost;
      if (r.type==='reply') {
        steps.push('救援');
        assert.equal(r.need,'药');
        assert.ok(r.options.includes(save));
        assert.deepEqual([p.hp,p.hand.length],[0,5]);
        answer=save;
      }
      if (r.type==='discard') {
        steps.push('弃牌');
        assert.deepEqual([p.hp,p.hand.length,r.count],[1,4,4]);
        answer=p.hand.slice();
      }
      item=stream.next(answer);
    }
    assert.deepEqual(steps,['救援','弃牌']);
    assert.deepEqual([p.alive,p.hp,p.hand.length],[true,1,0]);
  }
});

test('怪物失去体力后阵亡，即使对局继续也不会再要求弃牌',()=>{
  const g=setup('忠'),p=g.active,cost=card('7');
  p.hp=1;
  p.rumbleCount=2;
  p.hand=[cost];
  const turn=g.turn(p);
  let s=turn.next();
  while (!s.done) {
    const r=s.value;
    assert.notEqual(r.type,'discard');
    s=turn.next(r.title==='蓝波' ? cost : r.type==='play' && !p.rumble ? {skill:'蓝波',target:p} : null);
  }
  assert.equal(p.alive,false);
  assert.ok(!g.winner);
});

test('怪物按上限零弃牌后新获得的牌可以保留，下回合恢复正常上限',()=>{
  const g=setup(),p=g.lord,cost=card('7');
  p.rumbleCount=2;
  p.hand=[cost];
  let gained;
  run(g.turn(p),r=>{
    if (r.type==='play' && !p.rumble) return {skill:'蓝波',target:p};
    if (r.title==='蓝波') return cost;
    if (r.type==='event' && r.text.includes('弃置了')) {
      assert.deepEqual([g.phase,p.hp,p.hand.length],['弃牌',3,0]);
      gained=g.pile.pop();
      p.hand.push(gained);
    }
  });
  assert.ok(gained);
  assert.deepEqual(p.hand,[gained]);
  run(g.turn(p)); // 翻回并跳过。
  run(g.turn(p));
  assert.equal(p.hand.length,3);
});

test('怪物翻面不打断当前出牌阶段，下一回合翻回跳过，再下一回合正常出牌',()=>{
  const g=setup(),[p,q]=g.players;
  const cost=card('7'),slash=card('9','攻');
  p.hand=[cost,slash];
  p.rumbleCount=2;
  run(g.turn(p),r=>{
    if (r.title==='蓝波') return cost;
    if (r.type!=='play') return;
    if (!p.faceDown) return {skill:'蓝波',target:p};
    if (p.hand.includes(slash)) return {card:slash,targets:[q]};
  });
  assert.equal(q.hp,2);
  assert.ok(p.faceDown);
  run(g.turn(p),r=>assert.notEqual(r.type,'play'));
  assert.ok(!p.faceDown);
  let played=false;
  run(g.turn(p),r=>{if (r.type==='play') played=true;});
  assert.ok(played);
});

test('怪物翻面被提前复原时仍按时解除临时效果且正常行动',()=>{
  const g=setup(),p=g.lord;
  const cost=card('Q');p.hand=[cost];p.rumbleCount=2;
  run(g.activate(p,'蓝波',p),()=>cost);
  assert.equal(p.hand.length,p.max);
  assert.equal(p.faceDown,true);
  run(g.restore(p));
  assert.ok(!p.skills.includes('船医'));
  run(g.turn(p));
  assert.ok(p.skills.includes('船医'));
  assert.deepEqual([p.faceDown,p.rumble,p.hand.length],[false,null,p.hp]);
});

test('人机会选择基础形态并使用蓝波，每次选牌均为合法的手牌或装备',()=>{
  const g=setup(),p=g.lord;
  run(g.changeForm(p),r=>bot(g,r));
  p.hand=[card('5','毒'),card('7','攻')];
  const action=bot(g,{type:'play',p});assert.equal(action.skill,'蓝波');
  run(g.activate(p,action.skill,p),r=>bot(g,r));
  assert.equal(p.rumble,'毛皮');
  assert.equal(p.hp,4);
});

test('第三次蓝波先喝酒，变身可摸回唯一的杀，保留武器攻击两格外的船长',()=>{
  const g=setup('反'),p=g.active,t=g.lord;
  const slash=card('7','攻'),wine=card('9','酒'),sword=card('2','青釭剑');
  p.rumbleCount=2;p.hand=[slash,wine];p.gear=[sword];t.hp=3;
  const play=()=>bot(g,{type:'play',p});
  assert.equal(g.distance(p,t),2);
  assert.equal(play().card,wine);
  run(g.play(p,wine,[]),req=>bot(g,req));
  assert.equal(g.hasWine(p),true);
  assert.equal(play().skill,'蓝波');
  run(g.activate(p,'蓝波',p),req=>bot(g,req));
  assert.equal(p.rumble,'怪物');
  assert.deepEqual(p.gear,[sword]);
  assert.equal(play().card,slash);
  assert.deepEqual(play().targets,[t]);
});

test('第三次蓝波不会为失去形态后够不到、已能击倒或有白银狮子的目标翻面',()=>{
  const g=setup('反'),p=g.active,t=g.lord;
  p.rumbleCount=2;p.hand=[card('7','攻'),card()];t.hp=2;
  const play=()=>bot(g,{type:'play',p});
  run(g.changeForm(p),()=> '兽类');
  assert.equal(play().targets[0],t);
  p.gear=[card('2','雌雄双股剑')];
  t.gear=[card('2','白银狮子')];
  assert.equal(play().targets[0],t);
  t.gear=[];t.hp=1;
  assert.equal(play().targets[0],t);
  t.hp=2;p.hp=1;
  assert.equal(play().targets[0],t);
  p.hp=2;p.hand[1]=card('5','毒');
  assert.equal(play().targets[0],t);
  p.hp=3;g.attacks=1;
  assert.equal(play(),null);
  g.attacks=0;
  assert.equal(play().skill,'蓝波');
  p.gear.push(card('3','引蜂衣'));
  assert.equal(play().targets[0],t);
  p.hp=4;
  assert.equal(play().skill,'蓝波');
});

test('第三次蓝波评估群体锦囊的友伤和补牌空间',()=>{
  const g=setup('反'),p=g.active,q=g.players[1];
  p.rumbleCount=2;p.hand=[card('A','箭雨')];
  const play=()=>bot(g,{type:'play',p});
  assert.equal(play().skill,'蓝波');
  q.support=-3;
  assert.equal(play().card,p.hand[0]);
  q.support=0;
  p.hand.push(card(),card(),card());
  assert.equal(play().card,p.hand[0]);
});

test('船医在扣血前询问，引蜂衣的两点流失减为一点，弃装备照常触发失去装备效果',()=>{
  const g=setup(),[p,q]=g.players;
  const lion=card('2','白银狮子'),hand=card();
  p.hp=2;p.gear=[lion];p.hand=[hand];p.delays=[card('4','断粮')];p.cargo=[card()];
  g.active=q;q.hp=2;q.gear=[card('2','引蜂衣')];
  const stream=g.poison(q,1);
  const ask=stream.next().value;
  assert.equal(ask.title,'船医');
  assert.equal(ask.p,p);
  assert.ok(ask.reason.includes(q.name));
  assert.match(ask.reason,/毒.*2 点体力.*减至 1 点/);
  assert.equal(q.hp,2);
  const pick=stream.next('发动').value;
  assert.deepEqual(pick.options,[hand,lion]);
  let next=stream.next(lion);
  while(!next.done){
    assert.equal(next.value.type,'event');
    next=stream.next();
  }
  assert.deepEqual([p.hp,q.hp,q.alive],[3,1,true]);
  assert.deepEqual(p.hand,[hand]);
  assert.deepEqual(g.discard,[lion]);
  assert.match(g.log.find(e=>e.text.includes('发动【船医】')).text,/从 2 点减至 1 点.*白银狮子/);
});

test('船医将一点流失减到零，不扣血也不产生体力流失事件',()=>{
  const g=setup(),[p,q]=g.players;
  q.hp=1;p.hand=[card()];
  run(g.loseHp(q,1,'毒'),req=>{
    assert.notEqual(req.cue?.kind,'loss');
    if(req.title==='船医')return '发动';
  });
  assert.deepEqual([q.hp,q.alive,p.hand.length,p.shipDoctorUsed],[1,true,0,true]);
  assert.match(g.log.at(-1).text,/从 1 点减至 0 点/);
});

test('船医减免后余下的流失仍可触发濒死，获救后清空时标记且不摸牌',()=>{
  const g=setup(),[p,q]=g.players;
  p.hand=[card()];q.hp=1;q.timeMarks=2;
  const peach=card('6','药');
  q.hand=[peach];
  let rescued=false;
  run(g.settleTime(q),req=>{
    if(req.title==='船医')return '发动';
    if(req.rescue){
      assert.equal(q.hp,0);
      assert.equal(req.other,q);
      rescued=true;
      return peach;
    }
  });
  assert.ok(rescued);
  assert.deepEqual([q.alive,q.hp,q.timeMarks,q.hand.length],[true,1,0,0]);
});

test('船医可保护自己，可放弃并再次发动，无牌、阵亡或受到伤害时不询问',()=>{
  const g=setup(),[p,q]=g.players;
  const noPrompt=r=>assert.equal(r.type,'event');
  p.hand=[card()];p.cargo=[card()];p.delays=[card('4','断粮')];
  run(g.damage(p,q,1,'火'),noPrompt);
  run(g.loseHp(p,1,'毒'),r=>{if(r.title==='船医')return null;noPrompt(r)});
  assert.deepEqual([p.hp,p.hand.length],[2,1]);
  run(g.loseHp(p,2,'毒'),r=>r.title==='船医'?'发动':null);
  assert.deepEqual([p.hp,p.hand.length],[1,0]);
  g.resetTurn();
  run(g.loseHp(q,1,'毒'),noPrompt);
  p.hand=[card()];p.alive=false;
  run(g.loseHp(q,1,'毒'),noPrompt);
  assert.equal(q.hp,2);
});

test('船医弃毒前已消耗次数，插入的体力流失不能再防止',()=>{
  const g=setup(),[p,q]=g.players;
  const poison=card('3','毒'),other=card();
  p.hand=[poison,other];
  let prompts=0;
  run(g.loseHp(q,2,'残生'),r=>{
    if(r.title!=='船医')return;
    if(!r.optional)return poison;
    prompts++;
    return '发动';
  });
  assert.deepEqual([prompts,p.hp,q.hp],[1,3,3]);
  assert.deepEqual(g.discard,[poison]);
  assert.deepEqual(p.hand,[other]);
});

test('船医每回合限一次，额外出牌阶段不刷新，下一名角色开始回合时刷新',()=>{
  const g=setup(),[p,q,r]=g.players;
  p.hand=[card(),card()];
  const use=req=>req.title==='船医'?req.options[0]:null;
  run(g.loseHp(q,1,'毒'),use);
  assert.ok(p.shipDoctorUsed);
  g.extraPlay=true;
  run(g.playPhase(p));
  run(g.loseHp(r,1,'毒'),req=>assert.notEqual(req.title,'船医'));
  assert.deepEqual([q.hp,r.hp,p.hand.length],[4,3,1]);
  q.skills=['残生'];q.poisonMarks=2;
  run(g.turn(q),use);
  assert.deepEqual([q.hp,p.hand.length,p.shipDoctorUsed],[3,0,true]);
});

test('船医减免服药、藏子和赎女各一点体力流失，后续效果按原数值结算',()=>{
  const g=setup(),[p,q,r]=g.players;
  const delay=card('4','断粮');
  p.hand=[card(),card(),card()];
  q.skills=['服药'];q.delays=[delay];q.hp=1;
  const answer=req=>{
    if(req.title==='船医')return req.optional?'发动':req.options[0];
    if(req.title==='服药')return req.optional?'发动':r;
  };
  run(g.offerMedicine(q),answer);
  assert.deepEqual(r.delays,[delay]);
  assert.equal(q.hp,1);
  g.resetTurn();q.hp=2;q.timeMarks=2;
  run(g.settleTime(q),answer);
  assert.deepEqual([q.hp,q.hand.length,q.timeMarks],[1,0,0]);
  g.resetTurn();
  run(g.settleRansom(r),answer);
  assert.deepEqual([r.hp,r.hand.length,p.hand.length],[1,4,0]);
});

test('怪物期间失去船医，不能防止回合末或回合外的流失，翻回跳过回合时恢复',()=>{
  const g=setup(),[p,q]=g.players;
  p.rumbleCount=2;
  const gear=card('2','仁王盾'),cost=card('7');
  p.hand=[cost];p.gear=[gear];
  const noDoctor=req=>assert.notEqual(req.title,'船医');
  run(g.turn(p),req=>{
    noDoctor(req);
    if(req.type==='play' && !p.rumble)return {skill:'蓝波',target:p};
    if(req.title==='蓝波')return cost;
  });
  assert.deepEqual([p.rumble,p.hp,p.hand.length],['怪物',3,0]);
  assert.deepEqual(p.gear,[gear]);
  q.skills=['残生'];q.poisonMarks=1;
  run(g.turn(q),noDoctor);
  assert.deepEqual([q.hp,q.poisonMarks],[3,0]);
  q.poisonMarks=1;
  run(g.turn(p),noDoctor);
  assert.equal(p.faceDown,false);
  assert.ok(p.skills.includes('船医'));
  run(g.turn(q),req=>req.title==='船医'?'发动':null);
  assert.deepEqual([q.hp,q.poisonMarks],[3,0]);
  assert.ok(g.discard.includes(gear));
});

test('船医人机保护船长，保留高价值牌，不帮助明确的敌人',()=>{
  const g=setup('忠'),p=g.players[0],enemy=g.players.find(t=>t!==p && t!==g.lord);
  const peach=card('5','药'),cheap=card('7','攻');
  p.hand=[peach,cheap];enemy.support=-4;
  run(g.loseHp(enemy,1,'毒'),req=>bot(g,req));
  assert.deepEqual([enemy.hp,p.hand.length],[3,2]);
  run(g.loseHp(g.lord,1,'毒'),req=>bot(g,req));
  assert.equal(g.lord.hp,g.lord.max);
  assert.deepEqual(p.hand,[peach]);
});

test('变形同步种族，不屈按当前人类标签结算，蓝波和怪物结束后恢复原种族',()=>{
  for (const count of [0,2]) {
    const g=setup(),[p,t]=g.players;
    t.skills=['不屈'];
    const check=(race,hp)=>{
      assert.deepEqual(p.tags,['草帽一伙','磁鼓王国',...race,'能力者']);
      t.hp=0;
      run(g.usePeach(p,t));
      assert.equal(t.hp,hp);
    };
    check(['动物'],2);
    run(g.changeForm(p),()=> '人类');
    check(['人类'],0);
    run(g.changeForm(p),()=> '兽类');
    check(['动物'],2);
    run(g.changeForm(p),()=> '人兽');
    check(['动物','人类'],0);
    t.hp=4;
    p.rumbleCount=count;
    p.hand=[card('K')];
    run(g.takeRumble(p,p.hand[0]));
    assert.equal(p.rumble,count===2 ? '怪物' : '脚力');
    check(['动物'],2);
    run(g.turn(p));
    check(['动物','人类'],0);
  }
});

test('乔巴开局在行动前以兽类防身，轮到自己再切换摸牌形态',()=>{
  const g=setup('反'),p=g.active;
  run(g.changeForm(p,true),r=>bot(g,r));
  assert.equal(p.form,'兽类');
  run(g.changeForm(p),r=>bot(g,r));
  assert.equal(p.form,'人类');
});

test('乔巴不把唯一的杀当腕力代价，也不为无法支付的鹿角压掉手牌',()=>{
  const g=setup(),p=g.active;
  p.hand=[card('7','攻')];
  assert.equal(bot(g,{type:'play',p}).card,p.hand[0]);
  p.hand=[card('J','酒')];
  assert.equal(bot(g,{type:'play',p}),null);
});

test('蓝波先算失去兽类的距离，保留能杀船长的机会',()=>{
  const g=setup('反'),p=g.active;
  run(g.changeForm(p),()=> '兽类');
  p.hand=[card('7','攻'),card('5','毒')];
  const action=bot(g,{type:'play',p});
  assert.equal(action.card,p.hand[0]);
  assert.deepEqual(action.targets,[g.lord]);
});

test('蓝波可以用跳跃把保留的杀打向原本够不到的船长',()=>{
  const g=setup('反'),p=g.active;
  p.hand=[card('7','攻'),card('3','毒')];
  assert.equal(bot(g,{type:'play',p}).skill,'蓝波');
  run(g.activate(p,'蓝波',p),r=>bot(g,r));
  assert.equal(p.rumble,'跳跃');
  assert.deepEqual(bot(g,{type:'play',p}).targets,[g.lord]);
});

test('第三次蓝波把护甲计入斩杀线，只有可以补足伤害时才冒险',()=>{
  const g=setup('反'),p=g.active,t=g.lord;
  p.rumbleCount=2;p.hp=2;p.gear=[card('2','青釭剑')];
  p.hand=[card('7','攻')];t.hp=1;t.armor=1;
  assert.equal(bot(g,{type:'play',p}).skill,'蓝波');
  t.armor=0;
  assert.equal(bot(g,{type:'play',p}).card,p.hand[0]);
});
