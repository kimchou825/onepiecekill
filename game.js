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
  const cards = {
    攻: { count: 30, kind: '基本', attack: '普通', text: '对范围内的一名其他角色造成 1 点伤害，可用闪抵消。每个出牌阶段限一次攻击。' },
    炎攻: { count: 6, kind: '基本', attack: '火', text: '一次火属性攻击。伤害可在连营的角色之间传递。' },
    雷攻: { count: 8, kind: '基本', attack: '雷', text: '一次雷属性攻击。伤害可在连营的角色之间传递。' },
    闪: { count: 24, kind: '基本', reply: true, text: '受到攻击或箭雨时打出，抵消其伤害。' },
    药: { count: 14, kind: '基本', text: '出牌时自己回复 1 点体力，或在任意角色濒死时救援。' },
    酒: { count: 6, kind: '基本', text: '本回合下一次攻击伤害 +1，每回合限用一次。濒死时也可自救。' },

    整军: { count: 5, kind: '锦囊', text: '立即摸两张牌。' },
    拆营: { count: 6, kind: '锦囊', target: true, text: '弃置一名其他角色的一张手牌、装备或判定牌。' },
    夺粮: { count: 5, kind: '锦囊', target: true, text: '获得距离为 1 的另一名角色的一张手牌、装备或判定牌。' },
    单挑: { count: 5, kind: '锦囊', target: true, text: '从对方开始轮流打出攻，先未出攻的一方受到 1 点伤害。' },
    箭雨: { count: 3, kind: '锦囊', replyWith: '闪', text: '其他所有角色依次打出一张闪，否则受到 1 点伤害。' },
    伏兵: { count: 3, kind: '锦囊', replyWith: '攻', text: '其他所有角色依次打出一张攻，否则受到 1 点伤害。' },
    休整: { count: 2, kind: '锦囊', text: '从自己开始，所有受伤角色依次回复 1 点体力。' },
    连营: { count: 6, kind: '锦囊', text: '将一至两名角色连营或解除连营。也可以不选目标，重铸此牌并摸一张牌。' },
    驳令: { count: 7, kind: '锦囊', reply: true, text: '抵消锦囊对一名角色的效果。可再用驳令反制。' },
    围城: { count: 3, kind: '延时', target: true, text: '置入另一名角色的判定区。若判定不是红桃，跳过出牌阶段。' },
    断粮: { count: 3, kind: '延时', target: true, text: '置入距离为 1 的另一名角色的判定区。若判定不是梅花，跳过摸牌阶段。' },

    长风旗: { count: 4, kind: '装备', slot: '军旗', range: 3, text: '装备后攻击范围为 3。替换同类装备。' },
    先锋旗: { count: 2, kind: '装备', slot: '军旗', range: 2, text: '攻击范围为 2。出牌阶段最多可攻击两次。' },
    虎符旗: { count: 2, kind: '装备', slot: '军旗', range: 4, text: '装备后攻击范围为 4。替换同类装备。' },
    云阵: { count: 4, kind: '装备', slot: '阵法', text: '需要闪时先判定，若为红色则视为打出闪。' },
    赤兔: { count: 4, kind: '装备', slot: '进攻坐骑', text: '你计算到其他角色的距离时，距离减 1，最小为 1。' },
    绝影: { count: 4, kind: '装备', slot: '防御坐骑', text: '其他角色计算到你的距离时，距离加 1。' }
  };
  const ranks = ['A','2','3','4','5','6','7','8','9','10','J','Q','K'];
  const suits = ['♠','♥','♣','♦'];
  const red = c => c.suit === '♥' || c.suit === '♦';
  const attack = c => cards[c.name].attack;
  const area = p => [...p.hand, ...p.gear, ...p.delays];
  const slot = (p, key) => p.gear.find(c => cards[c.name].slot === key);
  const range = p => cards[slot(p,'军旗')?.name]?.range || 1;
  const limit = p => slot(p,'军旗')?.name === '先锋旗' ? 2 : 1;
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
  function deck(random) {
    const names = shuffle(Object.entries(cards).flatMap(([name, def]) => Array(def.count).fill(name)), random);
    return shuffle(names.map((name, id) => ({
      id, name, rank: ranks[Math.floor(id / 4) % 13], suit: suits[id % 4]
    })), random);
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
        hp: role === '主' ? 5 : 4, max: role === '主' ? 5 : 4,
        hand: [], gear: [], delays: [], linked: false, alive: true,
        // Public evidence of allegiance, positive when helping the lord.
        support: role === '主' ? 5 : 0
      }));
      this.lord = this.players.find(p => p.role === '主');
      this.active = this.lord;
      this.pile = deck(random);
      this.discard = [];
      this.log = [];
      this.round = 1;
      this.phase = '准备';
      this.winner = null;
      this.resetTurn();
      if (tutorial) {
        // Deal the first table a varied hand from the real deck.
        for (const name of ['攻','闪','药','单挑','整军','长风旗']) {
          this.lord.hand.push(remove(this.pile, this.pile.find(c => c.name === name)));
        }
        const opener = this.lord.hand.splice(4).reverse();
        // Reserve the draw until the other seven hands are dealt.
        for (const p of this.players.slice(1)) this.draw(p, 4);
        this.pile.push(...opener);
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
      this.skipDraw = false;
      this.skipPlay = false;
    }
    get living() { return this.players.filter(p => p.alive); }
    order(first) {
      return [...this.players.slice(first.id), ...this.players.slice(0, first.id)].filter(p => p.alive);
    }
    distance(p, q) {
      if (p === q) return 0;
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

    plan(p, card) {
      const name = card.name;
      const def = cards[name];
      const no = reason => ({ reason, min: 0, max: 0, targets: [] });
      if (def.reply) return no('这张牌只能在响应时使用');
      if (name === '药' && p.hp >= p.max) return no('体力已满，可留作救援');
      if (name === '酒' && this.drank) return no('本回合已用过酒');
      if (def.attack && this.attacks >= limit(p)) return no('本回合攻击次数已用完');
      if (name === '连营') return { min: 0, max: 2, targets: this.living };
      if (!def.target && !def.attack) return { min: 0, max: 0, targets: [] };
      const targets = this.living.filter(q => {
        if (q === p) return false;
        if (def.attack) return this.distance(p,q) <= range(p);
        if (['夺粮','断粮'].includes(name) && this.distance(p,q) > 1) return false;
        if (['夺粮','拆营'].includes(name) && !area(q).length) return false;
        return !q.delays.some(c => c.name === name);
      });
      return targets.length ? { min: 1, max: 1, targets } : no('没有符合条件的目标');
    }

    // An action can reveal intent. No bot reads an unrevealed role.
    signal(p, target, helpful) {
      if (p === this.lord || p === target) return;
      const weight = target === this.lord ? 3 : Math.sign(target.support) * 0.8;
      p.support = Math.max(-5, Math.min(5, p.support + (helpful ? weight : -weight)));
    }
    heal(p) { p.hp = Math.min(p.max, p.hp + 1); }

    *reply(p, need, reason, other, context = {}) {
      if (need === '闪' && slot(p,'阵法') && this.judge(p,'云阵', red)) {
        yield this.event(`${p.name} 借云阵避开伤害`,p);
        return true;
      }
      const options = p.hand.filter(c => need === '攻' ? attack(c) : c.name === need ||
        (need === '药' && p === other && c.name === '酒'));
      if (!options.length) return false;
      const choice = yield { type: 'reply', p, options, need, reason, other, ...context };
      if (!options.includes(choice)) return false;
      this.discard.push(remove(p.hand, choice));
      yield this.event(`${p.name} 打出「${choice.name}」`, p, choice);
      return true;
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
      if (this.winner || !source.alive) return;
      if (p.role === '反') {
        const count = this.draw(source,3);
        yield this.event(`${source.name} 击败反贼，摸 ${count} 张牌`,source);
      } else if (p.role === '忠' && source === this.lord) {
        this.discard.push(...source.hand.splice(0), ...source.gear.splice(0));
        yield this.event(`${source.name} 误伤忠臣，弃掉全部手牌和装备`,source);
      }
    }

    *damage(p, source, n = 1, element = '普通', spreading = false) {
      const link = p.linked && element !== '普通';
      if (link) p.linked = false;
      p.hp -= n;
      yield this.event(`${p.name} 受到 ${n} 点${element === '普通' ? '' : element + '属性'}伤害`, p);
      if (p.hp <= 0) yield* this.dying(p, source);
      if (link && !spreading) {
        for (const q of this.order(this.active)) {
          if (q.linked && !this.winner) yield* this.damage(q,source,n,element,true);
        }
      }
    }

    *take(p, target, name) {
      if (!area(target).length) return; // Countering may have used the last card.
      const visible = [...target.gear, ...target.delays];
      const pick = yield { type: 'take', p, target, name, visible, hidden: !!target.hand.length };
      const card = visible.includes(pick) ? remove(target.gear.includes(pick) ? target.gear : target.delays, pick)
        : remove(target.hand, target.hand[Math.floor(this.random()*target.hand.length)]);
      if (name === '夺粮') p.hand.push(card);
      else this.discard.push(card);
      const label = name === '夺粮' && !visible.includes(card) ? '一张手牌' : `「${card.name}」`;
      yield this.event(`${p.name} ${name === '夺粮' ? '获得' : '弃置'}了${target.name}的${label}`,target);
    }

    *play(p, card, targets) {
      const name = card.name;
      const def = cards[name];
      const q = targets[0];
      remove(p.hand, card);
      const uses = q ? `对${targets.map(t => t.name).join('、')}` : '';
      yield this.event(`${p.name} ${uses}使用「${name}」`, q || p, card);
      if (def.slot) {
        const old = slot(p,def.slot);
        if (old) this.discard.push(remove(p.gear,old));
        p.gear.push(card);
        return;
      }
      if (def.kind === '延时') {
        this.signal(p,q,false);
        q.delays.push(card);
        return;
      }
      if (def.attack) {
        this.signal(p,q,false);
        this.attacks++;
        const n = this.boost ? 2 : 1;
        this.boost = false;
        if (!(yield* this.reply(q,'闪',`${p.name} 对你使用「${name}」，将造成 ${n} 点伤害`,p))) {
          yield* this.damage(q,p,n,def.attack);
        }
      } else if (name === '药') {
        this.heal(p);
        yield this.event(`${p.name} 回复 1 点体力`,p);
      } else if (name === '酒') {
        this.drank = this.boost = true;
      } else if (name === '连营' && !q) {
        this.discard.push(card);
        this.draw(p,1);
        yield this.event(`${p.name} 重铸连营，摸一张牌`,p);
        return;
      } else if (name === '连营' || name === '休整' || def.replyWith) {
        for (const t of this.order(p)) {
          if (this.winner) break;
          if (name === '连营' && !targets.includes(t)) continue;
          if (name === '休整' && t.hp === t.max) continue;
          if (def.replyWith && t === p) continue;
          if (yield* this.cancel(name,t)) continue;
          if (name === '连营') {
            t.linked = !t.linked;
            yield this.event(`${t.name} ${t.linked ? '进入' : '解除'}连营`,t);
          } else if (name === '休整') {
            this.heal(t);
            yield this.event(`${t.name} 回复 1 点体力`,t);
          } else if (!(yield* this.reply(t,def.replyWith,`${p.name} 使用「${name}」，将造成 1 点伤害`,p))) {
            yield* this.damage(t,p);
          }
        }
      } else {
        if (q) this.signal(p,q,false);
        if (!(yield* this.cancel(name,q || p))) {
          if (name === '整军') {
            const n = this.draw(p,2);
            yield this.event(`${p.name} 摸了 ${n} 张牌`,p);
          } else if (name === '单挑') {
            let [one,two] = [q,p];
            while (yield* this.reply(one,'攻',`与${two.name}单挑，需打出一张攻`,two)) {
              [one,two] = [two,one];
            }
            yield* this.damage(one,two);
          } else {
            yield* this.take(p,q,name);
          }
        }
      }
      this.discard.push(card);
    }

    *turn(p) {
      this.active = p;
      this.resetTurn();
      this.phase = '准备';
      this.record(`轮到 ${p.name} 行动。`);
      this.phase = '判定';
      while (p.delays.length) {
        const c = p.delays.pop();
        const siege = c.name === '围城';
        if (!(yield* this.cancel(c.name,p))) {
          const pass = this.judge(p,c.name,card => card.suit === (siege ? '♥' : '♣'));
          if (siege) this.skipPlay = !pass;
          else this.skipDraw = !pass;
          yield this.event(`${p.name} ${pass ? '通过判定' : '跳过' + (siege ? '出牌' : '摸牌') + '阶段'}`,p);
        }
        this.discard.push(c);
      }
      this.phase = '摸牌';
      if (!this.skipDraw) {
        const n = this.draw(p,2);
        yield this.event(`${p.name} 摸了 ${n} 张牌`,p);
      }
      this.phase = '出牌';
      while (!this.skipPlay && p.alive && !this.winner && p.hand.length) {
        const action = yield { type: 'play', p };
        if (!action) break;
        const { card, targets } = action;
        const plan = this.plan(p,card);
        if (!p.hand.includes(card) || plan.reason || targets.length < plan.min ||
            targets.length > plan.max || new Set(targets).size !== targets.length ||
            targets.some(t => !plan.targets.includes(t))) throw new Error('出牌无效');
        yield* this.play(p,card,targets);
      }
      if (this.winner || !p.alive) return;
      this.phase = '弃牌';
      const count = p.hand.length - p.hp;
      if (count > 0) {
        const chosen = yield { type: 'discard', p, count };
        if (new Set(chosen).size !== count || chosen.length !== count ||
            !chosen.every(c => p.hand.includes(c))) throw new Error('弃牌无效');
        for (const c of chosen) this.discard.push(remove(p.hand,c));
        yield this.event(`${p.name} 弃置了 ${count} 张牌`,p);
      }
      this.phase = '结束';
      this.boost = false;
    }

    *run() {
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
    if (type === 'reply') {
      const friendly = threat(g,p,other) < 0;
      if (request.need === '药' && !friendly) return null;
      if (request.need === '驳令') {
        const beneficial = ['休整','整军'].includes(request.trick) ||
          (request.trick === '连营' && other.linked);
        const shouldBlock = friendly !== beneficial;
        if (shouldBlock === request.cancelled) return null;
      }
      return options.find(c => c.name === '酒') || options[0];
    }
    if (type === 'discard') {
      const value = c => ({ 药: 9, 闪: 6, 驳令: 4, 酒: 3 }[c.name] || (attack(c) ? 3 : 1));
      return p.hand.slice().sort((a,b) => value(a)-value(b)).slice(0,request.count);
    }
    if (type === 'take') {
      return request.target.gear[0] || (request.hidden ? null : request.visible[0]);
    }
    if (type !== 'play') return null;
    const enemies = t => threat(g,p,t) > 0;
    let best = null, high = 0;
    for (const card of p.hand) {
      const plan = g.plan(p,card);
      if (plan.reason) continue;
      const name = card.name;
      const def = cards[name];
      const priority = t => threat(g,p,t) + (4-t.hp) * 0.45 - t.hand.length * 0.1;
      const candidates = plan.targets.filter(enemies).sort((a,b) => priority(b)-priority(a));
      const targets = plan.min ? candidates.slice(0,1) : [];
      if (targets.length < plan.min) continue;
      let score = 0;
      if (def.slot) {
        const old = slot(p,def.slot);
        if (!old || (def.range && range(p) < def.range && old.name !== '先锋旗')) score = 7;
      } else if (def.attack) {
        score = 4 + (def.attack !== '普通' && targets[0].linked ? 1 : 0);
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
        score = { 整军: 10, 药: 9, 夺粮: 8, 拆营: 6, 围城: 2, 断粮: 2 }[name] || 0;
      }
      if (score > high) {
        best = { card, targets };
        high = score;
      }
    }
    return best;
  }
  return { Game, bot, cards, roles, identities, range, limit, red, attack };
})();

if (typeof module !== 'undefined') module.exports = ZhuLu;
