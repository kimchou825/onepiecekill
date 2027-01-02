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
  for (const url of Object.values(table)) {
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

test('哗哗【MMA】开放选用后保留雨之神立绘和图鉴资料',()=>{
  const {generals}=require('../src/js/game');
  const {previewPacks,portraitForms,portraitFor}=require('../src/js/hero-profiles');
  const hero=generals.find(h=>h.name==='哗哗【MMA】');
  assert.deepEqual([hero.alias,hero.faction,hero.baseHp,hero.gender,hero.ability,hero.tags],['雨之神','政',3,'女','特',['MMA']]);
  assert.ok(!previewPacks.some(pack=>pack.heroes.some(h=>h.name===hero.name)));
  assert.equal(portraitForms[hero.name],undefined);
  assert.equal(portraitFor(hero),'assets/generals/zaza.jpg');
  assert.ok(fs.existsSync(path.join(__dirname,'..',hero.portrait)),hero.portrait);
});

test('噩梦降临已批准循环动图接入图鉴和牌桌',()=>{
  const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
  for (const id of ['portrait-loops','table-loops']) {
    const loops=JSON.parse(html.match(new RegExp('id="'+id+'">([^<]+)'))[1]);
    for (const [name,key] of [['噩梦路飞','nightmare_luffy'],['月光·莫利亚','moria'],['僵尸','zombie'],['卡文迪许','cavendish'],['白马','hakuba'],['赞高','jango']]) {
      const folder=id==='portrait-loops'?'animations':'table-loops';
      assert.equal(loops[name]?.split('?')[0],'assets/'+folder+'/'+key+'.webp',id+' '+name);
    }
  }
});

test('噩梦路飞开放选用后保留图鉴立绘和别名',()=>{
  const {previewPacks,portraitForms,portraitFor}=require('../src/js/hero-profiles');
  const {generals}=require('../src/js/game');
  const hero=generals.find(h=>h.name==='噩梦路飞');
  assert.ok(!previewPacks.some(p=>p.heroes.some(h=>h.name===hero.name)));
  assert.ok(hero.keywords.includes('梦魇路飞'));
  assert.equal(portraitForms[hero.name],undefined);
  assert.equal(portraitFor(hero),'assets/generals/nightmare_luffy.png');
  assert.ok(fs.existsSync(path.join(__dirname,'..',hero.portrait)),hero.portrait);
});

test('僵尸只作为月光·莫利亚的衍生角色，不属于扩展包或选将名单',()=>{
  const {generals}=require('../src/js/game');
  const {previewPacks,derivedHeroes}=require('../src/js/hero-profiles');
  const library=generals.concat(previewPacks.flatMap(pack=>pack.heroes));
  assert.equal(library.find(h=>h.name==='月光·莫利亚').portrait,'assets/generals/moria.png');
  assert.ok(!library.some(h=>h.name==='僵尸'));
  assert.deepEqual(derivedHeroes['月光·莫利亚'].find(h=>h.name==='僵尸'),
    {name:'僵尸',portrait:'assets/generals/zombie.png',faction:'贼',baseHp:3,gender:'无性别',ability:'特',tags:['僵尸']});
});

test('噩梦降临开放卡文迪许，白马作为另一人格不能单独选用',()=>{
  const {generals}=require('../src/js/game');
  const {previewPacks,derivedHeroes,haki}=require('../src/js/hero-profiles');
  const pack=previewPacks.find(p=>p.name==='噩梦降临');
  const owner=generals.find(h=>h.name==='卡文迪许');
  assert.ok(!pack.heroes.some(h=>h.name==='卡文迪许'));
  const [hakuba]=derivedHeroes['卡文迪许'];
  assert.ok(!generals.some(h=>h.name==='白马'));
  assert.ok(!previewPacks.some(p=>p.heroes.some(h=>h.name==='白马')));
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

test('户子和日奈的旧名不再作为图鉴检索词',()=>{
  const {generals}=require('../src/js/game');
  for (const [name,old] of [['户子','南子'],['日奈','缇娜']]) {
    assert.ok(generals.some(h=>h.name===name));
    assert.ok(!generals.some(h=>h.name===old || h.keywords?.includes(old)));
  }
});

test('宾兹开放选用后仍可按宾滋检索，图鉴中不重复显示预告',()=>{
  const {generals}=require('../src/js/game');
  const {previewPacks}=require('../src/js/hero-profiles');
  const binz=generals.find(h=>h.name==='宾兹');
  assert.equal(binz.pack,'永恒青绿');
  assert.ok(binz.keywords.includes('宾滋'));
  assert.ok(!previewPacks.some(p=>p.heroes.some(h=>h.name===binz.name)));
});

test('偎取开放选用并计入战绩，沿用幻包的立绘、称号、检索词和霸气',()=>{
  const {generals}=require('../src/js/game');
  const {previewPacks,haki}=require('../src/js/hero-profiles');
  const {active}=require('../src/data/generals.json');
  const hero=generals.find(h=>h.name==='偎取');
  assert.deepEqual([hero.pack,hero.alias,hero.portrait,haki[hero.name]],
    ['幻','雄狮','assets/generals/kumadori.jpg','见武']);
  assert.deepEqual(hero.tags,['人类','CP']);
  assert.deepEqual(hero.skills,['归还','逃亡','筹款']);
  for (const term of ['幻·偎取','4.10']) assert.ok(hero.keywords.includes(term));
  assert.ok(active.includes(hero.name));
  assert.ok(!previewPacks.some(p=>p.heroes.some(h=>h.name===hero.name)));
});

test('托特姆吉卡的图鉴封面为第一阶段，翻页依次展示三个阶段的立绘',()=>{
  const {previewPacks,formsFor,portraitFor,portraitLoopKey}=require('../src/js/hero-profiles');
  const hero=previewPacks.find(p=>p.name==='噩梦降临').heroes.find(h=>h.name==='托特姆吉卡');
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

test('噩梦降临预告区分托特姆吉卡的魔王标签与乌塔的人类、能力者标签',()=>{
  const {generals}=require('../src/js/game');
  const {previewPacks,haki}=require('../src/js/hero-profiles');
  const {active}=require('../src/data/generals.json');
  const heroes=previewPacks.find(p=>p.name==='噩梦降临').heroes;
  const demon=heroes.find(h=>h.name==='托特姆吉卡');
  const uta=heroes.find(h=>h.name==='乌塔');
  assert.deepEqual([demon.alias,demon.faction,demon.baseHp,demon.ability],['禁断之歌','民',1,'特']);
  assert.deepEqual(demon.tags,['FILM','艾蕾吉亚王国','魔王']);
  assert.deepEqual([uta.alias,uta.faction,uta.baseHp,uta.gender,uta.ability],['红发歌姬','民',4,'女','特']);
  assert.equal(uta.portrait,'assets/generals/uta.png');
  assert.deepEqual(uta.tags,['FILM','原红发海贼团','艾蕾吉亚王国','音乐岛','能力者','人类']);
  for (const {name} of [demon,uta]) {
    assert.equal(haki[name],'');
    assert.ok(!generals.some(h=>h.name===name) && !active.includes(name));
  }
});

test('噩梦降临预告拉斐特和黑猫海贼团时期的赞高，按能力和标签区分',()=>{
  const {generals}=require('../src/js/game');
  const {previewPacks,haki,matchesLibraryProfile}=require('../src/js/hero-profiles');
  const {active}=require('../src/data/generals.json');
  const nightmare=previewPacks.find(p=>p.name==='噩梦降临');
  assert.ok(![nightmare,...nightmare.heroes].some(item=>item.keywords?.includes('噩梦来临')));
  for (const [name,alias,ability,tags] of [
    ['拉斐特','魔鬼保安官','打',['黑胡子海贼团','能力者','人类']],
    ['赞高','催眠师','特',['东海','黑猫海贼团','西罗布村','人类']]
  ]) {
    const hero=nightmare.heroes.find(h=>h.name===name);
    assert.equal(hero.alias,alias);
    assert.deepEqual(hero.tags,tags);
    assert.ok(matchesLibraryProfile(hero,{faction:'贼',gender:'男',hp:'4',ability,tag:'人类'}));
    assert.equal(haki[name],'');
    assert.equal(hero.portrait,name==='拉斐特'?'assets/generals/laffitte.jpg':'assets/generals/jango.png');
    if (name==='赞高') assert.ok(hero.keywords.includes('强高'));
    for (const key of ['rarity','skills']) assert.equal(hero[key],undefined);
    assert.ok(!generals.some(h=>h.name===name) && !active.includes(name));
  }
});

test('噩梦降临开放萨坦圣、伊万科夫、哗哗、噩梦路飞、莫利亚和卡文迪许，图鉴和选人保留原包序',()=>{
  const {generals}=require('../src/js/game');
  const {packs}=require('../src/js/hero-history');
  const {previewPacks,matchesLibraryProfile}=require('../src/js/hero-profiles');
  const name='杰伊戈路西亚·萨坦圣';
  const hero=generals.find(h=>h.name===name);
  assert.equal(hero.pack,'噩梦降临');
  assert.equal(hero.portrait,'assets/generals/saturn.jpg');
  assert.ok(!matchesLibraryProfile(hero,{tag:'深海契约'}));
  assert.ok(matchesLibraryProfile(hero,{tag:'深深海契约',faction:'政',ability:'特',haki:'见霸',hp:'3'}));
  assert.equal(packs[packs.indexOf('生命游行')+1],hero.pack);
  assert.ok(!previewPacks.some(pack=>pack.heroes.some(h=>h.name===name)));
  assert.deepEqual(generals.filter(h=>h.pack===hero.pack).map(h=>h.name),[name,'安普里奥·伊万科夫','哗哗【MMA】','噩梦路飞','月光·莫利亚','卡文迪许']);
  assert.equal(previewPacks.find(pack=>pack.name===hero.pack).heroes.length,4);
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

test('破壳新生紧接噩梦降临，十名角色仅供图鉴查看，按各自已确认的霸气筛选',()=>{
  const {packs}=require('../src/js/hero-history');
  const {previewPacks,libraryPackNames,haki,matchesLibraryProfile}=require('../src/js/hero-profiles');
  const order=libraryPackNames(packs);
  const first=order.indexOf('噩梦降临');
  assert.deepEqual(order.slice(first,first+3),['噩梦降临','破壳新生','人人果实']);
  assert.deepEqual(new Set(order),new Set([...packs,...previewPacks.map(p=>p.name)]));
  assert.equal(order.length,new Set(order).size);
  const pack=previewPacks.find(p=>p.name==='破壳新生');
  assert.equal(pack.type,undefined);
  const {generals}=require('../src/js/game');
  const {active}=require('../src/data/generals.json');
  assert.deepEqual(pack.heroes.map(h=>[h.name,h.faction,h.gender]),[
    ['乌索普【东海】','民','男'],['龙爷','民','男'],['娜美【新世界】','贼','女'],
    ['宙斯','贼','男'],['河松','民','男'],['X·德雷克','军','男'],['夏洛特·克力架','贼','男'],
    ['夏洛特·斯特隆','贼','女'],['马尔科','贼','男'],['贝尔','民','男']
  ]);
  assert.deepEqual(pack.heroes.slice(0,2).map(h=>[h.alias,h.baseHp,h.ability,h.tags]),[
    ['乌索普船长',3,'射',['西罗布村','乌索普海贼团','人类','东海']],
    ['千年龙',4,'知',['动物','东海','军舰岛']]
  ]);
  for (const hero of pack.heroes) {
    assert.ok(matchesLibraryProfile(hero,{faction:hero.faction}),hero.name);
    assert.equal(matchesLibraryProfile(hero,{hp:'unknown'}),!['乌索普【东海】','龙爷'].includes(hero.name),hero.name);
    const both=['河松','X·德雷克','夏洛特·克力架','马尔科'].includes(hero.name);
    assert.equal(haki[hero.name],both?'见武':'');
    for (const mark of ['见','武']) assert.equal(matchesLibraryProfile(hero,{haki:mark}),both,hero.name);
    assert.ok(!generals.some(h=>h.name===hero.name));
    assert.ok(!active.includes(hero.name));
  }
});

test('幻·蛋蛋男爵仅在幻包预告，可按全名、长腿族和霸气检索',()=>{
  const {previewPacks,matchesLibraryProfile,haki}=require('../src/js/hero-profiles');
  const hero=previewPacks.find(p=>p.name==='幻').heroes.find(h=>h.name==='蛋蛋男爵');
  assert.ok(hero.keywords.includes('幻·蛋蛋男爵'));
  assert.ok(matchesLibraryProfile(hero,{faction:'幻',gender:'男',race:'长腿族',hp:'unknown'}));
  assert.equal(haki[hero.name],'见武');
  assert.ok(!require('../src/js/game').generals.some(h=>h.name===hero.name));
  assert.ok(!require('../src/data/generals.json').active.includes(hero.name));
});

test('麒麟戈姆圣归入幻，XXX的MMA仅作为衍生角色展示，不算切换形态',()=>{
  const {generals}=require('../src/js/game');
  const {previewPacks,derivedHeroes,formsFor,matchesLibraryProfile,haki}=require('../src/js/hero-profiles');
  const {active}=require('../src/data/generals.json');
  const name='利莫西弗·麒麟戈姆圣';
  const hero=previewPacks.find(p=>p.name==='幻').heroes.find(h=>h.name===name);
  assert.ok(hero.keywords.includes('幻·'+name));
  assert.equal(hero.alias,'梦境具现人');
  assert.deepEqual(hero.tags,['神之骑士团','天龙人','人类','深海契约','能力者']);
  assert.ok(matchesLibraryProfile(hero,{tag:'深海契约'}));
  assert.ok(!matchesLibraryProfile(hero,{tag:'深深海契约'}));
  assert.ok(matchesLibraryProfile(hero,{faction:'幻',gender:'男',hp:'3',ability:'特',tag:'神之骑士团',haki:'见',form:'single'}));
  assert.equal(haki[name],'见');
  assert.deepEqual(formsFor(name),[]);
  assert.deepEqual(derivedHeroes[name],[{name:'XXX的MMA',faction:'政',baseHp:1,ability:'特',tags:['怪物']}]);
  const [mma]=derivedHeroes[name];
  assert.equal(haki[mma.name],'');
  assert.ok(!previewPacks.some(pack=>pack.heroes.some(h=>h.name===mma.name)));
  for (const h of [hero,mma]) {
    for (const key of ['portrait','rarity','skills']) assert.equal(h[key],undefined);
    assert.ok(!generals.some(g=>g.name===h.name) && !active.includes(h.name));
  }
});

test('电波讯号的预告角色资料独立于对局和战绩名单',()=>{
  const {generals}=require('../src/js/game');
  const {previewPacks,haki}=require('../src/js/hero-profiles');
  const {active}=require('../src/data/generals.json');
  const signal=previewPacks.find(p=>p.name==='电波讯号');
  const signalNames=['摩根斯','斯潘达姆','山治【阿拉巴斯坦】'];
  assert.equal(signal.after,'永恒青绿');
  assert.deepEqual(signal.heroes.map(h=>h.name),signalNames);
  const [morgans,spandam,sanji]=signal.heroes;
  assert.deepEqual([morgans.alias,morgans.faction,morgans.baseHp,morgans.gender,morgans.ability],['大新闻','民',3,'男','知']);
  assert.deepEqual(morgans.tags,['世界经济新闻社','记者','人类','能力者']);
  assert.deepEqual([spandam.alias,spandam.faction,spandam.baseHp,spandam.gender,spandam.ability],['CP9司令长官','政',4,'男','斩']);
  assert.deepEqual(spandam.tags,['CP','人类']);
  assert.deepEqual([sanji.alias,sanji.faction,sanji.baseHp,sanji.gender,sanji.ability],['黑足','贼',4,'男','打']);
  assert.deepEqual(sanji.tags,['草帽一伙','阿拉巴斯坦','人类']);
  for (const hero of signal.heroes) {
    assert.equal(haki[hero.name],'');
    assert.equal(hero.portrait,hero===morgans?'assets/generals/morgans.png':undefined);
    for (const key of ['rarity','skills']) assert.equal(hero[key],undefined);
    assert.ok(!generals.some(h=>h.name===hero.name) && !active.includes(hero.name));
  }
});

test('电波讯号之后的预告包按发布顺序排列，预告角色仅在图鉴中展示',()=>{
  const {generals}=require('../src/js/game');
  const {packs}=require('../src/js/hero-history');
  const {previewPacks,libraryPackNames,haki}=require('../src/js/hero-profiles');
  const {active}=require('../src/data/generals.json');
  const order=libraryPackNames(packs);
  const start=order.indexOf('电波讯号');
  assert.deepEqual(order.slice(start,start+6),['电波讯号','天赐礼物','人生之问','宛如星辰','娑婆世界','永恒青春']);
  for (const [name,expected] of [
    ['天赐礼物',[['小玉','民','女',''],['香克斯【风车村】','贼','男','霸'],['巴索罗缪·大熊','革','男','见武']]],
    ['人生之问',[['夏莉夫人','民','女',''],['巴兹尔·霍金斯','贼','男','见武'],['夏洛特·卡塔库栗','贼','男','见武霸']]],
    ['宛如星辰',[
      ['贝加庞克','政','男',''],['加林圣','政','男',''],['艾尼路【月球】','民','男','见'],
      ['普罗米修斯','贼','男',''],['藤虎','军','男','见武'],['帕帕古','民','男','']
    ]],
    ['娑婆世界',[['索隆','贼','男','见武霸'],['释迦','政','男',''],['乌尔基','贼','男','']]],
    ['永恒青春',[['乔艾莉·波妮','贼','女','武'],['砂糖','贼','女',''],['艾恩','军','女','']]]
  ]) {
    const pack=previewPacks.find(p=>p.name===name);
    assert.deepEqual(pack.heroes.map(h=>[h.name,h.faction,h.gender,haki[h.name]]),expected);
    for (const h of pack.heroes) {
      assert.ok(!generals.some(t=>t.name===h.name) && !active.includes(h.name));
    }
  }
});

test('每个可选、预告和衍生角色都按版本登记霸气，未确认的留空',()=>{
  const {generals}=require('../src/js/game');
  const {haki,previewPacks,derivedHeroes}=require('../src/js/hero-profiles');
  const names=generals.concat(previewPacks.flatMap(pack=>pack.heroes),Object.values(derivedHeroes).flat()).map(h=>h.name);
  assert.deepEqual(Object.keys(haki).sort(),names.sort(),'请核对新增或改名角色的霸气，按完整角色名登记');
  for (const [name,marks] of Object.entries(haki)) assert.match(marks,/^见?武?霸?$/,name);
});

test('霸气按剧情时期区分艾斯和路飞，萨坦圣登记见闻色与霸王色',()=>{
  const {haki}=require('../src/js/hero-profiles');
  assert.equal(haki['波特卡斯·D·艾斯'],'见武霸');
  assert.equal(haki['艾斯【少年】'],'霸');
  assert.equal(haki['噩梦路飞'],'霸');
  assert.equal(haki['蒙奇·D·路飞'],'霸');
  assert.equal(haki['蒙奇·D·路飞【顶上战争】'],'霸');
  assert.equal(haki['蒙奇·D·路飞【五档】'],'见武霸');
  assert.equal(haki['杰伊戈路西亚·萨坦圣'],'见霸');
  assert.equal(haki['乙姬'],'见');
});

test('恐怖三桅帆船的地点标签与海贼团归属分开',()=>{
  const {generals}=require('../src/js/game');
  const {previewPacks}=require('../src/js/hero-profiles');
  const {select}=require('../src/js/hero-history');
  const heroes=generals.concat(previewPacks.flatMap(pack=>pack.heroes));
  for (const name of ['佩罗娜','月光·莫利亚','噩梦路飞']) {
    const {tags}=heroes.find(h=>h.name===name);
    assert.ok(tags.includes('恐怖三桅帆船'),name);
    assert.equal(tags.includes('恐怖三桅帆船海贼团'),name!=='噩梦路飞',name);
  }
  const fix=select('佩罗娜','Bug 修复').find(c=>c.date==='2026-12-26');
  assert.match(fix.items[0].text,/莫利亚海贼团.*恐怖三桅帆船海贼团/);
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
  const oden=select('光月御田','削弱').find(c=>c.date==='2026-12-18');
  assert.ok(oden,'【烹刑】局部加强后，御田当日的总体评价仍为削弱');
  assert.deepEqual(oden.items.map(i=>i.comparison.name),['【烹刑】','【开国】']);
  const next=select('光月御田','削弱').find(c=>c.date==='2026-12-19');
  const cooking=next.items[0].comparison;
  assert.equal(cooking.name,'【烹刑】');
  assert.equal(oden.items[0].comparison.after.replaceAll('**',''),cooking.before.replaceAll('**',''));
  const latest=select('光月御田','削弱').find(c=>c.date==='2026-12-21');
  const [tags,fire,opening]=latest.items.map(i=>i.comparison);
  assert.equal(tags.name,'人物标签');
  assert.equal(tags.after,'和之国 / **光月家** / 人类');
  assert.equal(fire.before.replaceAll('**',''),cooking.after.replaceAll('**',''));
  assert.equal(opening.before.replaceAll('**',''),oden.items[1].comparison.after.replaceAll('**',''));
  const current=select('光月御田').find(c=>c.date==='2026-12-29');
  for (const last of [fire,opening]) {
    const skill=current.items.find(i=>i.comparison?.name===last.name).comparison;
    assert.equal(skill.before.replaceAll('**',''),last.after.replaceAll('**',''));
    const update=select('光月御田').find(c=>c.date==='2026-12-30').items[0].comparison;
    if (last===fire) assert.equal(skill.after.replaceAll('**',''),update.before.replaceAll('**',''));
    const active=last===fire ? update : skill;
    assert.equal(active.after.replaceAll('**',''),require('../src/js/game').skills[last.name.slice(1,-1)]);
  }
  assert.match(oden.items[1].text,/每张都要结算一次火焰伤害/);
  const chopper=select('托尼·托尼·乔巴','加强').find(c=>c.date==='2026-12-17');
  assert.deepEqual(chopper.items.map(i=>i.comparison.name),['【变形】','【怪物】','【船医】']);
  assert.equal(chopper.items[2].comparison.before,'无此技能。');
  assert.ok(select('蒙布朗·诺兰度','削弱').some(c=>c.date==='2026-12-17'));
  assert.ok(select('佩德洛','平调').some(c=>c.date==='2026-12-18'));
  const hero='唐吉诃德·罗西南迪';
  const day=select(hero,'加强').find(c=>c.date==='2026-12-17');
  assert.deepEqual(day.items.map(i=>i.comparison?.name ?? i.text.slice(0,4)),['【寂静】','【寂静】','【藏孤】']);
  assert.ok(day.items[1].text.includes('护航'));
  assert.equal(select(hero,'削弱').find(c=>c.date==='2026-12-16').items.length,3);
  assert.equal(select(hero,'Bug 修复').find(c=>c.date==='2026-12-18').items.length,1);
});

test('各角色的调整按自身技能顺序展示，希鲁鲁克对照当天初版与最终版',()=>{
  const {select}=require('../src/js/hero-history');
  const {generals,skills}=require('../src/js/game');
  for (const {hero,items} of select()) {
    const h=generals.find(g=>g.name===hero);
    const order=[...h.skills,...(h.derived || [])];
    const indices=items.map(i=>i.comparison?.name ?? i.text)
      .map(label=>order.findIndex(name=>label.startsWith('【'+name+'】'))).filter(i=>i>=0);
    assert.deepEqual(indices,[...indices].sort((a,b)=>a-b),hero);
  }
  const doctor=select('希鲁鲁克').find(c=>c.date==='2026-12-17');
  const comparisons=doctor.items.map(i=>i.comparison).filter(Boolean);
  assert.ok(!comparisons.some(c=>c.name==='体力上限'),'当日体力上限恢复原值，无需列出中间改动');
  assert.match(comparisons.find(c=>c.name==='【服毒】').before,/【酒】/);
  const diagnosis=comparisons.find(c=>c.name==='【庸医】');
  assert.doesNotMatch(diagnosis.before,/刮骨疗毒|♦/);
  const revision=select('希鲁鲁克','加强').find(c=>c.date==='2026-12-23').items[0].comparison;
  assert.equal(diagnosis.after.replaceAll('**',''),revision.before.replaceAll('**',''));
  assert.equal(revision.after.replaceAll('**',''),skills.庸医);
  assert.ok(select('乙姬','削弱').find(c=>c.date==='2026-12-16').items.some(i=>i.comparison?.after.includes('每回合限一次')));
});

test('12 月 19 日体力上限对照使用可绘制的勾玉数，技能调整与图鉴一致',()=>{
  const {select}=require('../src/js/hero-history');
  const {generals,skills}=require('../src/js/game');
  const day=select().filter(c=>c.date==='2026-12-19');
  for (const [hero,from,to] of [['唐吉诃德·罗西南迪',3,4],['战国',3,4],['布鲁诺',3,4]]) {
    const entry=day.find(c=>c.hero===hero);
    assert.equal(entry.type,to>from?'加强':'削弱');
    assert.deepEqual(entry.items[0].comparison,{name:'体力上限',before:String(from),after:String(to)});
    const latest=select(hero).flatMap(c=>c.items).find(i=>i.comparison?.name==='体力上限');
    assert.equal(generals.find(h=>h.name===hero).baseHp,Number(latest.comparison.after));
  }
  const buddha=select('战国').find(c=>c.date==='2026-12-23');
  const [hp,armor,skill]=buddha.items.map(i=>i.comparison);
  assert.deepEqual(hp,{name:'体力上限',before:'4',after:'3'});
  assert.deepEqual(armor,{name:'初始护甲',before:'0',after:'1'});
  assert.equal(skill.after.replaceAll('**',''),skills.大佛);
  const luffy=day.find(c=>c.hero==='蒙奇·D·路飞【五档】');
  assert.equal(luffy.type,'削弱');
  assert.deepEqual(luffy.items[0].comparison,{name:'初始体力',before:'4/4',after:'3/4'});
  for (const [hero,skill] of [['唐吉诃德·罗西南迪','寻医'],['佩德洛','自陨']]) {
    const entry=day.find(c=>c.hero===hero).items.find(i=>i.comparison?.name==='【'+skill+'】');
    const updated=entry.comparison.after.replaceAll('**','');
    if (skill==='自陨') {
      const next=select(hero).find(c=>c.date==='2026-12-21').items[0].comparison;
      assert.equal(updated,next.before.replaceAll('**',''));
      const fix=select(hero).find(c=>c.date==='2026-12-25');
      assert.equal(fix.type,'Bug 修复');
      assert.match(fix.items[0].text,/【自陨】.*无距离和次数限制/);
      assert.equal(next.after.replaceAll('**','').replace('无距离限制','无距离和次数限制'),skills[skill]);
    } else assert.equal(updated,skills[skill]);
  }
});
