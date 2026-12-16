/* =========================================================================
 * 银河奶牛放置 · 离线复刻  ——  数据层
 * 所有数值集中在 window.MWI_DATA 中，方便单独替换/平衡。
 * 游戏系统结构参照 Milky Way Idle：10 个可见生产技能 + 副本导航入口（隐藏的战斗属性技能已移除）。
 * ========================================================================= */
window.MWI_DATA = (function () {
  'use strict';

  /* ------------------------------------------------------------------
   * 技能
   * ------------------------------------------------------------------ */
  /* 左侧列表顺序 = 拍卖行 / 任务（导航按钮）+ 下面这 10 项可见技能
     （2026-12-11 重构：只改名称与顺序，技能 id 保持不变以兼容存档。
      2026-12-15：隐藏的 6 个战斗属性（近战/远程/智力/攻击/防御/魔法）已彻底移除，不再生成等级。） */
  const skills = [
    { id: 'foraging',       name: '采药', group: 'gathering',  icon: 'assets/icons/list/herb.png', desc: '采集草药。' },
    { id: 'woodcutting',    name: '采矿', group: 'gathering',  icon: 'assets/icons/mining.png', desc: '开采各种矿石。' },
    { id: 'milking',        name: '剥皮', group: 'gathering',  icon: 'assets/icons/list/skin.png', desc: '剥取兽皮，用于制作护甲片。' },
    { id: 'cheesesmithing', name: '钓鱼', group: 'gathering',  icon: 'assets/icons/list/fishing.png', desc: '按地区垂钓，不同地区出产不同的鱼。' },
    { id: 'alchemy',        name: '炼金', group: 'chance',     icon: 'assets/icons/list/alchemy.png', desc: '把草药炼制成药水。' },
    { id: 'crafting',       name: '锻造', group: 'processing', icon: 'assets/icons/list/forge.png', desc: '把矿石熔炼成金属锭。' },
    { id: 'brewing',        name: '制皮', group: 'processing', icon: 'assets/icons/list/leather.png', desc: '把野兽皮加工成护甲片。' },
    { id: 'tailoring',      name: '裁缝', group: 'processing', icon: 'assets/icons/list/tailor.png', desc: '把布料织成布卷。' },
    { id: 'enhancing',      name: '附魔', group: 'chance',     icon: 'assets/icons/list/enchant.png', desc: '功能暂未开放。', locked: true },
    { id: 'cooking',        name: '烹饪', group: 'culinary',   icon: 'assets/icons/list/cooking.png', desc: '功能暂未开放。', locked: true },
    /* 副本 = 战斗入口（原「耐力」那一栏）；显示在左侧导航「任务」下方，不在技能列表里 */
    { id: 'stamina',     name: '副本', group: 'combat', icon: 'assets/icons/list/dungeon.png', desc: '进入副本刷怪，挑战各区域的怪物。', navOnly: true },
    /* 隐藏的战斗属性（智力/攻击/防御/近战/远程/魔法）已于 2026-12-15 彻底移除，不再在初始存档里生成等级 */
  ];

  const stateSkills = skills.filter(s => s.group !== 'combat');
  const combatSkills = skills.filter(s => s.group === 'combat');

  /* ------------------------------------------------------------------
   * 装备部位
   * ------------------------------------------------------------------ */
  const slots = [
    { id: 'mainHand',       name: '主手',     accepts: ['weapon'] },
    { id: 'offHand',        name: '副手',     accepts: ['weapon', 'armor'] },
    { id: 'head',           name: '头部',     accepts: ['armor'] },
    { id: 'neck',           name: '颈部',     accepts: ['armor'] },
    { id: 'shoulder',       name: '肩部',     accepts: ['armor'] },
    { id: 'back',           name: '披风',     accepts: ['armor'] },
    { id: 'body',           name: '身体',     accepts: ['armor'] },
    { id: 'wrist',          name: '手腕',     accepts: ['armor'] },
    { id: 'hands',          name: '手',       accepts: ['armor'] },
    { id: 'waist',          name: '腰带',     accepts: ['armor'] },
    { id: 'legs',           name: '腿部',     accepts: ['armor'] },
    { id: 'feet',           name: '脚部',     accepts: ['armor'] },
    { id: 'finger',         name: '戒指1',    accepts: ['armor'], key: 'finger' },
    { id: 'finger2',        name: '戒指2',    accepts: ['armor'], key: 'finger' },
    { id: 'trinket',        name: '饰品1',    accepts: ['armor'], key: 'trinket' },
    { id: 'trinket2',       name: '饰品2',    accepts: ['armor'], key: 'trinket' },
    { id: 'relic',          name: '圣物',     accepts: ['armor'] },
    { id: 'shirt',          name: '衬衫',     accepts: ['armor'] },
    { id: 'bag',            name: '背包',     accepts: ['armor'] },
    { id: 'ammo',           name: '弹药',     accepts: ['armor'] },
  ];

  /* ------------------------------------------------------------------
   * 物品
   * ------------------------------------------------------------------ */
  const items = {};
  function def(id, name, opts) {
    const it = Object.assign({
      id: id, name: name, type: 'material', tier: 0, value: 5,
      stackable: true, desc: ''
    }, opts || {});
    items[id] = it;
    return it;
  }

  /* 价值：每提高一档约 ×3 */
  const val = t => Math.round(5 * Math.pow(3.1, t));
  /* ---------------- 采集材料 ---------------- */
  const LOG    = ['铜矿', '铁矿', '金矿', '秘银矿', '真银矿', '瑟银矿', '石之心'];
  const ORE_IMG = [
    'assets/ores/01-copper.png', 'assets/ores/02-iron.png', 'assets/ores/03-gold.png',
    'assets/ores/04-mithril.png', 'assets/ores/05-truesilver.png', 'assets/ores/06-thorium.png',
    'assets/ores/07-heartofstone.png'
  ];
  const LUMBER = ['铜锭', '铁锭', '金锭', '秘银锭', '真银锭', '瑟银锭', '石心锭'];
  /* 锻造·熔炼：图标在 assets/smelt/，动作名与「熔炼」文件夹里的图片文件名一一对应 */
  const SMELT_IMG = [
    'assets/smelt/01-copper.png', 'assets/smelt/02-iron.png', 'assets/smelt/03-gold.png',
    'assets/smelt/04-mithril.png', 'assets/smelt/05-truesilver.png', 'assets/smelt/06-thorium.png',
    'assets/smelt/07-heartofstone.png'
  ];
  const SMELT_NAME = ['熔炼铜锭', '熔炼铁锭', '熔炼金锭', '熔炼秘银锭', '熔炼真银锭', '熔炼瑟银锭', '熔炼石之心'];
  /* 裁缝：6 种布卷（图标 assets/tailor/，动作名与「裁缝」文件夹图片名一致） */
  const BOLT_IMG = [
    'assets/tailor/01-linen.png', 'assets/tailor/02-wool.png', 'assets/tailor/03-silk.png',
    'assets/tailor/04-mageweave.png', 'assets/tailor/05-runecloth.png', 'assets/tailor/06-mooncloth.png'
  ];
  const BOLT_NAME = ['亚麻布卷', '毛布卷', '丝绸卷', '魔纹布卷', '符文布卷', '月布'];
  /* 布料（后期战斗掉落，图标在 assets/cloth/）：2 份布料织 1 卷，月布要五种各 10 份 */
  const CLOTH = ['亚麻', '毛料', '丝绸', '魔纹布', '符文布'];
  const CLOTH_IMG = [
    'assets/cloth/01-linen.png', 'assets/cloth/02-wool.png', 'assets/cloth/03-silk.png',
    'assets/cloth/04-mageweave.png', 'assets/cloth/05-runecloth.png'
  ];
  const HERB   = ['银叶草', '野钢花', '枯叶草', '盲目草', '太阳草', '冰盖草', '黑莲花'];
  const HERB_IMG = [
    'assets/herbs/01-silverleaf.png', 'assets/herbs/02-steelbloom.png', 'assets/herbs/03-fadeleaf.png',
    'assets/herbs/04-blindweed.png', 'assets/herbs/05-sungrass.png', 'assets/herbs/06-icecap.png',
    'assets/herbs/07-blacklotus.png'
  ];
  const SKIN   = ['轻皮', '中皮', '重皮', '厚皮', '硬甲皮', '魔暴龙皮', '黑龙鳞片'];
  const SKIN_IMG = [
    'assets/skins/01-light.png', 'assets/skins/02-medium.png', 'assets/skins/03-heavy.png',
    'assets/skins/04-thick.png', 'assets/skins/05-rugged.png', 'assets/skins/06-devilsaur.png',
    'assets/skins/07-blackscale.png'
  ];
  const POTION_IMG = {
    '0101': 'assets/potions/0101-minor-mana.png',   '0102': 'assets/potions/0102-minor-healing.png',
    '0201': 'assets/potions/0201-lesser-mana.png',  '0202': 'assets/potions/0202-lesser-healing.png',
    '0301': 'assets/potions/0301-greater-mana.png', '0302': 'assets/potions/0302-greater-healing.png',
    '0401': 'assets/potions/0401-elixir-mongoose.png', '0402': 'assets/potions/0402-elixir-spellpower.png',
    '0403': 'assets/potions/0403-elixir-defense.png'
  };

  for (let t = 0; t < 7; t++) def('log_' + t, LOG[t],     { tier: t, value: val(t), icon: ORE_IMG[t], desc: '采矿获得的矿石。' });
  for (let t = 0; t < 7; t++) def('lumber_' + t, LUMBER[t], { tier: t, value: val(t) * 1.3 | 0, icon: SMELT_IMG[t], desc: '熔炼矿石得到的金属锭。' });
  for (let t = 0; t < 5; t++) def('cloth_' + t, CLOTH[t], { tier: t, value: val(t) * 1.1 | 0, icon: CLOTH_IMG[t], desc: '用来织布卷的布料，后期怪物掉落。' });
  for (let t = 0; t < 6; t++) def('bolt_' + t, BOLT_NAME[t], { tier: t, value: val(t) * 1.4 | 0, icon: BOLT_IMG[t], desc: '裁缝用的布卷。' });
  for (let t = 0; t < 7; t++) def('herb_' + t, HERB[t],  { tier: t, value: val(t) * 1.2 | 0, icon: HERB_IMG[t], desc: '采药获得的草药。' });
  for (let t = 0; t < 7; t++) def('skin_' + t, SKIN[t],  { tier: t, value: val(t) * 1.15 | 0, icon: SKIN_IMG[t], desc: '剥皮获得的皮革。' });
  /* 制皮：护甲片（轻皮 → 护甲片，使用后永久 +5 护甲） */
  def('patch_0', '护甲片', { type: 'use', tier: 0, value: val(0) * 2, stackable: true, armor: 5, icon: 'assets/leather/01-armor-patch.png', desc: '皮革做的护甲片。使用后永久护甲 +5，可叠加。' });
  /* ---------------- 鱼（钓鱼产出，2026-12-11 按地区重做） ---------------- */
  const FISH = [
    ['fish_tasty',      '美味小鱼', 0],
    ['fish_mud',        '长嘴泥鳅', 0],
    ['fish_rainbow',    '彩鳍鱼',   0],
    ['fish_firefin',    '火鳞鳝鱼', 1],
    ['fish_salmon',     '鲑鱼',     2],
    ['fish_whisker',    '刺须鲶鱼', 2],
    ['fish_rat',        '大鼠尾鱼', 3],
    ['fish_slick',      '滑皮鲭鱼', 4],
    ['fish_redwhisker', '红须鲶鱼', 4],
    ['fish_nightfin',   '夜鳞鲷鱼', 5],
    ['fish_summer',     '夏日鲈鱼', 5],
    ['fish_redgill',    '红鳃鱼',   5],
    ['fish_stone',      '石鳞鳗',   6],
    ['fish_jelly',      '寒冰水母', 6],
    ['fish_sunscale',   '阳鳞鲑鱼', 6],
    ['fish_winter',     '冬鱿鱼',   6],
    ['fish_icecrystal', '冰晶鱼',   6]
  ];
  FISH.forEach(function (f) {
    const t = f[2];
    const heal = 120 + t * 180;
    def(f[0], f[1], {
      type: 'food', tier: t,
      value: (f[0] === 'fish_stone' ? val(t) * 4 : val(t)) | 0,
      heal: heal, icon: 'assets/fishing/fish/' + f[0] + '.png',
      desc: '钓鱼获得的鱼。可在战斗中使用恢复 ' + heal + ' 生命。'
    });
  });

  /* ---------------- 炼金药水 ---------------- */
  def('p_0101', '初级法力药水', { type: 'drink', tier: 0, value: 70,  icon: POTION_IMG['0101'], buff: { eff: 0.05, dmg: 0 }, duration: 10 * 60e3, desc: '10 分钟：技能效率 +5%。' });
  def('p_0102', '初级治疗药水', { type: 'food',  tier: 0, value: 60,  icon: POTION_IMG['0102'], heal: 320,  desc: '恢复 320 生命。' });
  def('p_0201', '中级法力药水', { type: 'drink', tier: 1, value: 220, icon: POTION_IMG['0201'], buff: { eff: 0.08, dmg: 0 }, duration: 12 * 60e3, desc: '12 分钟：技能效率 +8%。' });
  def('p_0202', '中级治疗药水', { type: 'food',  tier: 1, value: 180, icon: POTION_IMG['0202'], heal: 880, desc: '恢复 880 生命。' });
  def('p_0301', '高级法力药水', { type: 'drink', tier: 2, value: 620, icon: POTION_IMG['0301'], buff: { eff: 0.12, dmg: 0 }, duration: 15 * 60e3, desc: '15 分钟：技能效率 +12%。' });
  def('p_0302', '高级治疗药水', { type: 'food',  tier: 2, value: 520, icon: POTION_IMG['0302'], heal: 2080, desc: '恢复 2080 生命。' });
  def('p_0401', '猫鼬药剂',     { type: 'drink', tier: 3, value: 1500, icon: POTION_IMG['0401'], buff: { eff: 0, dmg: 0.10 }, duration: 15 * 60e3, desc: '15 分钟：战斗伤害 +10%。' });
  def('p_0402', '法能药剂',     { type: 'drink', tier: 3, value: 1500, icon: POTION_IMG['0402'], buff: { eff: 0.15, dmg: 0 }, duration: 15 * 60e3, desc: '15 分钟：技能效率 +15%。' });
  def('p_0403', '防御药剂',     { type: 'drink', tier: 3, value: 1500, icon: POTION_IMG['0403'], buff: { armor: 0.15 }, duration: 15 * 60e3, desc: '15 分钟：护甲 +15%。' });

  /* ---------------- 传说武器：雷霆之怒，逐风者的祝福之剑 ---------------- */
  def('w_thunderfury', '雷霆之怒，逐风者的祝福之剑', {
    type: 'weapon', tier: 7, value: 100000,
    slot: 'mainHand', style: 'melee', speed: 2600,
    icon: 'assets/weapons/thunderfury.png',
    stats: { dmg: 200, stamina: 20, proc: { chance: 0.3, min: 100, max: 200 } },
    desc: '单手剑，攻击伤害 +200，耐力 +20（1 耐力 = 80 点生命），攻击时有 30% 概率造成 100–200 点自然伤害。'
  });

  /* ------------------------------------------------------------------
   * 动作
   * ------------------------------------------------------------------ */
  const actions = {};
  const actionList = [];
  function act(a) {
    a.inputs = a.inputs || [];
    a.outputs = a.outputs || [];
    actions[a.id] = a;
    actionList.push(a);
    return a;
  }

  /* 采集档位：等级 / 耗时 / 经验 */
  const G_TIER = [
    { lv: 1,  time: 3000,  xp: 6 },
    { lv: 10, time: 4200,  xp: 15 },
    { lv: 20, time: 5600,  xp: 32 },
    { lv: 32, time: 7200,  xp: 60 },
    { lv: 45, time: 9000,  xp: 105 },
    { lv: 58, time: 11000, xp: 170 },
    { lv: 72, time: 13500, xp: 260 }
  ];
  /* 加工档位 */
  const P_TIER = [
    { lv: 1,  time: 3000, xp: 8 },
    { lv: 8,  time: 3600, xp: 18 },
    { lv: 18, time: 4400, xp: 38 },
    { lv: 30, time: 5400, xp: 70 },
    { lv: 42, time: 6600, xp: 120 },
    { lv: 55, time: 8000, xp: 190 },
    { lv: 68, time: 9600, xp: 290 }
  ];

  function gatherAction(skill, id, name, outId, t, extra) {
    const g = G_TIER[Math.min(t, G_TIER.length - 1)];
    return act(Object.assign({
      id: id, skill: skill, name: name, level: g.lv, time: g.time, xp: g.xp,
      outputs: [{ item: outId, qty: 1 }]
    }, extra || {}));
  }

  /* 剥皮：7 种皮革（档位与采矿/采药一致） */
  for (let t = 0; t < 7; t++) gatherAction('milking', 'a_skin_' + t, '剥取' + SKIN[t], 'skin_' + t, t);
  /* 采矿 */
  for (let t = 0; t < 7; t++) gatherAction('woodcutting', 'a_log_' + t, '开采' + LOG[t], 'log_' + t, t);

  /* 采药：7 种草药（档位与采矿一致） */
  for (let t = 0; t < 7; t++) gatherAction('foraging', 'a_herb_' + t, '采集' + HERB[t], 'herb_' + t, t);

  /* ---------------- 钓鱼：按地区垂钓 ---------------- */
  /* 地区名即动作名（不加动词）；每个地区独立鱼种与掉率，权重即百分比。
     地区图标：assets/fishing/regions/；鱼图标：assets/fishing/fish/。 */
  const FISHING = [
    { id: 'a_fish_0', name: '杜隆塔尔', file: '01-durotar',
      drops: [['fish_tasty', 40], ['fish_mud', 30], ['fish_rainbow', 29.99], ['fish_stone', 0.01]] },
    { id: 'a_fish_1', name: '湿地',     file: '02-wetlands',
      drops: [['fish_mud', 30], ['fish_rainbow', 39.9], ['fish_firefin', 30], ['fish_stone', 0.1]] },
    { id: 'a_fish_2', name: '湖畔镇',   file: '03-lakeshire',
      drops: [['fish_mud', 30], ['fish_salmon', 39], ['fish_whisker', 30], ['fish_stone', 1]] },
    { id: 'a_fish_3', name: '荆棘谷',   file: '04-stranglethorn',
      drops: [['fish_salmon', 40], ['fish_whisker', 30], ['fish_rat', 28], ['fish_stone', 2]] },
    { id: 'a_fish_4', name: '菲拉斯',   file: '05-feralas',
      drops: [['fish_rat', 40], ['fish_slick', 30], ['fish_redwhisker', 27], ['fish_stone', 3]] },
    { id: 'a_fish_5', name: '艾萨拉',   file: '06-azshara',
      drops: [['fish_nightfin', 30], ['fish_summer', 40], ['fish_redgill', 20], ['fish_stone', 10]] },
    { id: 'a_fish_6', name: '冬泉谷',   file: '07-winterspring',
      drops: [['fish_jelly', 1], ['fish_sunscale', 40], ['fish_winter', 40], ['fish_icecrystal', 19]] }
  ];
  FISHING.forEach(function (r, i) {
    const g = G_TIER[i];
    act({
      id: r.id, skill: 'cheesesmithing', name: r.name, level: g.lv, time: g.time, xp: g.xp,
      icon: 'assets/fishing/regions/' + r.file + '.png',
      /* 每次完成随机钓到 1 条鱼 */
      drops: r.drops.map(function (d) { return { item: d[0], weight: d[1] }; })
    });
  });

  /* ---------------- 锻造：熔炼（7 种矿石 → 金属锭） ---------------- */
  /* 锻造只有这 7 个熔炼动作：动作名与「熔炼」文件夹里的图标一一对应。 */
  for (let t = 0; t < 7; t++) {
    const p = P_TIER[t];
    act({
      id: 'a_lumber_' + t, skill: 'crafting', name: SMELT_NAME[t], level: p.lv,
      time: p.time, xp: p.xp, icon: SMELT_IMG[t],
      inputs: [{ item: 'log_' + t, qty: 2 }], outputs: [{ item: 'lumber_' + t, qty: 1 }]
    });
  }

  /* 锻造：雷霆之怒（锻造 45 级，各档金属锭 → 1 把传说武器） */
  act({
    id: 'a_thunderfury', skill: 'crafting', name: '锻造雷霆之怒', level: 45,
    time: 12000, xp: 200, icon: 'assets/weapons/thunderfury.png',
    inputs: [{ item: 'lumber_2', qty: 10 }, { item: 'lumber_3', qty: 10 }, { item: 'lumber_4', qty: 10 }],
    outputs: [{ item: 'w_thunderfury', qty: 1 }]
  });

  /* ---------------- 裁缝：布卷（6 种） ---------------- */
  /* 裁缝页只有这 6 个织布卷动作：动作名与「裁缝」文件夹里的图标一一对应。
     布料是后期战斗掉落（荒原/霜原/星界），2 份布料 → 1 卷；月布要五种布料各 10 份。 */
  for (let t = 0; t < 5; t++) {
    const p = P_TIER[t];
    act({
      id: 'a_bolt_' + t, skill: 'tailoring', name: BOLT_NAME[t], level: p.lv,
      time: p.time, xp: p.xp, icon: BOLT_IMG[t],
      inputs: [{ item: 'cloth_' + t, qty: 2 }], outputs: [{ item: 'bolt_' + t, qty: 1 }]
    });
  }
  act({
    id: 'a_bolt_5', skill: 'tailoring', name: BOLT_NAME[5], level: P_TIER[5].lv,
    time: P_TIER[5].time * 3, xp: P_TIER[5].xp * 2, icon: BOLT_IMG[5],
    inputs: [0, 1, 2, 3, 4].map(t => ({ item: 'cloth_' + t, qty: 10 })),
    outputs: [{ item: 'bolt_5', qty: 1 }]
  });

  /* ---------------- 制皮：护甲片（暂时只有这一个动作） ---------------- */
  /* 2 份野兽皮 → 1 片护甲片；护甲片在背包里点「使用」永久 +5 护甲，可叠加。 */
  act({
    id: 'a_patch_0', skill: 'brewing', name: '制作护甲片', level: 1,
    time: 6000, xp: 12, icon: 'assets/leather/01-armor-patch.png',
    inputs: [{ item: 'skin_0', qty: 2 }], outputs: [{ item: 'patch_0', qty: 1 }]
  });

  /* ---------------- 炼金：04 档 9 种药水（0101/0102 同档同级） ---------------- */
  act({
    id: 'a_alc_0101', skill: 'alchemy', name: '制作初级法力药水', level: 1, time: 4000, xp: 12,
    inputs: [{ item: 'herb_0', qty: 2 }], outputs: [{ item: 'p_0101', qty: 1 }]
  });
  act({
    id: 'a_alc_0102', skill: 'alchemy', name: '制作初级治疗药水', level: 1, time: 4000, xp: 12,
    inputs: [{ item: 'herb_0', qty: 2 }], outputs: [{ item: 'p_0102', qty: 1 }]
  });
  act({
    id: 'a_alc_0201', skill: 'alchemy', name: '制作中级法力药水', level: 10, time: 6000, xp: 28,
    inputs: [{ item: 'herb_1', qty: 2 }], outputs: [{ item: 'p_0201', qty: 1 }]
  });
  act({
    id: 'a_alc_0202', skill: 'alchemy', name: '制作中级治疗药水', level: 10, time: 6000, xp: 28,
    inputs: [{ item: 'herb_1', qty: 3 }], outputs: [{ item: 'p_0202', qty: 1 }]
  });
  act({
    id: 'a_alc_0301', skill: 'alchemy', name: '制作高级法力药水', level: 20, time: 8000, xp: 60,
    inputs: [{ item: 'herb_2', qty: 2 }], outputs: [{ item: 'p_0301', qty: 1 }]
  });
  act({
    id: 'a_alc_0302', skill: 'alchemy', name: '制作高级治疗药水', level: 20, time: 8000, xp: 60,
    inputs: [{ item: 'herb_2', qty: 3 }], outputs: [{ item: 'p_0302', qty: 1 }]
  });
  act({
    id: 'a_alc_0401', skill: 'alchemy', name: '制作猫鼬药剂', level: 32, time: 10000, xp: 120,
    inputs: [{ item: 'herb_3', qty: 2 }, { item: 'herb_2', qty: 1 }], outputs: [{ item: 'p_0401', qty: 1 }]
  });
  act({
    id: 'a_alc_0402', skill: 'alchemy', name: '制作法能药剂', level: 32, time: 10000, xp: 120,
    inputs: [{ item: 'herb_3', qty: 2 }, { item: 'herb_1', qty: 1 }], outputs: [{ item: 'p_0402', qty: 1 }]
  });
  act({
    id: 'a_alc_0403', skill: 'alchemy', name: '制作防御药剂', level: 32, time: 10000, xp: 120,
    inputs: [{ item: 'herb_3', qty: 3 }], outputs: [{ item: 'p_0403', qty: 1 }]
  });

  /* ------------------------------------------------------------------
   * 经验标定（跟随原版等级经验表 js/xptable.js）
   * 规则：某个等级的动作经验 = 该等级升到下一级所需经验 ÷ 该等级目标动作次数
   * 目标动作次数 = 20 + 0.6 × (等级 - 1)：越往后越肝，和原版大致同构。
   * 怪物：经验约为动作的 2 倍（战斗经验分摊到 5 个技能上）；
   *       金币单独记为 m.coin（用原手调经验值折算），经验改动不影响经济。
   * ------------------------------------------------------------------ */
  (function calibrateXp() {
    const T = window.MWI_XP_TABLE;
    if (!T || T.length < 3) return;
    function needAt(lv) {
      const i = Math.max(1, Math.min(lv, T.length - 2));
      return T[i + 1] - T[i];
    }
    function timesAt(lv) { return 20 + 0.6 * (lv - 1); }
    actionList.forEach(function (a) {
      a.xp = Math.max(1, Math.round(needAt(a.level) / timesAt(a.level)));
    });
  })();

  /* ------------------------------------------------------------------
   * 全局倍率
   * - 耗时：×4（2026-12-11 用户要求：基础耗时 +300%）
   * - 经验：×4（同上）之后再临时 ×20 = ×80（2026-12-11 用户要求：临时把行动经验提高 20 倍，方便测试）
   *   测试完把 ACT_XP_BOOST 改回 1 即可恢复原节奏。
   * ------------------------------------------------------------------ */
  const ACT_TIME_MULT = 4;
  const ACT_XP_MULT = 4;
  const ACT_XP_BOOST = 1;    /* 2026-12-15 数值正常化：测试倍率已取消（改回 1） */
  const ACT_XP_FINAL = ACT_XP_MULT * ACT_XP_BOOST;
  actionList.forEach(function (a) {
    a.time = Math.round(a.time * ACT_TIME_MULT);
    a.xp = Math.round(a.xp * ACT_XP_FINAL);
  });

  /* 钓鱼：所有地区动作固定 1 秒/次，经验按耗时比例同步缩放（保持每秒经验与其他动作一致）。
     必须放在全局耗时倍率之后设置，否则会被 ACT_TIME_MULT 再放大。 */
  actionList.forEach(function (a) {
    if (a.skill === 'cheesesmithing') {
      const old = a.time;
      a.time = 1000;
      a.xp = Math.max(1, Math.round(a.xp * 1000 / old));
    }
  });

  /* ------------------------------------------------------------------
   * 副本（回合制战斗）
   * 怪物字段按战斗素材约定：id / name / sprite / hp / atk。
   * 立绘用 sprite 指向 assets/battle/ 下的文件名，后续换专属立绘只改这里。
   * ------------------------------------------------------------------ */
  const DUNGEONS = [
    {
      id: 'ragefire',
      name: '怒焰裂谷',
      image: 'assets/dungeons/01-ragefire.webp',
      desc: '烈焰翻涌的地下裂谷，兽人首领盘踞其中。逐波击败所有首领即可通关。',
      monsters: [
        { id: 'ragefire_01', name: '奥格弗林特', sprite: 'bosses/ragefire/01.webp', hp: 160, atk: 20, xp: 40, coin: 10, drops: [] },
        { id: 'ragefire_02', name: '饥饿者塔拉加曼', sprite: 'bosses/ragefire/02.webp', hp: 240, atk: 25, xp: 60, coin: 14, drops: [] },
        { id: 'ragefire_03', name: '祈求者耶戈什', sprite: 'bosses/ragefire/03.webp', hp: 320, atk: 31, xp: 80, coin: 18, drops: [] },
        { id: 'ragefire_04', name: '巴扎兰', sprite: 'bosses/ragefire/04.webp', hp: 400, atk: 36, xp: 100, coin: 22, drops: [] }
      ],
      clearBonus: { coin: 120, xp: 200 }
    },
    {
      id: 'deadmines',
      name: '死亡矿井',
      image: 'assets/dungeons/02-deadmines.webp',
      desc: '迪菲亚兄弟会盘踞的废弃矿洞，矿道深处藏着他们的秘密。',
      monsters: [
        { id: 'deadmines_01', name: '拉克佐', sprite: 'bosses/deadmines/01.webp', hp: 224, atk: 28, xp: 56, coin: 14, drops: [] },
        { id: 'deadmines_02', name: '斯尼德', sprite: 'bosses/deadmines/02.webp', hp: 272, atk: 31, xp: 68, coin: 16, drops: [] },
        { id: 'deadmines_03', name: '矿工约翰森', sprite: 'bosses/deadmines/03.webp', hp: 320, atk: 34, xp: 80, coin: 19, drops: [] },
        { id: 'deadmines_04', name: '基尔尼格', sprite: 'bosses/deadmines/04.webp', hp: 368, atk: 38, xp: 92, coin: 21, drops: [] },
        { id: 'deadmines_05', name: '绿皮船长', sprite: 'bosses/deadmines/05.webp', hp: 416, atk: 41, xp: 104, coin: 24, drops: [] },
        { id: 'deadmines_06', name: '重拳先生', sprite: 'bosses/deadmines/06.webp', hp: 464, atk: 44, xp: 116, coin: 26, drops: [] },
        { id: 'deadmines_07', name: '曲奇', sprite: 'bosses/deadmines/07.webp', hp: 512, atk: 47, xp: 128, coin: 28, drops: [] },
        { id: 'deadmines_08', name: '艾德温·范克里夫', sprite: 'bosses/deadmines/08.webp', hp: 560, atk: 50, xp: 140, coin: 31, drops: [] }
      ],
      clearBonus: { coin: 0, xp: 0 }
    },
    {
      id: 'shadowfang',
      name: '影牙城堡',
      image: 'assets/dungeons/03-shadowfang.webp',
      wip: true,
      desc: '被诅咒的城堡，狼人领主阿鲁高在此等待挑战者。'
    },
    {
      id: 'stormwind',
      name: '暴风城监狱',
      image: 'assets/dungeons/04-stormwind.webp',
      wip: true,
      desc: '暴风城地下的监狱，暴动的囚犯与典狱长占据着牢房。'
    },
    {
      id: 'scarlet',
      name: '血色修道院',
      image: 'assets/dungeons/05-scarlet.webp',
      desc: '血色十字军的堡垒，圣光之下的狂热与血腥。',
      monsters: [
        { id: 'scarlet_01', name: '审讯员韦沙斯', sprite: 'bosses/scarlet/01.webp', hp: 352, atk: 44, xp: 88, coin: 22, drops: [] },
        { id: 'scarlet_02', name: '血法师萨尔诺斯', sprite: 'bosses/scarlet/02.webp', hp: 440, atk: 50, xp: 110, coin: 26, drops: [] },
        { id: 'scarlet_03', name: '驯犬者洛克希', sprite: 'bosses/scarlet/03.webp', hp: 528, atk: 56, xp: 132, coin: 31, drops: [] },
        { id: 'scarlet_04', name: '奥法师杜安', sprite: 'bosses/scarlet/04.webp', hp: 616, atk: 62, xp: 154, coin: 35, drops: [] },
        { id: 'scarlet_05', name: '赫洛德', sprite: 'bosses/scarlet/05.webp', hp: 704, atk: 67, xp: 176, coin: 40, drops: [] },
        { id: 'scarlet_06', name: '大检察官法尔班克斯', sprite: 'bosses/scarlet/06.webp', hp: 792, atk: 73, xp: 198, coin: 44, drops: [] },
        { id: 'scarlet_07', name: '大检察官怀特迈恩', sprite: 'bosses/scarlet/07.webp', hp: 880, atk: 79, xp: 220, coin: 48, drops: [] }
      ],
      clearBonus: { coin: 0, xp: 0 }
    },
    {
      id: 'razorfen',
      name: '剃刀高地',
      image: 'assets/dungeons/06-razorfen.webp',
      wip: true,
      desc: '野猪人盘踞的高地，棘刺与图腾遍布其间。'
    },
    {
      id: 'zulfarrak',
      name: '祖尔法拉克',
      image: 'assets/dungeons/07-zulfarrak.webp',
      desc: '沙漠深处的巨魔古城，黄沙掩埋着古老的祭坛。',
      monsters: [
        { id: 'zulfarrak_01', name: '水占师维蕾萨', sprite: 'bosses/zulfarrak/01.webp', hp: 512, atk: 64, xp: 128, coin: 32, drops: [] },
        { id: 'zulfarrak_02', name: '加兹瑞拉', sprite: 'bosses/zulfarrak/02.webp', hp: 622, atk: 71, xp: 155, coin: 37, drops: [] },
        { id: 'zulfarrak_03', name: '安图苏尔', sprite: 'bosses/zulfarrak/03.webp', hp: 731, atk: 79, xp: 183, coin: 43, drops: [] },
        { id: 'zulfarrak_04', name: '殉教者塞卡', sprite: 'bosses/zulfarrak/04.webp', hp: 841, atk: 86, xp: 210, coin: 48, drops: [] },
        { id: 'zulfarrak_05', name: '巫医祖穆拉恩', sprite: 'bosses/zulfarrak/05.webp', hp: 951, atk: 93, xp: 238, coin: 54, drops: [] },
        { id: 'zulfarrak_06', name: '耐克鲁姆', sprite: 'bosses/zulfarrak/06.webp', hp: 1061, atk: 101, xp: 265, coin: 59, drops: [] },
        { id: 'zulfarrak_07', name: '暗影祭司塞瑟斯', sprite: 'bosses/zulfarrak/07.webp', hp: 1170, atk: 108, xp: 293, coin: 65, drops: [] },
        { id: 'zulfarrak_08', name: '乌克兹·沙顶', sprite: 'bosses/zulfarrak/08.webp', hp: 1280, atk: 115, xp: 320, coin: 70, drops: [] }
      ],
      clearBonus: { coin: 0, xp: 0 }
    },
    {
      id: 'diremaul',
      name: '厄运之槌',
      image: 'assets/dungeons/08-diremaul.webp',
      wip: true,
      desc: '暗夜精灵的废弃遗迹，食人魔与恶魔在回廊中游荡。'
    },
    {
      id: 'blackrockdepths',
      name: '黑石深渊',
      image: 'assets/dungeons/09-blackrockdepths.webp',
      desc: '矮人失落的黑铁之城，熔炉与牢笼交织的地下迷宫。',
      monsters: [
        { id: 'blackrockdepths_01', name: '审讯官格斯塔恩', sprite: 'bosses/blackrockdepths/01.webp', hp: 704, atk: 88, xp: 176, coin: 44, drops: [] },
        { id: 'blackrockdepths_02', name: '洛考尔', sprite: 'bosses/blackrockdepths/02.webp', hp: 754, atk: 91, xp: 189, coin: 47, drops: [] },
        { id: 'blackrockdepths_03', name: '驯犬者格雷布玛尔', sprite: 'bosses/blackrockdepths/03.webp', hp: 805, atk: 95, xp: 201, coin: 49, drops: [] },
        { id: 'blackrockdepths_04', name: '秩序竞技场', sprite: 'bosses/blackrockdepths/04.webp', hp: 855, atk: 98, xp: 214, coin: 52, drops: [] },
        { id: 'blackrockdepths_05', name: '塞尔德林', sprite: 'monster_common.png', hp: 905, atk: 101, xp: 226, coin: 54, drops: [] },
        { id: 'blackrockdepths_06', name: '控火师罗格雷恩', sprite: 'bosses/blackrockdepths/06.webp', hp: 955, atk: 105, xp: 239, coin: 57, drops: [] },
        { id: 'blackrockdepths_07', name: '伊森迪奥斯', sprite: 'bosses/blackrockdepths/07.webp', hp: 1006, atk: 108, xp: 251, coin: 59, drops: [] },
        { id: 'blackrockdepths_08', name: '典狱官斯迪尔基斯', sprite: 'bosses/blackrockdepths/08.webp', hp: 1056, atk: 111, xp: 264, coin: 62, drops: [] },
        { id: 'blackrockdepths_09', name: '弗诺斯·达克维尔', sprite: 'bosses/blackrockdepths/09.webp', hp: 1106, atk: 115, xp: 277, coin: 64, drops: [] },
        { id: 'blackrockdepths_10', name: '贝尔加', sprite: 'bosses/blackrockdepths/10.webp', hp: 1157, atk: 118, xp: 289, coin: 67, drops: [] },
        { id: 'blackrockdepths_11', name: '安格弗将军', sprite: 'bosses/blackrockdepths/11.webp', hp: 1207, atk: 122, xp: 302, coin: 69, drops: [] },
        { id: 'blackrockdepths_12', name: '傀儡统帅阿格曼奇', sprite: 'bosses/blackrockdepths/12.webp', hp: 1257, atk: 125, xp: 314, coin: 72, drops: [] },
        { id: 'blackrockdepths_13', name: '霍尔雷·黑须', sprite: 'bosses/blackrockdepths/13.webp', hp: 1307, atk: 128, xp: 327, coin: 74, drops: [] },
        { id: 'blackrockdepths_14', name: '法拉克斯', sprite: 'bosses/blackrockdepths/14.webp', hp: 1358, atk: 132, xp: 339, coin: 77, drops: [] },
        { id: 'blackrockdepths_15', name: '雷布里·斯库比格特', sprite: 'bosses/blackrockdepths/15.webp', hp: 1408, atk: 135, xp: 352, coin: 79, drops: [] },
        { id: 'blackrockdepths_16', name: '普拉格', sprite: 'bosses/blackrockdepths/16.webp', hp: 1458, atk: 138, xp: 365, coin: 82, drops: [] },
        { id: 'blackrockdepths_17', name: '银行', sprite: 'monster_common.png', hp: 1509, atk: 142, xp: 377, coin: 84, drops: [] },
        { id: 'blackrockdepths_18', name: '弗莱拉斯大使', sprite: 'bosses/blackrockdepths/18.webp', hp: 1559, atk: 145, xp: 390, coin: 87, drops: [] },
        { id: 'blackrockdepths_19', name: '黑铁七贤', sprite: 'bosses/blackrockdepths/19.webp', hp: 1609, atk: 148, xp: 402, coin: 89, drops: [] },
        { id: 'blackrockdepths_20', name: '玛格姆斯', sprite: 'bosses/blackrockdepths/20.webp', hp: 1659, atk: 152, xp: 415, coin: 92, drops: [] },
        { id: 'blackrockdepths_21', name: '铁炉堡公主茉艾拉·铜须', sprite: 'bosses/blackrockdepths/21.webp', hp: 1710, atk: 155, xp: 427, coin: 94, drops: [] },
        { id: 'blackrockdepths_22', name: '达格兰·索瑞森大帝', sprite: 'bosses/blackrockdepths/22.webp', hp: 1760, atk: 158, xp: 440, coin: 97, drops: [] }
      ],
      clearBonus: { coin: 0, xp: 0 }
    },
    {
      id: 'scholomance',
      name: '通灵学院',
      image: 'assets/dungeons/10-scholomance.webp',
      desc: '克尔苏加德留下的亡灵学院，诅咒在书页间低语。',
      monsters: [
        { id: 'scholomance_01', name: '基尔图诺斯', sprite: 'bosses/scholomance/01.webp', hp: 928, atk: 116, xp: 232, coin: 58, drops: [] },
        { id: 'scholomance_02', name: '詹迪斯·巴罗夫', sprite: 'bosses/scholomance/02.webp', hp: 1035, atk: 123, xp: 259, coin: 63, drops: [] },
        { id: 'scholomance_03', name: '血骨傀儡', sprite: 'bosses/scholomance/03.webp', hp: 1142, atk: 130, xp: 286, coin: 69, drops: [] },
        { id: 'scholomance_04', name: '马杜克·布莱克波尔', sprite: 'bosses/scholomance/04.webp', hp: 1249, atk: 137, xp: 312, coin: 74, drops: [] },
        { id: 'scholomance_05', name: '维克图斯', sprite: 'bosses/scholomance/05.webp', hp: 1356, atk: 145, xp: 339, coin: 79, drops: [] },
        { id: 'scholomance_06', name: '库尔莫克', sprite: 'bosses/scholomance/06.webp', hp: 1463, atk: 152, xp: 366, coin: 85, drops: [] },
        { id: 'scholomance_07', name: '莱斯·霜语', sprite: 'bosses/scholomance/07.webp', hp: 1570, atk: 159, xp: 393, coin: 90, drops: [] },
        { id: 'scholomance_08', name: '讲师玛丽希亚', sprite: 'bosses/scholomance/08.webp', hp: 1678, atk: 166, xp: 419, coin: 95, drops: [] },
        { id: 'scholomance_09', name: '瑟尔林·卡斯迪诺夫教授', sprite: 'bosses/scholomance/09.webp', hp: 1785, atk: 173, xp: 446, coin: 101, drops: [] },
        { id: 'scholomance_10', name: '博学者普克尔特', sprite: 'bosses/scholomance/10.webp', hp: 1892, atk: 180, xp: 473, coin: 106, drops: [] },
        { id: 'scholomance_11', name: '拉文尼亚', sprite: 'bosses/scholomance/11.webp', hp: 1999, atk: 187, xp: 500, coin: 112, drops: [] },
        { id: 'scholomance_12', name: '阿雷克斯·巴罗夫', sprite: 'bosses/scholomance/12.webp', hp: 2106, atk: 195, xp: 526, coin: 117, drops: [] },
        { id: 'scholomance_13', name: '伊露希亚·巴罗夫', sprite: 'bosses/scholomance/13.webp', hp: 2213, atk: 202, xp: 553, coin: 122, drops: [] },
        { id: 'scholomance_14', name: '黑暗院长加丁', sprite: 'bosses/scholomance/14.webp', hp: 2320, atk: 209, xp: 580, coin: 128, drops: [] }
      ],
      clearBonus: { coin: 0, xp: 0 }
    },
    {
      id: 'stratholme',
      name: '斯坦索姆',
      image: 'assets/dungeons/11-stratholme.webp',
      desc: '被瘟疫吞噬的城市，亡灵天灾在街道上游荡。',
      monsters: [
        { id: 'stratholme_01', name: '弗雷斯特恩', sprite: 'bosses/stratholme/01.webp', hp: 1200, atk: 150, xp: 300, coin: 75, drops: [] },
        { id: 'stratholme_02', name: '残忍的提米', sprite: 'bosses/stratholme/02.webp', hp: 1295, atk: 156, xp: 324, coin: 80, drops: [] },
        { id: 'stratholme_03', name: '狂热的玛洛尔', sprite: 'bosses/stratholme/03.webp', hp: 1389, atk: 163, xp: 347, coin: 84, drops: [] },
        { id: 'stratholme_04', name: '炮手威利', sprite: 'bosses/stratholme/04.webp', hp: 1484, atk: 169, xp: 371, coin: 89, drops: [] },
        { id: 'stratholme_05', name: '档案管理员加尔福特', sprite: 'bosses/stratholme/05.webp', hp: 1579, atk: 175, xp: 395, coin: 94, drops: [] },
        { id: 'stratholme_06', name: '巴纳扎尔', sprite: 'bosses/stratholme/06.webp', hp: 1674, atk: 182, xp: 418, coin: 99, drops: [] },
        { id: 'stratholme_07', name: '不可宽恕者', sprite: 'bosses/stratholme/07.webp', hp: 1768, atk: 188, xp: 442, coin: 103, drops: [] },
        { id: 'stratholme_08', name: '安娜丝塔丽男爵夫人', sprite: 'bosses/stratholme/08.webp', hp: 1863, atk: 194, xp: 466, coin: 108, drops: [] },
        { id: 'stratholme_09', name: '奈鲁布恩坎', sprite: 'bosses/stratholme/09.webp', hp: 1958, atk: 201, xp: 489, coin: 113, drops: [] },
        { id: 'stratholme_10', name: '苍白的玛勒基', sprite: 'bosses/stratholme/10.webp', hp: 2053, atk: 207, xp: 513, coin: 118, drops: [] },
        { id: 'stratholme_11', name: '巴瑟拉斯镇长', sprite: 'bosses/stratholme/11.webp', hp: 2147, atk: 213, xp: 537, coin: 122, drops: [] },
        { id: 'stratholme_12', name: '吞咽者拉姆斯登', sprite: 'bosses/stratholme/12.webp', hp: 2242, atk: 219, xp: 561, coin: 127, drops: [] },
        { id: 'stratholme_13', name: '瑞文戴尔男爵', sprite: 'bosses/stratholme/13.webp', hp: 2337, atk: 226, xp: 584, coin: 132, drops: [] },
        { id: 'stratholme_14', name: '黑衣守卫铸剑师', sprite: 'bosses/stratholme/14.webp', hp: 2432, atk: 232, xp: 608, coin: 137, drops: [] },
        { id: 'stratholme_15', name: '红衣铸锤师', sprite: 'bosses/stratholme/15.webp', hp: 2526, atk: 238, xp: 632, coin: 141, drops: [] },
        { id: 'stratholme_16', name: '艾兹拉·格里姆', sprite: 'bosses/stratholme/16.webp', hp: 2621, atk: 245, xp: 655, coin: 146, drops: [] },
        { id: 'stratholme_17', name: '邮差马龙', sprite: 'bosses/stratholme/17.webp', hp: 2716, atk: 251, xp: 679, coin: 151, drops: [] },
        { id: 'stratholme_18', name: '斯库尔', sprite: 'bosses/stratholme/18.webp', hp: 2811, atk: 257, xp: 703, coin: 156, drops: [] },
        { id: 'stratholme_19', name: '石脊', sprite: 'bosses/stratholme/19.webp', hp: 2905, atk: 264, xp: 726, coin: 160, drops: [] },
        { id: 'stratholme_20', name: '亚雷恩和索托斯', sprite: 'monster_common.png', hp: 3000, atk: 270, xp: 750, coin: 165, drops: [] }
      ],
      clearBonus: { coin: 0, xp: 0 }
    },
    {
      id: 'blackrock',
      name: '黑石塔',
      image: 'assets/dungeons/12-blackrock.webp',
      desc: '黑石山的塔楼，兽人与巨龙的巢穴盘踞其间。',
      monsters: [
        { id: 'blackrock_01', name: '欧莫克大王', sprite: 'bosses/blackrock/01.webp', hp: 1520, atk: 190, xp: 380, coin: 95, drops: [] },
        { id: 'blackrock_02', name: '暗影猎手沃什加斯', sprite: 'bosses/blackrock/02.webp', hp: 1683, atk: 201, xp: 421, coin: 103, drops: [] },
        { id: 'blackrock_03', name: '指挥官沃恩', sprite: 'bosses/blackrock/03.webp', hp: 1846, atk: 212, xp: 461, coin: 111, drops: [] },
        { id: 'blackrock_04', name: '烟网蛛后', sprite: 'bosses/blackrock/04.webp', hp: 2009, atk: 223, xp: 502, coin: 119, drops: [] },
        { id: 'blackrock_05', name: '乌洛克', sprite: 'bosses/blackrock/05.webp', hp: 2171, atk: 233, xp: 543, coin: 128, drops: [] },
        { id: 'blackrock_06', name: '军需官兹格雷斯', sprite: 'bosses/blackrock/06.webp', hp: 2334, atk: 244, xp: 584, coin: 136, drops: [] },
        { id: 'blackrock_07', name: '哈雷肯', sprite: 'bosses/blackrock/07.webp', hp: 2497, atk: 255, xp: 624, coin: 144, drops: [] },
        { id: 'blackrock_08', name: '奴役者基兹鲁尔', sprite: 'bosses/blackrock/08.webp', hp: 2660, atk: 266, xp: 665, coin: 152, drops: [] },
        { id: 'blackrock_09', name: '维姆萨拉克', sprite: 'bosses/blackrock/09.webp', hp: 2823, atk: 277, xp: 706, coin: 160, drops: [] },
        { id: 'blackrock_10', name: '烈焰卫士艾博希尔', sprite: 'bosses/blackrock/10.webp', hp: 2986, atk: 288, xp: 746, coin: 168, drops: [] },
        { id: 'blackrock_11', name: '大酋长雷德·黑手', sprite: 'bosses/blackrock/11.webp', hp: 3149, atk: 299, xp: 787, coin: 176, drops: [] },
        { id: 'blackrock_12', name: '比斯巨兽', sprite: 'bosses/blackrock/12.webp', hp: 3311, atk: 309, xp: 828, coin: 185, drops: [] },
        { id: 'blackrock_13', name: '达基萨斯将军', sprite: 'bosses/blackrock/13.webp', hp: 3474, atk: 320, xp: 869, coin: 193, drops: [] },
        { id: 'blackrock_14', name: '瓦塔拉克公爵', sprite: 'bosses/blackrock/14.webp', hp: 3637, atk: 331, xp: 909, coin: 201, drops: [] },
        { id: 'blackrock_15', name: '莫尔·灰蹄', sprite: 'monster_common.png', hp: 3800, atk: 342, xp: 950, coin: 209, drops: [] }
      ],
      clearBonus: { coin: 0, xp: 0 }
    }
  ];

  /* === DUNGEON_LOOT_BEGIN (tools/gen-dungeon-loot.js 自动生成，勿手改；重跑脚本会整体替换) === */
  (function () {
    /* [物品ID, 名称, 物品等级, 需求等级, 部位key, 武器类型, 护甲类型, 品质] */
    const rows = [
      ["872","切石者",23,18,"mainHand","双手斧","","精良"],
      ["1156","豪华珠宝戒指",22,17,"finger","","","精良"],
      ["1292","屠夫的切肉刀",25,20,"mainHand","单手斧","","精良"],
      ["1318","黑夜之斧",23,18,"mainHand","双手斧","","精良"],
      ["2280","黑铁手杖",29,24,"mainHand","法杖","","精良"],
      ["2292","死者之袍",25,20,"body","","布甲","精良"],
      ["2662","雷布里的箭袋",55,50,"bag","","","优秀"],
      ["2663","雷布里的油布包",55,50,"bag","","","优秀"],
      ["3191","曲刃战斧",26,21,"mainHand","双手斧","","精良"],
      ["3230","黑狼护腕",27,22,"wrist","","皮甲","精良"],
      ["3456","狗哨",30,25,"trinket","","","精良"],
      ["3748","猎豹衬肩",28,23,"shoulder","","布甲","精良"],
      ["5187","拉克佐之锤",21,16,"mainHand","双手锤","","精良"],
      ["5191","残酷倒钩",24,19,"mainHand","单手剑","","精良"],
      ["5192","潜行者之刃",22,17,"mainHand","单手剑","","精良"],
      ["5193","兄弟会斗篷",24,19,"back","","布甲","精良"],
      ["5194","工头战斧",23,18,"mainHand","双手斧","","精良"],
      ["5195","金斑手套",22,17,"hands","","布甲","精良"],
      ["5196","重拳先生的战斧",21,17,"mainHand","单手斧","","精良"],
      ["5197","曲奇的吹火棍",21,16,"mainHand","单手锤","","精良"],
      ["5198","曲奇的搅汤棒",22,17,"mainHand","魔杖","","精良"],
      ["5199","铁匠短裤",21,16,"legs","","皮甲","精良"],
      ["5200","穿刺鱼叉",22,17,"mainHand","长柄武器","","精良"],
      ["5201","火石法杖",22,17,"mainHand","法杖","","精良"],
      ["5202","海盗的罩衫",22,17,"body","","布甲","精良"],
      ["5254","皱褶肩甲",22,17,"shoulder","","皮甲","精良"],
      ["5443","镀金圆盾",22,17,"offHand","","盾牌","精良"],
      ["5444","矿工斗篷",22,17,"back","","布甲","精良"],
      ["6220","流星碎片",28,23,"mainHand","匕首","","精良"],
      ["6226","鲜血围裙",24,19,"body","","布甲","精良"],
      ["6314","狼王斗篷",27,22,"back","","布甲","精良"],
      ["6318","奥杜之杖",26,21,"mainHand","法杖","","精良"],
      ["6319","盲者束带",26,21,"waist","","皮甲","精良"],
      ["6320","指挥官纹章盾",26,21,"offHand","","盾牌","精良"],
      ["6321","席瓦莱恩家族徽记",26,21,"finger","","","精良"],
      ["6323","巴隆的节杖",26,21,"mainHand","单手锤","","精良"],
      ["6324","阿鲁高法袍",28,23,"body","","布甲","精良"],
      ["6340","芬鲁斯的外皮",27,22,"back","","布甲","精良"],
      ["6341","怪异的马厩灯笼",21,19,"offHand","","","精良"],
      ["6392","阿鲁高的腰带",28,23,"waist","","布甲","精良"],
      ["6633","屠夫的剔骨刀",23,18,"mainHand","单手剑","","精良"],
      ["7230","重拳先生的大锤",23,18,"mainHand","双手锤","","精良"],
      ["7682","烙铁棍",34,29,"mainHand","匕首","","精良"],
      ["7683","染血的手指虎",34,29,"mainHand","拳套","","精良"],
      ["7684","血法师衬肩",35,30,"shoulder","","布甲","精良"],
      ["7685","遗忘先知宝珠",37,32,"offHand","","","精良"],
      ["7710","洛克希的教鞭",36,31,"mainHand","法杖","","精良"],
      ["7711","杜安法袍",39,34,"body","","布甲","优秀"],
      ["7712","杜安的衬肩",39,34,"shoulder","","布甲","优秀"],
      ["7713","幻影法杖",39,34,"mainHand","法杖","","精良"],
      ["7714","催眠之刃",39,34,"mainHand","匕首","","精良"],
      ["7717","破坏者",42,37,"mainHand","双手斧","","精良"],
      ["7718","赫洛德的护肩",42,37,"shoulder","","锁甲","精良"],
      ["7719","狂暴者头盔",42,37,"head","","锁甲","精良"],
      ["7720","主教之冠",44,39,"head","","布甲","精良"],
      ["7721","公正之手",44,39,"mainHand","单手锤","","精良"],
      ["7722","圣使护符",44,39,"neck","","","精良"],
      ["7723","莫格莱尼的力量",44,39,"mainHand","双手锤","","精良"],
      ["7724","神圣护手",44,39,"hands","","锁甲","精良"],
      ["7726","血色指挥官之盾",44,39,"offHand","","盾牌","精良"],
      ["7756","驯犬手套",36,31,"hands","","皮甲","精良"],
      ["9379","反击者桑萨斯",50,45,"mainHand","单手剑","","精良"],
      ["9467","加兹瑞拉之牙",48,43,"mainHand","匕首","","精良"],
      ["9469","加兹瑞拉鳞片护甲",48,43,"body","","锁甲","精良"],
      ["9470","大坏蛋面具",49,44,"head","","布甲","精良"],
      ["9473","霉运巫毒之皮",49,44,"body","","皮甲","精良"],
      ["9474","霉运巫毒之裙",49,44,"legs","","皮甲","精良"],
      ["9475","魔鬼割皮刀",49,44,"mainHand","长柄武器","","精良"],
      ["9476","大坏蛋肩甲",50,45,"shoulder","","板甲","精良"],
      ["9477","酋长的执行者",50,45,"mainHand","法杖","","精良"],
      ["9478","撕裂之锯",50,45,"mainHand","单手斧","","精良"],
      ["9479","狂乱者的拥抱",49,44,"head","","皮甲","精良"],
      ["9484","法术震击护腿",50,45,"legs","","布甲","精良"],
      ["9639","安图苏尔之手",50,45,"mainHand","单手锤","","精良"],
      ["9640","虎钳夹口",50,45,"hands","","板甲","精良"],
      ["9641","活力护符",50,45,"neck","","","精良"],
      ["10330","血色十字军护腿",44,39,"legs","","锁甲","精良"],
      ["10399","黑暗迪菲亚护甲",22,17,"body","","皮甲","精良"],
      ["10403","黑暗迪菲亚腰带",22,17,"waist","","皮甲","精良"],
      ["10758","石猪剑",42,37,"mainHand","双手剑","","精良"],
      ["10760","野猪之拳",42,37,"hands","","皮甲","精良"],
      ["10761","寒怒匕首",43,38,"mainHand","匕首","","精良"],
      ["10762","巫妖法袍",43,38,"body","","布甲","精良"],
      ["10763","冰铁之盔",43,40,"head","","板甲","精良"],
      ["10764","死寒护甲",43,39,"body","","锁甲","精良"],
      ["10765","白骨手指",43,38,"hands","","皮甲","精良"],
      ["10766","瘟疫短枝",42,37,"mainHand","魔杖","","精良"],
      ["10767","野猪之盾",42,37,"offHand","","盾牌","精良"],
      ["10768","野猪人勇士腰带",42,37,"waist","","锁甲","精良"],
      ["10769","莫德雷斯之眼",41,36,"neck","","","精良"],
      ["10770","莫德雷斯的颅骨",41,36,"offHand","","","精良"],
      ["10771","死亡法师腰带",41,36,"waist","","布甲","精良"],
      ["10772","暴食者之斧",42,37,"mainHand","单手斧","","精良"],
      ["10774","血皮护肩",42,37,"shoulder","","皮甲","精良"],
      ["10775","图特卡什的甲壳",42,40,"body","","板甲","精良"],
      ["10776","蜘蛛银丝斗篷",42,37,"back","","布甲","精良"],
      ["10777","蜘蛛手套",42,37,"hands","","皮甲","精良"],
      ["11086","保护者迦萨斯",50,45,"mainHand","单手剑","","精良"],
      ["11623","灵法斗篷",52,47,"back","","布甲","精良"],
      ["11624","肯提克护肩",52,47,"shoulder","","布甲","精良"],
      ["11625","奴役之球",53,48,"offHand","","","精良"],
      ["11626","黑雾斗篷",53,48,"back","","布甲","精良"],
      ["11627","铁索胫甲",53,48,"feet","","锁甲","精良"],
      ["11628","驯犬者长弓",53,48,"mainHand","弓","","精良"],
      ["11629","驯犬者步枪",53,48,"mainHand","枪械","","精良"],
      ["11630","石片弹丸",52,47,"ammo","","","精良"],
      ["11631","石壳盾牌",52,47,"offHand","","盾牌","精良"],
      ["11632","土渣护肩",52,47,"shoulder","","板甲","精良"],
      ["11669","阿格曼奇之戒",59,54,"finger","","","精良"],
      ["11684","反对者",60,55,"mainHand","单手锤","","史诗"],
      ["11735","怒气眼罩",57,52,"head","","皮甲","精良"],
      ["11742","旅客背包",55,50,"bag","","","优秀"],
      ["11744","血拳",56,51,"mainHand","拳套","","精良"],
      ["11745","法拉克斯之拳",56,51,"hands","","板甲","精良"],
      ["11746","石颅头盔",56,51,"head","","板甲","精良"],
      ["11747","烈焰行者长袍",53,48,"body","","皮甲","精良"],
      ["11748","燃烧手杖",53,48,"mainHand","魔杖","","精良"],
      ["11749","灼鳞护腿",53,48,"legs","","锁甲","精良"],
      ["11750","引火手杖",53,48,"mainHand","法杖","","精良"],
      ["11755","维雷克的镣铐",56,51,"neck","","","精良"],
      ["11764","灰鳞护臂",57,52,"wrist","","皮甲","精良"],
      ["11765","焚铁护腕",57,52,"wrist","","锁甲","精良"],
      ["11766","焰纹护腕",57,52,"wrist","","布甲","精良"],
      ["11767","琥珀臂甲",57,52,"wrist","","板甲","精良"],
      ["11782","北地衬肩",57,52,"shoulder","","布甲","精良"],
      ["11783","寒钢束腰",57,52,"waist","","锁甲","精良"],
      ["11784","仲裁者之刃",53,48,"mainHand","单手剑","","精良"],
      ["11802","火浪护腿",58,53,"legs","","板甲","精良"],
      ["11803","熔岩之力",56,51,"mainHand","双手锤","","精良"],
      ["11805","燃石战锤",56,51,"mainHand","单手锤","","精良"],
      ["11807","燃心腰带",58,53,"waist","","布甲","精良"],
      ["11808","烈焰之环",59,54,"head","","布甲","史诗"],
      ["11809","烈焰之怒",56,51,"mainHand","长柄武器","","精良"],
      ["11810","意志之力",60,55,"trinket","","","精良"],
      ["11812","火灵斗篷",58,53,"back","","布甲","精良"],
      ["11814","熔岩之拳",58,53,"hands","","锁甲","精良"],
      ["11815","正义之手",58,53,"trinket","","","精良"],
      ["11816","安格弗的战斧",56,51,"mainHand","双手斧","","精良"],
      ["11817","安格弗的剑",56,51,"mainHand","单手剑","","精良"],
      ["11819","复苏之风",59,54,"trinket","","","精良"],
      ["11820","盛饰护甲",58,53,"body","","锁甲","精良"],
      ["11821","战争护腿",58,53,"legs","","皮甲","精良"],
      ["11822","全法长靴",59,54,"feet","","布甲","精良"],
      ["11823","渊博褶裙",59,54,"legs","","皮甲","精良"],
      ["11832","博学坠饰",58,53,"trinket","","","精良"],
      ["11839","大石匠的眼镜",55,50,"head","","布甲","精良"],
      ["11840","主建筑师的衬衣",55,50,"shirt","","","普通"],
      ["11841","主设计师的长裤",55,50,"legs","","布甲","精良"],
      ["11842","首席测量员的衬肩",55,50,"shoulder","","锁甲","精良"],
      ["11920","鬼魂镰刀",56,51,"mainHand","单手斧","","精良"],
      ["11921","磐石巨锤",57,52,"mainHand","双手锤","","精良"],
      ["11922","血蚀之刃",57,52,"mainHand","匕首","","精良"],
      ["11923","恩赐之锤",57,52,"mainHand","单手锤","","精良"],
      ["11924","皇冠法袍",60,55,"body","","布甲","精良"],
      ["11925","幽灵面罩",57,52,"head","","皮甲","精良"],
      ["11926","死灵胸甲",57,52,"body","","锁甲","精良"],
      ["11927","永恒守护者腿铠",57,52,"legs","","板甲","精良"],
      ["11928","索瑞森皇家节杖",60,55,"offHand","","","精良"],
      ["11929","鬼灵护腿",57,52,"legs","","布甲","精良"],
      ["11930","皇帝的新斗篷",60,55,"back","","布甲","精良"],
      ["11931","恐怖复仇者",59,54,"mainHand","双手斧","","精良"],
      ["11932","智慧手杖",59,54,"mainHand","法杖","","精良"],
      ["11933","帝王宝石",60,55,"neck","","","精良"],
      ["11934","皇帝徽记",61,55,"finger","","","精良"],
      ["11935","玛格姆斯之石",58,53,"offHand","","","精良"],
      ["12103","秘术之星",63,58,"neck","","","精良"],
      ["12553","迅捷长靴",59,54,"feet","","皮甲","精良"],
      ["12554","传令官之手",59,54,"hands","","布甲","精良"],
      ["12556","高阶女祭司之靴",59,54,"feet","","布甲","精良"],
      ["12557","乌钢肩甲",59,54,"shoulder","","板甲","精良"],
      ["12582","祖尔塞拉克之刃",60,55,"mainHand","匕首","","精良"],
      ["12583","黑手魔锯",63,58,"mainHand","长柄武器","","精良"],
      ["12587","雷德之眼",63,58,"head","","皮甲","精良"],
      ["12590","恶魔之击",63,58,"mainHand","匕首","","史诗"],
      ["12592","沙赫拉姆黑剑",63,58,"mainHand","双手剑","","史诗"],
      ["12602","龙人之盾",63,58,"offHand","","盾牌","精良"],
      ["12626","葬礼护腕",59,54,"wrist","","布甲","精良"],
      ["12651","黑鸦",59,54,"mainHand","弩","","精良"],
      ["12653","撕裂之钩",59,54,"mainHand","弓","","精良"],
      ["12654","末日之击",59,54,"ammo","","","精良"],
      ["12709","皮普的剥皮刀",63,58,"mainHand","匕首","","精良"],
      ["12791","酒吧凶器",55,50,"mainHand","匕首","","精良"],
      ["12793","普拉格的外套",55,50,"body","","皮甲","精良"],
      ["12905","野火斗篷",61,56,"back","","布甲","精良"],
      ["12926","喷焰指环",61,56,"finger","","","精良"],
      ["12927","强击护肩",61,56,"shoulder","","皮甲","精良"],
      ["12929","灰烬之怒",61,56,"neck","","","精良"],
      ["12935","战争统帅护腿",63,58,"legs","","板甲","精良"],
      ["12936","雷德的护腕",63,58,"wrist","","板甲","精良"],
      ["12939","雷德的部族护卫者",63,58,"mainHand","单手剑","","精良"],
      ["12940","雷德的神圣控诉者",63,58,"mainHand","单手剑","","精良"],
      ["12963","剑圣护腿",63,58,"legs","","皮甲","精良"],
      ["12964","三态护腿",63,58,"legs","","锁甲","精良"],
      ["12965","裹灵护腿",63,58,"legs","","布甲","精良"],
      ["12966","黑雾护臂",63,58,"wrist","","皮甲","精良"],
      ["12967","血月披风",63,58,"back","","布甲","精良"],
      ["12968","霜纹斗蓬",63,58,"back","","布甲","精良"],
      ["12969","横扫重锤",63,58,"mainHand","双手锤","","精良"],
      ["13053","厄运制造者",60,55,"mainHand","双手剑","","精良"],
      ["13098","痛苦指环",63,58,"finger","","","精良"],
      ["13141","咆哮之牙",63,58,"neck","","","精良"],
      ["13142","黑龙束带",63,58,"waist","","板甲","精良"],
      ["13143","龙王徽记",61,56,"finger","","","史诗"],
      ["13161","庇护法杖",61,56,"mainHand","法杖","","精良"],
      ["13162","掠夺者之爪",61,56,"hands","","板甲","精良"],
      ["13163","无情镰刀",62,57,"mainHand","双手剑","","精良"],
      ["13164","龙鳞之心",61,56,"trinket","","","精良"],
      ["13166","猛击护肩",60,55,"shoulder","","板甲","精良"],
      ["13167","欧莫克之拳",60,55,"mainHand","双手锤","","精良"],
      ["13168","萨满之王的板甲",60,55,"body","","板甲","精良"],
      ["13169","织鬃护腿",60,55,"legs","","皮甲","精良"],
      ["13170","天空护腿",60,55,"legs","","布甲","精良"],
      ["13173","迅刃飞斧",60,55,"mainHand","投掷武器","","精良"],
      ["13177","闪避护符",60,55,"neck","","","精良"],
      ["13178","红木之环",60,55,"finger","","","精良"],
      ["13179","焰心护臂",60,55,"wrist","","锁甲","精良"],
      ["13183","喷毒者",60,55,"mainHand","单手锤","","精良"],
      ["13205","棱须盾牌",61,56,"offHand","","盾牌","精良"],
      ["13206","狼牙护腿",61,56,"legs","","布甲","精良"],
      ["13208","座狼护臂",61,56,"wrist","","皮甲","精良"],
      ["13210","巨狼皮靴",60,55,"feet","","皮甲","精良"],
      ["13211","狼爪护腕",60,55,"wrist","","锁甲","精良"],
      ["13212","哈雷肯的项圈",60,55,"neck","","","精良"],
      ["13213","烟网蜘蛛的眼球",60,55,"trinket","","","精良"],
      ["13244","镀金护手",60,55,"hands","","锁甲","精良"],
      ["13252","踏云束带",60,55,"waist","","皮甲","精良"],
      ["13253","力量之手",60,55,"hands","","布甲","精良"],
      ["13255","精准手套",59,54,"hands","","锁甲","精良"],
      ["13257","恶魔符文肩铠",59,54,"shoulder","","皮甲","精良"],
      ["13258","熔渣护手",61,56,"hands","","皮甲","精良"],
      ["13259","钢骨足甲",61,56,"feet","","板甲","精良"],
      ["13314","奥兰纳的拥抱",62,57,"body","","布甲","史诗"],
      ["13340","黑爵士的斗篷",63,58,"back","","布甲","精良"],
      ["13344","龙玉护手",63,58,"hands","","锁甲","精良"],
      ["13345","瑞文戴尔封印之戒",63,58,"finger","","","精良"],
      ["13346","尊贵法袍",63,58,"body","","布甲","精良"],
      ["13348","斩魔者",63,58,"mainHand","双手剑","","精良"],
      ["13349","邪恶权杖",63,58,"mainHand","单手锤","","精良"],
      ["13353","亡者之书",63,58,"offHand","","","史诗"],
      ["13358","巨龙之舌",63,58,"shoulder","","皮甲","精良"],
      ["13359","暴君之冠",63,58,"head","","锁甲","精良"],
      ["13360","精灵法师的礼物",63,58,"mainHand","匕首","","精良"],
      ["13361","斩骨剑",63,58,"mainHand","单手剑","","精良"],
      ["13368","刮骨者",62,57,"mainHand","匕首","","精良"],
      ["13369","火焰远行之靴",63,58,"feet","","布甲","精良"],
      ["13372","驱奴藤条",60,55,"mainHand","法杖","","精良"],
      ["13373","血肉指环",60,55,"finger","","","精良"],
      ["13374","盗灵衬肩",60,55,"shoulder","","布甲","精良"],
      ["13375","惩戒之盾",60,55,"offHand","","盾牌","精良"],
      ["13376","皇家法官披风",59,54,"back","","布甲","精良"],
      ["13377","迷你炮弹",61,56,"ammo","","","精良"],
      ["13378","百灵上衣",58,53,"body","","皮甲","精良"],
      ["13380","威利的便携式榴弹炮",61,56,"mainHand","枪械","","精良"],
      ["13381","炮手长靴",61,56,"feet","","板甲","精良"],
      ["13382","便携火炮",61,56,"trinket","","","精良"],
      ["13383","吟游诗人热裤",58,53,"legs","","锁甲","精良"],
      ["13384","彩虹束带",58,53,"waist","","板甲","精良"],
      ["13385","知识宝典",61,56,"offHand","","","精良"],
      ["13386","档案员斗篷",61,56,"back","","布甲","精良"],
      ["13387","远见束带",61,56,"waist","","锁甲","精良"],
      ["13388","邮差外套",61,56,"body","","布甲","精良"],
      ["13389","邮差长裤",61,56,"legs","","布甲","精良"],
      ["13390","邮差头环",61,56,"head","","布甲","精良"],
      ["13391","邮差的布靴",61,56,"feet","","布甲","精良"],
      ["13392","邮差徽记",61,56,"finger","","","精良"],
      ["13393","马龙之肘",61,56,"mainHand","双手锤","","精良"],
      ["13394","斯库尔的寒冷拥抱",60,55,"body","","板甲","精良"],
      ["13395","斯库尔的骨爪",60,55,"hands","","皮甲","精良"],
      ["13396","斯库尔的苍白之触",60,55,"mainHand","魔杖","","精良"],
      ["13397","石像鬼斗篷",62,57,"back","","布甲","精良"],
      ["13398","尖叫者之靴",62,57,"feet","","皮甲","精良"],
      ["13399","石像鬼之爪",62,57,"mainHand","拳套","","精良"],
      ["13400","虐待者臂铠",60,55,"wrist","","板甲","精良"],
      ["13401","提米的手",60,55,"mainHand","单手锤","","精良"],
      ["13402","提米的靴子",60,55,"feet","","锁甲","精良"],
      ["13403","肮脏的套索",60,55,"waist","","布甲","精良"],
      ["13404","不可宽恕者的面具",57,52,"head","","皮甲","精良"],
      ["13405","哀嚎肩甲",57,52,"shoulder","","板甲","精良"],
      ["13408","破灵者",57,52,"mainHand","单手斧","","精良"],
      ["13409","泪泉护腕",57,52,"wrist","","布甲","精良"],
      ["13505","瑞文戴尔之剑",63,58,"mainHand","双手剑","","史诗"],
      ["13515","拉姆斯登的闪电钉",60,55,"trinket","","","精良"],
      ["13524","燃魂之颅",62,57,"offHand","","","精良"],
      ["13525","暗缚之指",62,57,"hands","","布甲","精良"],
      ["13526","火痕束带",62,57,"waist","","皮甲","精良"],
      ["13527","熔岩行者胫甲",62,57,"feet","","板甲","精良"],
      ["13528","暮色虚空护腕",62,57,"wrist","","锁甲","精良"],
      ["13529","奈鲁布恩坎的壳",61,56,"offHand","","盾牌","精良"],
      ["13530","蛛牙长靴",61,56,"feet","","布甲","精良"],
      ["13531","地穴行者护腿",61,56,"legs","","皮甲","精良"],
      ["13532","黑暗蛛爪",61,56,"hands","","锁甲","精良"],
      ["13533","酸蚀肩甲",61,56,"shoulder","","板甲","精良"],
      ["13534","女妖之指",60,55,"mainHand","魔杖","","精良"],
      ["13535","冰冷幻影长袍",60,55,"body","","布甲","精良"],
      ["13537","冰鳞护腕",60,55,"wrist","","皮甲","精良"],
      ["13538","寒风肩铠",60,55,"shoulder","","锁甲","精良"],
      ["13539","女妖之触",60,55,"hands","","板甲","精良"],
      ["13937","院长之杖",62,57,"mainHand","法杖","","史诗"],
      ["13938","噬骨铁针",62,57,"mainHand","魔杖","","精良"],
      ["13944","墓碑胸甲",62,57,"body","","皮甲","精良"],
      ["13951","活钢臂甲",62,57,"wrist","","板甲","精良"],
      ["13952","冰刃斧",62,57,"mainHand","单手斧","","精良"],
      ["13953","沉默之牙",62,57,"mainHand","单手剑","","精良"],
      ["13954","翠绿足垫",62,57,"feet","","皮甲","精良"],
      ["13955","石头护肩",61,56,"shoulder","","板甲","精良"],
      ["13956","尸魔腰带",61,56,"waist","","布甲","精良"],
      ["13957","石像鬼手套",61,56,"hands","","皮甲","精良"],
      ["13960","恶魔之心",61,56,"neck","","","精良"],
      ["13964","女巫之刃",62,57,"mainHand","匕首","","精良"],
      ["13967","疾风胫甲",61,56,"feet","","锁甲","精良"],
      ["13969","近卫臂甲",61,56,"wrist","","锁甲","精良"],
      ["13983","墓石战斧",62,57,"mainHand","双手斧","","精良"],
      ["14024","惊骇之爪",61,56,"mainHand","匕首","","精良"],
      ["14145","被诅咒的魔刃",18,13,"mainHand","单手剑","","精良"],
      ["14147","洞穴护腕",18,13,"wrist","","锁甲","精良"],
      ["14148","水晶腕轮",18,13,"wrist","","布甲","精良"],
      ["14149","地下斗篷",18,13,"back","","布甲","精良"],
      ["14150","招魂法袍",18,13,"body","","布甲","精良"],
      ["14151","圣歌之刃",18,13,"mainHand","匕首","","精良"],
      ["14340","寒冰巫妖法袍",62,57,"body","","布甲","精良"],
      ["14487","寒骨战锤",62,57,"mainHand","单手锤","","精良"],
      ["14502","霜冻束带",62,57,"waist","","皮甲","精良"],
      ["14503","死亡指节",62,57,"shoulder","","皮甲","精良"],
      ["14522","漩涡护腿",62,57,"legs","","锁甲","精良"],
      ["14525","骨节护手",62,57,"hands","","板甲","精良"],
      ["14528","断骨圆盾",62,57,"offHand","","盾牌","精良"],
      ["14531","恐怖骨锤",59,54,"mainHand","双手锤","","精良"],
      ["14537","尸光胫甲",62,57,"feet","","板甲","精良"],
      ["14538","行尸衬肩",62,57,"shoulder","","布甲","精良"],
      ["14539","骨环头盔",62,57,"head","","皮甲","精良"],
      ["14541","巴罗夫家族长剑",61,56,"mainHand","双手剑","","精良"],
      ["14545","鬼影护腿",62,57,"legs","","皮甲","精良"],
      ["14548","皇家肩甲",62,57,"shoulder","","锁甲","精良"],
      ["14576","玛杜克黑剑",59,54,"mainHand","单手剑","","精良"],
      ["14577","骨烟短裤",61,56,"legs","","布甲","精良"],
      ["14611","血链锁甲",61,56,"body","","锁甲","精良"],
      ["14612","血链护腿",61,56,"legs","","锁甲","精良"],
      ["14614","血链腰带",61,56,"waist","","锁甲","精良"],
      ["14615","血链护手",61,56,"hands","","锁甲","精良"],
      ["14616","血链战靴",61,56,"feet","","锁甲","精良"],
      ["14617","外科医生衬衣",1,1,"shirt","","","普通"],
      ["14620","亡骨束带",61,56,"waist","","板甲","精良"],
      ["14621","亡骨马靴",61,56,"feet","","板甲","精良"],
      ["14622","亡骨护手",61,56,"hands","","板甲","精良"],
      ["14623","亡骨腿甲",61,56,"legs","","板甲","精良"],
      ["14624","亡骨胸甲",61,56,"body","","板甲","精良"],
      ["14626","骨堆长袍",61,56,"body","","布甲","精良"],
      ["14629","骨堆腕轮",61,56,"wrist","","布甲","精良"],
      ["14631","骨堆长靴",61,56,"feet","","布甲","精良"],
      ["14632","骨堆护腿",61,56,"legs","","布甲","精良"],
      ["14633","骨堆衬肩",61,56,"shoulder","","布甲","精良"],
      ["14636","苍白腰带",61,56,"waist","","皮甲","精良"],
      ["14637","苍白护甲",61,56,"body","","皮甲","精良"],
      ["14638","苍白护腿",61,56,"legs","","皮甲","精良"],
      ["14640","苍白手套",61,56,"hands","","皮甲","精良"],
      ["14641","苍白长靴",61,56,"feet","","皮甲","精良"],
      ["16666","元素外衣",63,58,"body","","锁甲","精良"],
      ["16667","元素罩帽",62,57,"head","","锁甲","精良"],
      ["16668","元素护腿",61,56,"legs","","锁甲","精良"],
      ["16669","元素护肩",60,55,"shoulder","","锁甲","精良"],
      ["16670","元素长靴",59,54,"feet","","锁甲","精良"],
      ["16672","元素护手",59,54,"hands","","锁甲","精良"],
      ["16673","元素束腰",58,53,"waist","","锁甲","精良"],
      ["16674","野兽追猎者外套",63,58,"body","","锁甲","精良"],
      ["16675","野兽追猎者长靴",59,54,"feet","","锁甲","精良"],
      ["16676","野兽追猎者手套",59,54,"hands","","锁甲","精良"],
      ["16677","野兽追猎者之帽",62,57,"head","","锁甲","精良"],
      ["16678","野兽追猎者短裤",61,56,"legs","","锁甲","精良"],
      ["16679","野兽追猎者衬肩",60,55,"shoulder","","锁甲","精良"],
      ["16680","野兽追猎者腰带",58,53,"waist","","锁甲","精良"],
      ["16682","博学者长靴",59,54,"feet","","布甲","精良"],
      ["16683","博学者腕轮",57,52,"wrist","","布甲","精良"],
      ["16684","博学者手套",59,54,"hands","","布甲","精良"],
      ["16686","博学者头冠",62,57,"head","","布甲","精良"],
      ["16687","博学者护腿",61,56,"legs","","布甲","精良"],
      ["16688","博学者长袍",63,58,"body","","布甲","精良"],
      ["16689","博学者衬肩",60,55,"shoulder","","布甲","精良"],
      ["16690","虔诚长袍",63,58,"body","","布甲","精良"],
      ["16691","虔诚软鞋",59,54,"feet","","布甲","精良"],
      ["16692","虔诚护手",59,54,"hands","","布甲","精良"],
      ["16693","虔诚头冠",62,57,"head","","布甲","精良"],
      ["16694","虔诚长裙",61,56,"legs","","布甲","精良"],
      ["16696","虔诚腰带",58,53,"waist","","布甲","精良"],
      ["16698","鬼雾面具",62,57,"head","","布甲","精良"],
      ["16699","鬼雾护腿",61,56,"legs","","布甲","精良"],
      ["16700","鬼雾长袍",63,58,"body","","布甲","精良"],
      ["16701","鬼雾衬肩",60,55,"shoulder","","布甲","精良"],
      ["16703","鬼雾护腕",57,52,"wrist","","布甲","精良"],
      ["16704","鬼雾便鞋",59,54,"feet","","布甲","精良"],
      ["16705","鬼雾手套",59,54,"hands","","布甲","精良"],
      ["16706","野性之心外衣",63,58,"body","","皮甲","精良"],
      ["16707","迅影罩帽",62,57,"head","","皮甲","精良"],
      ["16708","迅影肩甲",60,55,"shoulder","","皮甲","精良"],
      ["16709","迅影短裤",61,56,"legs","","皮甲","精良"],
      ["16710","迅影护腕",57,52,"wrist","","皮甲","精良"],
      ["16711","迅影长靴",59,54,"feet","","皮甲","精良"],
      ["16712","迅影手套",59,54,"hands","","皮甲","精良"],
      ["16713","迅影腰带",58,53,"waist","","皮甲","精良"],
      ["16715","野性之心长靴",59,54,"feet","","皮甲","精良"],
      ["16716","野性之心腰带",58,53,"waist","","皮甲","精良"],
      ["16717","野性之心手套",59,54,"hands","","皮甲","精良"],
      ["16718","野性之心肩甲",60,55,"shoulder","","皮甲","精良"],
      ["16719","野性之心褶裙",61,56,"legs","","皮甲","精良"],
      ["16720","野性之心兜帽",62,57,"head","","皮甲","精良"],
      ["16721","迅影外套",63,58,"body","","皮甲","精良"],
      ["16722","光铸护腕",57,52,"wrist","","板甲","精良"],
      ["16724","光铸护手",59,54,"hands","","板甲","精良"],
      ["16725","光铸战靴",59,54,"feet","","板甲","精良"],
      ["16726","光铸胸甲",63,58,"body","","板甲","精良"],
      ["16727","光铸头盔",62,57,"head","","板甲","精良"],
      ["16728","光铸腿铠",61,56,"legs","","板甲","精良"],
      ["16729","光铸肩铠",60,55,"shoulder","","板甲","精良"],
      ["16730","勇气胸甲",63,58,"body","","板甲","精良"],
      ["16731","勇气头盔",62,57,"head","","板甲","精良"],
      ["16732","勇气腿铠",61,56,"legs","","板甲","精良"],
      ["16733","勇气肩甲",60,55,"shoulder","","板甲","精良"],
      ["16734","勇气战靴",59,54,"feet","","板甲","精良"],
      ["16735","勇气护腕",57,52,"wrist","","板甲","精良"],
      ["16737","勇气护手",59,54,"hands","","板甲","精良"],
      ["18043","煤工长靴",57,52,"feet","","皮甲","精良"],
      ["18044","霍尔雷的酒杯",57,52,"mainHand","单手锤","","精良"],
      ["18082","祖穆拉恩的能量法杖",48,43,"mainHand","法杖","","精良"],
      ["18083","苏玛赞护手",48,43,"hands","","布甲","精良"],
      ["18102","龙骑兵长靴",63,58,"feet","","布甲","精良"],
      ["18103","沉思指环",63,58,"finger","","","精良"],
      ["18104","野性之潮腰带",63,58,"waist","","锁甲","精良"],
      ["18301","蕾瑟塔蒂丝的魔杖",58,53,"mainHand","魔杖","","精良"],
      ["18302","活力指环",58,53,"finger","","","精良"],
      ["18305","破水护腿",58,53,"legs","","板甲","精良"],
      ["18306","暗影迷雾手套",58,53,"hands","","布甲","精良"],
      ["18307","破潮软鞋",58,53,"feet","","布甲","精良"],
      ["18308","聪明帽",58,53,"head","","皮甲","精良"],
      ["18309","恢复手套",59,54,"hands","","皮甲","精良"],
      ["18310","恶魔弯刀",59,54,"mainHand","单手剑","","精良"],
      ["18311","奎尔多雷导能魔杖",58,53,"mainHand","法杖","","精良"],
      ["18312","充能胸甲",59,54,"body","","板甲","精良"],
      ["18313","警觉头盔",58,53,"head","","板甲","精良"],
      ["18314","恶魔狡诈之戒",59,54,"finger","","","精良"],
      ["18315","恶魔力量之戒",59,54,"finger","","","精良"],
      ["18316","黑曜石权杖",58,53,"offHand","","","精良"],
      ["18317","暴雨护符",58,53,"neck","","","精良"],
      ["18318","怜悯胫甲",59,54,"feet","","锁甲","精良"],
      ["18319","炽热头盔",58,53,"head","","锁甲","精良"],
      ["18320","恶魔疾行肩甲",58,53,"shoulder","","锁甲","精良"],
      ["18321","高能魔棒",59,54,"mainHand","单手锤","","精良"],
      ["18322","海风长靴",58,53,"feet","","皮甲","精良"],
      ["18323","萨特强弓",58,53,"mainHand","弓","","精良"],
      ["18324","削浪者",58,53,"mainHand","双手斧","","精良"],
      ["18325","魔皮软帽",58,53,"head","","皮甲","精良"],
      ["18326","剃刀护手",59,54,"hands","","板甲","精良"],
      ["18327","刺藤腰带",59,54,"waist","","布甲","精良"],
      ["18328","影木披风",59,54,"back","","布甲","精良"],
      ["18345","低语戒指",60,55,"finger","","","精良"],
      ["18346","无丝长裤",60,55,"legs","","布甲","精良"],
      ["18347","精衡战斧",61,56,"mainHand","单手斧","","精良"],
      ["18349","精准护手",61,56,"hands","","锁甲","精良"],
      ["18350","魔法增幅披风",61,56,"back","","布甲","精良"],
      ["18351","魔法封印护腕",61,56,"wrist","","板甲","精良"],
      ["18352","石化树皮盾牌",61,56,"offHand","","盾牌","精良"],
      ["18353","石花法杖",61,56,"mainHand","法杖","","精良"],
      ["18354","匹姆吉布的项圈",60,55,"trinket","","","精良"],
      ["18370","警惕护符",62,57,"trinket","","","精良"],
      ["18371","心灵之流",61,56,"trinket","","","精良"],
      ["18372","新月之刃",62,57,"mainHand","匕首","","精良"],
      ["18373","宁静胸甲",62,57,"body","","皮甲","精良"],
      ["18374","火痕护肩",62,57,"shoulder","","皮甲","精良"],
      ["18375","日蚀护腕",62,57,"wrist","","皮甲","精良"],
      ["18376","古旧钉锤",62,57,"mainHand","单手锤","","精良"],
      ["18377","迅捷手套",62,57,"hands","","皮甲","精良"],
      ["18378","银月护腿",62,57,"legs","","锁甲","精良"],
      ["18379","憎恶胫甲",62,57,"feet","","锁甲","精良"],
      ["18380","怪异强化腿甲",62,57,"legs","","板甲","精良"],
      ["18381","邪眼坠饰",62,57,"neck","","","精良"],
      ["18382","脉动披风",62,57,"back","","布甲","精良"],
      ["18383","附力护手",61,56,"hands","","板甲","精良"],
      ["18384","胆汁肩铠",62,57,"shoulder","","板甲","精良"],
      ["18385","永恒长夜法袍",62,57,"body","","布甲","精良"],
      ["18386","教士长裤",61,56,"legs","","布甲","精良"],
      ["18387","火花手套",60,55,"hands","","布甲","精良"],
      ["18388","破石者",62,57,"mainHand","弩","","精良"],
      ["18389","和谐披风",62,57,"back","","布甲","精良"],
      ["18390","苔藓护腿",61,57,"legs","","皮甲","精良"],
      ["18391","眼柄束带",62,57,"waist","","皮甲","精良"],
      ["18392","混乱匕首",62,57,"mainHand","匕首","","精良"],
      ["18393","扭木腰带",61,56,"waist","","锁甲","精良"],
      ["18394","恶魔嚎叫护腕",62,57,"wrist","","锁甲","精良"],
      ["18395","碧绿烈焰戒指",62,57,"finger","","","精良"],
      ["18396","心灵雕刻者",62,57,"mainHand","单手剑","","精良"],
      ["18397","法师长老饰物",61,56,"neck","","","精良"],
      ["18425","克雷格的杯子",60,55,"offHand","","","精良"],
      ["18450","燃烧法袍",60,55,"body","","布甲","优秀"],
      ["18451","土狼皮带",60,55,"waist","","皮甲","优秀"],
      ["18458","谦虚护臂",60,55,"wrist","","锁甲","优秀"],
      ["18459","豪侠护腕",60,55,"wrist","","板甲","优秀"],
      ["18460","简易手持火炮",60,55,"mainHand","枪械","","优秀"],
      ["18462","粗糙的骨制手套",60,55,"mainHand","拳套","","优秀"],
      ["18463","食人魔小刀",60,55,"mainHand","单手剑","","优秀"],
      ["18464","戈多克鼻环",60,55,"finger","","","优秀"],
      ["18483","法力引导魔杖",61,56,"mainHand","魔杖","","精良"],
      ["18484","克鲁什之刃",61,56,"mainHand","单手剑","","精良"],
      ["18485","观察者盾牌",61,56,"offHand","","盾牌","精良"],
      ["18490","洞悉兜帽",61,56,"head","","皮甲","精良"],
      ["18493","巨大的铁护肩",60,55,"shoulder","","板甲","精良"],
      ["18494","洞穴守卫护肩",60,55,"shoulder","","锁甲","精良"],
      ["18496","紫罗兰披风",60,55,"back","","布甲","精良"],
      ["18497","庄严护腕",60,55,"wrist","","布甲","精良"],
      ["18498","修剪器",60,55,"mainHand","单手斧","","精良"],
      ["18502","巨型长刃",62,57,"mainHand","长柄武器","","精良"],
      ["18503","克罗卡斯的胸甲",62,57,"body","","板甲","精良"],
      ["18505","沼泽鳄皮腰带",62,57,"waist","","皮甲","精良"],
      ["18507","圆月长靴",62,57,"feet","","布甲","精良"],
      ["18520","残暴之刃",63,58,"mainHand","双手剑","","精良"],
      ["18521","肮脏的金属靴",63,58,"feet","","板甲","精良"],
      ["18522","食人魔大王指环",63,58,"finger","","","精良"],
      ["18523","明亮的石头",63,58,"offHand","","","精良"],
      ["18524","毁灭护腿",63,58,"legs","","锁甲","精良"],
      ["18525","繁荣护腕",63,58,"wrist","","皮甲","精良"],
      ["18526","食人魔领袖之冠",63,58,"head","","布甲","精良"],
      ["18527","和谐护手",63,58,"hands","","锁甲","精良"],
      ["18680","上古骨弓",61,56,"mainHand","弓","","精良"],
      ["18681","葬礼披肩",61,56,"shoulder","","布甲","精良"],
      ["18682","食尸鬼皮护腿",61,56,"legs","","皮甲","精良"],
      ["18683","薄暮之锤",61,56,"mainHand","单手锤","","精良"],
      ["18684","乳光微泛之戒",61,56,"finger","","","精良"],
      ["18686","骨魔护肩",62,57,"shoulder","","锁甲","精良"],
      ["18689","幽灵披风",62,57,"back","","布甲","精良"],
      ["18690","怨灵腿甲",62,57,"legs","","板甲","精良"],
      ["18691","黑暗顾问坠饰",61,56,"neck","","","精良"],
      ["18692","死亡骑士马靴",59,54,"feet","","板甲","精良"],
      ["18693","寒冷护手",62,57,"hands","","布甲","精良"],
      ["18694","暗影锁甲护胫",62,57,"feet","","锁甲","精良"],
      ["18695","锢法宝典",62,57,"offHand","","","精良"],
      ["18696","无序符文盾",62,57,"offHand","","盾牌","精良"],
      ["18716","灰烬覆盖的靴子",61,56,"feet","","皮甲","精良"],
      ["18717","大十字军之锤",63,58,"mainHand","双手锤","","精良"],
      ["18718","大十字军的头盔",63,58,"head","","板甲","精良"],
      ["18720","纳斯雷兹姆护肩",63,58,"shoulder","","布甲","精良"],
      ["18721","掩护束带",61,56,"waist","","锁甲","精良"],
      ["18722","死亡之握",62,57,"hands","","板甲","精良"],
      ["18723","生命项链",62,57,"neck","","","精良"],
      ["18725","和平制造者",59,54,"mainHand","长柄武器","","精良"],
      ["18726","巴瑟拉斯镇长的腕轮",59,54,"wrist","","皮甲","精良"],
      ["18727","血红毡帽",59,54,"head","","布甲","精良"],
      ["18728","安娜丝塔丽的传家宝",60,55,"neck","","","精良"],
      ["18729","尖啸之弓",60,55,"mainHand","弓","","精良"],
      ["18730","暗影花边裹手",60,55,"hands","","布甲","精良"],
      ["18734","暗月披风",62,57,"back","","布甲","精良"],
      ["18735","玛勒基的裹足",62,57,"feet","","布甲","精良"],
      ["18737","斩骨手斧",62,57,"mainHand","单手斧","","精良"],
      ["18738","虫壳强弩",61,56,"mainHand","弩","","精良"],
      ["18739","虫壳板甲护腿",61,56,"legs","","板甲","精良"],
      ["18740","图萨丁腰带",61,56,"waist","","布甲","精良"],
      ["18754","魔能护腕",62,57,"wrist","","板甲","精良"],
      ["18755","克索诺斯火棍",62,57,"mainHand","枪械","","精良"],
      ["18756","恐怖卫士之盾",62,57,"offHand","","盾牌","精良"],
      ["18757","恶魔衬肩",62,57,"shoulder","","布甲","精良"],
      ["19507","审讯者披肩",42,37,"shoulder","","布甲","精良"],
      ["19508","烙印皮护腕",42,37,"wrist","","皮甲","精良"],
      ["19509","生锈的锁甲战靴",42,37,"feet","","锁甲","精良"],
      ["22204","名望护腕",60,55,"wrist","","皮甲","精良"],
      ["22207","追猎腰带",60,55,"waist","","锁甲","精良"],
      ["22208","熔岩石锤",58,53,"mainHand","双手锤","","精良"],
      ["22212","石傀儡肩铠",56,51,"shoulder","","锁甲","精良"],
      ["22223","工头的面甲",55,50,"head","","板甲","精良"],
      ["22231","凯瑟尔的精准之靴",61,56,"feet","","布甲","精良"],
      ["22232","神射手束带",61,56,"waist","","锁甲","精良"],
      ["22234","失落希望衬肩",53,48,"shoulder","","布甲","精良"],
      ["22240","凋零绝望胫甲",53,48,"feet","","锁甲","精良"],
      ["22241","黑暗守望者肩甲",57,52,"shoulder","","皮甲","精良"],
      ["22242","维雷克的束缚",56,51,"waist","","锁甲","精良"],
      ["22247","虔诚医者长靴",63,58,"feet","","布甲","精良"],
      ["22253","失落之书",63,58,"offHand","","","精良"],
      ["22267","织法者头巾",63,60,"head","","布甲","精良"],
      ["22268","龙人能量徽章",63,58,"trinket","","","精良"],
      ["22269","暗影徘徊者披风",63,58,"back","","布甲","精良"],
      ["22275","火苔长靴",57,52,"feet","","皮甲","精良"],
      ["22302","铁纹罩帽",63,58,"head","","布甲","精良"],
      ["22303","铁纹短裤",62,57,"legs","","布甲","精良"],
      ["22304","铁纹手套",61,56,"hands","","布甲","精良"],
      ["22306","铁纹腰带",61,56,"waist","","布甲","精良"],
      ["22311","铁纹长靴",61,56,"feet","","布甲","精良"],
      ["22313","铁纹护腕",61,56,"wrist","","布甲","精良"],
      ["22314","猎手之矛",61,56,"mainHand","长柄武器","","精良"],
      ["22315","新生之锤",61,56,"mainHand","单手锤","","精良"],
      ["22319","神圣权力之书",61,56,"offHand","","","精良"],
      ["22321","维姆萨拉克之心",61,56,"trinket","","","精良"],
      ["22322","腭骨粉碎者",61,56,"mainHand","单手锤","","精良"],
      ["22325","狡诈者腰带",61,56,"waist","","皮甲","精良"],
      ["22326","阿玛加姆的指环",63,58,"finger","","","精良"],
      ["22331","坚韧英雄指环",62,57,"finger","","","精良"],
      ["22332","通灵之刃",62,57,"mainHand","单手剑","","精良"],
      ["22333","圣力之锤",62,57,"mainHand","双手锤","","精良"],
      ["22335","瓦塔拉克公爵的命令法杖",63,58,"mainHand","法杖","","精良"],
      ["22336","军团徽记龙盾",63,58,"offHand","","盾牌","精良"],
      ["22337","统御披风",63,58,"back","","布甲","精良"],
      ["22339","巫师符文指环",63,58,"finger","","","精良"],
      ["22340","迅捷坠饰",63,58,"neck","","","精良"],
      ["22342","折磨护腿",63,58,"legs","","布甲","精良"],
      ["22343","残暴护手",63,58,"hands","","锁甲","精良"],
      ["22345","潮汐图腾",62,57,"relic","","","精良"],
      ["22394","混乱法杖",62,57,"mainHand","法杖","","精良"],
      ["22395","怒气图腾",57,52,"relic","","","精良"],
      ["22397","凶猛神像",57,52,"relic","","","精良"],
      ["22398","活力神像",62,57,"relic","","","精良"],
      ["22400","真言圣契",57,52,"relic","","","精良"],
      ["22401","希望圣契",62,57,"relic","","","精良"],
      ["22403","珠光贝壳项链",61,56,"neck","","","精良"],
      ["22404","威利的痒痒挠",61,56,"mainHand","拳套","","精良"],
      ["22405","血色十字军衬肩",61,56,"shoulder","","布甲","精良"],
      ["22406","救赎",61,56,"mainHand","法杖","","精良"],
      ["22407","新月头盔",61,56,"head","","皮甲","精良"],
      ["22408","雷特森的魔晶手杖",63,58,"mainHand","魔杖","","精良"],
      ["22409","月牙外套",63,58,"body","","皮甲","精良"],
      ["22410","灵巧护手",63,58,"hands","","锁甲","精良"],
      ["22411","刽子手的头盔",63,58,"head","","板甲","精良"],
      ["22412","图萨丁衬肩",63,58,"shoulder","","布甲","精良"],
      ["22433","莫里希奥的统御指环",63,58,"finger","","","精良"],
      ["22472","凶猛之靴",61,56,"feet","","皮甲","精良"],
      ["23198","蛮兽神像",65,60,"relic","","","精良"],
      ["23200","持久图腾",65,60,"relic","","","精良"],
      ["23201","神性圣契",65,60,"relic","","","精良"],
      ["252455","防御者的皮头盔",30,25,"head","","皮甲","精良"],
      ["252456","图腾师的皮头盔",30,25,"head","","皮甲","精良"],
      ["252512","争斗者的皮盔",30,25,"head","","皮甲","精良"],
      ["252513","捕兽者的皮盔",30,25,"head","","皮甲","精良"],
      ["252514","风暴行者的皮盔",30,25,"head","","皮甲","精良"],
      ["252515","智慧皮盔",30,25,"head","","皮甲","精良"],
      ["272996","穴居人节杖",18,13,"mainHand","单手锤","","精良"],
      ["272998","骨质指虎",18,13,"mainHand","拳套","","精良"],
      ["272999","野蛮十字弓",18,13,"mainHand","弩","","精良"],
      ["273003","灼热匕首",18,13,"mainHand","匕首","","精良"],
      ["273005","萨特皮披风",18,13,"back","","布甲","精良"],
      ["273007","裂谷行者",18,13,"feet","","皮甲","精良"],
      ["273289","食人魔缠腰",22,17,"legs","","布甲","精良"],
      ["273293","带锯护腕",21,16,"wrist","","锁甲","精良"],
      ["273297","地精之锤",23,18,"mainHand","单手锤","","精良"],
      ["273298","卢基的望远镜",23,18,"trinket","","","精良"],
      ["273456","牢房看守的利爪",22,17,"mainHand","拳套","","精良"],
      ["273457","巫师项圈",22,17,"neck","","","精良"],
      ["273637","席瓦莱恩之刃",26,21,"mainHand","单手剑","","精良"],
      ["273643","狼人杀手护符",26,21,"trinket","","","精良"],
      ["273645","盲眼守卫的视界",26,21,"head","","布甲","精良"],
      ["273646","被咬过一半的靴子",27,22,"feet","","锁甲","精良"],
      ["273647","座狼皮护腿",26,21,"legs","","皮甲","精良"],
      ["273804","行刑者衬肩",26,21,"shoulder","","皮甲","精良"],
      ["273805","黑石护甲",26,21,"body","","皮甲","精良"],
      ["273806","黑暗部落指环",26,21,"finger","","","精良"],
      ["273807","爆破腰带",29,24,"waist","","皮甲","精良"],
      ["273808","破桥护腕",29,24,"wrist","","布甲","精良"],
      ["273809","火腿的砍肉斧",30,25,"mainHand","单手斧","","精良"],
      ["273810","食人魔护手",30,25,"hands","","锁甲","精良"],
      ["273811","重置的武器架",30,25,"offHand","","盾牌","精良"],
      ["273817","盗墓者的铁锹",28,23,"mainHand","双手锤","","精良"],
      ["273819","碎骨者",28,23,"mainHand","长柄武器","","精良"],
      ["273820","潜影者之戒",28,23,"finger","","","精良"],
      ["273824","迪菲亚越狱者",31,26,"hands","","皮甲","精良"],
      ["273825","红毛纺披风",31,26,"back","","布甲","精良"],
      ["273827","债务催收员",31,26,"mainHand","单手剑","","精良"],
      ["273829","隐藏的轻型弩",31,26,"mainHand","弩","","精良"],
      ["274290","痛行者圆盾",34,29,"offHand","","盾牌","精良"],
      ["274291","抛光的颅帽",36,31,"head","","锁甲","精良"],
      ["274292","驯犬者的回旋镖",36,31,"mainHand","投掷武器","","精良"],
      ["274293","破咒轻弩",39,34,"mainHand","弩","","精良"],
      ["274294","图书馆漫步靴",39,34,"feet","","布甲","优秀"],
      ["274295","赤红之光指环",42,37,"finger","","","精良"],
      ["274380","腐朽血肉护腕",42,37,"wrist","","布甲","精良"],
      ["274381","凛风脊骨",43,38,"mainHand","法杖","","精良"],
      ["274385","憎恶锁链",42,37,"neck","","","精良"],
      ["274638","沙怒肩铠",47,42,"shoulder","","锁甲","精良"],
      ["274639","祭祀链甲外衣",47,42,"body","","锁甲","精良"],
      ["274641","塞卡的最后一口气",47,42,"trinket","","","精良"],
      ["274642","鲜血仪式戒指",48,43,"finger","","","精良"],
      ["274643","切肠短斧",48,43,"mainHand","投掷武器","","精良"],
      ["274644","不朽头饰",48,43,"head","","锁甲","精良"],
      ["274645","沙漠通灵塔披风",48,43,"back","","布甲","精良"],
      ["274651","狂热者板甲",48,43,"body","","板甲","精良"],
      ["274652","水之墙",48,43,"offHand","","盾牌","精良"],
      ["274653","深渊仪式束带",48,43,"waist","","锁甲","精良"],
      ["274657","多头蛇皮护腿",48,43,"legs","","皮甲","精良"],
      ["276069","丧钟之槌",59,54,"mainHand","双手锤","","精良"],
      ["276071","黑色战盔",59,54,"head","","板甲","精良"],
      ["276072","魂织披风",61,56,"back","","布甲","精良"],
      ["276073","被诅咒者指环",61,56,"finger","","","精良"],
      ["276394","奢华吸烟装",59,54,"body","","布甲","精良"],
      ["276395","格里姆的打包手套",59,54,"hands","","布甲","精良"],
      ["276396","艾兹拉的真品印戒",59,54,"finger","","","精良"],
      ["276397","狂热者之手",60,55,"mainHand","双手锤","","精良"],
      ["276398","血色恶意",60,55,"mainHand","单手锤","","精良"],
      ["276399","血色十字军堡垒之胸甲",60,55,"body","","板甲","精良"],
      ["276403","血色碎骨者",60,55,"mainHand","双手锤","","精良"],
      ["276404","精工赤红战锤",60,55,"mainHand","单手锤","","精良"],
      ["276419","光冠战锤",60,55,"mainHand","单手锤","","精良"],
      ["276434","黑衣守卫颅帽",60,55,"head","","锁甲","精良"],
      ["276455","铸剑师手套",60,55,"hands","","皮甲","精良"],
      ["276456","受瘟疫污染的圆盾",60,55,"offHand","","盾牌","精良"],
      ["276877","酒术士睡帽",55,50,"head","","布甲","精良"],
      ["276879","密室壁垒",56,51,"offHand","","盾牌","精良"],
      ["276884","维雷克的忠诚裹腕",56,51,"wrist","","布甲","精良"],
      ["284715","大副的戒指",22,17,"finger","","","精良"],
    ];
    /* 掉落表：副本 → 首领序号(1 起) → [[物品ID, 掉率]] */
    const drops = {"shadowfang":{"1":[["273456",0.292],["273457",0.3],["5254",0.287]],"2":[["1292",0.296],["6226",0.309],["6633",0.303]],"3":[["273637",0.32],["6321",0.32],["6323",0.334]],"4":[["273643",0.321],["3191",0.333],["6320",0.309],["6341",0.094]],"5":[["273645",0.326],["6318",0.305],["6319",0.309]],"6":[["273646",0.304],["3230",0.31],["6340",0.311]],"7":[["1318",0.15],["2292",0.15],["273647",0.278],["3748",0.324],["6314",0.306]],"8":[["6220",0.294],["6324",0.296],["6392",0.28]]},"stormwind":{"1":[["273804",0.276],["273805",0.301],["273806",0.304]],"2":[["2280",0.325],["252455",0.15],["252512",0.15],["252513",0.15],["252515",0.15],["273807",0.304],["273808",0.276]],"3":[["252513",0.15],["273809",0.343],["273810",0.267],["273811",0.315]],"4":[["252456",0.15],["252512",0.15],["252514",0.15],["252515",0.15],["273817",0.309],["273819",0.28],["273820",0.282]],"5":[["252455",0.15],["252456",0.15],["252515",0.15],["273824",0.201],["273825",0.211],["273827",0.241],["273829",0.18]]},"razorfen":{"1":[["10775",0.327],["10776",0.338],["10777",0.32]],"2":[["10760",0.334],["10766",0.305],["274380",0.342]],"3":[["10769",0.316],["10770",0.341],["10771",0.33]],"4":[["10758",0.384],["10767",0.287],["10768",0.316]],"5":[["10772",0.332],["10774",0.323],["274385",0.327]],"6":[["10761",0.338],["10762",0.297],["10763",0.282],["10764",0.288],["10765",0.258],["274381",0.278]]},"diremaul":{"1":[["18306",0.15],["18308",0.15],["18313",0.22],["18319",0.235],["18323",0.145]],"2":[["18305",0.177],["18307",0.198],["18317",0.129],["18322",0.226],["18324",0.21]],"3":[["18301",0.15],["18302",0.241],["18311",0.216],["18325",0.228],["18354",0.15]],"4":[["18316",0.244],["18320",0.15]],"5":[["18309",0.201],["18310",0.213],["18312",0.157],["18314",0.142],["18315",0.173],["18318",0.173],["18321",0.181],["18326",0.205],["18327",0.161],["18328",0.193]],"6":[["22304",0.15],["22314",0.15],["22315",0.15],["22345",0.15],["22401",0.15],["22472",0.15]],"7":[["18352",0.232],["18353",0.261],["18390",0.217],["18393",0.251]],"8":[["18347",0.239],["18349",0.217],["18383",0.283],["18386",0.145]],"9":[["18350",0.145],["18351",0.182],["18371",0.151],["18374",0.214],["18397",0.258]],"10":[["18370",0.189],["18372",0.172],["18377",0.18],["18379",0.131],["18381",0.246],["18384",0.197],["18385",0.213],["18389",0.131],["18391",0.172],["18394",0.246]],"11":[["18373",0.188],["18375",0.202],["18376",0.149],["18378",0.216],["18380",0.178],["18382",0.197],["18388",0.149],["18392",0.236],["18395",0.183],["18396",0.231]],"12":[["18450",0.069],["18451",0.09],["18458",0.138],["18459",0.076],["18460",0.076],["18462",0.062],["18463",0.09],["18464",0.041],["18493",0.083],["18494",0.076],["18496",0.062],["18497",0.048],["18498",0.062]],"13":[["18425",0.15]],"14":[["18450",0.119],["18451",0.128],["18458",0.138],["18459",0.037],["18460",0.128],["18462",0.119],["18463",0.165],["18464",0.156],["18493",0.15],["18494",0.15],["18496",0.15],["18497",0.15],["18498",0.15]],"15":[["18450",0.09],["18451",0.057],["18458",0.066],["18459",0.123],["18460",0.041],["18462",0.164],["18463",0.098],["18464",0.049],["18493",0.057],["18494",0.041],["18496",0.09],["18497",0.049],["18498",0.074]],"16":[["18502",0.215],["18503",0.092],["18505",0.354],["18507",0.246]],"17":[["18483",0.424],["18484",0.364],["18485",0.515],["18490",0.409]],"18":[["18520",0.203],["18521",0.22],["18522",0.22],["18523",0.269],["18524",0.253],["18525",0.209],["18526",0.22],["18527",0.209]],"19":[["18754",0.15],["18755",0.15],["18756",0.15],["18757",0.15]],"20":[["18345",0.15],["18346",0.15],["18387",0.15]]},"ragefire":{"1":[["272996",0.318],["272998",0.338],["272999",0.308]],"2":[["14145",0.299],["14148",0.28],["14149",0.299]],"3":[["14147",0.3],["14150",0.317],["14151",0.321]],"4":[["273003",0.333],["273005",0.329],["273007",0.304]]},"deadmines":{"1":[["273289",0.322],["5187",0.315],["872",0.326]],"2":[["273293",0.309],["5194",0.3],["5195",0.322]],"3":[["5443",0.456],["5444",0.521]],"4":[["1156",0.317],["273297",0.317],["5199",0.319]],"5":[["10403",0.31],["5200",0.319],["5201",0.309]],"6":[["284715",0.236],["5192",0.248],["5196",0.236],["7230",0.246]],"7":[["273298",0.291],["5197",0.306],["5198",0.291]],"8":[["10399",0.204],["5191",0.212],["5193",0.193],["5202",0.188]]},"scarlet":{"1":[["252455",0.15],["252513",0.15],["274290",0.322],["7682",0.321],["7683",0.301]],"2":[["252455",0.15],["252513",0.15],["274291",0.338],["7684",0.336],["7685",0.308]],"3":[["274292",0.288],["3456",0.25],["7710",0.345],["7756",0.306]],"4":[["274293",0.296],["274294",0.292],["7711",0.326],["7712",0.307],["7713",0.305],["7714",0.31]],"5":[["10330",0.118],["274295",0.25],["7717",0.252],["7718",0.241],["7719",0.239]],"6":[["19507",0.304],["19508",0.333],["19509",0.356]],"7":[["10330",0.15],["7720",0.326],["7721",0.318],["7722",0.333],["7723",0.15],["7724",0.15],["7726",0.15]]},"zulfarrak":{"1":[["274651",0.292],["274652",0.299],["274653",0.287]],"2":[["274657",0.297],["9467",0.312],["9469",0.335]],"3":[["9379",0.113],["9484",0.001],["9639",0.301],["9640",0.243],["9641",0.258]],"4":[["274638",0.3],["274639",0.289],["274641",0.348]],"5":[["18082",0.318],["18083",0.283],["274642",0.256]],"6":[["274643",0.309],["274644",0.328],["274645",0.264]],"7":[["9470",0.216],["9473",0.244],["9474",0.241],["9475",0.239]],"8":[["11086",0.118],["9476",0.245],["9477",0.296],["9478",0.299],["9479",0.101]]},"blackrockdepths":{"1":[["11624",0.235],["11625",0.26],["11626",0.229],["22240",0.229]],"2":[["11630",0.885],["11631",0.262],["11632",0.217],["22234",0.211],["22397",0.214]],"3":[["11623",0.253],["11627",0.216],["11628",0.257],["11629",0.247]],"6":[["11747",0.22],["11748",0.231],["11749",0.243],["11750",0.246]],"7":[["11764",0.252],["11765",0.238],["11766",0.214],["11767",0.242]],"8":[["11755",0.15],["11782",0.234],["11783",0.245],["11784",0.211],["22241",0.257],["22242",0.15],["276884",0.15]],"9":[["11839",0.211],["11840",0.15],["11841",0.258],["11842",0.228],["22223",0.228]],"10":[["11802",0.228],["11803",0.214],["11805",0.238],["11807",0.228]],"11":[["11810",0.13],["11816",0.222],["11817",0.168],["11820",0.18],["11821",0.13]],"12":[["11669",0.205],["11819",0.242],["11822",0.212],["11823",0.237]],"13":[["11735",0.234],["18043",0.223],["18044",0.245],["22275",0.202]],"14":[["11744",0.241],["11745",0.207],["22212",0.266],["276879",0.235]],"15":[["11742",0.206],["2662",0.175],["2663",0.21]],"16":[["12791",0.319],["12793",0.222],["276877",0.193]],"18":[["11808",0.005],["11809",0.199],["11812",0.256],["11814",0.227],["11832",0.269]],"19":[["11920",0.15],["11921",0.15],["11922",0.15],["11923",0.15],["11925",0.15],["11926",0.15],["11927",0.15],["11929",0.15]],"20":[["11746",0.189],["11935",0.181],["22208",0.202],["22395",0.202],["22400",0.145]],"21":[["12553",0.222],["12554",0.148],["12556",0.148],["12557",0.222]],"22":[["11684",0.012],["11815",0.192],["11924",0.19],["11928",0.23],["11930",0.197],["11931",0.173],["11932",0.147],["11933",0.206],["11934",0.192],["22204",0.166],["22207",0.182]]},"scholomance":{"1":[["13955",0.24],["13956",0.196],["13957",0.164],["13960",0.232],["13967",0.184],["13969",0.184],["13983",0.232],["14024",0.268],["16734",0.2]],"2":[["14541",0.12],["14545",0.125],["14548",0.095],["16701",0.2],["18689",0.115],["18690",0.1],["22394",0.14]],"3":[["14528",0.11],["14531",0.138],["14537",0.126],["14538",0.165],["14539",0.11],["16711",0.161],["18686",0.134]],"4":[["14576",0.078],["18692",0.044],["276069",0.15],["276071",0.15]],"5":[["14577",0.054],["18691",0.043],["276072",0.15],["276073",0.15]],"6":[["22303",0.15],["22326",0.15],["22331",0.15],["22332",0.15],["22333",0.15]],"7":[["13314",0.042],["13952",0.158],["14340",0.133],["14487",0.189],["14502",0.14],["14503",0.165],["14522",0.133],["14525",0.133],["16689",0.193],["18693",0.158],["18694",0.123],["18695",0.179],["18696",0.168]],"8":[["14611",0.016],["14612",0.004],["14614",0.012],["14615",0.008],["14616",0.008],["14620",0.008],["14621",0.004],["14622",0.008],["14623",0.008],["14624",0.008],["14626",0.012],["14629",0.028],["14631",0.008],["14632",0.016],["14633",0.004],["14636",0.012],["14637",0.008],["14638",0.004],["14640",0.004],["14641",0.012],["16710",0.04],["18680",0.004],["18681",0.016],["18682",0.012],["18683",0.004],["18684",0.004],["23200",0.032],["23201",0.012]],"9":[["14611",0.025],["14612",0.025],["14614",0.018],["14615",0.036],["14616",0.039],["14617",0.014],["14620",0.011],["14621",0.022],["14622",0.018],["14623",0.022],["14624",0.014],["14626",0.018],["14629",0.032],["14631",0.036],["14632",0.025],["14633",0.032],["14636",0.014],["14637",0.022],["14638",0.039],["14640",0.032],["14641",0.032],["16684",0.179],["18680",0.022],["18681",0.018],["18682",0.004],["18683",0.014],["18684",0.025],["23200",0.065],["23201",0.104]],"10":[["14611",0.011],["14612",0.022],["14614",0.004],["14615",0.022],["14616",0.013],["14620",0.018],["14621",0.022],["14622",0.022],["14623",0.022],["14624",0.013],["14626",0.009],["14629",0.004],["14631",0.004],["14632",0.022],["14633",0.022],["14636",0.004],["14637",0.012],["14638",0.022],["14640",0.009],["14641",0.004],["16705",0.211],["18680",0.009],["18681",0.012],["18682",0.012],["18683",0.009],["18684",0.012],["23200",0.009],["23201",0.004]],"11":[["14611",0.004],["14612",0.004],["14614",0.011],["14615",0.011],["14616",0.011],["14620",0.008],["14621",0.008],["14622",0.019],["14623",0.015],["14624",0.011],["14626",0.008],["14629",0.004],["14631",0.004],["14632",0.004],["14633",0.004],["14636",0.022],["14637",0.015],["14638",0.011],["14640",0.004],["14641",0.008],["16716",0.034],["18680",0.011],["18681",0.008],["18682",0.008],["18683",0.019],["18684",0.004],["23200",0.026],["23201",0.008]],"12":[["14611",0.032],["14612",0.028],["14614",0.028],["14615",0.023],["14616",0.023],["14620",0.009],["14621",0.018],["14622",0.009],["14623",0.055],["14624",0.018],["14626",0.014],["14629",0.023],["14631",0.023],["14632",0.023],["14633",0.032],["14636",0.037],["14637",0.032],["14638",0.018],["14640",0.023],["14641",0.041],["16722",0.023],["18680",0.023],["18681",0.005],["18682",0.028],["18683",0.037],["18684",0.037],["23200",0.133],["23201",0.11]],"13":[["14611",0.15],["14612",0.024],["14614",0.004],["14615",0.004],["14616",0.004],["14620",0.004],["14621",0.004],["14622",0.008],["14623",0.004],["14624",0.008],["14626",0.004],["14629",0.004],["14631",0.004],["14632",0.004],["14633",0.012],["14636",0.012],["14637",0.004],["14638",0.008],["14640",0.004],["14641",0.008],["18680",0.012],["18681",0.15],["18682",0.008],["18683",0.15],["18684",0.004],["23200",0.049],["23201",0.032]],"14":[["13398",0.118],["13937",0.026],["13938",0.14],["13944",0.133],["13951",0.122],["13953",0.118],["13964",0.148],["16667",0.122],["16677",0.111],["16686",0.07],["16693",0.074],["16698",0.1],["16707",0.092],["16720",0.077],["16727",0.118],["16731",0.125],["22433",0.122]]},"stratholme":{"1":[["13378",0.192],["13383",0.14],["13384",0.157],["16682",0.18]],"2":[["13400",0.169],["13401",0.224],["13402",0.18],["13403",0.202],["16724",0.142]],"3":[["276397",0.375],["276398",0.298],["276399",0.286]],"4":[["13377",0.839],["13380",0.181],["13381",0.168],["13382",0.168],["16708",0.219],["18721",0.187],["22403",0.181],["22404",0.232],["22405",0.174],["22406",0.174],["22407",0.129]],"5":[["13385",0.229],["13386",0.196],["13387",0.18],["16692",0.18],["18716",0.131]],"6":[["12103",0.15],["13348",0.15],["13353",0.15],["13358",0.15],["13359",0.15],["13360",0.15],["13369",0.15],["16725",0.15],["18717",0.15],["18718",0.15],["18720",0.15]],"7":[["13404",0.188],["13405",0.192],["13408",0.163],["13409",0.208],["16717",0.147]],"8":[["13534",0.221],["13535",0.112],["13537",0.109],["13538",0.081],["13539",0.093],["16704",0.151],["18728",0.151],["18729",0.14],["18730",0.209]],"9":[["13529",0.201],["13530",0.111],["13531",0.09],["13532",0.086],["13533",0.135],["16675",0.184],["18738",0.197],["18739",0.156],["18740",0.176]],"10":[["13524",0.15],["13525",0.134],["13526",0.093],["13527",0.101],["13528",0.081],["16691",0.186],["18734",0.15],["18735",0.186],["18737",0.227]],"11":[["13376",0.189],["18722",0.146],["18725",0.142],["18726",0.132],["18727",0.136],["23198",0.179]],"12":[["13372",0.139],["13373",0.109],["13374",0.091],["13375",0.091],["13515",0.135],["16737",0.139],["18723",0.152]],"13":[["13340",0.117],["13344",0.143],["13345",0.128],["13346",0.158],["13349",0.135],["13361",0.105],["13368",0.113],["13505",0.001],["16668",0.132],["16678",0.09],["16687",0.086],["16694",0.079],["16699",0.113],["16709",0.083],["16719",0.109],["16728",0.094],["16732",0.086],["22408",0.158],["22409",0.147],["22410",0.162],["22411",0.207],["22412",0.214]],"14":[["276434",0.15],["276455",0.15],["276456",0.15]],"15":[["276403",0.15],["276404",0.15],["276419",0.15]],"16":[["276394",0.15],["276395",0.15],["276396",0.15]],"17":[["13388",0.295],["13389",0.23],["13390",0.016],["13391",0.098],["13392",0.18],["13393",0.098]],"18":[["13394",0.179],["13395",0.5],["13396",0.321]],"19":[["13397",0.388],["13399",0.306],["13954",0.265]]},"blackrock":{"1":[["13166",0.11],["13167",0.152],["13168",0.145],["13169",0.192],["13170",0.157],["16670",0.175]],"2":[["12626",0.143],["12651",0.115],["12653",0.146],["12654",0.869],["13255",0.125],["13257",0.14],["16712",0.202]],"3":[["12582",0.141],["13173",0.194],["13177",0.168],["13179",0.17],["16676",0.152],["22231",0.154]],"4":[["13183",0.236],["13213",0.297],["13244",0.183],["16715",0.154]],"5":[["13053",0.15],["13178",0.245],["13258",0.156],["13259",0.203],["22232",0.281]],"6":[["13252",0.105],["13253",0.065],["16673",0.062],["16680",0.105],["16683",0.077],["16696",0.095],["16703",0.138],["16713",0.071],["16716",0.105],["16735",0.129]],"7":[["13210",0.224],["13211",0.243],["13212",0.212],["22313",0.22]],"8":[["13205",0.238],["13206",0.263],["13208",0.254],["16718",0.164]],"9":[["13143",0.015],["13161",0.162],["13162",0.128],["13163",0.181],["13164",0.057],["16679",0.136],["22321",0.155]],"10":[["12905",0.206],["12926",0.179],["12927",0.156],["12929",0.219],["16672",0.219]],"11":[["12583",0.182],["12587",0.151],["12590",0.014],["12935",0.161],["12936",0.182],["12939",0.2],["12940",0.116],["16669",0.15],["16733",0.196],["18102",0.186],["18103",0.161],["18104",0.211],["22247",0.144]],"12":[["12709",0.214],["12963",0.132],["12964",0.227],["12965",0.191],["12966",0.255],["12967",0.164],["12968",0.164],["12969",0.2],["16729",0.182],["22311",0.25]],"13":[["12592",0.01],["12602",0.214],["13098",0.211],["13141",0.284],["13142",0.231],["16666",0.094],["16674",0.094],["16688",0.104],["16690",0.1],["16700",0.09],["16706",0.094],["16721",0.117],["16726",0.097],["16730",0.104],["22253",0.201],["22267",0.181],["22268",0.237],["22269",0.244]],"14":[["22302",0.15],["22335",0.15],["22336",0.15],["22337",0.15],["22339",0.15],["22340",0.15],["22342",0.15],["22343",0.15]],"15":[["22306",0.15],["22319",0.15],["22322",0.15],["22325",0.15],["22398",0.15]]}};
    /* 新副本首领：[id, 名字, sprite, hp, atk, xp, coin] */
    const newBosses = {"shadowfang":[["shadowfang_01","雷希戈尔","bosses/shadowfang/01.webp",288,36,72,18],["shadowfang_02","屠夫拉佐克劳","bosses/shadowfang/02.webp",350,40,88,21],["shadowfang_03","席瓦莱恩男爵","bosses/shadowfang/03.webp",411,44,103,24],["shadowfang_04","指挥官斯普林瓦尔","bosses/shadowfang/04.webp",473,48,118,27],["shadowfang_05","盲眼守卫奥杜","bosses/shadowfang/05.webp",535,52,134,30],["shadowfang_06","吞噬者芬鲁斯","bosses/shadowfang/06.webp",597,57,149,33],["shadowfang_07","狼王南杜斯","bosses/shadowfang/07.webp",658,61,165,37],["shadowfang_08","大法师阿鲁高","bosses/shadowfang/08.webp",720,65,180,40]],"stormwind":[["stormwind_01","可怕的塔格尔","bosses/stormwind/01.webp",320,40,80,20],["stormwind_02","卡姆·深怒","bosses/stormwind/02.webp",440,48,110,26],["stormwind_03","哈姆霍克","bosses/stormwind/03.webp",560,56,140,32],["stormwind_04","迪克斯特·瓦德","bosses/stormwind/04.webp",680,64,170,38],["stormwind_05","巴吉尔·特雷德","bosses/stormwind/05.webp",800,72,200,44]],"razorfen":[["razorfen_01","图特卡什","bosses/razorfen/01.webp",432,54,108,27],["razorfen_02","腐烂的普雷莫尔","bosses/razorfen/02.webp",562,63,141,33],["razorfen_03","火眼莫德雷斯","bosses/razorfen/03.webp",691,71,173,40],["razorfen_04","拉戈斯诺特","bosses/razorfen/04.webp",821,80,205,46],["razorfen_05","暴食者","bosses/razorfen/05.webp",950,89,238,53],["razorfen_06","寒冰之王亚门纳尔","bosses/razorfen/06.webp",1080,97,270,59]],"diremaul":[["diremaul_01","瑟雷姆·刺蹄","bosses/diremaul/01.webp",608,76,152,38],["diremaul_02","海多斯博恩","bosses/diremaul/02.webp",656,79,164,40],["diremaul_03","蕾瑟塔蒂丝","bosses/diremaul/03.webp",704,82,176,43],["diremaul_04","普希林","bosses/diremaul/04.webp",752,86,188,45],["diremaul_05","奥兹恩","bosses/diremaul/05.webp",800,89,200,48],["diremaul_06","伊萨莉恩","monster_common.png",848,92,212,50],["diremaul_07","特迪斯·扭木","bosses/diremaul/07.webp",896,95,224,52],["diremaul_08","伊琳娜·暗木","bosses/diremaul/08.webp",944,98,236,55],["diremaul_09","卡雷迪斯镇长","bosses/diremaul/09.webp",992,102,248,57],["diremaul_10","伊莫塔尔","bosses/diremaul/10.webp",1040,105,260,60],["diremaul_11","托塞德林王子","bosses/diremaul/11.webp",1088,108,272,62],["diremaul_12","卫兵摩尔达","bosses/diremaul/12.webp",1136,111,284,64],["diremaul_13","践踏者克雷格","bosses/diremaul/13.webp",1184,114,296,67],["diremaul_14","卫兵芬古斯","bosses/diremaul/14.webp",1232,118,308,69],["diremaul_15","卫兵斯里基克","bosses/diremaul/15.webp",1280,121,320,72],["diremaul_16","克罗卡斯","bosses/diremaul/16.webp",1328,124,332,74],["diremaul_17","观察者克鲁什","bosses/diremaul/17.webp",1376,127,344,76],["diremaul_18","戈多克大王","bosses/diremaul/18.webp",1424,130,356,79],["diremaul_19","赫尔努拉斯","bosses/diremaul/19.webp",1472,134,368,81],["diremaul_20","苏斯","bosses/diremaul/20.webp",1520,137,380,84]]};
    const QM = { '普通': 0.8, '优秀': 0.92, '精良': 1, '史诗': 1.12 };
    const VM = { '普通': 0.7, '优秀': 0.85, '精良': 1, '史诗': 1.5 };
    const STYLE = { '法杖': 'magic', '魔杖': 'magic', '弓': 'ranged', '枪械': 'ranged', '弩': 'ranged' };
    const SPEED = { '单手剑': 2600, '单手斧': 2700, '单手锤': 2600, '匕首': 1700, '拳套': 1600, '双手剑': 3600, '双手斧': 3800, '双手锤': 3900, '长柄武器': 3500, '法杖': 3200, '魔杖': 1800, '弓': 2800, '枪械': 2900, '弩': 3100 };
    const DMF = { '单手剑': 1, '单手斧': 1.05, '单手锤': 1.1, '匕首': 0.7, '拳套': 0.72, '双手剑': 1.6, '双手斧': 1.65, '双手锤': 1.7, '长柄武器': 1.65, '法杖': 1.5, '魔杖': 0.85, '弓': 0.95, '枪械': 0.98, '弩': 1 };
    const ATF = { '板甲': 1.15, '锁甲': 0.95, '皮甲': 0.75, '布甲': 0.55, '盾牌': 1.0 };
    const SLF = { head: 0.9, shoulder: 0.8, body: 1.1, wrist: 0.55, hands: 0.65, waist: 0.6, legs: 0.95, feet: 0.7, back: 0.45, offHand: 1.0 };
    const SLOT_CN = { neck: '颈部', finger: '戒指', trinket: '饰品', relic: '圣物', offHand: '持握物品', shirt: '衬衫', bag: '背包', ammo: '弹药' };
    rows.forEach(r => {
      /* 2026-12-15：所有装备不再有等级需求（原来的第 4 列需求等级已废弃，统一忽略） */
      const rawId = r[0], name = r[1], ilvl = r[2], req = 0, slot = r[4], wt = r[5], at = r[6], q = r[7];
      const id = 'd_' + rawId;
      const qm = QM[q] || 1;
      const tier = Math.max(1, Math.min(6, Math.round(ilvl / 10)));
      const opts = { type: 'armor', tier: tier, value: Math.round(val(tier) * (VM[q] || 1)), stackable: true, slot: slot, icon: 'assets/gear/' + rawId + '.webp', req: req };
      if (wt) {
        const sp = SPEED[wt] || 2600;
        const dmg = Math.max(1, Math.round(ilvl * (DMF[wt] || 1) * qm));
        opts.type = 'weapon'; opts.style = STYLE[wt] || 'melee'; opts.speed = sp; opts.stats = { dmg: dmg };
        opts.desc = wt + '，伤害 ' + dmg + '，速度 ' + (sp / 1000).toFixed(1) + ' 秒。';
      } else if (at) {
        const f = SLF[slot] || 0.8;
        const armor = Math.max(1, Math.round(ilvl * 0.5 * (ATF[at] || 0.7) * f * qm));
        const light = (at === '布甲' || at === '皮甲');
        const eva = light ? Math.max(1, Math.round(ilvl * 0.22 * f * qm)) : 0;
        opts.armorStyle = (light ? 'light' : 'heavy');
        opts.stats = { armor: armor }; if (eva) opts.stats.eva = eva;
        opts.desc = (at === '盾牌' ? '盾牌' : at + '护甲') + '，护甲 ' + armor + (eva ? '，闪避 +' + eva : '') + '。';
      } else if (SLOT_CN[slot]) {
        const st = Math.max(1, Math.round(ilvl * 0.15 * qm));
        if (slot === 'shirt' || slot === 'bag' || slot === 'ammo') {
          opts.stats = {};
          opts.desc = SLOT_CN[slot] + '，外观/功能物品，无战斗属性。';
        } else {
          opts.stats = { stamina: st };
          opts.desc = SLOT_CN[slot] + '，耐力 +' + st + '（生命 +' + (st * 80) + '）。';
        }
      } else {
        opts.stats = {}; opts.desc = '';
      }
      def(id, name, opts);
    });
    /* 新副本的首领 */
    Object.keys(newBosses).forEach(dgId => {
      const dg = DUNGEONS.find(d => d.id === dgId);
      if (!dg) throw new Error('缺少副本 ' + dgId);
      dg.monsters = newBosses[dgId].map(b => ({ id: b[0], name: b[1], sprite: b[2], hp: b[3], atk: b[4], xp: b[5], coin: b[6], drops: [] }));
      delete dg.wip;
      dg.clearBonus = { coin: 0, xp: 0 };
    });
    /* 掉落挂到首领上 */
    DUNGEONS.forEach(dg => {
      const d = drops[dg.id];
      if (!d || !dg.monsters) return;
      Object.keys(d).forEach(k => {
        const m = dg.monsters[parseInt(k, 10) - 1];
        if (!m) throw new Error('掉落首领序号越界: ' + dg.id + ' ' + k);
        m.drops = d[k].map(e => ({ item: 'd_' + e[0], chance: e[1], min: 1, max: 1 }));
      });
    });
  })();
  /* === DUNGEON_LOOT_END === */
  /* 2026-12-15 数值正常化：
     - 首领攻击 ×0.7（与新的玩家生命/减伤成长曲线匹配）
     - 所有副本统一通关奖励 = 该副本首领总经验/总金币的 50% */
  DUNGEONS.forEach(dg => {
    const ms = dg.monsters || [];
    let sx = 0, sc = 0;
    ms.forEach(m => {
      m.atk = Math.max(1, Math.round(m.atk * 0.7));
      sx += m.xp; sc += m.coin;
    });
    dg.clearBonus = { coin: Math.round(sc * 0.5), xp: Math.round(sx * 0.5) };
  });
  /* 布料来源：副本首领掉落（旧野怪已清理，布料改由副本产出，按副本难度递增）
     每只首领 50% 掉落 1~2 份该副本对应的布料。 */
  (function () {
    const CLOTH_TIER = {
      ragefire: 0, deadmines: 0, shadowfang: 0, stormwind: 0,
      scarlet: 1, razorfen: 1, zulfarrak: 2, diremaul: 2, blackrockdepths: 2,
      scholomance: 3, stratholme: 3, blackrock: 4
    };
    DUNGEONS.forEach(dg => {
      if (!dg.monsters || CLOTH_TIER[dg.id] === undefined) return;
      dg.monsters.forEach(m => {
        m.drops.push({ item: 'cloth_' + CLOTH_TIER[dg.id], chance: 0.5, min: 1, max: 2 });
      });
    });
  })();
  /* 2026-12-15：全部物品价格（商人价/售卖价/市场价值基数）统一缩小 100 倍，最低 1 金币 */
  Object.keys(items).forEach(function (id) {
    const it = items[id];
    if (it && typeof it.value === 'number') it.value = Math.max(1, Math.round(it.value / 100));
  });
  return {
    skills: skills,
    stateSkills: stateSkills,
    combatSkills: combatSkills,
    slots: slots,
    items: items,
    actions: actions,
    actionList: actionList,
    dungeons: DUNGEONS,
    tiers: { G_TIER: G_TIER, P_TIER: P_TIER },
    fishing: FISHING
  };
})();
