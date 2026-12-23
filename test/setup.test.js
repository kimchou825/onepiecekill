'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {Game, regularDraft, generals, identities} = require('../src/js/game');

function randomSource(seed) {
  return () => {
    seed = Math.imul(seed,1664525) + 1013904223 >>> 0;
    return seed / 4294967296;
  };
}
const blank = () => identities.map((_,i)=>({role:i?'随机':'主',general:'随机'}));

test('常规模式按八个身份名额随机抽取，四选一不重复，开局保留身份和所选角色',()=>{
  const original = generals.slice();
  const seen = new Set();
  for (const [i,expected] of identities.entries()) {
    const random = randomSource(i+123);
    let first = true;
    const {role,choices} = regularDraft(()=>{
      if (first) { first = false; return (i+0.5)/8; }
      return random();
    });
    assert.equal(role,expected);
    assert.equal(choices.length,4);
    assert.equal(new Set(choices).size,4);
    for (const h of choices) {
      seen.add(h.name);
      const game = new Game({role,general:h.name,random});
      assert.equal(game.players[0].role,role);
      assert.equal(game.players[0].name,h.name);
      assert.equal(new Set(game.players.map(p=>p.name)).size,8);
    }
  }
  assert.ok(seen.size>4);
  assert.deepEqual(generals,original);
});

test('自定义八席按船长起顺序入座，任意座位都能由玩家控制',()=>{
  const lineup = identities.map((role,i)=>({role,general:generals[i].name}));
  for (let human=0; human<8; human++) {
    const game = new Game({lineup,human,random:randomSource(human)});
    assert.equal(game.players[0].name,lineup[human].general);
    assert.equal(game.players[0].role,lineup[human].role);
    assert.equal(game.active,game.lord);
    const order = game.order(game.lord);
    assert.deepEqual(order.map(p=>({general:p.name,role:p.role})),lineup);
    for (const p of order) {
      assert.equal(p.max,p.baseHp + Number(p===game.lord));
      assert.equal(p.hp,p.max);
      assert.equal(p.hand.length,4);
    }
  }
});

test('自定义只指定部分角色及身份，随机补位保留最后一席指定的角色及身份',()=>{
  const lineup = blank();
  lineup[0].general = '乙姬';
  lineup[5] = {role:'内',general:'托尼·托尼·乔巴'};
  lineup[7] = {role:'忠',general:'唐吉诃德·罗西南迪'};
  const original = structuredClone(lineup);
  const others = new Set();
  const random = randomSource(56);
  for (let i=0;i<80;i++) {
    const game = new Game({lineup,human:5,random});
    const order = game.order(game.lord);
    assert.equal(game.players[0],order[5]);
    assert.equal(order[0].name,'乙姬');
    assert.equal(order[5].name,'托尼·托尼·乔巴');
    assert.equal(order[5].role,'内');
    assert.equal(order[7].name,'唐吉诃德·罗西南迪');
    assert.equal(order[7].role,'忠');
    assert.deepEqual(order.map(p=>p.role).sort(),identities.slice().sort());
    assert.equal(new Set(order.map(p=>p.name)).size,8);
    others.add(order[1].name);
  }
  assert.ok(others.size>1);
  assert.deepEqual(lineup,original);
});

test('自定义拒绝重复角色、身份超额和非法座次',()=>{
  const lineup = blank();
  const create = ()=>new Game({lineup,human:1});
  assert.throws(()=>new Game({lineup,human:8}),/座次/);
  assert.throws(()=>new Game({lineup:lineup.slice(0,7),human:0}),/座次/);
  lineup[0].role = '随机';
  assert.throws(create,/座次/);
  lineup[0].role = '主';
  for (const role of ['主','忠','反','内']) {
    lineup.forEach((seat,i)=>{ if (i) seat.role = role; });
    assert.throws(create,/身份/);
  }
  lineup.forEach((seat,i)=>{ seat.role = identities[i]; });
  lineup[0].general = lineup[7].general = '乙姬';
  assert.throws(create,/角色/);
  lineup[7].general = '不存在的角色';
  assert.throws(create,/角色/);
});
