'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {execFileSync,spawnSync} = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

test('战绩后台只随校验输入或服务变化部署', t => {
  const root = path.join(__dirname,'..');
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(),'report-filter-'));
  t.after(()=>fs.rmSync(cwd,{recursive:true,force:true}));
  const git = (...args)=>execFileSync('git',args,{cwd,encoding:'utf8'}).trim();
  git('init','-q');
  fs.mkdirSync(path.join(cwd,'netlify'));
  const game = fs.readFileSync(path.join(root,'src/js/game.js'),'utf8');
  const stats = fs.readFileSync(path.join(root,'src/js/stats.js'),'utf8');
  const save = (file,content)=>fs.writeFileSync(path.join(cwd,file),content);
  function commit() {
    git('add','.');
    git('-c','user.name=test','-c','user.email=test@example.org','commit','-qm','test');
    return git('rev-parse','HEAD');
  }
  function check(before,after,expected) {
    const run = spawnSync('sh',[path.join(root,'netlify/ignore.sh')],{
      cwd,encoding:'utf8',env:{...process.env,CACHED_COMMIT_REF:before,COMMIT_REF:after}
    });
    assert.equal(run.status,expected,run.stderr || before+' → '+after);
  }
  save('game.js',game);
  save('stats.js',stats);
  save('netlify/repository.mjs',"import game from '../game.js';\nimport stats from '../stats.js';\n");
  const legacy = commit();
  fs.mkdirSync(path.join(cwd,'src/js'),{recursive:true});
  git('mv','game.js','stats.js','src/js/');
  save('netlify/repository.mjs',"import game from '../src/js/game.js';\nimport stats from '../src/js/stats.js';\n");
  const base = commit();
  check(legacy,base,0);
  check('',base,1);
  check(base,base,1);
  save('src/js/game.js',game.replace('baseHp:3','baseHp:4'));
  save('src/js/deck.js','// changed deck');
  save('netlify/ignore.sh','# filter');
  check(base,commit(),0);
  save('src/js/stats.js',stats+'\n// changed leaderboard\n');
  check(base,commit(),0);
  save('src/js/game.js',game.replace(require('../src/js/game').generals[0].name,'新名字'));
  const renamed = commit();
  check(base,renamed,1);
  check(legacy,renamed,1);
  save('src/js/game.js',game.replace('主忠忠反反反反内','主忠忠忠反反反内'));
  check(base,commit(),1);
  save('src/js/game.js',game);
  save('src/js/stats.js',stats.replace('s[2]<=22','s[2]<=23'));
  check(base,commit(),1);
  save('src/js/stats.js',stats.replace('entry.games++;','entry.games+=1;'));
  check(base,commit(),1);
  save('src/js/stats.js',stats);
  save('netlify/handler.mjs','// changed backend');
  const changed = commit();
  check(base,changed,1);
  check(legacy,changed,1);
});
