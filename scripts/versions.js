// GitHub Pages serves the repository as-is. Only change a URL when its file changes.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const root = path.resolve(__dirname,'..');
const localAsset = /((?:href|src)=")((?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.(?:js|css|png|webp|webmanifest))(?:\?v=[a-f0-9]+)?"/g;

function fileVersion(file) {
  return createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex').slice(0,12);
}

function versionAssets(html,{updatePreviews=false}={}) {
  const portraits = {};
  for (const name of fs.readdirSync(path.join(root,'assets/generals')).sort()) {
    if (/^[a-z0-9_-]+\.(jpe?g|png|webp)$/i.test(name)) portraits[name] = fileVersion('assets/generals/'+name);
  }
  if (updatePreviews) require('./previews').updatePreviews(portraits,fileVersion('assets/voyage.webp'));
  html = html.replace(/(id="portrait-versions">)[^<]*/, (_, prefix) => prefix + JSON.stringify(portraits));
  // Optional looping card art has its own cache lifetime, independent of the still.
  const {previewPacks,derivedHeroes,formsFor,portraitFor,portraitLoopKey} = require('../src/js/hero-profiles');
  const heroes = require('../src/js/game').generals.concat(
    previewPacks.flatMap(pack=>pack.heroes), Object.values(derivedHeroes).flat());
  const loops = {};
  for (const hero of heroes) {
    if (!hero.portrait) continue;
    const forms = formsFor(hero.name);
    for (const form of forms.length ? forms : [undefined]) {
      const card = {...hero,form};
      const file = 'assets/animations/'+path.parse(portraitFor(card)).name+'.webp';
      if (fs.existsSync(path.join(root,file))) loops[portraitLoopKey(card)] = file+'?v='+fileVersion(file);
    }
  }
  html = html.replace(/(id="portrait-loops">)[^<]*/, (_, prefix) => prefix + JSON.stringify(loops));
  html = html.replace(/(id="table-loops">)([^<]+)/, (_,prefix,previous) =>
    prefix + JSON.stringify(require('./table-loops').tableLoops(loops,JSON.parse(previous),updatePreviews)));
  // Of the profile data, only playable heroes’ 霸王色 affects game rules.
  const rules = createHash('sha256');
  for (const file of ['src/js/game.js','src/js/deck.js']) rules.update(fs.readFileSync(path.join(root,file)));
  const {hasConquerorHaki} = require('../src/js/hero-profiles');
  const names = require('../src/js/game').generals.map(h=>h.name).filter(hasConquerorHaki);
  rules.update(JSON.stringify(names));
  const rulesVersion = rules.digest('hex').slice(0,12);
  html = html.replace(/name="rules-version" content="[^"]*"/, `name="rules-version" content="${rulesVersion}"`);
  return html.replace(localAsset, (_, prefix, file) => {
    return prefix + file + '?v=' + fileVersion(file) + '"';
  });
}

// Keep retired names for validating existing records after a rename or removal.
function rosterJSON(previous) {
  const active=require('../src/js/game').generals.map(h=>h.name);
  const old=previous ? JSON.parse(previous) : {active:[],retired:[]};
  const retired=[...old.retired,...old.active].filter(name=>!active.includes(name)).sort();
  return JSON.stringify({active,retired},null,2)+'\n';
}

if (require.main === module) {
  const roster=path.join(root,'src/data/generals.json');
  const old=fs.existsSync(roster) ? fs.readFileSync(roster,'utf8') : null;
  const names=rosterJSON(old);
  if (old!==names) fs.writeFileSync(roster,names);
  const qa = path.join(root,'src/js/hero-qa.js');
  const script = require('./hero-qa').qaScript();
  if (!fs.existsSync(qa) || fs.readFileSync(qa,'utf8')!==script) fs.writeFileSync(qa,script);
  const entry = path.join(root,'index.html');
  const source = fs.readFileSync(entry,'utf8');
  const updated = versionAssets(source,{updatePreviews:true});
  if (updated !== source) fs.writeFileSync(entry,updated);
}
module.exports = { versionAssets, localAsset, rosterJSON };
