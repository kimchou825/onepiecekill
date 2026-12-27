'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,bot,generals}=require('../src/js/game');

const name='蒙奇·D·路飞';
const card=(name='攻',suit='♥',rank='7')=>({name,suit,rank});
function table(role='主') {
  const g=new Game({general:name,role,random:()=>0.42});
  for (const t of g.players) {
    t.hand=[];
    if (t.id===0) continue;
    t.skills=[];
    t.tags=[];
    t.ability='斩';
    t.hp=t.max=4;
  }
  g.phase='出牌';
  g.active=g.players[0];
  return [g,...g.players];
}
function run(stream,pick=()=>null) {
  let step=stream.next(),n=0;
  while (!step.done) {
    assert.ok(++n<300,'结算循环');
    step=stream.next(step.value.type==='event'?null:pick(step.value));
  }
  return step.value;
}

test('兄弟团圆三连立绘从左到右为艾斯、萨博、路飞',()=>{
  const heroes=generals.filter(h=>h.pack==='兄弟团圆');
  assert.deepEqual(heroes.map(h=>[h.name,h.portrait]),[
    ['波特卡斯·D·艾斯','assets/generals/ace.jpg'],
    ['萨博','assets/generals/sabo.jpg'],
    ['蒙奇·D·路飞','assets/generals/luffy.jpg']
  ]);
});

test('兄弟团圆路飞和五档路飞可分别选用，普通版三体力，船长四体力',()=>{
  const [,p]=table('忠');
  assert.deepEqual([p.name,p.pack,p.alias,p.faction,p.ability,p.rarity,p.hp,p.max],
    [name,'兄弟团圆','草帽小子','贼','打','稀有',3,3]);
  assert.deepEqual(p.tags,['草帽一伙','超新星','人类','能力者']);
  assert.deepEqual(p.skills,['橡胶','乱打','草帽']);
  const gear5=generals.find(h=>h.name===name+'【五档】');
  assert.ok(gear5.skills.includes('笑颜'));
  assert.notEqual(p.portrait,gear5.portrait);
  const [,lord]=table();
  assert.deepEqual([lord.hp,lord.max],[4,4]);
});

test('橡胶仅解除用牌距离，保留其他目标限制与出杀次数',()=>{
  const [g,p,q,,,far]=table();
  far.hand=[card('闪')];
  assert.equal(g.distance(p,far),4);
  assert.ok(!g.inAttackRange(p,far));
  for (const key of ['攻','断粮','夺粮','互市']) assert.ok(g.plan(p,card(key)).targets.includes(far));
  assert.ok(g.inReach(p).includes(far));
  far.gear=[card('藤甲')];
  assert.ok(g.plan(p,card()).targets.includes(far));
  assert.equal(g.plan(p,card()).blocked.get(far),'藤甲');
  g.silence={owner:q,group:[p,q]};
  assert.ok(!g.plan(p,card('炎攻')).targets.includes(far));
  g.attacks=1;
  assert.ok(g.plan(p,card()).reason);
});

test('橡胶免疫无来源雷伤、雷杀和连环传来的雷伤，火伤与流失照常',()=>{
  const [g,p,q]=table();
  run(g.damage(p,null,3,'雷',{trick:true}));
  run(g.attackTargets(q,[p],'雷攻',1,card('雷攻')));
  p.linked=q.linked=true;
  run(g.damage(q,null,1,'雷'));
  assert.equal(p.hp,p.max);
  assert.equal(q.hp,q.max-1);
  run(g.damage(p,null,1,'火'));
  run(g.loseHp(p,1,'测试'));
  assert.equal(p.hp,p.max-2);
});

test('草帽仅船长生效，两个方向每回合各一次，其他草帽成员共用救援次数',()=>{
  const [g,p,q,r,s]=table();
  q.tags=r.tags=['草帽一伙'];
  const helpers=[];
  const accept=req=>{
    assert.equal(req.title,'草帽');
    helpers.push(req.p);
    return '发动';
  };
  q.hp=r.hp=1;
  run(g.damage(q,s),accept);
  assert.deepEqual([p.hp,q.hp],[p.max-1,1]);
  run(g.damage(r,s),accept);
  assert.ok(!r.alive);
  r.alive=true;
  r.hp=3;
  q.hp=3;
  p.hp=1;
  run(g.damage(p,s),accept);
  assert.deepEqual([p.hp,q.hp],[1,2]);
  p.hand=[card('药')];
  run(g.damage(p,s),req=>{
    assert.equal(req.type,'reply');
    return req.options[0];
  });
  assert.deepEqual(helpers,[p,q]);
  assert.equal(p.hp,1);
  g.resetTurn();
  run(g.damage(p,s),accept);
  assert.equal(q.hp,1);
  const [other,crew,ally]=table('忠');
  ally.tags=['草帽一伙'];
  ally.hp=1;
  run(other.damage(ally,crew),()=>assert.fail('非船长不能发动草帽'));
  assert.ok(!ally.alive);
});

test('橡胶按每名其他角色分别检查首次普通杀，放弃也消耗时机，下回合重置',()=>{
  const [g,p,q,r,s]=table();
  g.active=q;
  q.ability='打';
  r.ability='知';
  s.ability='特';
  p.hand=[card('闪'),card('闪'),card('闪')];
  let prompts=0;
  const play=(from,claim)=>{
    const c=card();
    from.hand=[c];
    // 每次只测试本次受伤和收牌，保留同一回合的触发记录。
    p.hp=p.max;
    run(g.play(from,c,[p]),req=>{
      if (req.title!=='橡胶') return null;
      if (req.options[0]==='发动') {
        prompts++;
        return claim?'发动':null;
      }
      return req.options.find(t=>t.name==='闪');
    });
    assert.equal(p.hp,p.max-1);
    assert.equal(p.hand.includes(c),!g.discard.includes(c));
    return p.hand.includes(c);
  };
  assert.equal(play(s,true),true);
  assert.equal(play(q,false),false);
  assert.equal(play(q,true),false);
  assert.equal(play(r,true),true);
  assert.equal(prompts,3);
  g.resetTurn();
  assert.equal(play(q,true),true);
  assert.equal(prompts,4);
  assert.equal(p.hp,p.max-1);
});

test('橡胶不收自己的杀，火杀、雷杀、刺杀都不占其他角色首次普通杀的机会',()=>{
  const [g,p,q]=table();
  g.active=q;
  q.ability='打';
  const cost=card('赤兔');
  p.gear=[cost];
  const slash=card();
  run(g.offerRubber(p,p,'攻',slash,{material:slash}),()=>assert.fail('不能收自己的杀'));
  assert.equal(g.rubberSources.size,0);
  for (const name of ['炎攻','雷攻','刺攻']) {
    q.hand=[card(name)];
    run(g.play(q,q.hand[0],[p]),req=>assert.notEqual(req.title,'橡胶'));
    assert.ok(!g.rubberSources.has(q));
  }
  q.hand=[slash];
  run(g.play(q,slash,[p]),req=>req.options[0]==='发动' ? '发动' : cost);
  assert.deepEqual(p.hand,[slash]);
  assert.ok(g.discard.includes(cost));
  assert.ok(!g.discard.includes(slash));
});

for (const [ability,normal] of [['射',0],['斩',2],['特',1],['打',1]]) {
  test('橡胶对“'+ability+'”角色仅区分普通杀，免疫雷伤，火杀、刺杀和决斗照常',()=>{
    for (const [name,loss] of [['攻',normal],['雷攻',0],['炎攻',1],['刺攻',1],['单挑',1]]) {
      const [g,p,q]=table('忠');
      g.active=q;
      q.ability=ability;
      const c=card(name),cost=card('赤兔');
      p.gear=[cost];
      q.hand=[c];
      assert.ok(g.plan(q,c).targets.includes(p));
      run(g.play(q,c,[p]),req=>{
        if (req.title!=='橡胶') return null;
        assert.equal(name,'攻');
        return req.options[0]==='发动' ? '发动' : cost;
      });
      assert.deepEqual([p.hp,g.hurtThisTurn.has(p),g.dealtThisTurn.has(q)],[3-loss,loss>0,loss>0],name);
      assert.deepEqual(p.hand,name==='攻' ? [c] : []);
      assert.deepEqual(g.discard,name==='攻' ? [cost] : [c]);
    }
  });
}

test('普通杀仅转伤害属性仍区分射斩，雷免优先，白银狮子最后限伤',()=>{
  for (const [ability,skill,loss] of [['射','黑枪',0],['斩','黑枪',2],['斩','电气',0],['斩',null,1]]) {
    const [g,p,q]=table('忠');
    g.active=q;
    q.ability=ability;
    if (skill) q.skills=[skill];
    else p.gear=[card('白银狮子')];
    q.hand=[card()];
    run(g.play(q,q.hand[0],[p]));
    assert.equal(p.hp,3-loss);
  }
});

test('羽扇把普通杀改成火杀时不触发橡胶，后续普通杀仍按出杀角色的属性结算',()=>{
  const [g,p,q]=table();
  g.active=q;
  q.ability='斩';
  q.gear=[card('朱雀羽扇')];
  const first=card(),second=card(),cost=card('赤兔');
  p.gear=[cost];
  q.hand=[first,second];
  run(g.play(q,first,[p],'朱雀羽扇'),req=>{
    assert.notEqual(req.title,'橡胶');
    return null;
  });
  assert.deepEqual([p.hp,g.rubberSources.has(q)],[3,false]);
  run(g.play(q,second,[p]),req=>req.title==='橡胶' ? req.options[0] : null);
  assert.deepEqual(p.hand,[second]);
  assert.equal(p.hp,1);
});

test('橡胶只豁免手里的普通杀，人机弃牌阶段保留普通杀，技能失效后恢复正常上限',()=>{
  const [g,p]=table('忠');
  const slashes=[card(),card()];
  p.hand=[...slashes,card('炎攻'),card('雷攻'),card('刺攻')];
  g.pile.push(card('药'),card('闪'));
  assert.deepEqual([p.hp,p.armor,g.handLimit(p)],[3,0,5]);
  let discarded;
  run(g.turn(p),req=>{
    if (req.type!=='discard') return null;
    assert.equal(req.count,2);
    discarded=bot(g,req);
    return discarded;
  });
  assert.equal(discarded.length,2);
  assert.ok(discarded.every(c=>c.name!=='攻'));
  assert.equal(p.hand.length,5);
  assert.ok(slashes.every(c=>p.hand.includes(c)));
  p.skills=[];
  assert.equal(g.handLimit(p),3);
});

test('橡胶不能获得丈八的虚拟杀，仍占该来源第一次时机',()=>{
  const [g,p,q]=table();
  g.active=q;
  q.ability='打';
  q.gear=[card('丈八蛇矛')];
  const materials=[card('药'),card('闪')];
  q.hand=materials.slice();
  const cost=card('赤兔');
  p.gear=[cost];
  run(g.play(q,q.hand[0],[p],'丈八蛇矛'),req=>{
    assert.notEqual(req.title,'橡胶');
    return req.options[0];
  });
  assert.equal(p.hp,p.max-1);
  assert.equal(p.hand.length,0);
  assert.deepEqual(p.gear,[cost]);
  assert.deepEqual(g.discard,materials);
  const slash=card();
  run(g.attackTargets(q,[p],'攻',1,slash,false,[],{material:slash}),()=>assert.fail('第二张不能再收'));
  assert.equal(p.hp,p.max-2);
  assert.ok(g.discard.includes(slash));
});

test('橡胶先弃装备收实体杀，再正常使用闪抵消',()=>{
  const [g,p,q]=table();
  g.active=q;
  q.ability='打';
  const slash=card(),dodge=card('闪'),cost=card('赤兔');
  p.hand=[dodge];p.gear=[cost];q.hand=[slash];
  let responded=false;
  run(g.play(q,slash,[p]),req=>{
    if (req.title==='橡胶') return req.options[0]==='发动' ? '发动' : cost;
    assert.equal(req.need,'闪');
    assert.ok(p.hand.includes(slash));
    responded=true;
    return dodge;
  });
  assert.ok(responded);
  assert.equal(p.hp,p.max);
  assert.deepEqual(p.hand,[slash]);
  assert.deepEqual(g.discard,[cost,dodge]);
});

test('借刀杀人中被橡胶获得的杀不触发卷卷，仍视为出杀，保留武器',()=>{
  const [g,p,q,r,s]=table();
  g.active=r;
  q.ability='打';
  const c=card('攻');
  q.hand=[c];
  q.gear=[card('青釭剑')];
  p.hand=[card('闪')];
  s.skills=['卷卷'];
  s.hand=[card('闪')];
  run(g.single(r,q,'借势',p),req=>{
    if (req.title==='卷卷') { assert.ok(!req.options.includes(c)); return null; }
    return req.options[0];
  });
  assert.deepEqual(p.hand,[c]);
  assert.equal(q.gear.length,1);
  assert.equal(g.discard.includes(c),false);
});

test('方天多目标杀被路飞获得后仍对所有目标结算且不重复弃置',()=>{
  const [g,p,q,r]=table();
  g.active=q;
  q.ability='打';
  q.gear=[card('方天画戟')];
  const c=card('攻');
  q.hand=[c];
  p.hand=[card('闪')];
  run(g.play(q,c,[p,r]),req=>req.options[0]);
  assert.deepEqual(p.hand,[c]);
  assert.equal(g.discard.includes(c),false);
  assert.equal(r.hp,r.max-1);
  assert.equal(p.hp,p.max-1);
});

test('乱打可连续消耗手里的杀追击同一人，命中后停止，第一张酒杀不加成后续攻击',()=>{
  const [g,p,q]=table();
  g.addWine(p);
  const attacks=[card(),card(),card()];
  p.hand=attacks.slice();
  q.hand=[card('闪'),card('闪')];
  let asks=0;
  run(g.play(p,p.hand[0],[q]),req=>{
    if (req.title==='乱打') asks++;
    if (req.forced) assert.equal(req.other,q);
    return req.options[0];
  });
  assert.equal(asks,2);
  assert.equal(p.hand.length,0);
  assert.equal(q.hp,q.max-1);
  assert.equal(g.attacks,1);
  assert.equal(p.hp,p.max);
  for (const c of attacks) assert.equal(g.discard.filter(t=>t===c).length,1);
});

test('乱打普通杀被闪后只剩特殊杀也可直接补伤，手里仍有普通杀只能追击或放弃',()=>{
  for (const chase of [true,false]) {
    const [g,p,q]=table();
    const special=[card('雷攻'),card('炎攻'),card('刺攻')];
    p.hand=[card(),...special];
    if(chase) p.hand.push(card());
    q.hand=[card('闪'),card('闪')];
    let asks=0;
    run(g.play(p,p.hand[0],[q]),req=>{
      if (req.title==='乱打') {
        asks++;
        assert.deepEqual(req.options,chase && asks===1 ? ['再使用一张普通【杀】'] :
          ['失去 1 点体力，造成 1 点伤害','弃置 2 张牌，造成 1 点伤害']);
      }
      if (req.flurry) assert.deepEqual(req.options,[card()]);
      return req.options[0];
    });
    assert.equal(asks,chase?2:1);
    assert.equal(q.hp,q.max-1);
    assert.equal(p.hp,p.max-1);
    assert.deepEqual(p.hand,special);
    assert.equal(g.attacks,1);
  }
});

test('火杀、雷杀和刺杀被闪不触发乱打，朱雀羽扇转火亦然',()=>{
  for (const name of ['炎攻','雷攻','刺攻','攻']) {
    const [g,p,q]=table();
    if (name==='攻') p.gear=[card('朱雀羽扇')];
    p.hand=[card(name),card()]; q.hand=[card('闪')];
    run(g.play(p,p.hand[0],[q]),req=>{
      assert.notEqual(req.title,'乱打');
      return req.options[0];
    });
    assert.equal(q.hp,q.max);
    assert.equal(p.hand.length,1);
    assert.equal(q.hand.length,0);
  }
});

test('暗藤甲挡杀、藏子防伤均不触发乱打，追击被防伤时也停止',()=>{
  for (const mode of ['藤甲','藏子','追击']) {
    const [g,p,q]=table();
    if (mode==='藤甲') {
      q.gear=[card('藤甲')];
      g.concealed.set(q.gear[0],[q]);
    } else q.skills=['藏子'];
    p.hand=[card()];
    if(mode==='追击') {p.hand.push(card()); q.hand=[card('闪')];}
    let prompts=0;
    run(g.play(p,p.hand[0],[q]),req=>{
      if (req.title==='乱打') prompts++;
      return req.options[0];
    });
    assert.equal(prompts,Number(mode==='追击'));
    assert.equal(q.hp,q.max);
    assert.equal(p.hp,p.max);
  }
});

test('青龙偃月刀已追击命中时，不能再借前一次闪发动乱打',()=>{
  const [g,p,q]=table();
  p.gear=[card('青龙偃月刀')];p.hand=[card(),card()];q.hand=[card('闪')];
  run(g.play(p,p.hand[0],[q]),req=>{
    assert.notEqual(req.title,'乱打');
    return req.options[0];
  });
  assert.equal(g.attacks,1);
  assert.deepEqual([p.hp,q.hp],[p.max,q.max-1]);
});

test('乱打追击遵守明置防具，其他角色的决斗打出杀不触发',()=>{
  const [g,p,q]=table();
  q.gear=[card('藤甲')];
  q.hand=[card('闪')];
  p.hand=[card('炎攻'),card('攻'),card('攻')];
  run(g.play(p,p.hand[0],[q]),req=>{
    assert.equal(req.need,'闪');
    return req.options[0];
  });
  assert.equal(p.hand.length,2);
  run(g.single(q,p,'单挑'),req=>{
    assert.equal(req.type,'reply');
    return req.options[0];
  });
  assert.equal(p.hand.length,1);
});

test('草帽先结算失去体力造成的濒死，再完成原救援，拒绝不消耗机会',()=>{
  const [g,p,q,r,s]=table();
  p.hp=q.hp=1;
  q.tags=r.tags=s.tags=['草帽一伙'];
  const asked=[];
  run(g.damage(q,null),req=>{
    assert.equal(req.title,'草帽');
    asked.push(req.p);
    if (req.p!==p) assert.equal(q.hp,0);
    return req.p===r?null:'发动';
  });
  assert.deepEqual(asked,[p,r,s]);
  assert.deepEqual([p.hp,q.hp,r.hp,s.hp],[1,1,4,3]);
  assert.ok(p.alive && q.alive);
});

test('乱打追击后无杀，失去体力时先求救再造成伤害',()=>{
  const [g,p,q]=table();
  p.hp=1;
  p.hand=[card(),card(),card('药')];
  q.hand=[card('闪'),card('闪')];
  let saved=false;
  run(g.play(p,p.hand[0],[q]),req=>{
    if (req.title==='乱打') return req.options.at(-1);
    if (req.need==='药') {
      assert.equal(q.hp,q.max);
      saved=true;
    }
    return req.options[0];
  });
  assert.ok(saved && p.alive);
  assert.equal(p.hp,1);
  assert.equal(q.hp,q.max-1);
  assert.deepEqual(p.hand,[]);
});

test('雷杀仍能指定路飞，人机优先选择能造成伤害的杀',()=>{
  const [g,p,q]=table();
  g.active=q;
  q.role='反';
  q.hand=[card('雷攻'),card()];
  for (const t of g.players.slice(2)) t.alive=false;
  assert.ok(g.plan(q,q.hand[0]).targets.includes(p));
  assert.equal(bot(g,{type:'play',p:q}).card.name,'攻');
});

test('射系人机对路飞优先用火杀，不浪费普通杀',()=>{
  const [g,p,q]=table();
  g.active=q;
  q.role='反';
  q.ability='射';
  q.hand=[card(),card('炎攻')];
  for (const t of g.players.slice(2)) t.alive=false;
  assert.ok(g.plan(q,q.hand[0]).targets.includes(p));
  assert.equal(bot(g,{type:'play',p:q}).card.name,'炎攻');
});

test('乱打可以同时弃手牌与装备，木牛中的杀可用于追击但不算手牌',()=>{
  for (const pay of [true,false]) {
    const [g,p,q]=table();
    const dodge=card('闪'),weapon=card('青釭剑'),ox=card('木牛流马'),stored=card('攻');
    p.hand=[card(),dodge];p.gear=[weapon,ox];p.cargo=[stored];q.hand=[card('闪')];
    run(g.play(p,p.hand[0],[q]),req=>{
      if (req.need==='闪') return req.options[0];
      assert.equal(req.title,'乱打');
      if (req.type==='multi') {
        assert.equal(req.count,2);
        assert.deepEqual(req.options,[dodge,weapon,ox]);
        return pay ? [weapon,dodge] : null;
      }
      assert.equal(req.options.length,3);
      return req.options.find(o=>o.startsWith('弃置'));
    });
    assert.equal(p.hp,p.max);
    assert.equal(q.hp,q.max-Number(pay));
    assert.equal(g.discard.includes(weapon),pay);
    assert.equal(g.discard.includes(dodge),pay);
    assert.deepEqual(p.cargo,[stored]);
  }
});

test('乱打按手牌有效牌名判断，羽槛下有铁索只能追击或放弃',()=>{
  const [g,p,q,t]=table();
  t.skills=['羽槛'];
  p.hand=[card(),card('连营'),card('闪')]; q.hand=[card('闪')];
  run(g.play(p,p.hand[0],[q]),req=>{
    if (req.need==='闪') return req.options[0];
    assert.deepEqual(req.options,['再使用一张普通【杀】']);
    return null;
  });
  assert.equal(q.hp,q.max);
  assert.equal(p.hand.length,2);
});
