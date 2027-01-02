'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game,generals}=require('../src/js/game');
const {previewPacks}=require('../src/js/hero-profiles');

const totMusica=generals.concat(previewPacks.flatMap(pack=>pack.heroes)).find(h=>h.name==='托特姆吉卡');
const card=name=>({name,suit:'♠',rank:'7'});
function table(general) {
  const g=new Game({general,role:'主',random:()=>.42});
  const [p,demon,male,female]=g.players;
  demon.name=totMusica.name;
  demon.gender=totMusica.gender;
  male.gender='男';
  female.gender='女';
  // 统一三个对照座位的体力，便于直接比较伤害。
  for (const t of g.players) {
    t.hand=[];
    if (t===p) continue;
    t.skills=[];
    t.armor=0;
    t.hp=t.max=4;
  }
  g.active=p;
  g.phase='出牌';
  return [g,p,demon,male,female];
}
function run(stream,answer=()=>null) {
  const prompts=[];
  for (let s=stream.next(); !s.done; s=stream.next(answer(s.value))) {
    if (s.value.type!=='event') prompts.push(s.value);
  }
  return prompts;
}

test('托特姆吉卡无性别，持剑或成为目标均不触发雌雄双股剑，男女之间双向触发',()=>{
  const [g,,demon,male,female]=table('小紫');
  assert.equal(demon.gender,'无性别');
  for (const [a,b,expected] of [[male,demon,[]],[female,demon,[]],[male,female,['雌雄双股剑']]]) {
    for (const [from,to] of [[a,b],[b,a]]) {
      g.active=from;
      from.gear=[card('雌雄双股剑')];
      const hp=to.hp;
      const prompts=run(g.strike(from,to,'攻',1,card('攻')));
      assert.deepEqual(prompts.map(r=>r.title),expected);
      assert.equal(to.hp,hp-1);
    }
  }
});

test('魅惑不能指定无性别角色，无性别角色装备女装也不判定',()=>{
  const [g,p,demon,male,female]=table('小紫');
  p.hand=[card('攻')];
  const targets=g.skillTargets(p,'魅惑');
  assert.ok(targets.includes(male) && !targets.includes(demon) && !targets.includes(female));
  assert.throws(()=>run(g.activate(p,'魅惑',demon)),/技能或目标无效/);
  for (const t of [demon,male,female]) {
    t.gear=[card('女装')];
    const judge=card('闪');
    g.pile.push(judge);
    run(g.strike(p,t,'攻',1,card('攻')));
    assert.equal(g.discard.includes(judge),t===male);
    assert.equal(t.max-t.hp,t===male ? 2 : 1);
  }
});

test('布蕾不能把魅惑改指无性别角色，普通杀仍能指定和改指该角色',()=>{
  const [g,brulee,demon,male,female]=table('夏洛特·布蕾');
  assert.match(g.run().next().value.text,/镜世/);
  g.phase='出牌';
  g.active=female;
  brulee.hand=[card('闪')];
  female.skills=['魅惑'];
  const slash=card('攻'),other=g.players[4];
  female.hand=[slash];
  other.gender='男';
  const ask=run(g.activate(female,'魅惑',male)).find(r=>r.title==='反射');
  assert.ok(ask.options.includes(other) && !ask.options.includes(demon));
  assert.ok(g.plan(female,slash).targets.includes(demon));
  run(g.play(female,slash,[male]),r=>{
    if (r.title==='反射') return r.options[0].hand ? demon : r.options[0];
  });
  assert.deepEqual([male.hp,demon.hp],[4,3]);
});

test('好色对无性别角色双向均不加伤，对女性双向加伤',()=>{
  const [g,p,demon,,female]=table('黑炭大蛇');
  for (const [t,damage] of [[demon,1],[female,2]]) {
    const hp=p.hp;
    run(g.damage(t,p));
    run(g.damage(p,t));
    assert.deepEqual([t.max-t.hp,hp-p.hp],[damage,damage]);
  }
});

test('无性别角色阵亡不触发硬汉，随后女性阵亡仍触发一次',()=>{
  const [g,p,demon,,female]=table('赛尼奥尔·皮克');
  const max=p.max;
  run(g.die(demon,null));
  assert.deepEqual([p.hp,p.max,p.toughCount],[max,max,0]);
  run(g.die(female,null));
  assert.deepEqual([p.hp,p.max,p.toughCount],[max+1,max+1,1]);
});

test('无性别角色即使获得好色和硬汉，面对女性也不加伤或增加体力上限',()=>{
  const [g,,demon,,female]=table('小紫');
  demon.skills=['好色','硬汉'];
  run(g.damage(female,demon));
  run(g.damage(demon,female));
  assert.deepEqual([female.hp,demon.hp],[3,3]);
  run(g.die(female,null));
  assert.deepEqual([demon.hp,demon.max,demon.toughCount],[3,4,0]);
});
