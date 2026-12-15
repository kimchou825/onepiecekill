'use strict';

// A turn is a generator. Each yield is either a public event or a decision
// for one seat. The browser and the simulation tests drive the same rules.
const ZhuLu = (() => {
  const roles = {
    主: { name: '主公', goal: '存活并消灭全部反贼和内奸。' },
    忠: { name: '忠臣', goal: '保护主公，协助消灭全部反贼和内奸。' },
    反: { name: '反贼', goal: '击败主公，防止内奸独自取胜。' },
    内: { name: '内奸', goal: '除掉其他人，最后与主公单挑并取胜。' }
  };
  const identities = [...'主忠忠反反反反内'];
  const generals = [
    ['刘备','蜀'], ['周瑜','吴'], ['吕布','群'], ['曹操','魏'],
    ['孙权','吴'], ['赵云','蜀'], ['司马懿','魏'], ['关羽','蜀'],
    ['张辽','魏'], ['孙策','吴'], ['张飞','蜀'], ['袁绍','群'],
    ['马超','蜀'], ['陆逊','吴'], ['甄姬','魏'], ['貂蝉','群']
  ];
  const { cards, deck } = typeof module !== 'undefined' ? require('./deck') : ZhuLuDeck;
  const red = c => c.suit === '♥' || c.suit === '♦';
  const attack = c => cards[c.name].attack;
  const area = p => [...p.hand, ...p.gear, ...p.delays];
  const slot = (p, key) => p.gear.find(c => cards[c.name].slot === key);
  const weapon = p => slot(p,'武器')?.name;
  const armor = p => slot(p,'防具')?.name;
  const has = (p,name) => p.gear.some(c => c.name === name);
  const range = p => cards[weapon(p)]?.range ?? 1;
  const limit = p => weapon(p) === '诸葛连弩' ? Infinity : 1;
  const value = c => ({ 毒: 12, 药: 9, 闪: 6, 驳令: 4, 酒: 3 }[c.name] || (attack(c) ? 3 : 1));
  const cheap = list => list.slice().sort((a,b) => value(a)-value(b))[0];
  const cardLabel = c => c.suit + c.rank + ' ' + c.name + (c.gift ? ' · 赠' : '');
  function remove(list, card) {
    const index = list.indexOf(card);
    if (index < 0) throw new Error('牌不在指定区域');
    return list.splice(index,1)[0];
  }
  function shuffle(list, random) {
    for (let i = list.length - 1; i > 0; --i) {
      const j = Math.floor(random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }
  class Game {
    constructor({ role = '随机', tutorial = false, random = Math.random } = {}) {
      this.random = random;
      const pool = identities.slice();
      const own = tutorial ? '主' : role === '随机' ? pool[Math.floor(random()*8)] : role;
      remove(pool, own);
      const seats = [own, ...shuffle(pool, random)];
      const names = tutorial ? generals : shuffle(generals.slice(), random);
      this.players = seats.map((role, id) => ({
        id, role, name: names[id][0], faction: names[id][1],
        gender: ['甄姬','貂蝉'].includes(names[id][0]) ? '女' : '男',
        hp: role === '主' ? 5 : 4, max: role === '主' ? 5 : 4,
        hand: [], gear: [], delays: [], linked: false, alive: true,
        // Public evidence of allegiance, positive when helping the lord.
        support: role === '主' ? 5 : 0
      }));
      this.lord = this.players.find(p => p.role === '主');
      this.active = this.lord;
      this.pile = shuffle(deck.slice(),random);
      this.discard = [];
      this.log = [];
      this.round = 1;
      this.phase = '准备';
      this.winner = null;
      this.resetTurn();
      if (tutorial) {
        // Deal the first table a varied hand from the real deck.
        for (const name of ['攻','闪','药','刺攻','连营','信鸽']) {
          this.lord.hand.push(remove(this.pile, this.pile.find(c => c.name === name)));
        }
        const opener = this.lord.hand.splice(4).reverse();
        // Avoid opening poison decisions before the first tutorial action.
        const opening = this.pile.filter(c => c.name !== '毒').slice(-28);
        for (const p of this.players.slice(1)) {
          for (let i=0; i<4; i++) p.hand.push(remove(this.pile,opening.pop()));
        }
        shuffle(this.pile,random).push(...opener);
      } else {
        for (const p of this.players) this.draw(p, 4);
      }
      this.record('八人入座，各摸四张起始手牌。');
      this.record(`${this.lord.name} 亮明主公身份，先行出牌。`);
    }

    resetTurn() {
      this.attacks = 0;
      this.drank = false;
      this.boost = false;
      this.sent = false;
      this.skipDraw = false;
      this.skipPlay = false;
    }
    get living() { return this.players.filter(p => p.alive); }
    order(first) {
      return [...this.players.slice(first.id), ...this.players.slice(0, first.id)].filter(p => p.alive);
    }
    distance(p, q) {
      if (p === q) return 0;
      if (has(q,'驽马')) return 1;
      const alive = this.living;
      const diff = Math.abs(alive.indexOf(p) - alive.indexOf(q));
      return Math.max(1, Math.min(diff, alive.length - diff)
        + Number(!!slot(q,'防御坐骑')) - Number(!!slot(p,'进攻坐骑')));
    }
    record(text) {
      this.log.push({ round: this.round, text });
    }
    event(text, focus, card) {
      this.record(text);
      return { type: 'event', text, focus, card };
    }
    top() {
      if (!this.pile.length && this.discard.length) {
        this.pile = shuffle(this.discard.splice(0), this.random);
        this.record('弃牌重新洗入牌堆。');
      }
      return this.pile.pop();
    }
    draw(p, n) {
      let count = 0;
      while (count < n) {
        const c = this.top();
        if (!c) break;
        p.hand.push(c);
        count++;
      }
      return count;
    }
    judge(p, reason, success) {
      const c = this.top();
      if (!c) return false;
      this.discard.push(c);
      const ok = success(c);
      this.record(`${p.name} 的${reason}判定为 ${c.suit}${c.rank}，${ok ? '通过' : '未通过'}。`);
      return ok;
    }

    // A single decision can refer to a card, a seat or a named alternative.
    // The browser only receives legal choices. A null option means decline.
    *choose(p, title, reason, options, suggested = options[0], optional = false) {
      if (!options.length) return null;
      if (!optional && options.length === 1) return options[0];
      const labels = options.map(o => {
        if (typeof o === 'string') return o;
        if (o.hand) return o.name + (o === p ? '（自己）' : '') + ' · 体力 ' + o.hp + '/' + o.max;
        return (p.gear.includes(o) ? '装备区 · ' : '') + cardLabel(o);
      });
      const pick = yield { type:'pick', p, title, reason, options, labels, suggested, optional };
      if (options.includes(pick)) return pick;
      return optional ? null : options[0];
    }

    *confirm(p, title, reason, recommend = true) {
      return !!(yield* this.choose(p,title,reason,['发动'],recommend ? '发动' : null,true));
    }

    *offerPoison(p, drawn) {
      for (const card of drawn) {
        if (card.name !== '毒' || !p.hand.includes(card)) continue;
        const others = this.living.filter(q => q !== p);
        const enemy = others.slice().sort((a,b) => threat(this,p,b)-threat(this,p,a))[0];
        const q = yield* this.choose(p,'摸到毒',cardLabel(card)+' · 现在转交不损失体力，或放弃转交并保留此牌。',others,enemy,true);
        if (q) {
          q.hand.push(remove(p.hand,card));
          yield this.event(`${p.name} 将刚获得的毒转交给${q.name}`,q,card);
        }
      }
    }

    *drawCards(p,n) {
      const count = this.draw(p,n);
      yield this.event(`${p.name} 摸了 ${count} 张牌`,p);
      if (count) yield* this.offerPoison(p,p.hand.slice(-count));
    }

    modes(p,c) {
      const modes = [];
      if (c.gift) modes.push('赠予');
      if (has(p,'信鸽') && !this.sent) modes.push('信鸽');
      if (weapon(p) === '丈八蛇矛' && p.hand.length >= 2 && this.attacks < limit(p)) modes.push('丈八蛇矛');
      return modes;
    }

    plan(p, card, mode) {
      const no = reason => ({ reason, min: 0, max: 0, targets: [] });
      if (mode && !this.modes(p,card).includes(mode)) return no('不能进行此操作');
      if (mode === '赠予' || mode === '信鸽') {
        return { min:1, max:1, targets:this.living.filter(t => t !== p) };
      }
      const name = mode === '丈八蛇矛' ? '攻' : card.name;
      const def = cards[name];
      if (def.passive) return no(card.gift ? '可点赠予，公开送出毒会失去体力' : '毒不能主动使用');
      if (def.reply) return no(card.gift ? '响应牌，也可点赠予送给他人' : '这张牌只能在响应时使用');
      if (name === '药' && p.hp >= p.max) return no('体力已满，可留作救援');
      if (name === '酒' && this.drank) return no('本回合已用过酒');
      if (def.attack && this.attacks >= limit(p)) return no('本回合攻击次数已用完');
      if (name === '连营') return { min: 0, max: 2, targets: this.living };
      if (name === '落雷') return p.delays.some(c => c.name === name)
        ? no('判定区已有落雷') : {min:0,max:0,targets:[]};
      if (!def.target && !def.attack) return { min: 0, max: 0, targets: [] };
      const targets = this.living.filter(q => {
        if (name === '解毒') return q.hp < q.max;
        if (name === '火计') return q.hand.some(c => c !== card);
        if (q === p) return false;
        if (def.attack) return this.distance(p,q) <= range(p);
        if (name === '借势') return weapon(q) && this.inReach(q).length;
        if (name === '索贡') return q.hand.length;
        if (['夺粮','断粮','互市'].includes(name) && this.distance(p,q) > 1) return false;
        if (['夺粮','拆营','互市'].includes(name) && !area(q).length) return false;
        return !q.delays.some(c => c.name === name);
      });
      const max = def.attack && weapon(p) === '方天画戟' && p.hand.length === 1 ? 3 : 1;
      return targets.length ? { min:1, max, targets } : no('没有符合条件的目标');
    }

    inReach(p) {
      return this.living.filter(q => q !== p && this.distance(p,q) <= range(p));
    }

    // An action can reveal intent. No bot reads an unrevealed role.
    signal(p, target, helpful) {
      if (p === this.lord || p === target) return;
      const weight = target === this.lord ? 3 : Math.sign(target.support) * 0.8;
      p.support = Math.max(-5, Math.min(5, p.support + (helpful ? weight : -weight)));
    }
    heal(p) { p.hp = Math.min(p.max, p.hp + 1); }

    *spear(p, first) {
      const second = yield* this.choose(p,'丈八蛇矛','再选一张手牌合为普通攻。',p.hand.filter(c => c !== first),cheap(p.hand.filter(c => c !== first)));
      yield* this.drop(p,[first,second]);
      yield this.event(`${p.name} 用两张手牌发动丈八蛇矛`,p);
    }

    *reply(p, need, reason, other, context = {}) {
      if (need === '闪' && !context.ignore && armor(p) === '八卦阵' &&
          (yield* this.confirm(p,'八卦阵',reason+'。是否先尝试判定？')) && this.judge(p,'八卦阵',red)) {
        yield this.event(`${p.name} 借八卦阵避开攻击`,p);
        return true;
      }
      const options = p.hand.filter(c => need === '攻' ? attack(c) : c.name === need ||
        (need === '药' && p === other && c.name === '酒'));
      if (options.length) {
        const choice = yield { type:'reply', p, options, need, reason, other, ...context };
        if (options.includes(choice)) {
          this.discard.push(remove(p.hand,choice));
          yield this.event(`${p.name} 打出「${choice.name}」`,p,choice);
          return choice;
        }
      }
      if (need === '攻' && weapon(p) === '丈八蛇矛' && p.hand.length > 1) {
        const first = yield* this.choose(p,'丈八蛇矛',reason+'。可选两张手牌代替攻，先选第一张。',p.hand,cheap(p.hand),true);
        if (first) {
          yield* this.spear(p,first);
          return p.alive && !this.winner ? {name:'攻'} : false;
        }
      }
      return false;
    }

    *cancel(name, target) {
      let cancelled = false;
      let answered;
      do {
        answered = false;
        for (const p of this.order(this.active)) {
          const question = cancelled ? `恢复「${name}」对${target.name}的效果？` : `抵消「${name}」对${target.name}的效果？`;
          if (yield* this.reply(p,'驳令',question,target,{ trick: name, cancelled })) {
            cancelled = !cancelled;
            answered = true;
            break;
          }
        }
      } while (answered);
      if (cancelled) yield this.event(`「${name}」对${target.name}无效`,target);
      return cancelled;
    }

    *dying(p, source) {
      for (const rescuer of this.order(this.active)) {
        while (p.hp <= 0) {
          const reason = `${p.name} 濒死，还需 ${1-p.hp} 点回复`;
          if (!(yield* this.reply(rescuer, '药', reason, p))) break;
          this.signal(rescuer, p, true);
          this.heal(p);
          yield this.event(`${rescuer.name} 救援${p === rescuer ? '自己' : p.name}，体力 +1`,p);
        }
        if (p.hp > 0) return;
      }
      p.alive = false;
      p.linked = false;
      this.discard.push(...p.hand.splice(0), ...p.gear.splice(0), ...p.delays.splice(0));
      yield this.event(`${p.name} 阵亡，身份为${roles[p.role].name}`,p);
      if (!this.lord.alive) {
        this.winner = this.living.length === 1 && this.living[0].role === '内' ? '内' : '反';
      } else if (!this.living.some(q => q.role === '内' || q.role === '反')) {
        this.winner = '主忠';
      }
      if (this.winner || !source?.alive) return;
      if (p.role === '反') {
        this.record(source.name+' 击败反贼，奖励摸牌。');
        yield* this.drawCards(source,3);
      } else if (p.role === '忠' && source === this.lord) {
        yield this.event(`${source.name} 误伤忠臣，弃掉全部手牌和装备`,source);
        yield* this.drop(source,[...source.hand,...source.gear]);
      }
    }

    *damage(p, source, n = 1, element = '普通', options = {}) {
      if (!p.alive || this.winner) return;
      const protection = options.ignore ? null : armor(p);
      if (protection === '引蜂衣' && options.trick) n++;
      if (protection === '藤甲' && element === '火') n++;
      if (protection === '白银狮子') n = Math.min(n,1);
      const link = p.linked && element !== '普通';
      if (link) p.linked = false;
      p.hp -= n;
      yield this.event(`${p.name} 受到 ${n} 点${element === '普通' ? '' : element + '属性'}伤害`,p);
      if (p.hp <= 0) yield* this.dying(p,source);
      if (link && !options.spreading) {
        for (const q of this.order(this.active)) {
          if (q.linked && !this.winner) yield* this.damage(q,source,n,element,{spreading:true,trick:options.trick});
        }
      }
    }

    *poison(p,count) {
      if (!count || !p.alive || this.winner) return;
      const amount = count * (armor(p) === '引蜂衣' ? 2 : 1);
      p.hp -= amount;
      yield this.event(`${p.name} 因毒失去 ${amount} 点体力`,p);
      if (p.hp <= 0) yield* this.dying(p,null);
    }

    *lostGear(p,c) {
      if (c.name === '白银狮子' && p.alive && p.hp < p.max) {
        this.heal(p);
        yield this.event(`${p.name} 失去白银狮子，体力 +1`,p);
      }
    }

    // Remove the whole cost before resolving triggers. No card used to
    // pay the cost can be selected again during a dying response.
    *drop(p,list) {
      const equipment = list.filter(c => p.gear.includes(c));
      const poison = list.filter(c => p.hand.includes(c) && c.name === '毒').length;
      for (const c of list) {
        const zone = p.hand.includes(c) ? p.hand : p.gear.includes(c) ? p.gear : p.delays;
        this.discard.push(remove(zone,c));
      }
      for (const c of equipment) yield* this.lostGear(p,c);
      yield* this.poison(p,poison);
    }

    *equip(p,card) {
      const old = slot(p,cards[card.name].slot);
      if (old) yield* this.drop(p,[old]);
      p.gear.push(card);
      if (card.name === '七星宝刀') {
        const rest = [...p.delays,...p.gear.filter(c => c !== card)];
        if (rest.length) {
          yield* this.drop(p,rest);
          yield this.event(`${p.name} 清除了其余装备和判定牌`,p);
        }
      }
    }

    *send(p,card,q,mode) {
      remove(p.hand,card);
      if (mode === '信鸽') {
        this.sent = true;
        q.hand.push(card);
        yield this.event(`${p.name} 通过信鸽交给${q.name}一张手牌`,q);
        return;
      }
      if (has(q,'战象')) {
        this.discard.push(card);
        yield this.event(`战象阻止了赠予，弃置「${card.name}」`,q,card);
      } else {
        yield this.event(`${p.name} 向${q.name}赠予「${card.name}」`,q,card);
        if (cards[card.name].slot) yield* this.equip(q,card);
        else q.hand.push(card);
      }
      if (card.name === '毒') yield* this.poison(p,1);
    }

    *take(p, target, name, optional = false) {
      if (!area(target).length || !target.alive) return false;
      const visible = [...target.gear, ...target.delays];
      const pick = yield { type:'take', p, target, name, visible, hidden:!!target.hand.length, optional };
      if (optional && pick === false) return false;
      const hidden = !visible.includes(pick) && target.hand.length;
      const card = hidden ? target.hand[Math.floor(this.random()*target.hand.length)] : pick || visible[0];
      const gain = name !== '拆营';
      if (gain) {
        const gear = target.gear.includes(card);
        const zone = hidden ? target.hand : gear ? target.gear : target.delays;
        p.hand.push(remove(zone,card));
        if (gear) yield* this.lostGear(target,card);
      } else {
        yield* this.drop(target,[card]);
      }
      const label = gain && hidden ? '一张手牌' : `「${card.name}」`;
      yield this.event(`${p.name} ${gain ? '获得' : '弃置'}了${target.name}的${label}`,target);
      return true;
    }

    *strike(p,q,name,n) {
      const w = weapon(p);
      const ignore = w === '青釭剑';
      const protection = ignore ? null : armor(q);
      const element = cards[name].attack;
      if (w === '雌雄双股剑' && p.gender !== q.gender &&
          (yield* this.confirm(p,w,'令对方弃一张手牌或让你摸一张牌？'))) {
        const card = yield* this.choose(q,w,'弃一张手牌，否则让对方摸一张。',q.hand,cheap(q.hand),true);
        if (card) yield* this.drop(q,[card]);
        else yield* this.drawCards(p,1);
      }
      if (!p.alive || !q.alive || this.winner) return;
      if (protection === '藤甲' && element === '普通') {
        yield this.event(`${q.name} 的藤甲挡下「${name}」`,q);
        return;
      }
      if (protection === '女装' && q.gender === '男' && this.judge(q,'女装',c => !red(c))) n++;
      let dodged = yield* this.reply(q,'闪',`${p.name} 对你使用「${name}」`,p,{ignore});
      if (dodged && name === '刺攻' && q.hand.length) {
        const cost = yield* this.choose(q,'刺攻','再弃一张手牌才能闪避，放弃则受到伤害。',q.hand,cheap(q.hand),true);
        if (cost) yield* this.drop(q,[cost]);
        else dodged = false;
      }
      if (dodged && w === '贯石斧' && q.alive && !this.winner) {
        const available = [...p.hand,...p.gear.filter(c => c.name !== w)];
        if (available.length >= 2) {
          const first = yield* this.choose(p,w,'弃两张其他牌使攻击命中，先选第一张。',available,cheap(available),true);
          if (first) {
            remove(available,first);
            const second = yield* this.choose(p,w,'请选择第二张牌。',available,cheap(available));
            yield* this.drop(p,[first,second]);
            dodged = false;
          }
        }
      }
      if (!q.alive || this.winner) return;
      if (dodged) {
        if (w === '青龙偃月刀' && p.alive) {
          const next = yield* this.reply(p,'攻','可再攻击一次'+q.name,q);
          if (next) yield* this.strike(p,q,next.name,1);
        }
        return;
      }
      if (w === '古锭刀' && !q.hand.length) n++;
      if (w === '麒麟弓') {
        const mounts = q.gear.filter(c => cards[c.name].slot.endsWith('坐骑'));
        const pick = yield* this.choose(p,w,'可弃置对方一匹坐骑。',mounts,mounts[0],true);
        if (pick) yield* this.drop(q,[pick]);
      }
      yield* this.damage(q,p,n,element,{ignore});
      if (w === '倚天剑' && p.alive && p.hp < p.max && !this.winner) {
        const cost = yield* this.choose(p,w,'可弃一张手牌回复 1 点体力。',p.hand,cheap(p.hand),true);
        if (cost) {
          yield* this.drop(p,[cost]);
          if (p.alive) this.heal(p);
        }
      }
    }

    *attackTargets(p,targets,name,n) {
      if (name === '攻' && weapon(p) === '朱雀羽扇' &&
          (yield* this.confirm(p,'朱雀羽扇','将本次普通攻转为炎攻？'))) name = '炎攻';
      for (const q of this.order(p)) {
        if (!targets.includes(q) || !q.alive || this.winner) continue;
        this.signal(p,q,false);
        yield* this.strike(p,q,name,n);
      }
    }

    *mass(p,name,targets) {
      const def = cards[name];
      const pool = [];
      if (name === '分粮') {
        for (let i=0; i<this.living.length; i++) {
          const card = this.top();
          if (card) pool.push(card);
        }
        yield this.event('分粮亮出 '+pool.map(cardLabel).join('、'),p);
      }
      for (const t of this.order(p)) {
        if (this.winner) break;
        if (!t.alive || (name === '连营' && !targets.includes(t))) continue;
        if (name === '休整' && t.hp === t.max) continue;
        if (def.replyWith && (t === p || armor(t) === '藤甲')) continue;
        if (yield* this.cancel(name,t)) continue;
        if (name === '连营') {
          t.linked = !t.linked;
          yield this.event(`${t.name} ${t.linked ? '进入' : '解除'}连营`,t);
        } else if (name === '休整') {
          this.heal(t);
          yield this.event(`${t.name} 回复 1 点体力`,t);
        } else if (name === '分粮') {
          const score = c => c.name === '毒' ? -1 : value(c);
          const best = pool.slice().sort((a,b) => score(b)-score(a))[0];
          const choice = yield* this.choose(t,name,'选一张牌加入手牌。',pool,best);
          if (choice) {
            t.hand.push(remove(pool,choice));
            yield this.event(`${t.name} 取得「${choice.name}」`,t,choice);
          }
        } else if (!(yield* this.reply(t,def.replyWith,`${p.name} 使用「${name}」，将造成 1 点伤害`,p))) {
          yield* this.damage(t,p,1,'普通',{trick:true});
        }
      }
      this.discard.push(...pool);
    }

    *single(p,q,name) {
      let victim;
      if (name === '借势') {
        const options = this.inReach(q);
        const best = options.slice().sort((a,b) => threat(this,p,b)-threat(this,p,a))[0];
        victim = yield* this.choose(p,name,'指定让'+q.name+'攻击的角色。',options,best);
      }
      if (q) this.signal(p,q,name === '解毒');
      if (yield* this.cancel(name,q || p)) return;
      switch (name) {
        case '整军':
          yield* this.drawCards(p,2);
          break;
        case '单挑': {
          let [one,two] = [q,p];
          while (yield* this.reply(one,'攻',`与${two.name}单挑，需打出一张攻`,two)) {
            [one,two] = [two,one];
          }
          yield* this.damage(one,two,1,'普通',{trick:true});
          break;
        }
        case '拆营': case '夺粮':
          yield* this.take(p,q,name);
          break;
        case '借势': {
          const hit = yield* this.reply(q,'攻','攻击'+victim.name+'，或把武器交给'+p.name,victim,{forced:true});
          if (hit) yield* this.attackTargets(q,[victim],hit.name,1);
          else if (q.alive && weapon(q)) {
            const c = remove(q.gear,slot(q,'武器'));
            p.hand.push(c);
            yield this.event(`${q.name} 将「${c.name}」交给${p.name}`,p,c);
          }
          break;
        }
        case '火计': {
          const shown = yield* this.choose(q,name,'请展示一张手牌。',q.hand);
          if (!shown) return;
          yield this.event(`${q.name} 展示 ${cardLabel(shown)}`,q,shown);
          const matching = p.hand.filter(c => c.suit === shown.suit);
          const cost = yield* this.choose(p,name,'可弃一张 '+shown.suit+' 对'+q.name+'造成火伤害。',matching,cheap(matching),true);
          if (cost) {
            yield* this.drop(p,[cost]);
            yield* this.damage(q,p,1,'火',{trick:true});
          }
          break;
        }
        case '解毒': {
          this.heal(q);
          yield this.event(`${q.name} 回复 1 点体力`,q);
          const poisons = q.hand.filter(c => c.name === '毒');
          const c = yield* this.choose(q,name,'可安全弃一张毒。',poisons,poisons[0],true);
          if (c) {
            this.discard.push(remove(q.hand,c));
            yield this.event(`${q.name} 解除了毒`,q,c);
          }
          break;
        }
        case '易装': {
          const pool = [...p.hand,...p.gear], costs = [];
          for (let i=0; i<2; i++) {
            const candidates = pool.filter(c => value(c) < 4 && p.hand.includes(c));
            const c = yield* this.choose(p,name,'可弃至多两张牌，已选 '+i+' 张。放弃可停止选择。',pool,cheap(candidates) || null,true);
            if (!c) break;
            costs.push(remove(pool,c));
          }
          if (costs.length) {
            yield* this.drop(p,costs);
            const extra = costs.some(c => cards[c.name].slot);
            if (p.alive && !this.winner) yield* this.drawCards(p,costs.length + Number(extra));
          }
          break;
        }
        case '互市': {
          let count = 0;
          while (count < 2 && (yield* this.take(p,q,name,true))) count++;
          const pool = p.hand.slice();
          for (let i=0; i<count; i++) {
            const pick = yield* this.choose(p,name,`还需交给${q.name} ${count-i} 张手牌。`,pool,pool.find(c => c.name === '毒') || cheap(pool));
            remove(pool,pick);
            q.hand.push(remove(p.hand,pick));
          }
          if (count) yield this.event(`${p.name} 交还了 ${count} 张手牌`,q);
          break;
        }
        case '索贡': {
          if (!q.hand.length) break;
          const shown = q.hand[Math.floor(this.random()*q.hand.length)];
          yield this.event(`${p.name} 展示了${q.name}的 ${cardLabel(shown)}`,q,shown);
          const choice = yield* this.choose(q,name,'展示的牌为 '+cardLabel(shown),['交出此牌','承受伤害']);
          if (choice === '交出此牌') {
            p.hand.push(remove(q.hand,shown));
            if (shown.name === '毒') yield* this.poison(q,1);
          } else yield* this.damage(q,p,1,'普通',{trick:true});
          break;
        }
        default: throw new Error('缺少牌效 '+name);
      }
    }

    *play(p, card, targets, mode) {
      const q = targets[0];
      if (mode === '赠予' || mode === '信鸽') {
        yield* this.send(p,card,q,mode);
        return;
      }
      const virtual = mode === '丈八蛇矛';
      const name = virtual ? '攻' : card.name;
      const def = cards[name];
      if (virtual) {
        yield* this.spear(p,card);
        if (!p.alive || this.winner) return;
      } else remove(p.hand,card);
      const uses = q ? `对${targets.map(t => t.name).join('、')}` : '';
      yield this.event(`${p.name} ${uses}使用「${name}」`,q || p,virtual ? null : card);
      if (def.slot) {
        yield* this.equip(p,card);
        return;
      }
      if (def.kind === '延时') {
        if (q) this.signal(p,q,false);
        (q || p).delays.push(card);
        return;
      }
      if (def.attack) {
        this.attacks++;
        const n = this.boost ? 2 : 1;
        this.boost = false;
        yield* this.attackTargets(p,targets,name,n);
      } else if (name === '药') {
        this.heal(p);
        yield this.event(`${p.name} 回复 1 点体力`,p);
      } else if (name === '酒') {
        this.drank = this.boost = true;
      } else if (name === '连营' && !q) {
        this.discard.push(card);
        this.record(p.name+' 重铸连营。');
        yield* this.drawCards(p,1);
        return;
      } else if (['连营','休整','分粮'].includes(name) || def.replyWith) {
        yield* this.mass(p,name,targets);
      } else {
        yield* this.single(p,q,name);
      }
      if (!virtual) this.discard.push(card);
    }

    *resolveDelay(p,c) {
      const cancelled = yield* this.cancel(c.name,p);
      if (c.name === '落雷') {
        const hit = !cancelled && this.judge(p,c.name,x => x.suit === '♠' && +x.rank >= 2 && +x.rank <= 9);
        if (hit) {
          yield* this.damage(p,null,3,'雷',{trick:true});
        } else {
          const next = this.order(p).find(q => q !== p && !q.delays.some(x => x.name === c.name));
          if (next) {
            next.delays.push(c);
            yield this.event('落雷传给'+next.name,next);
            return;
          }
        }
      } else if (!cancelled) {
        const siege = c.name === '围城';
        const pass = this.judge(p,c.name,card => card.suit === (siege ? '♥' : '♣'));
        if (siege) this.skipPlay = !pass;
        else this.skipDraw = !pass;
        yield this.event(`${p.name} ${pass ? '通过判定' : '跳过' + (siege ? '出牌' : '摸牌') + '阶段'}`,p);
      }
      this.discard.push(c);
    }

    *turn(p) {
      this.active = p;
      this.resetTurn();
      this.phase = '准备';
      this.record(`轮到 ${p.name} 行动。`);
      this.phase = '判定';
      while (p.delays.length && p.alive && !this.winner) yield* this.resolveDelay(p,p.delays.pop());
      if (!p.alive || this.winner) return;
      this.phase = '摸牌';
      if (!this.skipDraw) yield* this.drawCards(p,2);
      this.phase = '出牌';
      while (!this.skipPlay && p.alive && !this.winner && p.hand.length) {
        const action = yield { type: 'play', p };
        if (!action) break;
        const { card, targets, mode } = action;
        const plan = this.plan(p,card,mode);
        if (!p.hand.includes(card) || plan.reason || targets.length < plan.min ||
            targets.length > plan.max || new Set(targets).size !== targets.length ||
            targets.some(t => !plan.targets.includes(t))) throw new Error('出牌无效');
        yield* this.play(p,card,targets,mode);
      }
      if (this.winner || !p.alive) return;
      this.phase = '弃牌';
      const count = p.hand.length - p.hp;
      if (count > 0) {
        const chosen = yield { type: 'discard', p, count };
        if (new Set(chosen).size !== count || chosen.length !== count ||
            !chosen.every(c => p.hand.includes(c))) throw new Error('弃牌无效');
        yield* this.drop(p,chosen);
        yield this.event(`${p.name} 弃置了 ${count} 张牌`,p);
      }
      this.phase = '结束';
      this.boost = false;
    }

    *run() {
      // Snapshot before any transfer. A received card is not drawn twice.
      const initial = this.order(this.lord).map(p => [p,p.hand.slice()]);
      for (const [p,hand] of initial) yield* this.offerPoison(p,hand);
      while (!this.winner) {
        for (const p of this.order(this.lord)) {
          if (!p.alive) continue;
          yield* this.turn(p);
          if (this.winner) break;
        }
        if (!this.winner) this.round++;
      }
      this.phase = '结算';
      this.record('对局结束。');
      return this.winner;
    }
  }

  // Only the current seat's own role and knowledge available at the table
  // enter these scores. Neutral unknown seats may be probed early on.
  function threat(g,p,q) {
    if (p === q) return -10;
    if (p.role === '反') return q === g.lord ? 10 : 0.7 + q.support;
    if (p.role === '内') {
      if (q === g.lord) return g.living.length === 2 ? 10 : -6;
      return g.living.length <= 4 ? 3 + q.support / 4 : 1 - q.support / 3;
    }
    if (q === g.lord) return -10;
    const suspect = g.living.some(t => t !== p && t.support < -1);
    return suspect ? 0.5 - q.support : 1.5 - q.support / 3;
  }

  function bot(g, request) {
    const { p, type, options, other } = request;
    if (type === 'pick') return request.suggested ?? null;
    if (type === 'reply') {
      const friendly = threat(g,p,other) < 0;
      if (request.need === '药' && !friendly) return null;
      if (request.need === '驳令') {
        const beneficial = ['休整','整军','解毒','易装','分粮'].includes(request.trick) ||
          (request.trick === '连营' && other.linked);
        const shouldBlock = friendly !== beneficial;
        if (shouldBlock === request.cancelled) return null;
      }
      return options.find(c => c.name === '酒') || options[0];
    }
    if (type === 'discard') {
      return p.hand.slice().sort((a,b) => value(a)-value(b)).slice(0,request.count);
    }
    if (type === 'take') {
      return request.target.gear[0] || (request.hidden ? null : request.visible[0]);
    }
    if (type !== 'play') return null;
    const enemies = t => threat(g,p,t) > 0;
    let best = null, high = 0;
    const enemy = g.living.filter(enemies).sort((a,b) => threat(g,p,b)-threat(g,p,a))[0];
    for (const card of p.hand) {
      if (enemy && card.name === '毒' && has(p,'信鸽') && !g.sent) {
        return {card,targets:[enemy],mode:'信鸽'};
      }
      if (enemy && card.gift && ['引蜂衣','折戟','女装','驽马','七星宝刀'].includes(card.name) &&
          !has(enemy,'战象') && (card.name !== '七星宝刀' || enemy.gear.length > 1)) {
        return {card,targets:[enemy],mode:'赠予'};
      }
      const plan = g.plan(p,card);
      if (plan.reason) continue;
      const name = card.name;
      const def = cards[name];
      const priority = t => threat(g,p,t) + (4-t.hp) * 0.45 - t.hand.length * 0.1;
      const candidates = name === '解毒'
        ? plan.targets.filter(t => threat(g,p,t)<0).sort((a,b) => a.hp-b.hp)
        : plan.targets.filter(enemies).sort((a,b) => priority(b)-priority(a));
      const targets = plan.min ? candidates.slice(0,plan.max) : [];
      if (targets.length < plan.min) continue;
      let score = 0;
      if (def.slot) {
        const old = slot(p,def.slot);
        const bad = ['引蜂衣','折戟','女装','驽马'];
        if (!bad.includes(name) && (!old || bad.includes(old.name) ||
            (def.range && range(p) < def.range && old.name !== '诸葛连弩') || name === '诸葛连弩')) score = 7;
      } else if (def.attack) {
        score = 4 + (def.attack !== '普通' && (targets[0].linked || armor(targets[0]) === '藤甲') ? 1 : 0);
      } else if (name === '酒') {
        if (p.hand.some(c => attack(c) && g.plan(p,c).targets.some(enemies))) score = 6;
      } else if (name === '连营') {
        if (p.hand.some(c => attack(c) && attack(c) !== '普通')) {
          targets.push(...candidates.filter(t => !t.linked).slice(0,2));
        }
        score = 6;
      } else if (name === '单挑') {
        score = p.hp > 1 || p.hand.some(attack) || !targets[0].hand.length ? 3 : 0;
      } else if (name === '休整') {
        if (p.hp < p.max || (threat(g,p,g.lord) < 0 && g.lord.hp < 3)) score = 2;
      } else if (def.replyWith) {
        if (enemies(g.lord) || p === g.lord || g.lord.hp > 1) score = 3;
      } else {
        score = { 整军: 10, 药: 9, 夺粮: 8, 拆营: 6, 围城: 2, 断粮: 2,
          解毒: 9, 分粮: 2, 借势: 4, 火计: 5, 互市: 5, 索贡: 6, 易装: 1, 落雷: 1 }[name] || 0;
      }
      if (score > high) {
        best = { card, targets };
        high = score;
      }
    }
    if (!best && weapon(p) === '丈八蛇矛' && p.hand.length >= 2 && g.attacks < limit(p)) {
      const target = g.inReach(p).find(enemies);
      if (target && p.hand.filter(c => value(c)<6).length >= 2) {
        return {card:cheap(p.hand),targets:[target],mode:'丈八蛇矛'};
      }
    }
    return best;
  }
  return { Game, bot, cards, deck, roles, identities, range, limit, red, attack };
})();

if (typeof module !== 'undefined') module.exports = ZhuLu;
