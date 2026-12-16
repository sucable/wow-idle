/* 副本回合制战斗逻辑测试（假 DOM + 假定时器）：node tools/test-battle.js */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const timers = [];
global.setTimeout = function (fn, ms) { timers.push({ fn: fn, ms: ms || 0 }); return timers.length; };
function flush(max) {
  let n = 0;
  while (timers.length && n < (max || 400)) {
    timers.sort(function (a, b) { return a.ms - b.ms; });
    const t = timers.shift();
    n++;
    t.fn();
  }
  return n;
}

const ov = {
  id: 'battleOverlay', innerHTML: '', _hidden: true, _bound: false,
  classList: {
    add: function (c) { if (c === 'hidden') ov._hidden = true; },
    remove: function (c) { if (c === 'hidden') ov._hidden = false; },
    toggle: function () { }
  },
  addEventListener: function () { ov._bound = true; },
  querySelector: function () { return null; }
};
global.document = {
  getElementById: function (id) { return id === 'battleOverlay' ? ov : null; }
};
global.window = global;
global.addEventListener = function () { };
global.localStorage = (function () {
  const m = {};
  return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } };
})();

for (const f of ['js/xptable.js', 'js/data.js', 'js/talent.js', 'js/engine.js', 'js/battle.js']) {
  vm.runInThisContext(fs.readFileSync(path.join(root, f), 'utf8'), { filename: f });
}
const E = global.MWI_ENGINE;
const D = global.MWI_DATA;
const BATTLE = global.MWI_BATTLE;
const L = BATTLE._logic;
const T = global.MWI_TALENT;

let failures = 0;
function ok(cond, msg, extra) {
  if (cond) console.log('  ✓ ' + msg);
  else { failures++; console.log('  ✗ ' + msg + (extra !== undefined ? ' -> ' + extra : '')); }
}
function section(t) { console.log('\n== ' + t + ' =='); }

/* 固定随机数：不暴击 / 掉落按 0.5 判定 */
const _rand = Math.random;
function fixRand(v) { Math.random = function () { return v; }; }
function restoreRand() { Math.random = _rand; }

section('副本数据');
const dg = (D.dungeons || []).find(d => d.id === 'ragefire');
ok(!!dg, '存在副本「怒焰裂谷」');
ok(dg && dg.name === '怒焰裂谷', '副本名为怒焰裂谷');
ok(dg && dg.image === 'assets/dungeons/01-ragefire.webp', '副本图片路径');
ok(dg && fs.existsSync(path.join(root, dg.image)), '怒焰裂谷图片文件存在');
const dgNames = (D.dungeons || []).map(d => d.name);
ok(dgNames.length === 12, '共 12 个副本', dgNames.length);
ok(dgNames.join(',') === '怒焰裂谷,死亡矿井,影牙城堡,暴风城监狱,血色修道院,剃刀高地,祖尔法拉克,厄运之槌,黑石深渊,通灵学院,斯坦索姆,黑石塔', '副本排序与名称正确');
ok((D.dungeons || []).filter(d => d.id !== 'ragefire').every(d => fs.existsSync(path.join(root, d.image))), '12 张封面图都存在');
const openIds = (D.dungeons || []).filter(d => !d.wip).map(d => d.id).join(',');
ok(openIds === 'ragefire,deadmines,shadowfang,stormwind,scarlet,razorfen,zulfarrak,diremaul,blackrockdepths,scholomance,stratholme,blackrock', '12 个副本全部可进入战斗', openIds);
ok((D.dungeons || []).every(d => !d.wip), '不再有施工中副本');
const expectCount = { ragefire: 4, deadmines: 8, shadowfang: 8, stormwind: 5, scarlet: 7, razorfen: 6, zulfarrak: 8, diremaul: 20, blackrockdepths: 22, scholomance: 14, stratholme: 20, blackrock: 15 };
(D.dungeons || []).filter(d => !d.wip).forEach(d => {
  ok(Array.isArray(d.monsters) && d.monsters.length === expectCount[d.id], d.name + ' 首领数量 ' + expectCount[d.id], d.monsters && d.monsters.length);
  ok(d.monsters.every(m => Array.isArray(m.drops)), d.name + ' 首领有掉落字段');
  ok(d.monsters.some(m => m.drops.length > 0), d.name + ' 有掉落数据');
  ok(d.monsters.every(m => m.drops.every(x => D.items[x.item] && x.chance > 0 && x.chance <= 1 && x.min >= 1 && x.max >= x.min)), d.name + ' 掉落数据合法');
  ok(d.monsters.every(m => fs.existsSync(path.join(root, 'assets/battle', m.sprite))), d.name + ' 首领立绘文件存在');
  ok(new Set(d.monsters.map(m => m.name)).size === d.monsters.length, d.name + ' 首领名称不重复');
});
const allDrops = (D.dungeons || []).reduce((a, d) => a + d.monsters.reduce((b, m) => b + m.drops.length, 0), 0);
ok(allDrops >= 800, '12 个副本首领掉落条目数 ' + allDrops, allDrops);
const lootItems = Object.values(D.items).filter(it => it.id.indexOf('d_') === 0);
ok(lootItems.length === 699, '图鉴掉落装备 699 件', lootItems.length);
ok(lootItems.every(it => it.icon && fs.existsSync(path.join(root, it.icon))), '699 件装备图标文件存在');
ok(lootItems.every(it => D.slots.some(sl => sl.id === it.slot)), '699 件装备部位全部有效');
ok(lootItems.filter(it => it.type === 'weapon').length > 0 && lootItems.filter(it => it.type === 'armor').length > 0, '掉落装备覆盖武器与护甲');
const sf = (D.dungeons || []).find(d => d.id === 'shadowfang');
ok(sf && sf.monsters.length === 8 && sf.monsters[0].name === '雷希戈尔' && sf.monsters[7].name === '大法师阿鲁高', '影牙城堡 8 首领顺序正确');
const dm = (D.dungeons || []).find(d => d.id === 'diremaul');
ok(dm && dm.monsters.length === 20 && dm.monsters[5].name === '伊萨莉恩' && dm.monsters[5].sprite === 'monster_common.png', '厄运之槌 20 首领（伊萨莉恩无专属模型用公共图）');
ok(dg && dg.monsters.length === 4, '怒焰裂谷 4 个首领', dg && dg.monsters.length);
ok(dg && dg.monsters.every(m => m.sprite.indexOf('bosses/ragefire/') === 0), '首领立绘读 sprite 字段（专属模型图）');
ok(dg && new Set(dg.monsters.map(m => m.name)).size === 4, '首领按 name 互相区分');
ok(dg && dg.monsters[0].name === '奥格弗林特' && dg.monsters[3].name === '巴扎兰', '怒焰裂谷首领顺序与名称正确');
ok(['hero.png', 'fx_attack.png', 'fx_damage.png', 'ui_healthbar_frame.png', 'ui_healthbar_fill.png',
  'ui_portrait_frame.png', 'ui_skill_button.png', 'ui_panel_bg.png', 'ui_damage_numbers.png',
  'ui_damage_numbers_crit.png'].every(f => fs.existsSync(path.join(root, 'assets/battle', f))), '战斗素材齐全');

section('打开 / 暂停 / 关闭');
const s = E.newState();
fixRand(0.5);
/* 战斗属性技能（近战/远程/智力/攻击/防御/魔法）已移除：初始状态不再生成这些技能等级 */
ok(Object.keys(s.skills).indexOf('melee') < 0 && Object.keys(s.skills).indexOf('attack') < 0 && Object.keys(s.skills).indexOf('defense') < 0 && Object.keys(s.skills).indexOf('intelligence') < 0 && Object.keys(s.skills).indexOf('ranged') < 0 && Object.keys(s.skills).indexOf('magic') < 0, '新角色不再生成战斗属性技能等级');
/* 技能树：点亮寒冰箭（智力门 → 法师核心 → 寒冰箭），用于验证战斗选择条 */
s.charXp = E.xpTable[18];
['gate_int', 'core_mage', 'sk_mage_0'].forEach(id => T.addPoint(s, id));
E.addItem(s, 'skin_0', 3);
ok(E.enqueue(s, 'a_skin_0', 99) === true, '先排一个动作');
const t0 = s.lastTick;
ok(BATTLE.open('ragefire', s) === true, '点击怒焰裂谷进入战斗');
ok(s.mode === 'battle', '进入 battle 模式');
ok(ov._hidden === false, '战斗层显示');
ok(ov.innerHTML.indexOf('怒焰裂谷') >= 0 && ov.innerHTML.indexOf('奥格弗林特') >= 0, '战斗层渲染副本与怪物名');
ok(ov.innerHTML.indexOf('assets/battle/hero.png') >= 0 && ov.innerHTML.indexOf('assets/battle/bosses/ragefire/01.webp') >= 0, '战斗层渲染立绘');
ok(ov.innerHTML.indexOf('assets/battle/fx_attack.png') >= 0 && ov.innerHTML.indexOf('fx_damage.png') >= 0, '战斗层渲染特效素材');
ok(ov.innerHTML.indexOf('ui_damage_numbers.png') < 0, '伤害数字运行时生成（图集不走静态模板）');
E.tick(s, t0 + 60000);
ok((s.cur ? (s.cur.progress || 0) > 0 : false) || (s.stats.actions || 0) > 0, '副本战斗中挂机动作继续推进（不暂停）', s.cur && s.cur.progress);

section('伤害公式');
const F = BATTLE.getFight();
ok(F && F.hero.maxHp === Math.round(E.maxHp(s)), '主角血量取引擎 maxHp', F && F.hero.maxHp);
ok(L.playerDamage(s, 'attack') === Math.max(1, Math.round(E.playerDamage(s))), '普通攻击 100% 伤害');
ok(ov.innerHTML.indexOf('普通攻击') >= 0 && ov.innerHTML.indexOf('data-bt="skill:attack"') >= 0, '战斗选择条保留普通攻击');
ok(ov.innerHTML.indexOf('重击') < 0 && ov.innerHTML.indexOf('防御') < 0, '重击 / 防御技能已移除');
ok(ov.innerHTML.indexOf('寒冰箭') >= 0 && ov.innerHTML.indexOf('data-bt="skill:sk_mage_0"') >= 0, '技能树点亮的职业技能显示在战斗选择条');
const m0 = dg.monsters[0];
const expMon = Math.max(1, Math.round(m0.atk * (1 - E.mitigation(s))));
ok(L.monsterDamage(s, m0, false) === expMon, '怪物伤害按护甲减伤', L.monsterDamage(s, m0, false));

section('一回合：攻击 → 承伤 → 怪物行动');
const heroBefore = F.hero.hp;
const monBefore = F.monster.hp;
const dmgP = L.playerDamage(s, 'attack');
BATTLE.useSkill('attack');
flush();
ok(F.monster.hp <= monBefore - dmgP, '攻击造成伤害', monBefore + ' -> ' + F.monster.hp);
ok(F.hero.hp === heroBefore - expMon, '怪物反击造成伤害', heroBefore + ' -> ' + F.hero.hp);
ok(F.turn === 2 && F.busy === false, '回合 +1 且可再次行动', F.turn);
BATTLE.useSkill('attack'); // 忙碌前的重复点击不应叠加
ok(F.busy === true, '点击后进入忙碌锁定');
BATTLE.useSkill('attack');
ok(F.turn === 2, '动画期间连点被忽略');
flush();

section('职业技能使用与冷却');
const hp0 = F.hero.hp;
const mp0 = F.monster.hp;
const turnBefore = F.turn;
const spec = BATTLE.classSkillSpec(T.nodeMap.sk_mage_0, 1);
ok(L.playerDamage(s, 'sk_mage_0') === Math.max(1, Math.round(E.playerDamage(s) * spec.dmgMult)), '职业技能伤害倍率按等级成长', spec.dmgMult);
BATTLE.useSkill('sk_mage_0');
flush();
ok(F.monster.hp <= mp0 - L.playerDamage(s, 'sk_mage_0'), '职业技能造成伤害', mp0 + ' -> ' + F.monster.hp);
ok(F.hero.hp === hp0 - expMon, '职业技能回合怪物照常反击');
ok(F.turn === turnBefore + 1 && F.busy === false, '职业技能后回合推进', F.turn);
ok(F.cds.sk_mage_0 === 1, '职业技能进入 1 回合冷却', F.cds.sk_mage_0);
const hpM = F.monster.hp;
BATTLE.useSkill('sk_mage_0');
flush();
ok(F.monster.hp === hpM, '冷却中的职业技能无法使用');
BATTLE.useSkill('attack');
flush();
ok(F.cds.sk_mage_0 === 0, '冷却结束后职业技能可再次使用', F.cds.sk_mage_0);
/* 未点技能树时只有常驻技能（普通攻击 + 用药） */
const fresh = E.newState();
ok(BATTLE.battleSkills(fresh).map(x => x.id).join(',') === 'attack,item', '未学习职业技能时只有普通攻击与用药');
ok(BATTLE.battleSkills(s).some(x => x.id === 'sk_mage_0' && x.name === '寒冰箭'), '已学职业技能在可选列表中');

section('击杀奖励与下一波');
const coinsBefore = s.coins;
const killsBefore = s.stats.kills;
F.monster.hp = 1;
BATTLE.useSkill('attack');
flush();
ok(F.kills === 1 && F.idx === 1, '击杀后进入下一波', F.kills + '/' + F.idx);
ok(F.monster.name === '饥饿者塔拉加曼', '下一波首领切换为饥饿者塔拉加曼', F.monster.name);
ok(s.coins === coinsBefore + m0.coin, '击杀获得金币', s.coins - coinsBefore);
ok(s.stats.kills === killsBefore + 1, '击杀统计 +1');
ok(!('hide_0' in s.inventory) && Object.keys(s.inventory).every(id => D.items[id]), '击杀不会产出已清理的旧物品');
ok(Object.keys(s.inventory).some(id => /^d_|^cloth_|^skin_|^lumber_/.test(id)) || (m0.drops || []).every(x => x.chance < 0.5), '击杀按掉落表产出副本掉落');

section('通关');
const coinsB2 = s.coins;
let guardN = 0;
while (!F.over && guardN++ < 40) {
  F.hero.hp = F.hero.maxHp;        /* 简单保证不失败 */
  F.monster.hp = 1;
  if (F.monster.name !== dg.monsters[F.idx].name) break;
  while (F.busy) flush();
  BATTLE.useSkill('attack');
  flush();
  while (timers.length) flush();
}
ok(F.over === true, '击败全部波次后结束');
const restCoin = dg.monsters.slice(1).reduce((a, m) => a + m.coin, 0);
ok(s.coins === coinsB2 + restCoin + dg.clearBonus.coin, '通关奖励金币', (s.coins - coinsB2) + ' 期望 ' + (restCoin + dg.clearBonus.coin));
ok(s.log.some(l => l.text.indexOf('通关副本') >= 0), '日志记录通关');

section('失败与重来');
BATTLE.restart();
const F2 = BATTLE.getFight();
ok(F2.over === false && F2.idx === 0 && F2.hero.hp === F2.hero.maxHp, '重来后状态重置');
const deaths0 = s.stats.deaths;
F2.hero.hp = 1;
BATTLE.useSkill('attack');
flush();
while (timers.length) flush();
ok(F2.over === true, '主角倒下后战斗结束');
ok(s.stats.deaths === deaths0 + 1, '死亡统计 +1');
BATTLE.restart();
ok(BATTLE.getFight().hero.hp === BATTLE.getFight().hero.maxHp, '失败后可重新挑战');

section('离开副本');
BATTLE.close();
ok(s.mode === 'idle', '离开后恢复 idle');
ok(ov._hidden === true, '战斗层隐藏');
restoreRand();

if (failures) { console.log('\n❌ 失败 ' + failures + ' 项'); process.exit(1); }
console.log('\n✅ 全部通过');
