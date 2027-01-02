'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { versionAssets } = require('../scripts/versions');

test('首页的样式与游戏脚本按文件内容区分缓存版本', () => {
  const html = fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
  const files = [...html.matchAll(/(?:href|src)="([^"]+\.(?:js|css))(?:\?[^"]*)?"/g)].map(m => m[1]);
  assert.deepEqual(files,['src/css/style.css','src/css/previews.css',...['deck','hero-profiles','game','motion','stats','sync','community','hero-history','hero-qa','preload','app'].map(name=>'src/js/'+name+'.js')]);
  assert.match(html,/name="rules-version" content="[a-f0-9]{12}"/);
  assert.equal(versionAssets(html),html,'请运行 node scripts/versions.js 更新首页资源版本');
  assert.equal(versionAssets(html.replaceAll(/\?v=[a-f0-9]+/g,'')),html);
});

test('首页元素 ID 唯一，体力勾玉和生命归还的备用图标互不冲突', () => {
  const html = fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
  const ids = new Set();
  for (const [,id] of html.matchAll(/\sid=["']([^"']+)["']/g)) {
    assert.ok(!ids.has(id),'重复的 ID：'+id);
    ids.add(id);
  }
  assert.ok(ids.has('vitality') && ids.has('life-return'));
  for (const icon of ['strike','slash','shoot','special','knowledge']) {
    assert.ok(ids.has('ability-'+icon) && ids.has('glyph-'+icon),'能力圆章缺少底纹或字形 '+icon);
  }
});

test('毛笔字体覆盖全部印刷牌名，不让个别字回退到系统字体', () => {
  const { cards } = require('../src/js/deck');
  const font = fs.readFileSync(path.join(__dirname,'../assets/ma.woff'));
  const version = require('node:crypto').createHash('sha256').update(font).digest('hex').slice(0,12);
  const css = fs.readFileSync(path.join(__dirname,'../src/css/style.css'),'utf8');
  assert.ok(css.includes('assets/ma.woff?v='+version+'"'),'请同步更新牌名字体的缓存版本');

  // Read this WOFF's Unicode cmap directly. Measuring text width cannot detect a full-width fallback.
  assert.equal(font.toString('ascii',0,4),'wOFF');
  const tables = Array.from({length:font.readUInt16BE(12)},(_,i)=>44+20*i);
  const entry = tables.find(i=>font.toString('ascii',i,i+4)==='cmap');
  assert.ok(entry,'缺少 cmap 表');
  const offset = font.readUInt32BE(entry+4), length = font.readUInt32BE(entry+8);
  const data = font.subarray(offset,offset+length);
  const cmap = length===font.readUInt32BE(entry+12) ? data : require('node:zlib').inflateSync(data);
  const records = Array.from({length:cmap.readUInt16BE(2)},(_,i)=>4+8*i);
  const unicode = records.find(i=>cmap.readUInt16BE(i)===3 && cmap.readUInt16BE(i+2)===1);
  assert.ok(unicode,'缺少 Unicode BMP 映射');
  const map = cmap.subarray(cmap.readUInt32BE(unicode+4));
  assert.equal(map.readUInt16BE(0),4,'牌名字体应使用 cmap 格式 4');
  const size = map.readUInt16BE(6); // byte length of each segment array
  function hasGlyph(char) {
    const code = char.codePointAt(0);
    for (let i=0;i<size;i+=2) {
      if (code>map.readUInt16BE(14+i)) continue;
      const start = map.readUInt16BE(16+size+i);
      if (code<start) return false;
      const delta = map.readInt16BE(16+2*size+i);
      const pos = 16+3*size+i, range = map.readUInt16BE(pos);
      const id = range ? map.readUInt16BE(pos+range+2*(code-start)) : code;
      return id!==0 && ((id+delta)&0xffff)!==0;
    }
    return false;
  }
  const labels = Object.values(cards).map(c=>c.label);
  assert.deepEqual(labels.filter(label=>![...label].every(hasGlyph)),[],'以下牌名缺少毛笔字形');
});

test('每个正式版都要为 README 和对局指南换一张实战封面', () => {
  const read = file => fs.readFileSync(path.join(__dirname,'..',file),'utf8');
  const version = read('index.html').match(/class="release-version">([^<]+)</)?.[1];
  assert.ok(version,'找不到首页版本角标');
  const covers = JSON.parse(read('docs/images/covers.json'));
  const photo = fs.readFileSync(path.join(__dirname,'../docs/images/table.jpg'));
  const hash = require('node:crypto').createHash('sha256').update(photo).digest('hex');
  assert.equal(covers[version],hash,`请用 ${version} 重新截图并更新 docs/images/covers.json`);
  const hashes = Object.values(covers);
  assert.equal(new Set(hashes).size,hashes.length,'不同正式版不能复用同一张封面');
  assert.match(read('README.md'),/!\[[^\n]+?\]\(docs\/images\/table\.jpg\)/);
  assert.match(read('docs/play.md'),/!\[[^\n]+?\]\(images\/table\.jpg\)/);
});

test('网页、苹果主屏幕和安卓安装图标均有相应尺寸的 PNG，支持子目录部署', () => {
  const html = fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
  const base = new URL('https://example.org/onepiecekill/');
  function checkIcon(src,sizes) {
    const url = new URL(src,base);
    assert.ok(url.href.startsWith(base.href));
    const png = fs.readFileSync(path.join(__dirname,'..',url.pathname.slice(base.pathname.length)));
    assert.equal(png.toString('ascii',1,4),'PNG');
    assert.equal(png.readUInt32BE(16)+'x'+png.readUInt32BE(20),sizes);
  }
  const links = [...html.matchAll(/<link rel="(icon|apple-touch-icon)"[^>]+sizes="([^"]+)" href="([^"]+)"/g)];
  assert.ok(links.some(([,rel])=>rel==='icon'));
  assert.ok(links.some(([,rel,size])=>rel==='apple-touch-icon' && size==='180x180'));
  for (const [,,size,href] of links) checkIcon(href,size);
  assert.match(html,/<link rel="manifest" href="manifest\.webmanifest\?/);
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname,'../manifest.webmanifest'),'utf8'));
  assert.equal(new URL(manifest.start_url,base).href,base.href);
  for (const {src,sizes} of manifest.icons) checkIcon(src,sizes);
  for (const sizes of ['192x192','512x512']) {
    assert.ok(manifest.icons.some(i=>i.sizes===sizes && (!i.purpose || i.purpose==='any')));
  }
  assert.ok(manifest.icons.some(i=>i.purpose==='maskable'));
});

test('同名立绘替换后按图片内容更新缓存，不改变对局规则版本', () => {
  const html = fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
  const versions = JSON.parse(html.match(/id="portrait-versions">([^<]+)/)[1]);
  const portrait = fs.readFileSync(path.join(__dirname,'../assets/generals/sengoku.jpg'));
  const hash = require('node:crypto').createHash('sha256').update(portrait).digest('hex').slice(0,12);
  assert.equal(versions['sengoku.jpg'],hash);
  assert.equal(versionAssets(html.replace(hash,'old-portrait')),html);
});

test('卡片预览图与当前原画同步，首页和图鉴起始形态有内嵌小图',()=>{
  const root=path.join(__dirname,'..');
  const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
  const versions=JSON.parse(html.match(/id="portrait-versions">([^<]+)/)[1]);
  const css=fs.readFileSync(path.join(root,'src/css/previews.css'),'utf8');
  const {portraitFor,previewPacks,previewSpec}=require('../src/js/hero-profiles');
  const heroes=require('../src/js/game').generals.concat(previewPacks.flatMap(pack=>pack.heroes));
  const primary=new Set(heroes.filter(h=>h.portrait).map(h=>path.basename(portraitFor(h))));
  for (const [file,original] of Object.entries(versions)) {
    const {version}=previewSpec(file,original);
    const name=path.parse(file).name+'.webp';
    const preview=fs.readFileSync(path.join(root,'assets/previews',name));
    assert.equal(preview.toString('ascii',8,12),'WEBP',file);
    const kind=primary.has(file) ? 'base' : 'form';
    assert.ok(css.includes(`/* ${file} ${version} ${kind} */`),file);
    assert.equal(css.includes(`assets/previews/${name}?v=${version}`),primary.has(file),file);
  }
  const voyage=html.match(/src="assets\/voyage\.webp\?v=([a-f0-9]+)"/)[1];
  assert.ok(css.includes(`/* voyage ${voyage} */`));
});

test('图鉴近景静图在裁切后仍有至少 512 像素宽，编码升级会刷新预览缓存',()=>{
  const {previewSpec}=require('../src/js/hero-profiles');
  const scales={
    'nightmare_luffy.png':1,'jango.png':1,
    'moria.png':1,'zombie.png':1,'laffitte.jpg':1.65,'cavendish.png':1,'hakuba.png':1,
    'tot_musica.png':1.62,'tot_musica_2.png':1.2,'tot_musica_3.png':1.16,'uta.png':1.08,'morgans.png':1
  };
  for (const [file,scale] of Object.entries(scales)) {
    const spec=previewSpec(file,'original');
    assert.notEqual(spec.version,'original',file);
    const bytes=fs.readFileSync(path.join(__dirname,'../assets/previews',path.parse(file).name+'.webp'));
    assert.equal(bytes.toString('ascii',12,16),'VP8 ',file);
    const width=bytes.readUInt16LE(26)&0x3fff;
    assert.equal(width,spec.width,file);
    assert.ok(width/scale>=512,file);
  }
  assert.equal(previewSpec('sengoku.jpg','original').version,'original');
});

function checkPortraitLoop(bytes,name,width,height) {
  assert.equal(bytes.readUInt32LE(4)+8,bytes.length);
  assert.equal(bytes.toString('ascii',8,12),'WEBP');
  assert.equal(bytes.toString('ascii',12,16),'VP8X');
  assert.equal(bytes.readUIntLE(24,3)+1,width,name);
  assert.equal(bytes.readUIntLE(27,3)+1,height,name);
  let frames=0, duration=0, repeat;
  for (let pos=12;pos+8<=bytes.length;) {
    const chunk=bytes.toString('ascii',pos,pos+4);
    const size=bytes.readUInt32LE(pos+4);
    if (chunk==='ANIM') repeat=bytes.readUInt16LE(pos+12);
    if (chunk==='ANMF') {
      frames++;
      duration+=bytes.readUIntLE(pos+20,3);
    }
    pos+=8+size+(size%2);
  }
  assert.equal(repeat,0,name+' 无限循环');
  assert.equal(frames,90,name);
  // 15 fps 的导出工具可能舍入毫秒或在末帧多停留一帧。
  assert.ok(Math.abs(duration-6000)<=1000/15,name+' 时长 '+duration+' ms');
}

test('动态卡面独立更新，约六秒循环，放大仍保留静态原画',()=>{
  const root=path.join(__dirname,'..');
  const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
  const loops=JSON.parse(html.match(/id="portrait-loops">([^<]+)/)[1]);
  for (const [name,key] of [['光月御田','oden'],['乌塔','uta'],['拉斐特','laffitte'],['摩根斯','morgans']]) {
    assert.ok(loops[name]?.startsWith('assets/animations/'+key+'.webp?'),name);
  }
  const {previewPacks,derivedHeroes,formsFor,portraitFor,portraitLoopKey}=require('../src/js/hero-profiles');
  const heroes=require('../src/js/game').generals.concat(
    previewPacks.flatMap(pack=>pack.heroes),Object.values(derivedHeroes).flat());
  const originals=new Map();
  for (const hero of heroes.filter(h=>h.portrait)) {
    for (const form of [undefined,...formsFor(hero.name)]) {
      const card={...hero,form};
      originals.set(portraitLoopKey(card),portraitFor(card));
    }
  }
  const dir=path.join(root,'assets/animations');
  const files=fs.readdirSync(dir).filter(f=>f.endsWith('.webp'));
  assert.deepEqual(Object.values(loops).map(url=>path.basename(url.split('?')[0])).sort(),files.sort());
  for (const [name,url] of Object.entries(loops)) {
    const file=url.split('?')[0];
    const key=path.basename(file,'.webp');
    const bytes=fs.readFileSync(path.join(root,file));
    const hash=require('node:crypto').createHash('sha256').update(bytes).digest('hex').slice(0,12);
    assert.equal(loops[name],file+'?v='+hash);
    checkPortraitLoop(bytes,name,420,560);
    const original=originals.get(name);
    assert.ok(original && fs.existsSync(path.join(root,original)),name);
    assert.equal(path.parse(original).name,key,name);
  }
});

test('动图跟随月狮觉醒、图鉴翻页和蓝波形态，未上传的形态保留对应静态图',()=>{
  const {generals}=require('../src/js/game');
  const {portraitLoopKey,portraitFor,formsFor}=require('../src/js/hero-profiles');
  const root=path.join(__dirname,'..');
  const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
  const loops=JSON.parse(html.match(/id="portrait-loops">([^<]+)/)[1]);
  const table=JSON.parse(html.match(/id="table-loops">([^<]+)/)[1]);
  const loop=h=>loops[portraitLoopKey(h)]?.split('?')[0];
  for (const hero of generals.filter(h=>h.portrait)) {
    for (const form of [undefined,...formsFor(hero.name)]) {
      const card={...hero,form};
      const file='assets/animations/'+path.parse(portraitFor(card)).name+'.webp';
      assert.equal(loop(card),fs.existsSync(path.join(root,file)) ? file : undefined,hero.name+' '+form);
      if (loop(card)) {
        const key=portraitLoopKey(card);
        assert.equal(table[key],loops[key].replace('assets/animations/','assets/table-loops/'));
      }
    }
  }
  const chopper=generals.find(h=>h.name==='托尼·托尼·乔巴');
  assert.equal(loop({...chopper,form:'兽类',rumble:'腕力'}),'assets/animations/chopper_arm.webp');
  for (const [name,key] of [['贝波','bepo'],['加洛特','carrot']]) {
    const hero=generals.find(h=>h.name===name+'【月狮】');
    assert.equal(loop(hero),'assets/animations/'+key+'.webp');
    assert.equal(loop({...hero,skills:['月神']}),'assets/animations/'+key+'_sulong.webp');
  }
});

test('牌桌小图保留完整六秒循环，尺寸和下载量小于详情原图',()=>{
  const root=path.join(__dirname,'..');
  const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
  const table=JSON.parse(html.match(/id="table-loops">([^<]+)/)[1]);
  const loops=JSON.parse(html.match(/id="portrait-loops">([^<]+)/)[1]);
  const files=fs.readdirSync(path.join(root,'assets/table-loops')).filter(file=>file.endsWith('.webp'));
  assert.deepEqual(Object.values(table).map(url=>path.basename(url.split('?')[0])).sort(),files.sort());
  for (const [key,url] of Object.entries(table)) {
    assert.equal(url,loops[key].replace('assets/animations/','assets/table-loops/'),key);
    const name=url.split('?')[0];
    const bytes=fs.readFileSync(path.join(root,name));
    assert.ok(bytes.length<fs.statSync(path.join(root,name.replace('table-loops','animations'))).size,name);
    checkPortraitLoop(bytes,name,168,224);
  }
});

test('离线打包从首页和样式文件所在目录加载脚本、图片和字体', t => {
  const cwd = fs.mkdtempSync(path.join(require('node:os').tmpdir(),'offline-'));
  t.after(()=>fs.rmSync(cwd,{recursive:true,force:true}));
  const build = path.join(__dirname,'../scripts/build.js');
  require('node:child_process').execFileSync(process.execPath,[build,'game.html'],{cwd});
  const html = fs.readFileSync(path.join(cwd,'game.html'),'utf8');
  assert.equal(/<script src=|<link rel="stylesheet"|url\("\.\.\//.test(html),false);
  assert.doesNotMatch(html,/assets\/generals\//,'图鉴与对局立绘均应内嵌');
  assert.doesNotMatch(html,/assets\/animations\//);
  assert.doesNotMatch(html,/assets\/table-loops\//);
  assert.match(html,/id="portrait-loops">\{"[^"]+":"data:image\/webp;base64,/);
  assert.doesNotMatch(html,/assets\/icons\/|rel="manifest"/);
  assert.match(html,/<link rel="icon"[^>]+href="data:image\/png;base64,/);
  assert.equal(html.split('<script>').length-1,11);
  assert.ok(html.includes('src="data:image/webp;base64,'));
  assert.doesNotMatch(html,/src="assets\/(?:voyage|effects\/)|src\/css\/previews\.css/);
  assert.equal(html.split('url("data:font/woff;base64,').length-1,2);
});

test('离线目录包将图鉴和牌桌动图原样复制到 HTML 旁，路径不依赖工作目录', t => {
  const cwd = fs.mkdtempSync(path.join(require('node:os').tmpdir(),'offline-loops-'));
  t.after(()=>fs.rmSync(cwd,{recursive:true,force:true}));
  const root = path.join(__dirname,'..');
  const out = path.join(cwd,'dist','game.html');
  require('node:child_process').execFileSync(process.execPath,
    [path.join(root,'scripts/build.js'),'--external-loops',out],{cwd});
  const html = fs.readFileSync(out,'utf8');
  const index = fs.readFileSync(path.join(root,'index.html'),'utf8');
  assert.doesNotMatch(html,/assets\/generals\/|<script src=|<link rel="stylesheet"/);
  for (const id of ['portrait-loops','table-loops']) {
    const read = text=>JSON.parse(text.split('id="'+id+'">')[1].split('</script>')[0]);
    const source = read(index), local = read(html);
    assert.deepEqual(Object.keys(local),Object.keys(source));
    for (const [key,file] of Object.entries(local)) {
      assert.equal(file,source[key].split('?')[0]);
      assert.ok(fs.readFileSync(path.join(root,file)).equals(fs.readFileSync(path.join(path.dirname(out),file))),file);
    }
  }
});

test('变身特效只在乔巴切换形态或月狮成功觉醒时出现，贝波通过护主触发',()=>{
  const {Game,generals}=require('../src/js/game');
  const {transformationFor}=require('../src/js/hero-profiles');
  function effects(stream) {
    const result=[];
    for (let item=stream.next();!item.done;item=stream.next('发动')) {
      const {focus,cue}=item.value;
      if (cue?.kind!=='status') continue;
      const effect=transformationFor(focus,cue.label);
      if (effect) result.push([effect.theme,effect.title]);
    }
    return result;
  }
  const game=general=>new Game({general,role:'主',random:()=>.42});
  const g=game('托尼·托尼·乔巴'),p=g.lord;
  const choice=g.changeForm(p);
  choice.next();
  const {focus,cue}=choice.next('人兽').value;
  assert.equal(transformationFor(focus,cue.label).theme,'blossom');
  assert.equal(transformationFor(p,'翻回'),undefined);
  for (const [rank,theme,title] of [['J','rumble','鹿角'],['7','rumble','腕力'],['2','monster','怪物']]) {
    const card={rank,name:'闪',suit:'♠'};
    p.hand.push(card);
    assert.deepEqual(effects(g.takeRumble(p,card)),[[theme,title]]);
  }
  for (const hero of generals.filter(h=>h.derived?.includes('月神'))) {
    const match=game(hero.name),actor=match.lord;
    if (actor.skills.includes('护主')) {
      const target=match.players[1];
      target.hp=0;
      assert.deepEqual(effects(match.offerProtection(target)),[['moon','月狮']]);
    } else {
      match.pile.push({name:'闪',suit:'♥',rank:'2'});
      assert.deepEqual(effects(match.offerSulong(actor)),[]);
      match.pile.push({name:'闪',suit:'♠',rank:'2'});
      assert.deepEqual(effects(match.offerSulong(actor)),[['moon','月狮']],hero.name);
    }
  }
});

test('毛皮族立绘随月狮觉醒、护主和月力切换，临时封技不切图',()=>{
  const {Game,generals}=require('../src/js/game');
  const {portraitFor,transformationFor}=require('../src/js/hero-profiles');
  const play=events=>{
    for (let step=events.next(); !step.done; step=events.next('发动')) {}
  };
  for (const slug of ['carrot','pekoms','bepo','inuarashi','nekomamushi']) {
    const hero=generals.find(h=>h.portrait===`assets/generals/${slug}_sulong.jpg`);
    const base=`assets/generals/${slug}.jpg`;
    const g=new Game({general:hero.name,role:'主',random:()=>.42}), p=g.lord;
    assert.equal(portraitFor(hero),base);
    assert.equal(portraitFor({...hero,form:'月狮'}),hero.portrait);
    assert.equal(portraitFor(p),base);
    if (slug==='bepo') {
      const target=g.players[1];
      target.hp=0;
      play(g.offerProtection(target));
    } else {
      g.pile.push({name:'闪',suit:'♥',rank:'2'});
      play(g.offerSulong(p));
      assert.equal(portraitFor(p),base);
      g.pile.push({name:'闪',suit:'♣',rank:'2'});
      play(g.offerSulong(p));
    }
    assert.equal(portraitFor(p),hero.portrait);
    assert.equal(transformationFor(p,'月落'),undefined);
    assert.equal(portraitFor({...p,darkWaterSkills:p.skills,skills:[]}),hero.portrait);
    assert.equal(portraitFor({...p,tankSkills:p.skills,skills:[]}),hero.portrait);
    p.fatigue=2;
    g.pile=Array.from({length:5},()=>({name:'闪',suit:'♥',rank:'2'}));
    play(g.moonVolley(p));
    assert.equal(p.fatigue,3);
    assert.equal(portraitFor(p),base);
    assert.equal(transformationFor(p,'月落').waning,true);
    assert.equal(transformationFor(p,'疲 +1'),undefined);
  }
});

test('技能特效跟随结算焦点，取消、未封技和普通减伤不触发',()=>{
  const {Game}=require('../src/js/game');
  const {skillEffectFor}=require('../src/js/hero-profiles');
  function table(general) {
    const g=new Game({general,role:'主',random:()=>.32});
    g.active=g.lord;
    g.phase='出牌';
    for (const p of g.players.slice(1)) {
      p.skills=[]; p.tags=[]; p.hand=[];
    }
    return [g,g.lord,g.players[1]];
  }
  function effects(stream,answer=null) {
    const result=[];
    for (let item=stream.next();!item.done;item=stream.next(answer)) {
      const {cue,focus}=item.value;
      const effect=cue?.kind==='status' && skillEffectFor(cue.label);
      if (effect) result.push([focus.id,effect.theme,effect.title]);
    }
    return result;
  }
  const [law,doctor,holder]=table('特拉法尔加·罗');
  assert.deepEqual(effects(law.moveRoom(doctor)),[]);
  assert.deepEqual(effects(law.moveRoom(doctor),holder),[[holder.id,'room','手术']]);

  const [door,blueno]=table('布鲁诺'),card={name:'闪',suit:'♦',rank:'6'};
  blueno.hand=[card];
  assert.deepEqual(effects(door.offerDoor(blueno)),[]);
  door.pile.push({...card,suit:'♠'});
  assert.deepEqual(effects(door.offerDoor(blueno),'发动'),[[blueno.id,'door','门门']]);
  assert.equal(skillEffectFor('门门',blueno.name).caption,'布鲁诺');

  const [dark,teach,target]=table('马歇尔·D·蒂奇');
  target.tags.push('能力者');
  assert.deepEqual(effects(dark.attackTargets(teach,[dark.players[2],target],'攻',1,{name:'攻',suit:'♠',rank:'7'})),
    [[target.id,'vortex','暗水']]);
  assert.equal(skillEffectFor('伤害 -1'),undefined);

  const [pot,oden]=table('光月御田');
  oden.cooking.push(card);
  assert.deepEqual(effects(pot.resolveCooking(oden,card)),[[oden.id,'pyre','烹刑']]);
});

test('伊万科夫按人妖、男、女顺序翻牌，对局立绘随当前性别更新',()=>{
  const {generals}=require('../src/js/game');
  const {previewPacks,portraitForms,portraitFor,portraitLoopKey,transformationFor,matchesLibraryProfile}=require('../src/js/hero-profiles');
  const hero=generals.find(h=>h.name==='安普里奥·伊万科夫');
  assert.equal(hero.pack,'噩梦降临');
  assert.ok(!previewPacks.some(p=>p.heroes.some(h=>h.name===hero.name)));
  assert.ok(matchesLibraryProfile(hero,{faction:'革',gender:'人妖',hp:'4',tag:'革命军',ability:'特',form:'multi'}));
  assert.deepEqual(hero.skills,['人妖','激素','桃色','试炼']);
  assert.deepEqual(hero.derived,['月步']);
  const forms=portraitForms[hero.name];
  assert.deepEqual(Object.keys(forms || {}),['人妖','男','女']);
  assert.equal(forms.人妖,null);
  const base='assets/generals/ivankov.jpg', male='assets/generals/ivankov_male.jpg', female='assets/generals/ivankov_female.jpg';
  assert.equal(portraitFor(hero),base);
  for (const [form,file] of [['人妖',base],['男',male],['女',female]]) {
    const card={...hero,form};
    assert.equal(portraitFor(card),file);
    const player={...hero,gender:form};
    assert.equal(portraitFor(player),file);
    assert.equal(portraitLoopKey(player),form==='人妖' ? hero.name : hero.name+'·'+form);
    assert.equal(portraitLoopKey(player),portraitLoopKey(card));
    assert.ok(fs.existsSync(path.join(__dirname,'..',file)),file);
    assert.equal(transformationFor(card,form),undefined,'图鉴形态不应触发乔巴的变身特效');
  }
  assert.equal(hero.gender,'人妖');
  assert.equal(hero.portrait,base);
});

test('试炼获得的霸气与已有霸气合并显示，不叠加也不改变图鉴',()=>{
  const {hakiFor,haki}=require('../src/js/hero-profiles');
  for (const [name,base,after] of [['安普里奥·伊万科夫','','见武'],['乙姬','见','见武'],['杰伊戈路西亚·萨坦圣','见霸','见武霸']]) {
    assert.equal(hakiFor({name,tags:['见闻色','武装色']}),after);
    assert.equal(hakiFor({name,tags:[]}),base);
    assert.equal(haki[name],base);
  }
});

test('僵尸只作为月光·莫利亚的衍生角色，不属于扩展包或选将名单',()=>{
  const {derivedHeroes}=require('../src/js/hero-profiles');
  assert.deepEqual(derivedHeroes['月光·莫利亚'].find(h=>h.name==='僵尸'),
    {name:'僵尸',portrait:'assets/generals/zombie.png',faction:'贼',baseHp:3,gender:'无性别',ability:'特',tags:['僵尸']});
});

test('白马作为卡文迪许的另一人格，保留各自的立绘和体力上限',()=>{
  const {generals}=require('../src/js/game');
  const {derivedHeroes,haki}=require('../src/js/hero-profiles');
  const owner=generals.find(h=>h.name==='卡文迪许');
  const [hakuba]=derivedHeroes['卡文迪许'];
  assert.equal(hakuba.name,'白马');
  assert.equal(owner.portrait,'assets/generals/cavendish.png');
  assert.equal(hakuba.portrait,'assets/generals/hakuba.png');
  assert.deepEqual([owner.alias,owner.baseHp],['海贼贵公子',3]);
  assert.deepEqual([hakuba.alias,hakuba.baseHp],['隆美尔的镰鼬',4]);
  for (const h of [owner,hakuba]) {
    assert.deepEqual([h.faction,h.gender,h.ability,haki[h.name]],['贼','男','斩','见武']);
    assert.deepEqual(h.tags,['德雷斯罗萨','俊美海贼团','超新星','草帽大船团','人类']);
  }
});

test('托特姆吉卡的图鉴封面为第一阶段，翻页依次展示三个阶段的立绘',()=>{
  const {previewPacks,formsFor,portraitFor,portraitLoopKey}=require('../src/js/hero-profiles');
  const {generals}=require('../src/js/game');
  const hero=generals.concat(previewPacks.flatMap(p=>p.heroes)).find(h=>h.name==='托特姆吉卡');
  const stages=formsFor(hero.name);
  assert.deepEqual(stages,['第一阶段','第二阶段','第三阶段']);
  const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
  const loops=JSON.parse(html.match(/id="portrait-loops">([^<]+)/)[1]);
  const keys=stages.map(form=>portraitLoopKey({...hero,form}));
  assert.equal(new Set(keys).size,3);
  assert.equal(loops[keys[0]]?.split('?')[0],'assets/animations/tot_musica.webp');
  assert.equal(loops[keys[1]]?.split('?')[0],'assets/animations/tot_musica_2.webp');
  assert.equal(loops[keys[2]]?.split('?')[0],'assets/animations/tot_musica_3.webp');
  const paths=stages.map(form=>portraitFor({...hero,form}));
  assert.equal(portraitFor(hero),paths[0]);
  assert.deepEqual(paths,['assets/generals/tot_musica.png','assets/generals/tot_musica_2.png','assets/generals/tot_musica_3.png']);
  for (const file of paths) assert.ok(fs.existsSync(path.join(__dirname,'..',file)),file);
});

function motionScene(left=0) {
  const nodes=[];
  const layer={clientWidth:320,clientHeight:640,getBoundingClientRect:()=>({left:20,top:35}),append:el=>nodes.push(el)};
  const seats=Array.from({length:8},()=>({
    left:left+20,width:64,reads:0,
    getBoundingClientRect() {
      this.reads++;
      return {left:this.left,top:105,width:this.width,height:90};
    }
  }));
  const center={getBoundingClientRect:()=>({left:140,top:315,width:80,height:80})};
  const sprite={content:{firstElementChild:{animate:()=>({})}}};
  const document={
    getElementById:id=>id==='effects'?layer:id==='quench-sprite'?sprite:center,
    importNode:node=>({...node}),
    querySelector:selector=>selector==='.center'?center:seats[selector.match(/\d+/)[0]],
    createElement:()=>({style:{setProperty(){}},widthReads:0,append(){},querySelector:()=>({animate:()=>({})}),
      get offsetWidth(){this.widthReads++;return 80;},animate:()=>({})})
  };
  const source=fs.readFileSync(path.join(__dirname,'../src/js/motion.js'),'utf8');
  const reduced={matches:false,addEventListener(){}};
  const motion=require('node:vm').runInNewContext(source+'\nTableMotion',{
    document,matchMedia:()=>reduced,HeroProfiles:require('../src/js/hero-profiles'),ZhuLu:require('../src/js/game')
  });
  const play=(name,cue,card)=>motion.play({focus:{name,id:0},cue,card},()=>'');
  return {nodes,play,seats,reduced,entryTime:motion.entryTime};
}

test('只在换人结算留出登场时间，借用白马技能、普通翻面和减少动态不延时',()=>{
  const {entryTime,reduced}=motionScene();
  const delay=(name,label,skill)=>entryTime({focus:{name},cue:{kind:'status',label,skill}});
  assert.ok(delay('白马','白马','白马')>=1088);
  assert.ok(delay('卡文迪许','卡文迪许','俊美')>=1145);
  assert.ok(delay('僵尸','入影')>=1380);
  assert.equal(delay('僵尸','白马','白马'),0);
  assert.equal(delay('白马','翻面','俊美'),0);
  assert.equal(delay('白马','极剑'),0);
  reduced.matches=true;
  assert.equal(delay('白马','白马','白马'),0);
  assert.equal(delay('僵尸','入影'),0);
});

test('暴雨扑火只播画面，流失只显示实际数值，减少动态效果时仍提示免疫',()=>{
  const {nodes,play,reduced}=motionScene(128);
  const hero='哗哗【MMA】',immune={kind:'status',skill:'暴雨',label:'免疫'};
  const labels=()=>nodes.map(el=>el.textContent).filter(Boolean);
  play(hero,immune);
  assert.ok(nodes.some(el=>el.className.includes('rain-quench')));
  assert.deepEqual(labels(),[]);
  nodes.length=0;
  play(hero,{kind:'loss',skill:'暴雨',amount:2});
  assert.ok(nodes.some(el=>el.className.includes('rain-loss')));
  assert.deepEqual(labels(),['−2']);
  nodes.length=0;
  reduced.matches=true;
  play(hero,immune);
  assert.deepEqual(labels(),['免疫']);
});

test('多目标出牌时连线与光圈共用一次座位测量，下次出牌重新计算落点',()=>{
  const {nodes,play,seats}=motionScene();
  const targets=[1,2,4];
  for (const round of [1,2]) {
    nodes.length=0;
    for (const id of targets) {
      seats[id].left=20+id*50;
      seats[id].width=40*round;
    }
    play('乙姬',{kind:'use',source:0,targets},{name:'箭雨'});
    assert.deepEqual(targets.map(id=>seats[id].reads),[round,round,round]);
    const rings=nodes.filter(el=>el.className==='focus-ring');
    assert.deepEqual(rings.map(el=>el.style.left),targets.map(id=>(id*50+20*round)+'px'));
  }
});

test('中间席位的短标签不强制同步布局，靠近边缘时仍测量宽度',()=>{
  const {nodes,seats,play}=motionScene(128);
  const show=()=>{
    play('巴伦大男爵&莉莉康乃馨',{kind:'status',label:'交易',amount:3});
    return nodes.findLast(el=>el.textContent==='交易 +3');
  };
  assert.equal(show().widthReads,0);
  seats[0].left=24;
  assert.equal(show().widthReads,1);
});

test('边缘座位以整张角色牌的中心为落点，长标题缩放时仍与图案同轴',()=>{
  for (const left of [4,252]) {
    const {nodes,play}=motionScene(left);
    play('巴伦大男爵&莉莉康乃馨',{kind:'status',label:'交易',amount:3});
    const ring=nodes.find(el=>el.className.includes('baron-trade'));
    const title=nodes.find(el=>el.textContent==='交易 +3');
    assert.equal(title.style.left,ring.style.left);
    assert.ok(title.style.scale*title.offsetWidth*1.04<=72);
    assert.ok(parseFloat(ring.style.width)<=72);
    play('乙姬',{kind:'loss',amount:1});
    for (const el of [ring,nodes.at(-1)]) {
      assert.equal(el.style.left,(left+32)+'px');
      assert.equal(el.style.top,'115px');
    }
  }
});

test('男爵【交易】显示额外摸牌数，萨坦圣【契约】不触发男爵花环',()=>{
  const {nodes,play}=motionScene();
  play('巴伦大男爵&莉莉康乃馨',{kind:'status',label:'交易',amount:3});
  assert.ok(nodes.some(el=>el.className.includes('baron-trade')));
  assert.ok(nodes.some(el=>el.textContent==='交易 +3'));
  for (const kind of ['status','recover']) {
    nodes.length=0;
    play('杰伊戈路西亚·萨坦圣',{kind,label:'契约'});
    assert.deepEqual(nodes.map(el=>el.textContent),['契约']);
  }
});

test('麒麟戈姆圣的MMA为衍生角色，不算切换形态',()=>{
  const {derivedHeroes,formsFor}=require('../src/js/hero-profiles');
  const name='利莫西弗·麒麟戈姆圣';
  assert.deepEqual(formsFor(name),[]);
  assert.deepEqual(derivedHeroes[name],[{name:'XXX的MMA',faction:'政',baseHp:1,ability:'特',tags:['怪物']}]);
});

test('所有角色和衍生技共用技能表，保留镜世原句，其余描述统一称角色',()=>{
  const {skills,generals}=require('../src/js/game');
  const mirrorPhrase='每局游戏每名其他玩家限一次';
  assert.ok(skills.镜世.includes(mirrorPhrase));
  for (const [name,text] of Object.entries(skills)) {
    const rest=name==='镜世' ? text.replace(mirrorPhrase,'') : text;
    assert.doesNotMatch(rest,/玩家/,name);
  }
  for (const h of generals) {
    for (const name of [...h.skills,...(h.derived || [])]) {
      assert.ok(skills[name],h.name+' · '+name);
    }
  }
});

test('出牌阶段限一次的技能和酒统一按阶段计次，保留回合外技能的限制',()=>{
  const {skills,cards}=require('../src/js/game');
  assert.match(cards.酒.text,/^出牌阶段限一次，/);
  const {select}=require('../src/js/hero-history');
  assert.match(skills.卧薪,/^锁定技，出牌阶段开始时，.*手牌上限\+2/);
  for (const name of ['狂死','夺果','爆笑','瞭望','求药','猫笑','心脏','坚城']) {
    assert.match(skills[name],/出牌阶段限一次，/,name);
  }
  assert.match(skills.夺果,/^出牌阶段限一次，当其他角色于回合外获得牌时，你可以/);
  assert.match(skills.镜镜,/^出牌阶段限一次，/);
  assert.match(skills.重现,/^出牌阶段限一次，.*不含场上已有技能/);
  assert.match(skills.垂击,/^每回合限一次，/);
  const oldTiming=/每回合限一次，(?:你的|自己的)?出牌阶段，|(?:你的|自己的)出牌阶段，?每回合限一次|出牌阶段，每回合限一次/;
  for (const [name,text] of Object.entries(skills)) {
    assert.doesNotMatch(text,oldTiming,name);
    assert.doesNotMatch(text,/出牌阶段每回合限一次/,name);
  }
  for (const {hero,items} of select()) {
    for (const {comparison} of items) {
      if (!comparison) continue;
      for (const text of [comparison.before,comparison.after]) {
        assert.doesNotMatch(text.replaceAll('**',''),oldTiming,hero+comparison.name);
      }
    }
  }
});

test('技能和提示区分【杀】的牌种及伤害属性，实体牌名保持不变',()=>{
  const {skills,cardName,cardRef,attack}=require('../src/js/game');
  for (const [name,label,ref,damage] of [
    ['攻','杀','普通【杀】','普通'],['刺攻','刺杀','刺【杀】','普通'],
    ['炎攻','火杀','火【杀】','火'],['雷攻','雷杀','雷【杀】','雷']
  ]) {
    assert.equal(cardName(name),label);
    assert.equal(cardRef(name),ref);
    assert.equal(attack({name}),damage);
  }
  assert.equal(cardRef('借势'),'【借刀杀人】');
  for (const text of Object.values(skills)) assert.doesNotMatch(text,/【(?:普通|火|雷|刺)杀】|无属性的?【杀】/);
  for (const key of ['狂死','蒙士','背刺','欺君','遇害','乐师','羽槛','垂击','铁拳']) {
    assert.match(skills[key],/普通【杀】/,key);
  }
  assert.match(skills.橡胶,/每回合第一次对你使用【杀】时，你获得此【杀】/);
  assert.match(skills.乱打,/【杀】未造成伤害时.*再使用一张【杀】.*手牌中没有【杀】/);
  assert.equal(skills.月神,'锁定技，出牌阶段开始时，你翻开牌堆顶的4张牌，并使用其中的普通【杀】或雷【杀】，且此【杀】无距离和次数限制且不计入使用次数。');
  assert.match(skills.铁拳,/普通【杀】伤害\+1/);
  assert.match(skills.震震,/普通【杀】对其他角色造成的伤害值大于1/);
  assert.equal(skills.黑枪,'锁定技，你普通【杀】造成的伤害视为属性伤害。');
  assert.match(skills.夺果,/任意张【杀】[\s\S]+视为火【杀】/);
});

test('图鉴问答与扩展包文档一致，按角色及其技能或衍生技分组',()=>{
  const {generals}=require('../src/js/game');
  const {heroQuestions,qaScript}=require('../scripts/hero-qa');
  assert.equal(fs.readFileSync(path.join(__dirname,'../src/js/hero-qa.js'),'utf8'),qaScript(),
    '请运行 node scripts/versions.js 更新图鉴问答');
  const questions=heroQuestions();
  assert.deepEqual(Object.keys(questions).sort(),generals.map(h=>h.name).sort());
  for (const h of generals) {
    const names=[...h.skills,...(h.derived || [])];
    for (const [skill,items] of Object.entries(questions[h.name])) {
      assert.ok(names.includes(skill),h.name+' · '+skill);
      assert.ok(items.length);
      for (const {q,a} of items) {
        assert.ok(q.endsWith('？') && a.trim(),q);
        assert.doesNotMatch(q+' '+a,/人机|机器人|电脑玩家|托管|\b(?:AI|bots?)\b/i,'图鉴问答不收录人机相关内容');
      }
    }
  }
});

const pendingTiers=new Set();

test('图鉴综合与四身份梯度榜分别分档，每名在榜角色均有立绘且只出现一次',()=>{
  const {tiers} = require('../src/js/hero-history');
  const {generals,roles} = require('../src/js/game');
  assert.deepEqual(tiers.map(t=>t.rank),['T0','T0.5','T1','T1.5','T2']);
  const names=tiers.flatMap(t=>t.all).sort();
  assert.deepEqual(names,generals.map(h=>h.name).filter(name=>!pendingTiers.has(name)).sort());
  assert.equal(new Set(names).size,names.length);
  for (const name of names) assert.ok(generals.find(h=>h.name===name)?.portrait,name);
  for (const role of Object.keys(roles)) {
    assert.deepEqual(tiers.flatMap(t=>t[role]).sort(),names,role);
    assert.ok(tiers.every(t=>t[role].length>0),role);
    assert.notDeepEqual(tiers.map(t=>t[role]),tiers.map(t=>t.all),role);
  }
});

test('图鉴和常规模式的角色选择页按指定身份查询梯度，未上榜时显示待评',()=>{
  const {tiers,tierFor}=require('../src/js/hero-history');
  const {roles,generals}=require('../src/js/game');
  for (const role of ['all',...Object.keys(roles)]) {
    for (const tier of tiers) {
      for (const name of tier[role]) assert.equal(tierFor(name,role),tier.rank);
    }
    for (const {name} of generals) {
      assert.equal(tierFor(name,role)==='待评',pendingTiers.has(name),name+' · '+role);
    }
    assert.equal(tierFor('未上榜角色',role),'待评');
  }
  assert.equal(tierFor(tiers[0].all[0]),tiers[0].rank);
});

test('图鉴调整记录按日期倒序，角色、分类和内容有效且不重复', () => {
  const {generals} = require('../src/js/game');
  const {changes,types} = require('../src/js/hero-history');
  assert.deepEqual(types,['加强','削弱','平调','Bug 修复']);
  const names = new Set(generals.map(h=>h.name));
  const seen = new Set();
  for (const [i,change] of changes.entries()) {
    const {date,hero,items} = change;
    assert.ok(names.has(hero),hero);
    assert.match(date,/^\d{4}-\d{2}-\d{2}$/);
    assert.equal(new Date(date).toISOString().slice(0,10),date);
    if (i) assert.ok(changes[i-1].date>=date,'最近的调整应排在前面');
    assert.doesNotMatch(JSON.stringify(change),/人机|机器人|[<>]/);
    assert.ok(items.length);
    assert.ok(types.includes(change.type),change.type);
    for (const {text,comparison} of items) {
      if (!comparison) {
        assert.ok(text.trim());
        continue;
      }
      assert.notEqual(change.type,'Bug 修复');
      const {name,before,after}=comparison;
      assert.ok(name.trim() && before.trim() && after.trim());
      assert.notEqual(before.replaceAll('**',''),after.replaceAll('**',''));
      for (const effect of [before,after]) assert.doesNotMatch(effect.replace(/\*\*.+?\*\*/g,''),/\*/);
    }
    const key = date+hero;
    assert.ok(!seen.has(key),key);
    seen.add(key);
  }
});

test('同日按角色总体评价排序，筛选保留整条记录',()=>{
  const {select,types}=require('../src/js/hero-history');
  const all=select();
  for (const [i,entry] of all.entries()) {
    const prev=all[i-1];
    if (prev?.date===entry.date) assert.ok(types.indexOf(prev.type)<=types.indexOf(entry.type));
  }
  for (const type of types) assert.deepEqual(select(null,type),all.filter(c=>c.type===type));
  for (const {name} of require('../src/js/game').generals) {
    const entries=all.filter(c=>c.hero===name);
    assert.deepEqual(select(name),entries,name);
    for (const type of types) assert.deepEqual(select(name,type),entries.filter(c=>c.type===type),name);
  }
});

test('各角色的调整按自身技能顺序展示',()=>{
  const {select}=require('../src/js/hero-history');
  const {generals}=require('../src/js/game');
  for (const {hero,items} of select()) {
    const h=generals.find(g=>g.name===hero);
    const order=[...h.skills,...(h.derived || [])];
    const indices=items.map(i=>i.comparison?.name ?? i.text)
      .map(label=>order.findIndex(name=>label.startsWith('【'+name+'】'))).filter(i=>i>=0);
    assert.deepEqual(indices,[...indices].sort((a,b)=>a-b),hero);
  }
});

test('体力和护甲调整前后衔接，最新一条与角色当前数值相符',()=>{
  const {select}=require('../src/js/hero-history');
  const {generals}=require('../src/js/game');
  for (const h of generals) {
    let hp=h.initialHp ?? h.baseHp, max=h.baseHp, armor=h.initialArmor ?? 0;
    for (const {date,items} of select(h.name)) {
      for (const {comparison:c} of items) {
        if (!c) continue;
        const label=h.name+' '+date+' '+c.name;
        if (c.name==='初始护甲') {
          assert.equal(c.after,String(armor),label);
          assert.match(c.before,/^\d+$/,label);
          armor=Number(c.before);
        } else if (c.name==='初始体力' || c.name==='体力上限') {
          for (const text of [c.before,c.after]) assert.match(text,/^[1-9]\d*(?:\/[1-9]\d*)?$/,label);
          const pair=text=>text.includes('/') ? text.split('/').map(Number) : [Number(text),Number(text)];
          assert.deepEqual(pair(c.after),[hp,max],label);
          [hp,max]=pair(c.before);
          assert.ok(hp<=max,label);
        }
      }
    }
  }
});

test('多次调整的技能沿用上次效果，最终与图鉴一致',()=>{
  const {select}=require('../src/js/hero-history');
  const {skills}=require('../src/js/game');
  // 仅核对完整记录技能原文的条目，摘要和单独的 Bug 修复无需逐字相同。
  for (const [hero,name] of [
    ['光月御田','烹刑'],['光月御田','开国'],['希鲁鲁克','庸医'],
    ['战国','大佛'],['唐吉诃德·罗西南迪','寻医']
  ]) {
    const records=select(hero).flatMap(c=>c.items).map(i=>i.comparison).filter(c=>c?.name==='【'+name+'】');
    assert.ok(records.length,name);
    let current=skills[name];
    for (const c of records) {
      assert.equal(c.after.replaceAll('**',''),current,name);
      current=c.before.replaceAll('**','');
    }
  }
});
