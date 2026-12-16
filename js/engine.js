/* =========================================================================
 * 银河奶牛放置 · 离线复刻  ——  引擎层
 * 纯逻辑，不依赖 DOM，可以在 node 里单独测试。
 * ========================================================================= */
window.MWI_ENGINE = (function () {
  'use strict';

  const D = window.MWI_DATA;
  const SAVE_KEY = 'mwi_offline_save_v3';
  /* 旧存档全部作废（换 key，并在启动/重置时清掉旧 key） */
  const LEGACY_SAVE_KEYS = ['mwi_offline_save_v1', 'mwi_offline_save_v2'];
  if (typeof localStorage !== 'undefined') {
    try { LEGACY_SAVE_KEYS.forEach(k => localStorage.removeItem(k)); } catch (e) { /* ignore */ }
  }
  const OFFLINE_CAP_MS = 24 * 3600 * 1000;   // 最多结算 24 小时
  const OFFLINE_MAX_ITERS = 400000;

  /* ------------------------------------------------------------------
   * 等级与经验
   * ------------------------------------------------------------------ */
  /*  等级经验表：XP_TABLE[n] = 达到 n 级所需的累计经验（原版数据，见 js/xptable.js）
   *  1 级 = 0；200 级满级 = 100,000,000,000 */
  const XP_TABLE = window.MWI_XP_TABLE || [0, 0];
  const MAX_SKILL_LEVEL = XP_TABLE.length - 1;

  /** 从 level 级升到 level+1 级所需的经验（level >= 满级时返回 0） */
  function xpNeeded(level) {
    if (level >= MAX_SKILL_LEVEL) return 0;
    return XP_TABLE[level + 1] - XP_TABLE[level];
  }

  /** 由累计经验反查等级：level / 已攒 into / 升级还需 need */
  function levelInfo(totalXp) {
    if (totalXp <= 0) return { level: 1, into: 0, need: xpNeeded(1) };
    let lo = 1, hi = MAX_SKILL_LEVEL;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (totalXp >= XP_TABLE[mid]) lo = mid; else hi = mid - 1;
    }
    return { level: lo, into: totalXp - XP_TABLE[lo], need: xpNeeded(lo) };
  }

  function lvl(s, skillId) { return levelInfo(s.skills[skillId] || 0).level; }

  function addXp(s, skillId, amount) {
    if (!(skillId in s.skills)) s.skills[skillId] = 0;
    const before = levelInfo(s.skills[skillId]).level;
    s.skills[skillId] += amount;
    const after = levelInfo(s.skills[skillId]).level;
    if (after > before) s._levelUps = (s._levelUps || []).concat([skillId + ':' + after]);
    return after - before;
  }

  /* 人物等级：只由副本战斗经验（charXp）决定，初始 1 级；采药等动作各有独立等级，不计入总等级 */
  function totalLevel(s) {
    return Math.max(1, levelInfo((s && s.charXp) || 0).level);
  }

  function charLevelInfo(s) { return levelInfo((s && s.charXp) || 0); }

  /* 副本战斗经验：同时加到人物等级经验上（每升 1 级获得 1 点技能点，可在技能树查看） */
  function addCharXp(s, amount) {
    if (!amount || amount <= 0) return 0;
    const before = levelInfo(s.charXp || 0).level;
    s.charXp = (s.charXp || 0) + amount;
    const after = levelInfo(s.charXp).level;
    for (let lv = before + 1; lv <= after; lv++) {
      logEvent(s, '角色升到了 ' + lv + ' 级！获得 1 点技能点', 'level');
    }
    return after - before;
  }

  /* ------------------------------------------------------------------
   * 物品
   * ------------------------------------------------------------------ */
  function itemDef(id) { return D.items[id]; }
  function count(s, id) { return s.inventory[id] || 0; }

  function addItem(s, id, qty, chance) {
    if (chance !== undefined && Math.random() > chance) return 0;
    if (!qty || qty <= 0) return 0;
    s.inventory[id] = (s.inventory[id] || 0) + qty;
    return qty;
  }

  function removeItem(s, id, qty) {
    if (count(s, id) < qty) return false;
    s.inventory[id] -= qty;
    if (s.inventory[id] <= 0) delete s.inventory[id];
    return true;
  }

  function canPay(s, action) {
    for (const inp of action.inputs) if (count(s, inp.item) < inp.qty) return false;
    return true;
  }

  function pay(s, action) {
    for (const inp of action.inputs) removeItem(s, inp.item, inp.qty);
  }

  /* ------------------------------------------------------------------
   * 状态
   * ------------------------------------------------------------------ */
  function newState() {
    const s = {
      v: 3,
      createdAt: Date.now(),
      lastTick: Date.now(),
      coins: 50,
      charXp: 0,
      skills: {},
      inventory: {},
      equipment: {},
      talent: {},
      queue: [],
      cur: null,
      mode: 'idle',
      buffs: [],
      armorBonus: 0,
      stats: { kills: 0, deaths: 0, actions: 0, playMs: 0 },
      log: [],
      chat: { world: [], party: [], whisper: [] },
      lastSave: 0
    };
    (D.stateSkills || D.skills).forEach(sk => { s.skills[sk.id] = 0; });
    D.slots.forEach(sl => { s.equipment[sl.id] = null; });
    return s;
  }

  function logEvent(s, text, kind) {
    kind = kind || 'info';
    s.log.unshift({ t: Date.now(), text: text, kind: kind });
    /* 存储上限：前端每个标签只展示最近 200 条，这里保留 2000 条完整历史 */
    if (s.log.length > 2000) s.log.length = 2000;
  }

  function fmtDur(ms) {
    const total = Math.round(ms / 1000);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    if (h > 0) return h + ' 小时 ' + m + ' 分';
    if (m > 0) return m + ' 分钟';
    return total + ' 秒';
  }

  /* ------------------------------------------------------------------
   * 效率 / 耗时
   * ------------------------------------------------------------------ */
  function efficiency(s, skillId) {
    let e = Math.min(0.35, (lvl(s, skillId) - 1) * 0.004);
    const slotId = 'tool_' + skillId;
    const eq = s.equipment[slotId];
    if (eq) {
      const it = itemDef(eq.id);
      if (it && it.stats && it.stats.eff) e += it.stats.eff / 100;
    }
    for (const b of s.buffs) if (b.eff) e += b.eff;
    return e;
  }

  function actionTime(s, action) {
    return Math.max(500, Math.round(action.time / (1 + efficiency(s, action.skill))));
  }

  /* ------------------------------------------------------------------
   * 动作队列
   * ------------------------------------------------------------------ */
  function enqueue(s, actionId, count) {
    const a = D.actions[actionId];
    if (!a) return false;
    if (lvl(s, a.skill) < a.level) return false;
    if (a.special) return false;
    if (s.queue.length >= 30) return false;
    s.queue.push({ id: actionId, remaining: count === undefined ? 1 : count });
    if (!s.cur) s.mode = 'idle';
    return true;
  }

  function clearQueue(s) { s.queue = []; s.cur = null; }

  /* 只停止当前正在执行（排队第一）的动作，其余排队动作继续。 */
  function stopCurrent(s) {
    if (!s.queue.length) { s.cur = null; return false; }
    s.queue.shift();
    s.cur = null;
    if (!s.queue.length) s.mode = 'idle';
    return true;
  }

  /* 队列重排：把第 from 项移动到最终第 to 项（0 基，越界自动夹紧）。置顶 = moveQueue(s, i, 0)。
     队首一旦变化，当前正在进行的那一轮进度作废，从新队首重新开始。 */
  function moveQueue(s, from, to) {
    const n = s.queue.length;
    if (n < 2) return false;
    from = Math.max(0, Math.min(n - 1, from | 0));
    to = Math.max(0, Math.min(n - 1, to | 0));
    if (from === to) return false;
    const item = s.queue.splice(from, 1)[0];
    s.queue.splice(to, 0, item);
    if (from === 0 || to === 0) s.cur = null;
    return true;
  }

  function beginNext(s) {
    let guard = 0;
    while (s.queue.length && guard++ < 500) {
      const q = s.queue[0];
      const a = D.actions[q.id];
      if (!a || a.special || lvl(s, a.skill) < a.level) { s.queue.shift(); continue; }
      if (!canPay(s, a)) {
        logEvent(s, '材料不足，已跳过：' + a.name, 'warn');
        s.queue.shift();
        continue;
      }
      pay(s, a);
      return { actionId: a.id, progress: 0 };
    }
    return null;
  }

  /* 按权重随机抽一个掉落（钓鱼等「每次完成只出一种」的动作使用）。
     权重按百分比计，合计 100 时必然出一种；不足 100 时兜底给最后一种。 */
  function pickDrop(drops) {
    if (!drops || !drops.length) return null;
    let total = 0;
    for (const d of drops) total += d.weight || 0;
    if (!(total > 0)) return null;
    let r = Math.random() * 100;
    for (const d of drops) {
      r -= (d.weight || 0);
      if (r < 0) return d;
    }
    return drops[drops.length - 1];
  }

  function completeCycle(s, a, quiet) {
    const got = [];
    for (const o of a.outputs) {
      const before = s.inventory[o.item] || 0;
      addItem(s, o.item, o.qty, o.chance);
      const d = (s.inventory[o.item] || 0) - before;
      if (d > 0) got.push(itemDef(o.item).name + '×' + d);
    }
    /* 随机掉落：每次完成按权重抽一种（如钓鱼的鱼种），数量见 drop.qty */
    if (a.drops && a.drops.length) {
      const pick = pickDrop(a.drops);
      if (pick) {
        const qty = pick.qty === undefined ? 1 : pick.qty;
        const before = s.inventory[pick.item] || 0;
        addItem(s, pick.item, qty);
        const d = (s.inventory[pick.item] || 0) - before;
        if (d > 0) got.push(itemDef(pick.item).name + '×' + d);
      }
    }
    addXp(s, a.skill, a.xp);
    s.stats.actions++;
    if (!quiet && got.length) logEvent(s, a.name + '：' + got.join('、'), 'drop');
    const q = s.queue[0];
    if (q) {
      if (q.remaining > 0) q.remaining--;
      if (q.remaining === 0) s.queue.shift();
    }
  }

  /* 推进 dt 毫秒，最多处理 maxIter 个动作 */
  function advance(s, dt, events, maxIter, quiet) {
    let remaining = dt, iter = 0;
    const limit = maxIter || 2000;
    while (remaining > 0 && iter < limit) {
      if (!s.cur) s.cur = beginNext(s);
      if (!s.cur) { s.mode = 'idle'; return; }
      const a = D.actions[s.cur.actionId];
      if (!a) { s.cur = null; continue; }   /* 存档里的旧动作已不存在时直接丢弃，避免崩溃 */
      const t = actionTime(s, a);
      const left = t - s.cur.progress;
      if (left > remaining) {
        s.cur.progress += remaining;
        remaining = 0;
      } else {
        remaining -= left;
        s.cur.progress = 0;
        completeCycle(s, a, quiet);
        if (events) events.push({ type: 'action', action: a.id });
        s.cur = null;
      }
      iter++;
    }
  }

  /* ------------------------------------------------------------------
   * 角色属性（供副本回合制战斗与角色属性面板使用）
   * ------------------------------------------------------------------ */
  function weaponOf(s) {
    const eq = s.equipment.mainHand;
    return eq ? itemDef(eq.id) : null;
  }

  function styleOf(s) {
    const w = weaponOf(s);
    return w && w.style ? w.style : 'melee';
  }

  function gearArmor(s) {
    let armor = 0, eva = 0;
    for (const sl of D.slots) {
      const eq = s.equipment[sl.id];
      if (!eq) continue;
      const it = itemDef(eq.id);
      if (it && it.stats) {
        armor += it.stats.armor || 0;
        eva += it.stats.eva || 0;
      }
    }
    // 强化加成：每级 +6%
    let enhSum = 0;
    for (const sl of D.slots) {
      const eq = s.equipment[sl.id];
      if (eq && eq.enh) enhSum += eq.enh;
    }
    return { armor: Math.round(armor * (1 + enhSum * 0.06)), eva: eva };
  }

  /* 装备提供的耐力：每 1 点耐力 = 10 点生命 */
  function gearStamina(s) {
    let st = 0;
    for (const sl of D.slots) {
      const eq = s.equipment[sl.id];
      if (!eq) continue;
      const it = itemDef(eq.id);
      if (it && it.stats && it.stats.stamina) st += it.stats.stamina;
    }
    return st;
  }
  /* 武器触发效果（如雷霆之怒的自然伤害） */
  function weaponProc(s) {
    const w = weaponOf(s);
    return w && w.stats && w.stats.proc ? w.stats.proc : null;
  }
  /* 技能树加成：没有加载 talent.js 时返回 0 / 空对象 */
  function talentStat(s, key) {
    const T = typeof window !== 'undefined' && window.MWI_TALENT;
    return T ? (T.talentStats(s)[key] || 0) : 0;
  }
  function rollProc(proc, s) {
    if (!proc || Math.random() >= proc.chance) return 0;
    const base = proc.min + Math.floor(Math.random() * (proc.max - proc.min + 1));
    /* 技能树：自然系 + 全能 对武器特效伤害的加成 */
    const T = typeof window !== 'undefined' && window.MWI_TALENT;
    const bonus = (T && s) ? T.damageBonusPct(s, '自然') : 0;
    return Math.round(base * (1 + bonus / 100));
  }

  /* 2026-12-15：战斗属性技能（智力/攻击/防御/近战/远程/魔法）已移除，人物属性只来自装备、强化、药剂与技能树 */
  /* 基础生命 200，装备每点耐力 +80（1 耐力 = 80 生命） */
  function maxHp(s) { return 200 + gearStamina(s) * 80; }
  function maxMp(s) { return Math.round(20 * (1 + talentStat(s, '法力上限') / 100)); }

  function attackInterval(s) {
    const w = weaponOf(s);
    const base = w ? w.speed : 3000;
    const haste = talentStat(s, '急速');
    return Math.max(600, Math.round(base / (1 + haste / 100)));
  }

  function playerDamage(s) {
    const w = weaponOf(s);
    const style = styleOf(s);
    let base = w ? w.stats.dmg : 20;
    const eq = s.equipment.mainHand;
    if (eq && eq.enh) base *= (1 + eq.enh * 0.08);
    let dmgBuff = 0;
    for (const b of s.buffs) dmgBuff += (b.dmg || 0);
    /* 技能树：物理（近战/远程）或法术（魔法武器取六系最高）+ 全能 */
    const T = typeof window !== 'undefined' && window.MWI_TALENT;
    const tBonus = T ? T.styleBonusPct(s, style) : 0;
    return base * (1 + dmgBuff) * (1 + tBonus / 100);
  }

  function mitigation(s) {
    let armorBuff = 0;
    for (const b of s.buffs) armorBuff += (b.armor || 0);
    const armor = (gearArmor(s).armor + (s.armorBonus || 0)) * (1 + armorBuff);
    return armor / (armor + 160);
  }

  /* ------------------------------------------------------------------
   * 主循环
   * ------------------------------------------------------------------ */
  function tick(s, now) {
    now = now || Date.now();
    const dt = now - s.lastTick;
    if (dt <= 0) { s.lastTick = now; return []; }
    s.lastTick = now;
    s.stats.playMs += dt;
    const events = [];

    // buff 过期
    if (s.buffs.length) {
      s.buffs = s.buffs.filter(b => b.until > now);
    }

    /* 副本回合制战斗是独立动作，不影响挂机动作推进（战斗进行中动作照常计时/产出） */
    advance(s, Math.min(dt, 120000), events, 2000);

    if (s._levelUps && s._levelUps.length) {
      for (const l of s._levelUps) {
        const [sk, lv] = l.split(':');
        const def = D.skills.find(x => x.id === sk);
        logEvent(s, (def ? def.name : sk) + ' 升到了 ' + lv + ' 级！', 'level');
      }
      s._levelUps = [];
    }
    return events;
  }

  /* ------------------------------------------------------------------
   * 离线结算
   * ------------------------------------------------------------------ */
  function snapshot(s) {
    return {
      coins: s.coins,
      skills: Object.assign({}, s.skills),
      inventory: Object.assign({}, s.inventory),
      actions: s.stats.actions,
      kills: s.stats.kills
    };
  }

  function diffSummary(before, s) {
    const out = {
      coins: s.coins - before.coins, skills: [], items: [],
      actions: s.stats.actions - (before.actions || 0),
      kills: s.stats.kills - (before.kills || 0)
    };
    for (const k in s.skills) {
      const d = s.skills[k] - (before.skills[k] || 0);
      if (d > 0) out.skills.push({ id: k, xp: d });
    }
    for (const k in s.inventory) {
      const d = s.inventory[k] - (before.inventory[k] || 0);
      if (d !== 0) out.items.push({ id: k, qty: d });
    }
    return out;
  }

  function offline(s, now) {
    now = now || Date.now();
    const elapsed = now - s.lastTick;
    if (elapsed < 60000) { s.lastTick = now; return null; }
    const before = snapshot(s);
    const capped = Math.min(elapsed, OFFLINE_CAP_MS);
    const events = [];
    const wasMode = s.mode;
    s.mode = 'idle';
    advance(s, capped, events, OFFLINE_MAX_ITERS, true);
    s.lastTick = now;
    const summary = diffSummary(before, s);
    summary.elapsed = elapsed;
    summary.capped = capped;
    summary.mode = wasMode;
    /* 离线收益汇成一条掉落日志 */
    const gains = summary.items.filter(x => x.qty > 0)
      .sort((a, b) => b.qty - a.qty)
      .map(x => itemDef(x.id).name + '×' + x.qty);
    if (gains.length) {
      logEvent(s, '离线 ' + fmtDur(capped) + ' 收获：' +
        gains.slice(0, 8).join('、') + (gains.length > 8 ? ' 等 ' + gains.length + ' 种' : ''), 'drop');
    }
    return summary;
  }

  /* ------------------------------------------------------------------
   * 背包操作
   * ------------------------------------------------------------------ */
  function sell(s, itemId, qty) {
    const it = itemDef(itemId);
    if (!it || !removeItem(s, itemId, qty)) return 0;
    const coins = Math.round(it.value * qty);
    s.coins += coins;
    return coins;
  }

  /* 装备需求等级对应的技能：武器看流派（近战/远程/魔法），其余看防御 */
  function equipReqSkill(it) {
    if (it.type === 'weapon') return it.style || 'melee';
    return 'defense';
  }
  /** 能否装备（只看需求等级）；返回 { ok, reason, need, skill } */
  function canEquip(s, itemId) {
    const it = itemDef(itemId);
    if (!it || !it.slot) return { ok: false, reason: '该物品不能装备' };
    const req = it.req || 0;
    if (req > 0) {
      const sk = equipReqSkill(it);
      const have = lvl(s, sk);
      if (have < req) {
        const def = D.skills.find(x => x.id === sk);
        return { ok: false, reason: '需求' + (def ? def.name : sk) + '等级 ' + req + '（当前 ' + have + ' 级）', need: req, skill: sk };
      }
    }
    return { ok: true };
  }

  function equip(s, itemId, slotId) {
    const it = itemDef(itemId);
    if (!it || !it.slot) return false;
    if (count(s, itemId) < 1) return false;
    if (!canEquip(s, itemId).ok) return false;
    /* 同组部位（戒指1/戒指2、饰品1/饰品2）：指定部位优先，其次第一个空位，都满了替换第一个 */
    const sameGroup = D.slots.filter(sl => (sl.key || sl.id) === it.slot);
    const target = sameGroup.find(sl => sl.id === slotId) ||
      sameGroup.find(sl => !s.equipment[sl.id]) || sameGroup[0];
    if (!target) return false;
    const old = s.equipment[target.id];
    removeItem(s, itemId, 1);
    s.equipment[target.id] = { id: itemId, enh: 0 };
    if (old) addItem(s, old.id, 1);
    return true;
  }

  function unequip(s, slotId) {
    const eq = s.equipment[slotId];
    if (!eq) return false;
    addItem(s, eq.id, 1);
    s.equipment[slotId] = null;
    return true;
  }

  function useItem(s, itemId) {
    const it = itemDef(itemId);
    if (!it) return false;
    if (it.type === 'drink') {
      if (count(s, itemId) < 1) return false;
      removeItem(s, itemId, 1);
      s.buffs = s.buffs.filter(b => b.item !== itemId);
      s.buffs.push({ item: itemId, eff: it.buff.eff || 0, dmg: it.buff.dmg || 0, armor: it.buff.armor || 0, until: Date.now() + it.duration });
      return true;
    }
    if (it.type === 'use') {
      if (count(s, itemId) < 1) return false;
      removeItem(s, itemId, 1);
      s.armorBonus = (s.armorBonus || 0) + (it.armor || 0);
      return true;
    }
    return false;
  }

  /* ------------------------------------------------------------------
   * 强化（附魔，功能暂未开放）
   * 2026-12-15 数值正常化：旧炼金「点金 / 转化」已移除
   * ------------------------------------------------------------------ */
  function enhanceCost(s, slotId) {
    const eq = s.equipment[slotId];
    if (!eq) return null;
    const it = itemDef(eq.id);
    const enh = eq.enh || 0;
    const coins = Math.round(60 * Math.pow(1.9, enh));
    return { coins: coins, patch: 1 + Math.floor(enh / 3), level: Math.max(1, enh * 5) };
  }

  function enhance(s, slotId) {
    const sk = D.skills.find(x => x.id === 'enhancing');
    if (!sk || sk.locked) return { error: '附魔功能暂未开放' };
    const eq = s.equipment[slotId];
    if (!eq) return null;
    const cost = enhanceCost(s, slotId);
    if (lvl(s, 'enhancing') < cost.level) return { error: '强化等级不足' };
    if (s.coins < cost.coins) return { error: '金币不足' };
    if (count(s, 'patch_0') < cost.patch) return { error: '护甲片不足' };
    s.coins -= cost.coins;
    removeItem(s, 'patch_0', cost.patch);
    const enh = eq.enh || 0;
    const chance = Math.max(0.15, 0.92 - enh * 0.07);
    addXp(s, 'enhancing', 20 + enh * 12);
    if (Math.random() < chance) {
      eq.enh = enh + 1;
      return { ok: true, enh: eq.enh, chance: chance };
    }
    eq.enh = Math.max(0, enh - 1);
    return { ok: false, enh: eq.enh, chance: chance };
  }

  /* ------------------------------------------------------------------
   * 存档
   * ------------------------------------------------------------------ */
  function save(s, storage) {
    s.lastTick = Date.now();
    s.lastSave = Date.now();
    const raw = JSON.stringify(s);
    try {
      if (storage) storage.setItem(SAVE_KEY, raw);
      else if (typeof localStorage !== 'undefined') localStorage.setItem(SAVE_KEY, raw);
      return true;
    } catch (e) { return false; }
  }

  function load(storage) {
    try {
      const raw = storage ? storage.getItem(SAVE_KEY)
        : (typeof localStorage !== 'undefined' ? localStorage.getItem(SAVE_KEY) : null);
      if (!raw) return null;
      const s = JSON.parse(raw);
      // 兼容性补全
      /* 技能等级：只保留可见的生产技能；已移除的战斗属性（近战/远程/智力/攻击/防御/魔法等）从旧存档中清掉，不再生成 */
      s.skills = (s.skills && typeof s.skills === 'object') ? s.skills : {};
      const STATE_SKILL_IDS = (D.stateSkills || D.skills).map(sk => sk.id);
      Object.keys(s.skills).forEach(id => { if (STATE_SKILL_IDS.indexOf(id) < 0) delete s.skills[id]; });
      (D.stateSkills || D.skills).forEach(sk => { if (!(sk.id in s.skills)) s.skills[sk.id] = 0; });
      D.slots.forEach(sl => { if (!(sl.id in s.equipment)) s.equipment[sl.id] = null; });
      if (!s.talent || typeof s.talent !== 'object') s.talent = {};
      if (typeof s.charXp !== 'number' || !(s.charXp >= 0)) s.charXp = 0;
      if (!s.chat || typeof s.chat !== 'object') s.chat = {};
      CHAT_CHANNELS.forEach(c => { if (!Array.isArray(s.chat[c])) s.chat[c] = []; });
      s.buffs = s.buffs || [];
      s.armorBonus = s.armorBonus || 0;
      if (s.mode === 'battle' || s.mode === 'combat') s.mode = 'idle';
      /* 旧存档里已经删除的遗留物品/动作/装备：读取时直接丢弃 */
      Object.keys(s.inventory || {}).forEach(id => { if (!D.items[id]) delete s.inventory[id]; });
      Object.keys(s.equipment || {}).forEach(sl => { const eq = s.equipment[sl]; if (eq && !D.items[eq.id]) s.equipment[sl] = null; });
      if (s.cur && !D.actions[s.cur.actionId]) s.cur = null;
      s.queue = (s.queue || []).filter(q => D.actions[q.id]);
      delete s.combat;
      s.log = s.log || [];
      s.stats = s.stats || { kills: 0, deaths: 0, actions: 0, playMs: 0 };
      return s;
    } catch (e) { return null; }
  }

  /* ------------------------------------------------------------------
   * 聊天（本地版；为联网预留：发送/接收都走这两个入口）
   * ------------------------------------------------------------------ */
  const CHAT_CHANNELS = ['world', 'party', 'whisper'];
  const CHAT_MAX_LEN = 200;
  const CHAT_KEEP = 200;

  function chatPush(s, channel, from, text) {
    if (CHAT_CHANNELS.indexOf(channel) < 0) return null;
    text = String(text == null ? '' : text).trim();
    if (!text) return null;
    if (text.length > CHAT_MAX_LEN) text = text.slice(0, CHAT_MAX_LEN);
    if (!s.chat || typeof s.chat !== 'object') s.chat = {};
    if (!Array.isArray(s.chat[channel])) s.chat[channel] = [];
    const msg = { t: Date.now(), from: String(from || '玩家').slice(0, 24), text: text };
    s.chat[channel].push(msg);
    if (s.chat[channel].length > CHAT_KEEP) s.chat[channel].splice(0, s.chat[channel].length - CHAT_KEEP);
    return msg;
  }
  /** 本机玩家发言（以后接入网络时由这里发往服务器） */
  function chatSend(s, channel, text) { return chatPush(s, channel, '我', text); }
  /** 收到他人消息（以后接入网络时把服务器推送写进本地记录） */
  function chatReceive(s, channel, from, text) { return chatPush(s, channel, from, text); }

  function reset(storage) {
    try {
      const st = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
      if (st) { st.removeItem(SAVE_KEY); LEGACY_SAVE_KEYS.forEach(k => st.removeItem(k)); }
    } catch (e) { /* ignore */ }
  }

  return {
    SAVE_KEY: SAVE_KEY,
    xpNeeded: xpNeeded,
    levelInfo: levelInfo,
    maxSkillLevel: MAX_SKILL_LEVEL,
    xpTable: XP_TABLE,
    lvl: lvl,
    addXp: addXp,
    addCharXp: addCharXp,
    charLevelInfo: charLevelInfo,
    totalLevel: totalLevel,
    itemDef: itemDef,
    count: count,
    addItem: addItem,
    removeItem: removeItem,
    canPay: canPay,
    newState: newState,
    logEvent: logEvent,
    CHAT_CHANNELS: CHAT_CHANNELS,
    chatSend: chatSend,
    chatReceive: chatReceive,
    efficiency: efficiency,
    actionTime: actionTime,
    enqueue: enqueue,
    clearQueue: clearQueue,
    stopCurrent: stopCurrent,
    moveQueue: moveQueue,
    tick: tick,
    offline: offline,
    sell: sell,
    equip: equip,
    canEquip: canEquip,
    unequip: unequip,
    useItem: useItem,
    enhanceCost: enhanceCost,
    enhance: enhance,
    maxHp: maxHp,
    maxMp: maxMp,
    playerDamage: playerDamage,
    attackInterval: attackInterval,
    gearArmor: gearArmor,
    gearStamina: gearStamina,
    weaponProc: weaponProc,
    rollProc: rollProc,
    talentStat: talentStat,
    mitigation: mitigation,
    weaponOf: weaponOf,
    styleOf: styleOf,
    save: save,
    load: load,
    reset: reset
  };
})();
