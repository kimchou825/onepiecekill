import game from '../src/js/game.js';
import stats from '../src/js/stats.js';

const origin='https://kimchou825.github.io';
const repository='kimchou825/onepiecekill-stats';
const base='https://api.github.com/repos/'+repository;
const roles=game.identities.slice().sort().join('');
const format='canghai-community-v1';
function validShape(row,saved=false) {
  return row && Object.keys(row).length===(saved?5:4)+(row.tutorial===true?1:0) &&
    (!saved || Number.isSafeInteger(row.time)) &&
    typeof row.id==='string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(row.id) &&
    typeof row.version==='string' && /^[0-9a-f]{12}$/.test(row.version) &&
    ['主忠','反','内'].includes(row.winner) &&
    stats.validSeats(row.seats) &&
    new Set(row.seats.map(s=>s[0])).size===8 && row.seats.map(s=>s[1]).sort().join('')===roles;
}

function validSaved(row,names) {
  return validShape(row,true) && row.seats.every(([name])=>names.has(name));
}

// Both URL and allowed operations are fixed here. Never proxy arbitrary GitHub
// requests, and never pass GitHub responses or diagnostic text to players.
function token() {
  return globalThis.Netlify?.env?.get('CANGHAI_STATS_TOKEN') ?? process.env.CANGHAI_STATS_TOKEN;
}

async function connect(token) {
  const signal=AbortSignal.timeout(12000);
  const github=(url,body)=>fetch(url,{
    method:body?'PUT':'GET',redirect:'error',signal,
    headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json',
      'Content-Type':'application/json','User-Agent':'canghai-results'},
    body:body && JSON.stringify(body)
  });
  const check=await github(base);
  if (!check.ok) throw new Error('Repository unavailable');
  const meta=await check.json();
  if (meta.private!==true || meta.id!==1498673725 || meta.full_name!==repository || meta.permissions?.push===false) throw new Error('Repository unavailable');
  return github;
}

export {origin,base,format,validShape,validSaved,token,connect};
