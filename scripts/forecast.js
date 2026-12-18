// Run with node scripts/forecast.js. Estimate first deaths with a uniformly
// assigned prediction so the current AI's preferences don't reinforce themselves.
'use strict';
const {Game,bot} = require('../src/js/game');
const heroes = {}, seats = {}, offsets = {}, games = 40000;
function count(group,key,hit) {
  const row = group[key] ??= {predictions:0,first:0};
  row.predictions++;
  if (hit) row.first++;
}
for (let i=1;i<=games;i++) {
  let seed=Math.imul(i,2654435761)>>>0;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const g=new Game({general:'蒙布朗·诺兰度',random});
  const owner=g.players[0], stream=g.run();
  const target=g.players[1+Math.floor(random()*7)];
  let step=stream.next();
  for (let n=0;n<20000 && !step.done && g.living.length===8;n++) {
    const req=step.value;
    const predict=req.type==='pick' && req.p===owner && req.title==='大话' && !g.declaration;
    step=stream.next(predict ? target : bot(g,req));
  }
  if (g.living.length===8 || g.declaration?.target!==target) throw Error('未完成首死统计，局号 '+i);
  const hit=target.deathOrder===1;
  count(heroes,target.name,hit);
  count(offsets,(target.id-owner.id+8)%8,hit);
  count(seats,(target.id-g.lord.id+8)%8+1,hit);
}
console.table(heroes);
console.table(seats);
console.table(offsets);
