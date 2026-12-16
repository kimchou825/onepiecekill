import game from '../../game.js';
import stats from '../../stats.js';

export const config = {
  path:'/api/matches',
  rateLimit:{action:'rate_limit',windowLimit:6,windowSize:60,aggregateBy:['ip','domain']}
};

const origin='https://kimchou825.github.io';
const repository='kimchou825/onepiecekill-stats';
const base='https://api.github.com/repos/'+repository;
const names=new Set(game.generals.map(h=>h.name));
const roles=game.identities.slice().sort().join('');
const format='canghai-community-v1';
const headers={
  'Access-Control-Allow-Origin':origin,
  'Access-Control-Allow-Methods':'HEAD, POST, OPTIONS',
  'Access-Control-Allow-Headers':'Content-Type',
  'Cache-Control':'no-store','Vary':'Origin'
};
const reply=status=>new Response(null,{status,headers});

function valid(row,saved=false) {
  return row && Object.keys(row).length===(saved?5:4)+(row.tutorial===true?1:0) &&
    (!saved || Number.isSafeInteger(row.time)) &&
    typeof row.id==='string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(row.id) &&
    typeof row.version==='string' && /^[0-9a-f]{12}$/.test(row.version) &&
    ['主忠','反','内'].includes(row.winner) &&
    stats.validSeats(row.seats) && row.seats.every(s=>names.has(s[0])) &&
    new Set(row.seats.map(s=>s[0])).size===8 && row.seats.map(s=>s[1]).sort().join('')===roles;
}

// Both URL and allowed operations are fixed here. Never proxy arbitrary GitHub
// requests, and never pass GitHub responses or diagnostic text to players.
async function handleRepository(row,token) {
  const signal=AbortSignal.timeout(12000);
  const github=(url,body)=>fetch(url,{
    method:body?'PUT':'GET',redirect:'error',signal,
    headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json',
      'Content-Type':'application/json','User-Agent':'canghai-results'},
    body:body && JSON.stringify(body)
  });
  const check=await github(base);
  if (!check.ok) return reply(503);
  const meta=await check.json();
  if (meta.private!==true || meta.id!==1498673725 || meta.full_name!==repository || meta.permissions?.push===false) return reply(503);
  if (!row) return reply(204);

  // Distribute writes across 16 files. The same game always hits the same
  // shard, including after a lost response or a retry on another day.
  const shard=row.id[0];
  const url=base+'/contents/community-v1/'+shard+'.json';
  for (let attempt=0;attempt<4;attempt++) {
    const res=await github(url);
    let sha, matches=[];
    if (res.ok) {
      const info=await res.json();
      if (info.type!=='file' || !info.sha || info.encoding!=='base64') return reply(503);
      sha=info.sha;
      const data=JSON.parse(Buffer.from(info.content,'base64').toString('utf8'));
      if (data.format!==format || !Array.isArray(data.matches) ||
          !data.matches.every(m=>valid(m,true) && m.id[0]===shard)) return reply(503);
      matches=data.matches;
      const old=matches.find(m=>m.id===row.id);
      if (old) return reply(old.version===row.version && old.winner===row.winner && old.tutorial===row.tutorial &&
        JSON.stringify(old.seats)===JSON.stringify(row.seats) ? 204 : 409);
    } else if (res.status!==404) return reply(503);
    matches.push(row);
    const bytes=Buffer.from(JSON.stringify({format,matches}));
    if (bytes.length>1000000) return reply(503);
    const write=await github(url,{message:'记录匿名对局',content:bytes.toString('base64'),sha});
    if (write.ok) return reply(204);
    if (![409,422].includes(write.status)) return reply(503);
    await new Promise(resolve=>setTimeout(resolve,80*(attempt+1)));
  }
  return reply(503);
}

export default async function handler(request) {
  if (request.headers.get('origin')!==origin) return reply(403);
  if (request.method==='OPTIONS') return reply(204);
  const token=globalThis.Netlify?.env?.get('CANGHAI_STATS_TOKEN') ?? process.env.CANGHAI_STATS_TOKEN;
  if (request.method==='HEAD') {
    if (!token?.startsWith('github_pat_')) return reply(503);
    try { return await handleRepository(null,token); }
    catch { return reply(503); }
  }
  if (request.method!=='POST') return reply(405);
  if (!/^application\/json(?:;|$)/i.test(request.headers.get('content-type')||'')) return reply(415);
  if (Number(request.headers.get('content-length'))>2048) return reply(413);
  let row;
  try {
    const body=await request.arrayBuffer();
    if (body.byteLength>2048) return reply(413);
    row=JSON.parse(new TextDecoder().decode(body));
    if (!valid(row)) return reply(400);
    // Acknowledge obsolete retries so old clients can drain their queues.
    if (!stats.scored(row)) return reply(204);
  } catch { return reply(400); }
  if (!token?.startsWith('github_pat_')) return reply(503);
  try { return await handleRepository({...row,time:Date.now()},token); }
  catch { return reply(503); }
}
