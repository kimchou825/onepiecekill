'use strict';

// Table seats are much smaller than detail portraits. Keep the original 90
// frames at 15 fps, including frames encoded as deltas in the source WebP.
const {execFileSync} = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname,'..');

function encode(source, dest) {
  const pixels = execFileSync('magick',['-limit','thread','1',source,'-coalesce','-depth','8','rgb:-'],
    {maxBuffer:72*1024*1024});
  if (pixels.length!==420*560*3*90) throw new Error('请检查动图尺寸和帧数：'+source);
  const webp = execFileSync('ffmpeg',['-v','error','-filter_threads','1','-f','rawvideo','-pix_fmt','rgb24',
    '-s','420x560','-r','15','-i','pipe:0','-vf','scale=168:224:flags=lanczos,format=yuv420p',
    '-threads','1','-c:v','libwebp_anim','-quality','67','-compression_level','4','-loop','0','-f','webp','pipe:1'],
    {input:pixels,maxBuffer:8*1024*1024});
  fs.mkdirSync(path.dirname(dest),{recursive:true});
  fs.writeFileSync(dest,webp);
}

function tableLoops(loops,previous,update) {
  const {generals}=require('../src/js/game');
  const {formsFor,portraitLoopKey,derivedHeroes,previewPacks}=require('../src/js/hero-profiles');
  const result={};
  // 赞高仍是预告角色，牌桌小图与图鉴循环一并接入。
  const roster=generals.concat(previewPacks.flatMap(pack=>pack.heroes.filter(hero=>hero.name==='赞高')));
  for (const hero of roster.flatMap(h=>[h,...(derivedHeroes[h.name] || [])])) {
    for (const form of [undefined,...formsFor(hero.name)]) {
      const key=portraitLoopKey({...hero,form});
      if (!loops[key] || result[key]) continue;
      const url=loops[key].replace('assets/animations/','assets/table-loops/');
      const dest=path.join(root,url.split('?')[0]);
      if (update && (previous[key]!==url || !fs.existsSync(dest))) {
        encode(path.join(root,loops[key].split('?')[0]),dest);
      }
      result[key]=url;
    }
  }
  return result;
}

module.exports={tableLoops};
