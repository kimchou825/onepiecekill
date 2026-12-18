'use strict';
const fs = require('node:fs');
const path = require('node:path');

// Read the expansion guides at release time so the gallery works offline too.
function heroQuestions() {
  const dir = path.join(__dirname,'../docs/generals');
  const result = {};
  for (const file of fs.readdirSync(dir).sort()) {
    if (!file.endsWith('.md') || file==='README.md') continue;
    let hero, skill, question;
    for (const line of fs.readFileSync(path.join(dir,file),'utf8').split(/\r?\n/)) {
      if (!line || line==='>') continue;
      const match = line.match(/^> \*\*([QA])\*\*\s+([^<>]+)$/);
      if (question) {
        if (match?.[1]!=='A') throw Error(file+' 缺少答案 '+question);
        const group = result[hero] ??= {};
        (group[skill] ??= []).push({q:question,a:match[2]});
        question = null;
      } else if (line.startsWith('## ')) {
        hero = line.slice(3).trim();
        skill = null;
      } else if (line.startsWith('### ')) {
        skill = line.slice(4).split('（')[0].trim();
      } else if (match?.[1]==='Q' && hero && skill) {
        question = match[2];
      } else if (line.startsWith('>')) {
        throw Error(file+' 问答格式有误 '+line);
      }
    }
    if (question) throw Error(file+' 缺少答案 '+question);
  }
  return result;
}

function qaScript() {
  return '// Generated from docs/generals by node scripts/versions.js\nconst HeroQA = '+
    JSON.stringify(heroQuestions(),null,2)+';\n';
}
module.exports = {heroQuestions, qaScript};
