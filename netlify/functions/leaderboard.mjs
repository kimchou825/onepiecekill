import {origin,base,format,validSaved,token,connect} from '../repository.mjs';
import {roster} from '../roster.mjs';
import stats from '../../src/js/stats.js';

export const config = {
  path:'/api/leaderboard',
  rateLimit:{action:'rate_limit',windowLimit:20,windowSize:60,aggregateBy:['ip','domain']}
};

const headers={'Access-Control-Allow-Origin':origin,'Cache-Control':'no-store'};
const empty=status=>new Response(null,{status,headers});
const directory=base+'/contents/community-v1';

async function readMatches(github,names) {
  const listing=await github(directory);
  if (listing.status===404) return [];
  if (!listing.ok) throw new Error();
  const files=(await listing.json()).filter(f=>f.type==='file' && /^[a-f0-9]\.json$/.test(f.name));
  const seen=new Set();
  const groups=await Promise.all(files.map(async ({name})=>{
    const response=await github(directory+'/'+name);
    if (!response.ok) throw new Error();
    const info=await response.json();
    if (info.type!=='file' || info.encoding!=='base64') throw new Error();
    const data=JSON.parse(Buffer.from(info.content,'base64').toString('utf8'));
    if (data.format!==format || !Array.isArray(data.matches)) throw new Error();
    return data.matches.filter(row=>{
      if (!validSaved(row,names) || row.id[0]!==name[0] || seen.has(row.id)) throw new Error();
      seen.add(row.id);
      return row.tutorial!==true && row.seats[0].length===4;
    });
  }));
  return groups.flat().sort((a,b)=>b.time-a.time);
}

// Only aggregate counters go to the browser. Keep IDs, timestamps, seat
// assignments and private personal journals out of the public response.
function summarize(rows) {
  return {count:rows.length,all:[...stats.totals(rows)],mine:[...stats.totals(rows,'mine')],
    bots:[...stats.totals(rows,'bots')]};
}

export default async function handler(request) {
  if (request.method!=='GET') return empty(405);
  const version=new URL(request.url).searchParams.get('version');
  if (!/^[0-9a-f]{12}$/.test(version)) return empty(400);
  const secret=token();
  if (!secret?.startsWith('github_pat_')) return empty(503);
  try {
    const names=await roster(version);
    const rows=await readMatches(await connect(secret),names.all);
    const periods={0:summarize(rows),current:summarize(rows.filter(r=>r.version===version))};
    for (const n of [30,100]) {
      if (rows.length>n) periods[n]=summarize(rows.slice(0,n));
    }
    return Response.json({version,periods},{headers:{
      'Access-Control-Allow-Origin':origin,
      'Cache-Control':'public, max-age=0, must-revalidate',
      'Netlify-CDN-Cache-Control':'public, durable, max-age=60',
      'Netlify-Vary':'query=version'
    }});
  } catch { return empty(503); }
}
