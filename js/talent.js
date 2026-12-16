/* 技能树（天赋星盘）：数据与规则，移植自参考 talent-tree.html
 * 依赖：加载顺序放在 data.js 之后即可；totalPoints 在调用时读取 MWI_ENGINE.totalLevel。
 */
(function () {
  'use strict';

  const ATTRS = {
    str: { key: 'str', name: '力量', glyph: '力', color: '#e06a5a', angle: 224, desc: '主属性：力量。激活后获得 10 点力量，并使物理伤害提高 5%。' },
    agi: { key: 'agi', name: '敏捷', glyph: '敏', color: '#8fe06a', angle: 330, desc: '主属性：敏捷。激活后获得 10 点敏捷，并使爆击提高 5%。' },
    int: { key: 'int', name: '智力', glyph: '智', color: '#5fb0ff', angle: 90,  desc: '主属性：智力。激活后获得 10 点智力，并使所有法术伤害（火焰/冰霜/自然/暗影/神圣/奥术）提高 5%。' }
  };
  const ATTR_ORDER = ['str', 'agi', 'int'];
  const SPELL_TYPES = ['火焰', '冰霜', '自然', '暗影', '神圣', '奥术'];
  const DMG_TYPES = ['物理', '火焰', '冰霜', '自然', '暗影', '神圣', '奥术'];
  const STAT_KEYS = ['爆击', '爆击伤害', '吸血', '躲闪', '格挡', '治疗效果', '法力上限', '全能', '急速'];

  const S = (name, en, glyph, dmg, tags, max, scale, desc, up) => ({ name, en, glyph, dmg, tags, max, scale, desc, up });

  /* 职业顺序按各属性内的方位角从小到大排列：智力(90°)→ 力量(210°)→ 敏捷(330°) */
  const CLASSES = [
    /* ---------- 智力 ---------- */
    { id: 'mage', name: '法师', en: 'Mage', color: '#69ccf0', attr: 'int',
      core: { name: '奥术智慧', en: 'Arcane Intellect', glyph: '法', desc: '唤醒奥术智慧，使冰霜、火焰与奥术法术更具威力。', types: ['火焰', '冰霜', '奥术'], stats: { '法力上限': 10 } },
      skills: [
        S('寒冰箭', 'Frostbolt', '冰', '冰霜', ['单体', '远程', '减速'], 5, 22, '发射一枚寒冰箭，对目标造成冰霜伤害，并使其移动速度降低 40%，持续 8 秒。', '伤害提高 22%，减速效果延长 5%'),
        S('火球术', 'Fireball', '火', '火焰', ['单体', '远程', '持续'], 5, 22, '向目标投掷一枚灼热的火球，造成火焰伤害，并在 4 秒内持续造成额外火焰伤害。', '伤害提高 22%，持续伤害提高 5%'),
        S('暴风雪', 'Blizzard', '雪', '冰霜', ['范围', '引导', '减速'], 5, 18, '在目标区域召唤暴风雪，持续 8 秒，每秒对区域内所有敌人造成冰霜伤害并使其移动速度降低 50%。', '伤害提高 18%，作用范围扩大 1 码'),
        S('闪现术', 'Blink', '闪', null, ['位移', '生存'], 3, 0, '瞬间传送到前方 20 码处，并解除昏迷与定身效果。', '冷却时间缩短 8%')
      ] },
    { id: 'warlock', name: '术士', en: 'Warlock', color: '#9182ee', attr: 'int',
      core: { name: '黑暗契约', en: 'Dark Pact', glyph: '术', desc: '与黑暗立下契约，以灵魂为代价换取毁灭之力。', types: ['暗影', '火焰'], stats: { '吸血': 3 } },
      skills: [
        S('暗影箭', 'Shadow Bolt', '暗', '暗影', ['单体', '远程'], 5, 22, '向目标投掷一支由纯粹暗影凝聚的箭矢，造成暗影伤害。', '伤害提高 22%，施法时间缩短 3%'),
        S('腐蚀术', 'Corruption', '蚀', '暗影', ['持续', '单体'], 5, 16, '腐蚀目标，使其在 18 秒内持续受到暗影伤害。', '伤害提高 16%，持续时间延长 1 秒'),
        S('召唤地狱火', 'Summon Infernal', '狱', '火焰', ['召唤', '范围'], 3, 25, '召唤一颗地狱火砸向目标区域，对 10 码内的敌人造成火焰伤害，并使其在 12 秒内持续灼烧。', '伤害提高 25%，持续时间延长 2 秒'),
        S('恐惧', 'Fear', '惧', null, ['控制', '单体'], 3, 0, '使目标陷入恐惧，四处乱跑 8 秒；受到伤害可能提前惊醒。', '冷却时间缩短 8%')
      ] },
    { id: 'priest', name: '牧师', en: 'Priest', color: '#f2ecff', attr: 'int',
      core: { name: '真言术：韧', en: 'Power Word: Fortitude', glyph: '牧', desc: '以圣言坚定意志，在圣光与暗影之间游走，治愈伤痛、审判罪孽。', types: ['神圣', '暗影'], stats: { '治疗效果': 15 } },
      skills: [
        S('惩击', 'Smite', '惩', '神圣', ['单体', '远程'], 5, 20, '以圣光惩罚敌人，造成神圣伤害。', '伤害提高 20%，施法时间缩短 3%'),
        S('真言术：盾', 'Power Word: Shield', '盾', '神圣', ['护盾', '生存'], 5, 20, '为友方目标施加护盾，吸收其受到的伤害，持续 30 秒。', '吸收量提高 20%'),
        S('治疗术', 'Heal', '治', '神圣', ['治疗', '单体'], 5, 22, '施放一道圣光，为友方目标恢复生命值。', '治疗量提高 22%，施法时间缩短 3%'),
        S('精神鞭笞', 'Mind Flay', '鞭', '暗影', ['持续', '引导', '减速'], 5, 18, '引导暗影能量鞭笞目标，在 3 秒内造成暗影伤害并使其移动速度降低 50%。', '伤害提高 18%，持续时间延长 0.5 秒')
      ] },
    { id: 'druid', name: '德鲁伊', en: 'Druid', color: '#ff8a2a', attr: 'int',
      core: { name: '野性印记', en: 'Mark of the Wild', glyph: '德', desc: '铭刻荒野的祝福，在星辰与大地之间取得平衡。', types: ['自然', '奥术'], stats: { '全能': 5 } },
      skills: [
        S('月火术', 'Moonfire', '月', '奥术', ['单体', '持续'], 5, 18, '以月光灼烧敌人，造成奥术伤害，并在 12 秒内持续造成额外伤害。', '伤害提高 18%，持续伤害提高 5%'),
        S('星火术', 'Starfire', '星', '奥术', ['单体', '远程'], 5, 26, '召唤星辰之力轰击目标，造成高额奥术伤害。', '伤害提高 26%，施法时间缩短 3%'),
        S('回春术', 'Rejuvenation', '春', '自然', ['治疗', '持续'], 5, 18, '使友方目标在 12 秒内持续恢复生命值。', '治疗量提高 18%，持续时间延长 1 秒'),
        S('星涌术', 'Starsurge', '涌', '奥术', ['单体', '远程'], 5, 24, '向目标射出一道流星，造成高额奥术伤害，并使你的下一个星火术伤害提高 30%。', '伤害提高 24%，强化效果提高 5%')
      ] },
    /* ---------- 力量 ---------- */
    { id: 'warrior', name: '战士', en: 'Warrior', color: '#c79c6e', attr: 'str',
      core: { name: '战斗姿态', en: 'Battle Stance', glyph: '战', desc: '千锤百炼的武艺，让每一次挥击都精准而致命。', types: ['物理'], stats: { '格挡': 5 } },
      skills: [
        S('英勇打击', 'Heroic Strike', '勇', '物理', ['单体', '近战', '怒气'], 5, 22, '一次消耗怒气的强力近战攻击，造成高额物理伤害并大幅提高仇恨值。', '伤害提高 22%，仇恨值提高 10%'),
        S('冲锋', 'Charge', '冲', '物理', ['位移', '控制'], 3, 15, '冲向 8–25 码内的敌人，使其昏迷 1.5 秒，并产生 15 点怒气。', '伤害提高 15%，昏迷时间延长 0.3 秒'),
        S('雷霆一击', 'Thunder Clap', '雷', '物理', ['范围', '减益'], 5, 18, '猛击地面，对 8 码内所有敌人造成物理伤害，并使其攻击速度降低 20%，持续 10 秒。', '伤害提高 18%，减速效果提高 3%'),
        S('盾墙', 'Shield Wall', '盾', null, ['生存', '减伤'], 3, 0, '举起盾牌，使自身受到的伤害降低 40%，持续 8 秒。', '减伤效果提高 4%，持续时间延长 1 秒')
      ] },
    { id: 'paladin', name: '圣骑士', en: 'Paladin', color: '#f58cba', attr: 'str',
      core: { name: '虔诚光环', en: 'Devotion Aura', glyph: '骑', desc: '以圣光起誓，守护弱者、惩戒邪恶。', types: ['神圣', '物理'], stats: { '治疗效果': 10 } },
      skills: [
        S('十字军打击', 'Crusader Strike', '刃', '物理', ['单体', '近战'], 5, 22, '以圣光之力挥击敌人，造成物理伤害并凝聚 1 道神圣能量。', '伤害提高 22%，神圣能量获取提高 10%'),
        S('制裁之锤', 'Hammer of Justice', '锤', '神圣', ['控制', '昏迷'], 3, 12, '投掷一柄圣光战锤，使目标昏迷 6 秒。', '伤害提高 12%，昏迷时间延长 0.5 秒'),
        S('圣光术', 'Holy Light', '光', '神圣', ['治疗', '法术'], 5, 22, '施放一道温暖的圣光，为友方目标恢复大量生命值。', '治疗量提高 22%，法力消耗降低 2%'),
        S('奉献', 'Consecration', '献', '神圣', ['范围', '持续'], 5, 18, '神圣化脚下的土地，每 2 秒对区域内敌人造成神圣伤害，持续 12 秒。', '伤害提高 18%，持续时间延长 1 秒')
      ] },
    { id: 'shaman', name: '萨满祭司', en: 'Shaman', color: '#3fa4ff', attr: 'str',
      core: { name: '元素之怒', en: 'Elemental Fury', glyph: '萨', desc: '与元素之灵共鸣，引导风暴、烈焰与流水之力。', types: ['自然', '火焰'], stats: { '爆击': 3 } },
      skills: [
        S('闪电箭', 'Lightning Bolt', '电', '自然', ['单体', '法术'], 5, 22, '向目标射出一道霹雳闪电，造成自然伤害。', '伤害提高 22%，施法时间缩短 3%'),
        S('风暴打击', 'Stormstrike', '暴', '自然', ['近战', '单体'], 5, 24, '以风暴之力猛击敌人，造成物理与自然伤害，并使目标受到的自然伤害提高 20%，持续 15 秒。', '伤害提高 24%，易伤效果提高 2%'),
        S('熔岩爆裂', 'Lava Burst', '熔', '火焰', ['单体', '法术'], 5, 26, '向目标投掷滚烫的熔岩，造成高额火焰伤害；对受到烈焰震击的目标必定爆击。', '伤害提高 26%，爆击伤害提高 5%'),
        S('治疗链', 'Chain Heal', '链', '自然', ['治疗', '连锁'], 5, 20, '为友方目标恢复生命值，并跳跃至附近 2 个友方目标，每次跳跃效果降低 30%。', '治疗量提高 20%，跳跃衰减降低 3%')
      ] },
    /* ---------- 敏捷 ---------- */
    { id: 'hunter', name: '猎人', en: 'Hunter', color: '#abd473', attr: 'agi',
      core: { name: '强击光环', en: 'Trueshot Aura', glyph: '猎', desc: '与荒野同呼吸，洞察猎物的每一次破绽。', types: ['物理'], stats: { '爆击': 5 } },
      skills: [
        S('瞄准射击', 'Aimed Shot', '瞄', '物理', ['单体', '远程', '蓄力'], 5, 28, '屏息瞄准，射出一支精准而致命的箭矢，造成极高物理伤害。', '伤害提高 28%，爆击提高 2%'),
        S('多重射击', 'Multi-Shot', '多', '物理', ['范围', '远程'], 5, 18, '同时射出多支箭矢，对前方扇形范围内的所有敌人造成物理伤害。', '伤害提高 18%'),
        S('猎人印记', 'Hunter\'s Mark', '印', null, ['标记', '增益'], 3, 0, '标记一名敌人，使其受到的远程伤害提高 15%，持续 60 秒。', '易伤效果提高 5%，持续时间延长 10 秒'),
        S('假死', 'Feign Death', '假', null, ['生存', '脱战'], 3, 0, '立即倒地假死并脱离战斗，清除所有仇恨，持续 6 秒。', '冷却时间缩短 10%')
      ] },
    { id: 'rogue', name: '潜行者', en: 'Rogue', color: '#fff36b', attr: 'agi',
      core: { name: '潜行', en: 'Stealth', glyph: '贼', desc: '行走于阴影之中，一击不中便远遁千里。', types: ['物理', '暗影'], stats: { '爆击伤害': 15 } },
      skills: [
        S('背刺', 'Backstab', '背', '物理', ['单体', '近战', '连击'], 5, 24, '从目标背后发动致命一击，造成高额物理伤害，并有 60% 几率获得 1 个连击点。', '伤害提高 24%，连击几率提高 5%'),
        S('影袭', 'Sinister Strike', '影', '物理', ['单体', '近战', '连击'], 5, 18, '快速挥出武器攻击敌人，造成物理伤害并获得 1 个连击点。', '伤害提高 18%，能量消耗降低 2%'),
        S('刺骨', 'Eviscerate', '刺', '物理', ['终结技', '单体'], 5, 22, '消耗全部连击点，对目标造成物理伤害；每个连击点使伤害提高 20%。', '伤害提高 22%，每星加成提高 2%'),
        S('消失', 'Vanish', '隐', null, ['潜行', '生存'], 3, 0, '立即进入潜行状态，移除所有移动限制效果并清空仇恨，持续 3 秒。', '冷却时间缩短 8%')
      ] }
  ];

  const KEYSTONES = [
    { id: 'ks_ele', name: '元素共鸣', en: 'Elemental Resonance', glyph: '元', angle: 19.5, neighbors: ['sk_rogue_3', 'sk_mage_2'],
      desc: '让火焰、冰霜与暗影在体内产生共鸣，使毁灭性的法术更频繁地倾泻而出。',
      effect: '火焰、冰霜、暗影系法术伤害提高 25%', penalty: '技能冷却时间延长 15%', types: { '火焰': 25, '冰霜': 25, '暗影': 25 }, stats: {} },
    { id: 'ks_overload', name: '过载核心', en: 'Overload Core', glyph: '载', angle: 12.5, neighbors: ['sk_rogue_3', 'sk_mage_2'],
      desc: '法力如洪流般过载，每一次施法都可能迸发出致命的爆击。',
      effect: '法术爆击提高 15%，爆击伤害提高 30%', penalty: '技能法力消耗提高 25%', types: {}, stats: { '爆击': 15, '爆击伤害': 30 } },
    { id: 'ks_whirl', name: '狂怒旋风', en: 'Whirlwind Fury', glyph: '旋', angle: 160.5, neighbors: ['sk_druid_3', 'sk_warrior_2'],
      desc: '战斗的狂热席卷四周，越是混乱的战场，越能释放全部力量。',
      effect: '范围技能伤害提高 35%，怒气获取提高 20%', penalty: '单体技能伤害降低 10%，受到的伤害提高 10%', types: {}, stats: {} },
    { id: 'ks_bulwark', name: '钢铁壁垒', en: 'Iron Bulwark', glyph: '钢', angle: 167.5, neighbors: ['sk_druid_3', 'sk_warrior_2'],
      desc: '将身躯化为不可撼动的壁垒，以牺牲锋芒换取绝对的坚不可摧。',
      effect: '受到的伤害降低 20%，格挡提高 25%', penalty: '造成的伤害降低 10%', types: {}, stats: { '格挡': 25 } },
    { id: 'ks_veil', name: '暗影帷幕', en: 'Shadow Veil', glyph: '幕', angle: 280.5, neighbors: ['sk_shaman_3', 'sk_hunter_2'],
      desc: '阴影成为你最忠实的盟友，每一次潜伏都酝酿着更致命的一击。',
      effect: '潜行与控制效果延长 50%，背刺伤害提高 40%', penalty: '最大生命值降低 15%', types: {}, stats: {} },
    { id: 'ks_instinct', name: '猎手本能', en: 'Predator\'s Instinct', glyph: '狩', angle: 287.5, neighbors: ['sk_shaman_3', 'sk_hunter_2'],
      desc: '本能先于思考行动，濒死的猎物在你眼中无所遁形。',
      effect: '对生命值低于 30% 的目标伤害提高 35%，移动速度提高 10%', penalty: '范围技能伤害降低 15%', types: {}, stats: {} }
  ];

  const PRESETS = {
    a: { label: '法刀队', list: [
      ['gate_int', 1], ['core_mage', 1],
      ['sk_mage_0', 5], ['sk_mage_1', 5], ['sk_mage_2', 3], ['sk_mage_3', 1],
      ['ks_ele', 1],
      ['core_warlock', 1], ['sk_warlock_0', 5], ['sk_warlock_1', 5], ['sk_warlock_2', 3], ['sk_warlock_3', 1],
      ['core_priest', 1], ['sk_priest_0', 5], ['sk_priest_1', 3], ['sk_priest_3', 4], ['sk_priest_2', 4],
      ['core_druid', 1], ['sk_druid_0', 5], ['sk_druid_1', 5]
    ] },
    b: { label: '菜刀队', list: [
      ['gate_str', 1], ['core_warrior', 1],
      ['sk_warrior_0', 5], ['sk_warrior_1', 3], ['sk_warrior_2', 4], ['sk_warrior_3', 2],
      ['ks_whirl', 1], ['ks_bulwark', 1],
      ['gate_agi', 1], ['core_rogue', 1],
      ['sk_rogue_0', 5], ['sk_rogue_1', 5], ['sk_rogue_2', 4], ['sk_rogue_3', 3],
      ['core_hunter', 1], ['sk_hunter_0', 4], ['sk_hunter_1', 3], ['sk_hunter_2', 1], ['sk_hunter_3', 1],
      ['core_paladin', 1], ['sk_paladin_0', 5], ['sk_paladin_1', 2], ['sk_paladin_2', 5]
    ] }
  };

  /* =========================================================
   * 拓扑与坐标（与参考一致）
   * ========================================================= */
  const GATE_R = 180, CORE_R = 340, INNER_R = 470, OUTER_R = 610, KS_R = 745;
  const skillPos = [{ d: -9, r: INNER_R }, { d: 9, r: INNER_R }, { d: -11, r: OUTER_R }, { d: 11, r: OUTER_R }];
  const rad = d => d * Math.PI / 180;
  const P = (angleDeg, r) => ({ x: Math.cos(rad(angleDeg)) * r, y: -Math.sin(rad(angleDeg)) * r });

  const nodes = [], nodeMap = {}, edges = [], adj = {};
  const classMap = {};

  function addNode(n) {
    if (n.x === undefined) { const p = P(n.angle, n.radius); n.x = p.x; n.y = p.y; }
    nodes.push(n); nodeMap[n.id] = n; adj[n.id] = [];
  }
  function addEdge(a, b) {
    if (!nodeMap[a] || !nodeMap[b]) return;
    edges.push([a, b]); adj[a].push(b); adj[b].push(a);
  }

  /* 冒险者（起点） */
  addNode({ id: 'hub', type: 'hub', name: '冒险者', en: 'Adventurer', glyph: '勇', color: '#e8c877', x: 0, y: 0, max: 1,
    desc: '一切天赋的起点。从力量、敏捷、智力三条主属性分支出发，把九大职业的经典技能组合成属于你的配点。' });

  /* 属性之门 */
  ATTR_ORDER.forEach(k => {
    const a = ATTRS[k];
    addNode({ id: 'gate_' + k, type: 'gate', attr: k, name: a.name, en: a.key, glyph: a.glyph, color: a.color, angle: a.angle, radius: GATE_R, max: 1, desc: a.desc });
    addEdge('hub', 'gate_' + k);
  });

  /* 职业与技能：每组 28° 等距排布，组间留 64° 给核心天赋 */
  const GROUP_START = { int: 48, str: 196, agi: 316 };
  ['int', 'str', 'agi'].forEach(attrKey => {
    const group = CLASSES.filter(c => c.attr === attrKey);
    const startAngle = GROUP_START[attrKey];
    group.forEach((c, i) => {
      c.angle = startAngle + i * 28;
      classMap[c.id] = c;
      const cp = P(c.angle, CORE_R);
      addNode({
        id: 'core_' + c.id, type: 'core', cls: c.id, name: c.core.name, en: c.core.en, glyph: c.core.glyph,
        color: c.color, x: cp.x, y: cp.y, max: 1, desc: c.core.desc, types: c.core.types, stats: c.core.stats
      });
      addEdge('gate_' + attrKey, 'core_' + c.id);

      c.skills.forEach((s, si) => {
        const pos = skillPos[si];
        const dp = P(c.angle + pos.d, pos.r);
        addNode({
          id: 'sk_' + c.id + '_' + si, type: 'skill', cls: c.id, name: s.name, en: s.en, glyph: s.glyph, color: c.color,
          x: dp.x, y: dp.y, max: s.max, dmg: s.dmg, tags: s.tags, scale: s.scale, desc: s.desc, up: s.up
        });
      });
      const pre = 'sk_' + c.id + '_';
      addEdge('core_' + c.id, pre + '0');
      addEdge('core_' + c.id, pre + '1');
      addEdge(pre + '0', pre + '1');
      addEdge(pre + '0', pre + '2');
      addEdge(pre + '1', pre + '3');
      addEdge(pre + '2', pre + '3');
      addEdge(pre + '1', pre + '2');
    });
    /* 同属性相邻职业之间的跨界连接 */
    for (let i = 0; i < group.length - 1; i++) {
      const A = 'sk_' + group[i].id + '_', B = 'sk_' + group[i + 1].id + '_';
      addEdge(A + '3', B + '2');
      addEdge(A + '1', B + '0');
    }
  });

  /* 核心天赋 */
  KEYSTONES.forEach(k => {
    addNode({
      id: k.id, type: 'keystone', name: k.name, en: k.en, glyph: k.glyph, color: '#e8c877',
      angle: k.angle, radius: KS_R, max: 1, desc: k.desc, effect: k.effect, penalty: k.penalty, types: k.types, stats: k.stats
    });
    k.neighbors.forEach(nb => addEdge(k.id, nb));
  });

  /* 可投入技能点上限（全部节点 max 之和） */
  let MAX_SPEND = 0;
  nodes.forEach(n => { if (n.type !== 'hub') MAX_SPEND += n.max || 0; });

  /* =========================================================
   * 纯规则（不碰 DOM）
   * ========================================================= */
  function rank(s, id) { return (s && s.talent && s.talent[id]) || 0; }
  function usedPoints(s) {
    let n = 0;
    if (s && s.talent) for (const id in s.talent) n += s.talent[id] || 0;
    return n;
  }
  function totalPoints(s) {
    const E = window.MWI_ENGINE;
    /* 人物初始 1 级；每升 1 级获得 1 点技能点；可投入上限 180 */
    if (!E) return 0;
    return Math.min(MAX_SPEND, Math.max(0, E.totalLevel(s) - 1));
  }
  function availablePoints(s) { return Math.max(0, totalPoints(s) - usedPoints(s)); }
  function isAllocated(s, id) { return id === 'hub' || rank(s, id) > 0; }
  function adjacentAllocated(s, id) {
    const list = adj[id] || [];
    for (let i = 0; i < list.length; i++) if (isAllocated(s, list[i])) return true;
    return false;
  }
  /* map: {nodeId: rank}；从 hub 出发只走已分配节点，能到达全部已分配节点才算连通 */
  function connectivityOK(s, map) {
    map = map || (s && s.talent) || {};
    const seen = { hub: true };
    const queue = ['hub'];
    while (queue.length) {
      const cur = queue.shift();
      const nb = adj[cur] || [];
      for (let i = 0; i < nb.length; i++) {
        const x = nb[i];
        if (seen[x] || !(map[x] > 0)) continue;
        seen[x] = true; queue.push(x);
      }
    }
    for (const id in map) if (map[id] > 0 && !seen[id]) return false;
    return true;
  }
  function canAdd(s, id) {
    const n = nodeMap[id];
    if (!n || id === 'hub') return false;
    const cur = rank(s, id);
    if (cur >= n.max) return false;
    if (availablePoints(s) <= 0) return false;
    if (cur === 0 && !adjacentAllocated(s, id)) return false;
    return true;
  }
  function addPoint(s, id) {
    const n = nodeMap[id];
    if (!n || id === 'hub') return { ok: false, msg: '该节点无法加点' };
    if (!s.talent) s.talent = {};
    const cur = rank(s, id);
    if (cur >= n.max) return { ok: false, msg: '已达最高等级' };
    if (availablePoints(s) <= 0) return { ok: false, msg: '技能点不足' };
    if (cur === 0 && !adjacentAllocated(s, id)) return { ok: false, msg: '未解锁：需要先学习相连的技能' };
    s.talent[id] = cur + 1;
    return { ok: true };
  }
  function refundPoint(s, id) {
    if (!nodeMap[id] || id === 'hub') return { ok: false, msg: '该节点无法退点' };
    const cur = rank(s, id);
    if (cur <= 0) return { ok: false, msg: '尚未学习该技能' };
    const test = {};
    for (const k in (s.talent || {})) test[k] = s.talent[k];
    if (cur === 1) delete test[id]; else test[id] = cur - 1;
    if (!connectivityOK(s, test)) return { ok: false, msg: '该技能连接着外围已学技能，请先退回外围技能' };
    if (cur === 1) delete s.talent[id]; else s.talent[id] = cur - 1;
    return { ok: true };
  }
  function reset(s) { if (s) s.talent = {}; }
  function applyPreset(s, key) {
    const p = PRESETS[key];
    if (!p) return { ok: false, msg: '没有这套加点' };
    const need = p.list.reduce((a, x) => a + x[1], 0);
    if (need > totalPoints(s)) return { ok: false, msg: '技能点不足：推荐加点需要 ' + need + ' 点，当前只有 ' + totalPoints(s) + ' 点' };
    /* 失败时回滚，保证不会留下半套加点 */
    const backup = {};
    if (s.talent) for (const k in s.talent) backup[k] = s.talent[k];
    reset(s);
    for (const pair of p.list) {
      for (let i = 0; i < pair[1]; i++) {
        const r = addPoint(s, pair[0]);
        if (!r.ok) { s.talent = backup; return { ok: false, msg: '推荐加点无法完成：' + r.msg }; }
      }
    }
    return { ok: true };
  }

  /* =========================================================
   * 属性汇总（与参考 computeStats 一致，另做适配）
   * ========================================================= */
  function summary(s) {
    const attrs = { '力量': 10, '敏捷': 10, '智力': 10 };
    const stats = {};
    STAT_KEYS.forEach(k => { stats[k] = 0; });
    const dmg = {};
    DMG_TYPES.forEach(k => { dmg[k] = 0; });
    const skillList = [], ksList = [];
    for (const id in (s && s.talent ? s.talent : {})) {
      const n = nodeMap[id];
      const r = s.talent[id] || 0;
      if (!n || r <= 0) continue;
      if (n.type === 'gate') {
        if (n.attr === 'str') { attrs['力量'] += 10; dmg['物理'] += 5; }
        else if (n.attr === 'agi') { attrs['敏捷'] += 10; stats['爆击'] += 5; }
        else if (n.attr === 'int') { attrs['智力'] += 10; SPELL_TYPES.forEach(t => { dmg[t] += 5; }); }
      } else if (n.type === 'core') {
        const c = classMap[n.cls];
        const core = c && c.core;
        if (core) {
          (core.types || []).forEach(t => { dmg[t] += 10; });
          const cs = core.stats || {};
          for (const k in cs) stats[k] += cs[k];
        }
      } else if (n.type === 'skill') {
        if (n.dmg) dmg[n.dmg] += 2 * r;
        skillList.push({ id: id, n: n, r: r });
      } else if (n.type === 'keystone') {
        const ts = n.types || {};
        for (const t in ts) dmg[t] += ts[t];
        const ss = n.stats || {};
        for (const k in ss) stats[k] += ss[k];
        ksList.push({ id: id, n: n, r: r });
      }
    }
    return { attrs: attrs, stats: stats, dmg: dmg, skillList: skillList, ksList: ksList };
  }

  /* 对某系伤害的总加成% = 该系 + 全能 */
  function damageBonusPct(s, type) {
    const sm = summary(s);
    return (sm.dmg[type] || 0) + (sm.stats['全能'] || 0);
  }
  /* 按武器风格取伤害加成%：magic → 六系法术中最高的那一系 + 全能；melee/ranged → 物理 + 全能 */
  function styleBonusPct(s, style) {
    const sm = summary(s);
    const vers = sm.stats['全能'] || 0;
    if (style === 'magic') {
      let best = 0;
      SPELL_TYPES.forEach(t => { if ((sm.dmg[t] || 0) > best) best = sm.dmg[t] || 0; });
      return best + vers;
    }
    return (sm.dmg['物理'] || 0) + vers;
  }
  function talentStats(s) {
    return summary(s).stats;
  }

  window.MWI_TALENT = {
    ATTRS, ATTR_ORDER, SPELL_TYPES, DMG_TYPES, STAT_KEYS, CLASSES, KEYSTONES, PRESETS, MAX_SPEND,
    nodes, nodeMap, edges, adj, classMap,
    rank, usedPoints, totalPoints, availablePoints, isAllocated, adjacentAllocated, connectivityOK,
    canAdd, addPoint, refundPoint, reset, applyPreset, summary, damageBonusPct, styleBonusPct, talentStats
  };
})();
