/* =========================================================================
 * 副本 · 回合制战斗（怒焰裂谷）
 * 素材与参数约定见 assets/battle/manifest.json：
 *   - 立绘/特效只有静态贴图，攻击与承伤全部用位移/缩放/闪色/抖动/透明度等参数驱动
 *   - 怪物按配置里的 name 区分，立绘路径读 sprite 字段（默认 monster_common.png）
 *   - 特效贴图用 additive（mix-blend-mode: plus-lighter）
 *   - 伤害数字用 640×80 图集，每格 64×80，顺序 0-9
 * ========================================================================= */
(function () {
  'use strict';

  const D = window.MWI_DATA;
  const E = window.MWI_ENGINE;
  const ASSET = 'assets/battle/';

  /* 预加载并解码战斗贴图：页面打开就载入，进副本时不再等待 */
  const PRELOAD_FILES = ['hero.png', 'monster_common.png', 'fx_attack.png', 'fx_damage.png',
    'ui_damage_numbers.png', 'ui_damage_numbers_crit.png', 'ui_healthbar_fill.png',
    'ui_healthbar_frame.png', 'ui_panel_bg.png', 'ui_portrait_frame.png', 'ui_skill_button.png'];
  if (typeof Image === 'function') {
    PRELOAD_FILES.forEach(function (f) {
      try {
        const img = new Image();
        img.src = ASSET + f;
        if (typeof img.decode === 'function') img.decode().catch(function () {});
      } catch (e) { /* ignore */ }
    });
  }

  /* 战斗技能：常驻动作（普通攻击 / 用药）；职业技能来自技能树：在技能树点亮（≥1 点）后
   * 自动出现在战斗界面下方选择条，点选使用。重击 / 防御已移除。 */
  const BASE_SKILLS = [
    { id: 'attack', name: '普通攻击' },
    { id: 'item',   name: '用药' }
  ];

  function talentApi() { return (typeof window !== 'undefined' && window.MWI_TALENT) || null; }

  /* 职业技能效果（按节点说明与成长值换算，纯逻辑可测） */
  function classSkillSpec(node, rank) {
    const tags = node.tags || [];
    const hasDmg = !!node.dmg;
    const isHeal = tags.indexOf('治疗') >= 0;
    const scale = node.scale || 0;
    /* 伤害倍率：普通攻击 100%；职业技能 = 100% + 20% 基础 + 每点 scale% 成长 */
    const dmgMult = hasDmg ? (1.2 + (scale / 100) * rank) : 0;
    /* 治疗：最大生命 10% + 每点 5%；非伤害类技能给护盾：最大生命 12% + 每点 6% */
    const healPct = isHeal ? (0.10 + 0.05 * rank) : 0;
    const shieldPct = (!hasDmg ? (0.12 + 0.06 * rank) : 0);
    const cd = isHeal ? 3 : (hasDmg ? 1 : 2);
    let hint = '';
    if (hasDmg) hint = '伤害 ' + Math.round(dmgMult * 100) + '%';
    if (isHeal) hint += (hint ? ' · ' : '') + '回复 ' + Math.round(healPct * 100) + '%';
    if (shieldPct) hint += (hint ? ' · ' : '') + '护盾 ' + Math.round(shieldPct * 100) + '%';
    hint += ' · 冷却 ' + cd + ' 回合';
    return { dmgMult: dmgMult, healPct: healPct, shieldPct: shieldPct, cd: cd, isHeal: isHeal, hasDmg: hasDmg, hint: hint };
  }

  /* 当前可用的全部战斗技能（常驻 + 技能树已点亮的职业技能，按技能树顺序） */
  function battleSkills(state) {
    const out = BASE_SKILLS.slice();
    const T = talentApi();
    if (!T || !state || !state.talent) return out;
    T.nodes.forEach(function (n) {
      if (n.type !== 'skill') return;
      const r = state.talent[n.id] || 0;
      if (r <= 0) return;
      const sp = classSkillSpec(n, r);
      out.push({ id: n.id, name: n.name, hint: sp.hint, cd: sp.cd, class: n.cls, glyph: n.glyph, spec: sp });
    });
    return out;
  }

  const CRIT_CHANCE = 0.1;
  const CRIT_MULT = 1.5;
  /* 技能树属性（爆击/爆击伤害/吸血/躲闪/格挡/治疗效果等）；未加载 talent.js 时为空对象 */
  function talentStatsOf(state) {
    const T = typeof window !== 'undefined' && window.MWI_TALENT;
    return T ? T.talentStats(state) : {};
  }

  let B = null;     /* 当前战斗状态 */
  let els = null;   /* DOM 引用 */

  function after(ms, fn) { return window.setTimeout(fn, ms); }
  function rand() { return Math.random(); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function skillById(id) {
    const list = battleSkills(B && B.state);
    return list.find(function (s) { return s.id === id; });
  }
  /* 背包里可回血的物品（鱼/治疗药水），按回复量从低到高排序 */
  function healingItems(s) {
    if (!s || !s.inventory) return [];
    const out = [];
    Object.keys(s.inventory).forEach(function (id) {
      const it = E.itemDef(id);
      if (it && it.heal > 0 && s.inventory[id] > 0) out.push({ id: id, heal: it.heal, qty: s.inventory[id] });
    });
    out.sort(function (a, b) { return a.heal - b.heal; });
    return out;
  }
  function pickHeal(s) {
    const list = healingItems(s);
    if (!list.length) return null;
    const missing = B ? Math.max(0, B.hero.maxHp - B.hero.hp) : 0;
    return list.find(function (x) { return x.heal >= missing; }) || list[list.length - 1];
  }
  function healStock(s) {
    return healingItems(s).reduce(function (a, x) { return a + x.qty; }, 0);
  }

  /* ------------------------------------------------------------------
   * 纯逻辑（可单独测试）
   * ------------------------------------------------------------------ */
  function monsterUnit(def) {
    return {
      id: def.id, name: def.name, sprite: def.sprite || 'monster_common.png',
      hp: def.hp, maxHp: def.hp, atk: def.atk, def: def.def || 0
    };
  }

  function makeFight(state, dungeon) {
    const maxHp = Math.round(E.maxHp(state));
    return {
      state: state, dungeon: dungeon, idx: 0, kills: 0, turn: 1,
      hero: { hp: maxHp, maxHp: maxHp, shield: 0 },
      monster: monsterUnit(dungeon.monsters[0]),
      busy: false, over: false, guarding: false,
      cds: {}
    };
  }

  function playerDamage(state, skillId) {
    let mult = 1;
    if (skillId && skillId !== 'attack') {
      const T = talentApi();
      const n = T && T.nodeMap ? T.nodeMap[skillId] : null;
      if (n && n.type === 'skill') {
        const r = (state.talent && state.talent[skillId]) || 0;
        if (r > 0) mult = classSkillSpec(n, r).dmgMult;
      }
    }
    return Math.max(1, Math.round(E.playerDamage(state) * mult));
  }

  function monsterDamage(state, monster, guarding) {
    let dmg = monster.atk * (1 - E.mitigation(state));
    if (guarding) dmg *= 0.5;
    const ts = talentStatsOf(state);
    if (ts['格挡'] > 0) dmg *= (1 - Math.min(0.75, ts['格挡'] / 100));
    return Math.max(1, Math.round(dmg));
  }

  function addXpSplit(state, xp) {
    if (!xp || xp <= 0) return;
    /* 战斗属性技能（近战/远程/智力/攻击/防御/魔法）已移除：副本战斗经验只加到人物等级（每升 1 级获得 1 点技能点） */
    E.addCharXp(state, xp);
  }

  /* ------------------------------------------------------------------
   * 界面模板
   * ------------------------------------------------------------------ */
  function skillsHtml(state) {
    return battleSkills(state).map(function (sk) {
      return '<button class="bt-skill" type="button" data-bt="skill:' + sk.id + '">' +
        '<span class="bt-sk-name">' + esc(sk.name) + '</span></button>';
    }).join('');
  }

  function buildHtml(f) {
    const dg = f.dungeon;
    const mon = f.monster;
    const heroPct = (f.hero.hp / f.hero.maxHp) * 100;
    const monPct = (mon.hp / mon.maxHp) * 100;
    return '' +
      '<div class="bt-bg" style="background-image:url(\'' + esc(dg.image) + '\')"></div>' +
      '<div class="bt-top">' +
        '<div class="bt-title"><span class="bt-dname">' + esc(dg.name) + '</span>' +
        '<span class="bt-wave" data-wave></span></div>' +
        '<button class="bt-leave" type="button" data-bt="leave">离开副本</button>' +
      '</div>' +
      '<div class="bt-stage">' +
        '<div class="bt-unit bt-hero" data-unit="hero">' +
          '<div class="bt-plate">' +
            '<div class="bt-portrait"><div class="bt-face bt-face-hero" data-face="hero" style="background-image:url(\'' + ASSET + 'hero.png\')"></div></div>' +
            '<div class="bt-info">' +
              '<div class="bt-name"><span class="bt-nm">冒险者</span><span class="bt-hpn" data-hpn="hero">' + f.hero.hp + ' / ' + f.hero.maxHp + '</span></div>' +
              '<div class="bt-hpbar"><div class="bt-hpfill" data-hpfill="hero" style="width:' + heroPct.toFixed(1) + '%"></div></div>' +
            '</div>' +
          '</div>' +
          '<div class="bt-sprite-wrap"><img class="bt-sprite" data-sprite="hero" src="' + ASSET + 'hero.png" alt=""></div>' +
        '</div>' +
        '<div class="bt-unit bt-monster" data-unit="monster">' +
          '<div class="bt-plate">' +
            '<div class="bt-portrait"><div class="bt-face" data-face="monster" style="background-image:url(\'' + ASSET + esc(mon.sprite) + '\')"></div></div>' +
            '<div class="bt-info">' +
              '<div class="bt-name"><span class="bt-nm" data-mname>' + esc(mon.name) + '</span><span class="bt-hpn" data-hpn="monster">' + mon.hp + ' / ' + mon.maxHp + '</span></div>' +
              '<div class="bt-hpbar"><div class="bt-hpfill" data-hpfill="monster" style="width:' + monPct.toFixed(1) + '%"></div></div>' +
            '</div>' +
          '</div>' +
          '<div class="bt-sprite-wrap"><img class="bt-sprite" data-sprite="monster" src="' + ASSET + esc(mon.sprite) + '" alt=""></div>' +
        '</div>' +
        '<div class="bt-fx" data-fx="attack"><img src="' + ASSET + 'fx_attack.png" alt=""></div>' +
        '<div class="bt-fx" data-fx="damage"><img src="' + ASSET + 'fx_damage.png" alt=""></div>' +
        '<div class="bt-nums" data-nums></div>' +
      '</div>' +
      '<div class="bt-bottom"><div class="bt-panel">' +
        '<div class="bt-skills" data-skills>' + skillsHtml(f.state) + '</div>' +
        '<div class="bt-side"><div class="bt-turn" data-turn></div><div class="bt-msg" data-msg></div></div>' +
      '</div></div>' +
      '<div class="bt-result hidden" data-result></div>';
  }

  function bindRefs(ov) {
    function q(sel) { return ov.querySelector ? ov.querySelector(sel) : null; }
    const prev = els;
    els = {
      ov: ov,
      units: { hero: q('[data-unit="hero"]'), monster: q('[data-unit="monster"]') },
      sprites: { hero: q('[data-sprite="hero"]'), monster: q('[data-sprite="monster"]') },
      faces: { monster: q('[data-face="monster"]') },
      fills: { hero: q('[data-hpfill="hero"]'), monster: q('[data-hpfill="monster"]') },
      hpn: { hero: q('[data-hpn="hero"]'), monster: q('[data-hpn="monster"]') },
      mname: q('[data-mname]'),
      wave: q('[data-wave]'),
      turn: q('[data-turn]'),
      msg: q('[data-msg]'),
      nums: q('[data-nums]'),
      fx: { attack: q('[data-fx="attack"]'), damage: q('[data-fx="damage"]') },
      result: q('[data-result]'),
      skills: {}
    };
    battleSkills(B && B.state).forEach(function (sk) {
      els.skills[sk.id] = {
        btn: q('[data-bt="skill:' + sk.id + '"]')
      };
    });
    if (prev && prev.isTest) els.isTest = true;
  }

  /* ------------------------------------------------------------------
   * 表现（动画/特效/数字）
   * ------------------------------------------------------------------ */
  function lunge(unit) {
    if (!els || !els.units[unit]) return;
    const u = els.units[unit];
    u.classList.remove('lunge');
    void u.offsetWidth;
    u.classList.add('lunge');
    after(460, function () { u.classList.remove('lunge'); });
  }

  function hit(unit) {
    if (!els || !els.units[unit]) return;
    const u = els.units[unit];
    u.classList.remove('hit');
    void u.offsetWidth;
    u.classList.add('hit');
    after(270, function () { u.classList.remove('hit'); });
  }

  function fx(kind, target, flip) {
    if (!els || !els.fx[kind]) return;
    const node = els.fx[kind];
    node.style.left = target === 'hero' ? '21%' : '79%';
    node.style.top = '50%';
    node.classList.toggle('flip', !!flip);
    node.classList.remove('play');
    void node.offsetWidth;
    node.classList.add('play');
    after(kind === 'attack' ? 240 : 290, function () { node.classList.remove('play'); });
  }

  function showNumber(target, value, crit, slot) {
    if (!els || !els.nums || !document.createElement) return;
    const atlas = ASSET + (crit ? 'ui_damage_numbers_crit.png' : 'ui_damage_numbers.png');
    const s = crit ? 0.68 : 0.48;
    const cw = Math.round(64 * s), ch = Math.round(80 * s);
    const node = document.createElement('div');
    node.className = 'bt-num' + (crit ? ' crit' : '');
    node.style.left = target === 'hero' ? '21%' : '79%';
    node.style.top = target === 'hero' ? '27%' : '27%';
    if (slot) {
      node.style.marginLeft = (slot % 2 ? -46 : 46) + 'px';
      node.style.marginTop = (28 + Math.floor(slot / 2) * 22) + 'px';
    }
    node.innerHTML = String(value).split('').map(function (d) {
      return '<span style="width:' + cw + 'px;height:' + ch + 'px;background-image:url(\'' + atlas + '\');background-size:' +
        (640 * s) + 'px ' + (80 * s) + 'px;background-position:' + (-d * 64 * s) + 'px 0"></span>';
    }).join('');
    els.nums.appendChild(node);
    after(640, function () { if (node.parentNode) node.parentNode.removeChild(node); });
  }

  /* ------------------------------------------------------------------
   * 刷新
   * ------------------------------------------------------------------ */
  function updateWave() {
    if (els && els.wave) els.wave.textContent = '第 ' + (B.idx + 1) + ' / ' + B.dungeon.monsters.length + ' 波';
  }
  function updateTurn() {
    if (els && els.turn) els.turn.textContent = '第 ' + B.turn + ' 回合';
  }
  function updateHp(who) {
    if (!els) return;
    const unit = who === 'hero' ? B.hero : B.monster;
    const pct = unit.maxHp > 0 ? Math.max(0, Math.min(100, (unit.hp / unit.maxHp) * 100)) : 0;
    if (els.fills[who]) els.fills[who].style.width = pct.toFixed(1) + '%';
    if (els.hpn[who]) els.hpn[who].textContent = Math.max(0, Math.round(unit.hp)) + ' / ' + unit.maxHp;
  }
  function updateButtons() {
    if (!els) return;
    battleSkills(B && B.state).forEach(function (sk) {
      const ref = els.skills[sk.id];
      if (!ref) return;
      const cd = (B && B.cds[sk.id]) || 0;
      const disabled = !B || B.busy || B.over || cd > 0;
      if (ref.btn) {
        ref.btn.disabled = !!disabled;
        if (ref.btn.classList) ref.btn.classList.toggle('cooling', cd > 0);
      }
    });
  }
  function updateAll() {
    updateWave(); updateTurn(); updateHp('hero'); updateHp('monster'); updateButtons();
  }
  function msg(t) { if (els && els.msg) els.msg.textContent = t; }

  /* ------------------------------------------------------------------
   * 战斗流程
   * ------------------------------------------------------------------ */
  function endTurn() {
    if (!B || B.over) return;
    B.turn++;
    for (const k in (B.cds || {})) if (B.cds[k] > 0) B.cds[k]--;
    B.guarding = false;
    B.busy = false;
    updateTurn();
    updateButtons();
  }

  function startMonster(def) {
    B.monster = monsterUnit(def);
    if (els) {
      if (els.sprites.monster) els.sprites.monster.src = ASSET + B.monster.sprite;
      if (els.faces.monster) els.faces.monster.style.backgroundImage = 'url(' + ASSET + B.monster.sprite + ')';
      if (els.mname) els.mname.textContent = B.monster.name;
      if (els.units.monster) els.units.monster.classList.remove('dead');
      updateHp('monster');
    }
    updateWave();
    msg('遭遇 ' + B.monster.name + '！');
  }

  function grantKill(def) {
    const s = B.state;
    addXpSplit(s, def.xp || 0);
    const got = [];
    (def.drops || []).forEach(function (d) {
      if (rand() < d.chance) {
        const q = d.min + Math.floor(rand() * (d.max - d.min + 1));
        if (E.addItem(s, d.item, q)) got.push(E.itemDef(d.item).name + '×' + q);
      }
    });
    const coins = def.coin || 0;
    s.coins += coins;
    s.stats.kills++;
    E.logEvent(s, '击败 ' + def.name + '，金币 +' + coins + (got.length ? '，战利品 ' + got.join('、') : ''), 'combat');
    E.logEvent(s, '击败 ' + def.name + ' 掉落：' + (got.length ? got.join('、') + '，' : '') + '金币 +' + coins, 'drop');
    if (got.length) msg('击败 ' + def.name + '：' + got.join('、') + '，金币 +' + coins);
    else msg('击败 ' + def.name + '：金币 +' + coins);
  }

  function monsterDead() {
    if (!B || B.over) return;
    const def = B.dungeon.monsters[B.idx];
    if (els && els.units.monster) els.units.monster.classList.add('dead');
    grantKill(def);
    B.kills++;
    after(700, function () {
      if (!B || B.over) return;
      if (B.idx + 1 >= B.dungeon.monsters.length) { victory(); return; }
      /* 每击败一波，回复 25% 生命（数值正常化后加入的波间恢复） */
      const heal = Math.round(B.hero.maxHp * 0.25);
      if (heal > 0) {
        B.hero.hp = Math.min(B.hero.maxHp, B.hero.hp + heal);
        updateHp('hero');
      }
      B.idx++;
      startMonster(B.dungeon.monsters[B.idx]);
      endTurn();
    });
  }

  function monsterTurn() {
    if (!B || B.over) return;
    lunge('monster');
    after(120, function () {
      if (!B || B.over) return;
      const ts = talentStatsOf(B.state);
      if (rand() < Math.min(0.75, (ts['躲闪'] || 0) / 100)) {
        fx('attack', 'hero', true);
        msg(B.monster.name + ' 的攻击被你闪避了');
        after(650, endTurn);
        return;
      }
      const dmg0 = monsterDamage(B.state, B.monster, B.guarding);
      /* 技能护盾优先吸收伤害 */
      let dmg = dmg0, absorbed = 0;
      if (B.hero.shield > 0 && dmg > 0) {
        absorbed = Math.min(B.hero.shield, dmg);
        B.hero.shield -= absorbed;
        dmg -= absorbed;
      }
      B.hero.hp = Math.max(0, B.hero.hp - dmg);
      hit('hero');
      fx('attack', 'hero', true);
      fx('damage', 'hero', false);
      if (dmg > 0) showNumber('hero', dmg, false);
      updateHp('hero');
      if (absorbed > 0 && dmg === 0) msg(B.monster.name + ' 的攻击被护盾完全吸收（' + absorbed + ' 点）');
      else msg(B.monster.name + ' 攻击了你，造成 ' + dmg + ' 点伤害' + (absorbed > 0 ? '（护盾吸收 ' + absorbed + ' 点）' : ''));
      if (B.hero.hp <= 0) after(360, heroDead);
      else after(650, endTurn);
    });
  }

  function heroDead() {
    if (!B || B.over) return;
    B.over = true;
    if (els && els.units.hero) els.units.hero.classList.add('dead');
    B.state.stats.deaths++;
    E.logEvent(B.state, '副本「' + B.dungeon.name + '」挑战失败，倒在了 ' + B.monster.name + ' 面前。', 'warn');
    updateButtons();
    after(700, function () { if (B) showResult(false); });
  }

  function victory() {
    if (!B || B.over) return;
    B.over = true;
    const bonus = B.dungeon.clearBonus || { coin: 0, xp: 0 };
    addXpSplit(B.state, bonus.xp || 0);
    if (bonus.coin) B.state.coins += bonus.coin;
    E.logEvent(B.state, '通关副本「' + B.dungeon.name + '」，金币 +' + (bonus.coin || 0) + '，战斗经验 +' + (bonus.xp || 0), 'combat');
    updateButtons();
    showResult(true, bonus);
  }

  function showResult(win, bonus) {
    if (!els || !els.result) return;
    const text = win
      ? '击败全部 ' + B.dungeon.monsters.length + ' 波守卫<br>通关奖励：金币 +' + ((bonus && bonus.coin) || 0) + '，战斗经验 +' + ((bonus && bonus.xp) || 0)
      : '倒在了第 ' + (B.idx + 1) + ' / ' + B.dungeon.monsters.length + ' 波「' + B.monster.name + '」面前';
    els.result.innerHTML = '<div class="bt-result-card">' +
      '<div class="bt-result-title' + (win ? '' : ' fail') + '">' + (win ? '通关！' : '战斗失败') + '</div>' +
      '<div class="bt-result-text">' + text + '</div>' +
      '<div class="bt-result-btns">' +
        '<button type="button" data-bt="retry">' + (win ? '再次挑战' : '重新挑战') + '</button>' +
        '<button type="button" data-bt="leave">离开副本</button>' +
      '</div></div>';
    els.result.classList.remove('hidden');
  }

  function useSkill(id) {
    if (!B || B.busy || B.over) return;
    const sk = skillById(id);
    if (!sk) return;
    if ((B.cds[id] || 0) > 0) return;
    B.busy = true;
    updateButtons();
    if (sk.cd) B.cds[id] = sk.cd + 1;   /* 回合结束时 -1，等于冷却 cd 个回合 */

    if (id === 'item') {
      const pick = pickHeal(B.state);
      if (!pick) {
        B.busy = false;
        updateButtons();
        msg('背包里没有可用的治疗物品');
        return;
      }
      E.removeItem(B.state, pick.id, 1);
      B.hero.hp = Math.min(B.hero.maxHp, B.hero.hp + pick.heal);
      updateHp('hero');
      msg('使用了「' + E.itemDef(pick.id).name + '」，恢复 ' + pick.heal + ' 点生命');
      after(360, monsterTurn);
      return;
    }

    if (id === 'attack') {
      doHeroStrike(sk, '');
      return;
    }

    /* 职业技能：技能树点亮后出现在下方选择条 */
    const spec = sk.spec || { dmgMult: 0, healPct: 0, shieldPct: 0, hasDmg: false, hint: '' };
    const gts = talentStatsOf(B.state);
    let note = '';
    if (spec.shieldPct > 0) {
      const sh = Math.max(1, Math.round(B.hero.maxHp * spec.shieldPct));
      B.hero.shield = (B.hero.shield || 0) + sh;
      note += '获得 ' + sh + ' 点护盾；';
    }
    if (spec.healPct > 0) {
      const heal = Math.max(1, Math.round(B.hero.maxHp * spec.healPct * (1 + (gts['治疗效果'] || 0) / 100)));
      B.hero.hp = Math.min(B.hero.maxHp, B.hero.hp + heal);
      updateHp('hero');
      note += '回复 ' + heal + ' 点生命；';
    }
    if (spec.hasDmg) {
      doHeroStrike(sk, note ? note + ' ' : '');
      return;
    }
    msg('你使用了「' + sk.name + '」' + (note ? '，' + note.replace(/；$/, '') : ''));
    after(360, monsterTurn);
  }

  function doHeroStrike(sk, note) {
    lunge('hero');
    after(120, function () {
      if (!B || B.over) return;
      const ts = talentStatsOf(B.state);
      const crit = rand() < Math.min(0.75, CRIT_CHANCE + (ts['爆击'] || 0) / 100);
      let dmg = playerDamage(B.state, sk.id);
      if (crit) dmg = Math.round(dmg * (CRIT_MULT + (ts['爆击伤害'] || 0) / 100));
      /* 武器触发效果：雷霆之怒 30% 概率追加 100–200 自然伤害 */
      const proc = E.rollProc(E.weaponProc(B.state), B.state);
      B.monster.hp = Math.max(0, B.monster.hp - dmg - proc);
      hit('monster');
      fx('attack', 'monster', false);
      fx('damage', 'monster', false);
      showNumber('monster', dmg, crit);
      if (proc > 0) showNumber('monster', proc, false, 1);
      updateHp('monster');
      msg((note || '') + (crit ? '暴击！' : '') + '对 ' + B.monster.name + ' 造成 ' + dmg + ' 点伤害' +
        (proc > 0 ? '，并触发自然伤害 ' + proc + ' 点！' : ''));
      /* 技能树：吸血 */
      const leech = ts['吸血'] || 0;
      if (leech > 0 && B.hero.hp > 0) {
        const heal = Math.floor((dmg + proc) * leech / 100);
        if (heal > 0) {
          B.hero.hp = Math.min(B.hero.maxHp, B.hero.hp + heal);
          updateHp('hero');
        }
      }
      if (B.monster.hp <= 0) after(320, monsterDead);
      else after(650, monsterTurn);
    });
  }

  /* ------------------------------------------------------------------
   * 打开 / 关闭 / 重来
   * ------------------------------------------------------------------ */
  function onOverlayClick(e) {
    const t = e && e.target && e.target.closest ? e.target.closest('[data-bt]') : null;
    if (!t) return;
    const act = (t.dataset && t.dataset.bt) || (t.getAttribute && t.getAttribute('data-bt'));
    if (act === 'leave') { close(); return; }
    if (act === 'retry') { restart(); return; }
    if (act && act.indexOf('skill:') === 0) useSkill(act.slice(6));
  }

  function open(dungeonId, state) {
    const dg = (D.dungeons || []).find(function (d) { return d.id === dungeonId; });
    if (!dg || !state || !dg.monsters || !dg.monsters.length) return false;
    const ov = document.getElementById('battleOverlay');
    if (!ov) return false;
    if (B) close(true);
    if (!ov._btBound) {
      ov._btBound = true;
      ov.addEventListener('click', onOverlayClick);
    }
    const t0 = (window.performance && window.performance.now) ? window.performance.now() : 0;
    state.mode = 'battle';
    state.lastTick = Date.now();
    /* 进入副本时预载本副本所有首领立绘，切波不再等图 */
    if (typeof Image === 'function' && dg.monsters) {
      dg.monsters.forEach(function (m) {
        try {
          const im = new Image();
          im.src = ASSET + m.sprite;
          if (typeof im.decode === 'function') im.decode().catch(function () {});
        } catch (e) { /* ignore */ }
      });
    }
    B = makeFight(state, dg);
    els = null;
    ov.innerHTML = buildHtml(B);
    bindRefs(ov);
    ov.classList.remove('hidden');
    updateAll();
    msg('遭遇 ' + B.monster.name + '！');
    /* 性能诊断：F12 Console 里看 [battle] 耗时，定位加载慢在哪一步 */
    if (t0 && typeof console !== 'undefined' && console.info) {
      const p = (window.performance && window.performance.now) ? window.performance : null;
      console.info('[battle] 打开画面耗时 ' + Math.round((p ? p.now() : 0) - t0) + 'ms（' + B.monster.name + '）');
      const first = B.monster.sprite || dg.monsters[0].sprite;
      if (typeof Image === 'function') {
        try {
          const probe = new Image();
          probe.src = ASSET + first;
          const done = function () {
            console.info('[battle] 首领立绘就绪 +' + Math.round((p ? p.now() : 0) - t0) + 'ms（' + first + '）');
          };
          if (typeof probe.decode === 'function') probe.decode().then(done, done);
          else { probe.onload = done; probe.onerror = done; }
        } catch (e) { /* ignore */ }
      }
    }
    return true;
  }

  function restart() {
    if (!B) return;
    const state = B.state, dg = B.dungeon;
    const maxHp = Math.round(E.maxHp(state));
    B.idx = 0; B.kills = 0; B.turn = 1;
    B.busy = false; B.over = false; B.guarding = false;
    B.hero.hp = maxHp; B.hero.maxHp = maxHp; B.hero.shield = 0;
    B.cds = {};
    B.monster = monsterUnit(dg.monsters[0]);
    if (els && els.ov) {
      els.ov.innerHTML = buildHtml(B);
      bindRefs(els.ov);
    }
    updateAll();
    msg('遭遇 ' + B.monster.name + '！');
  }

  function close(silent) {
    const state = B && B.state;
    if (els && els.ov) {
      els.ov.classList.add('hidden');
      els.ov.innerHTML = '';
    }
    B = null;
    els = null;
    if (state) {
      state.mode = 'idle';
      state.lastTick = Date.now();
      if (!silent) {
        try { if (window.MWI_UI && window.MWI_UI.renderAll) window.MWI_UI.renderAll(); } catch (e) { /* ignore */ }
        try { if (E && E.save) E.save(state); } catch (e2) { /* ignore */ }
      }
    }
  }

  window.MWI_BATTLE = {
    open: open,
    close: function () { close(); },
    restart: restart,
    useSkill: useSkill,
    isActive: function () { return !!B; },
    getFight: function () { return B; },
    SKILLS: BASE_SKILLS,
    battleSkills: battleSkills,
    classSkillSpec: classSkillSpec,
    _logic: {
      makeFight: makeFight,
      monsterUnit: monsterUnit,
      playerDamage: playerDamage,
      monsterDamage: monsterDamage,
      addXpSplit: addXpSplit,
      healingItems: healingItems,
      pickHeal: pickHeal
    }
  };
})();
