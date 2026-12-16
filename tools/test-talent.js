/* 技能树（天赋星盘）规则测试：node tools/test-talent.js */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

global.window = global;
const root = path.join(__dirname, '..');
for (const f of ['js/xptable.js', 'js/data.js', 'js/talent.js', 'js/engine.js']) {
  vm.runInThisContext(fs.readFileSync(path.join(root, f), 'utf8'), { filename: f });
}

const E = global.MWI_ENGINE;
const T = global.MWI_TALENT;
let failures = 0;
function ok(cond, msg, extra) {
  if (cond) console.log('  ✓ ' + msg);
  else { failures++; console.log('  ✗ ' + msg + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); }
}
function section(t) { console.log('\n== ' + t + ' =='); }
/* 人物 18 级 → 17 点技能点（每升 1 级 1 点） */
function makeState() { const s = E.newState(); s.charXp = E.xpTable[18]; return s; }

/* ---------- 1. 数据与拓扑 ---------- */
section('星盘节点与连线');
{
  const count = type => T.nodes.filter(n => n.type === type).length;
  ok(count('hub') === 1, '1 个起点（冒险者）');
  ok(count('gate') === 3, '3 个主属性之门');
  ok(count('core') === 9, '9 个职业核心');
  ok(count('skill') === 36, '36 个职业技能（9 职业 × 4）');
  ok(count('keystone') === 6, '6 个核心天赋');
  ok(T.MAX_SPEND === 180, '可投入技能点上限 180', T.MAX_SPEND);
  ok(T.edges.length > 0 && T.edges.every(e => T.nodeMap[e[0]] && T.nodeMap[e[1]]), '所有连线两端节点都存在');
  ok(T.CLASSES.every(c => c.attr === 'int' || c.attr === 'str' || c.attr === 'agi'), '九大职业分属三系属性');
  const mages = T.CLASSES.filter(c => c.attr === 'int').map(c => c.id);
  ok(mages.join(',') === 'mage,warlock,priest,druid', '智力系职业顺序：法师/术士/牧师/德鲁伊');
  ok(T.CLASSES.every(c => c.skills.length === 4 && c.skills.every(s => s.max === 5 || s.max === 3)), '每个职业技能 4 个、满级 5 或 3');
}

/* ---------- 2. 技能点与加点规则 ---------- */
section('技能点与加点规则');
{
  const s = E.newState();
  ok(T.totalPoints(s) === 0, '新号 1 级：0 点技能点');
  s.charXp = E.xpTable[18];   /* 人物 18 级 */
  ok(E.totalLevel(s) === 18, '人物等级由副本战斗经验（charXp）决定', E.totalLevel(s));
  ok(T.totalPoints(s) === E.totalLevel(s) - 1, '技能点总数 = 人物等级 - 1（每升 1 级 1 点）');
  ok(T.totalPoints(s) === 17, '18 级 17 点技能点');
  ok(T.availablePoints(s) === 17, '18 级剩余 17 点');
  ok(T.rank(s, 'gate_int') === 0, '初始未学习任何天赋');

  ok(!T.addPoint(s, 'sk_mage_0').ok, '未解锁的职业技能不能直接加点');
  ok(!T.addPoint(s, 'core_mage').ok, '未通过属性门的职业核心不能加点');
  ok(T.addPoint(s, 'gate_int').ok, '可以点智力门');
  ok(T.addPoint(s, 'core_mage').ok, '属性门已学后可点职业核心');
  ok(T.addPoint(s, 'sk_mage_0').ok, '职业核心已学后可点职业技能');
  ok(T.usedPoints(s) === 3 && T.availablePoints(s) === 14, '已用 3 点、剩余 14 点');
  ok(!T.addPoint(s, 'gate_int').ok, '满级节点不能再加点');
  ok(T.connectivityOK(s, s.talent), '当前加点保持连通');

  for (let i = 0; i < 10; i++) T.addPoint(s, 'sk_mage_0');
  ok(T.rank(s, 'sk_mage_0') === 5, '职业技能最高 5 级');
  ok(!T.addPoint(s, 'sk_mage_3').ok, '只学了 sk_0 时 sk_3 不相邻，暂不能点');
  ok(T.addPoint(s, 'sk_mage_1').ok, 'sk_mage_1 与核心相邻可点');
  ok(T.addPoint(s, 'sk_mage_3').ok, 'sk_mage_1 已学后 sk_mage_3 可点');
  ok(T.addPoint(s, 'sk_mage_2').ok, 'sk_mage_2 与核心相邻可点');
}

/* ---------- 3. 退点与连通性 ---------- */
section('退点与连通性');
{
  const s = makeState();
  T.addPoint(s, 'gate_str');
  T.addPoint(s, 'core_warrior');
  T.addPoint(s, 'sk_warrior_0');
  ok(!T.refundPoint(s, 'core_warrior').ok, '退掉职业核心会断开已学技能，被拒绝');
  ok(T.refundPoint(s, 'sk_warrior_0').ok, '先退外围技能可以');
  ok(T.refundPoint(s, 'core_warrior').ok, '再退职业核心可以');
  ok(T.refundPoint(s, 'gate_str').ok, '最后退属性门可以');
  ok(T.usedPoints(s) === 0, '全部退回后已用 0 点');
  ok(!T.refundPoint(s, 'gate_str').ok, '未学习的节点不能退点');
  ok(!T.addPoint(s, 'hub').ok, '起点不能加点');
  ok(!T.refundPoint(s, 'hub').ok, '起点不能退点');

  const s2 = makeState();
  T.addPoint(s2, 'gate_int'); T.addPoint(s2, 'core_mage');
  T.addPoint(s2, 'sk_mage_0'); T.addPoint(s2, 'sk_mage_0');
  ok(T.refundPoint(s2, 'sk_mage_0').ok && T.rank(s2, 'sk_mage_0') === 1, '多点了一级可以只退一级');
  T.reset(s2);
  ok(T.usedPoints(s2) === 0 && T.availablePoints(s2) === 17, '重置后技能点全额返还');
}

/* ---------- 4. 属性汇总 ---------- */
section('属性汇总');
{
  const s = makeState();
  T.addPoint(s, 'gate_int');
  let sm = T.summary(s);
  ok(sm.attrs['智力'] === 20 && sm.attrs['力量'] === 10 && sm.attrs['敏捷'] === 10, '智力门：智力 +10');
  ok(T.SPELL_TYPES.every(t => sm.dmg[t] === 5) && sm.dmg['物理'] === 0, '智力门：六系法术伤害各 +5%');
  T.addPoint(s, 'core_mage');
  sm = T.summary(s);
  ok(sm.dmg['火焰'] === 15 && sm.dmg['冰霜'] === 15 && sm.dmg['奥术'] === 15, '法师核心：火/冰/奥术伤害各 +10%');
  ok(sm.stats['法力上限'] === 10, '法师核心：法力上限 +10%');
  T.addPoint(s, 'sk_mage_0'); T.addPoint(s, 'sk_mage_0'); T.addPoint(s, 'sk_mage_0');
  sm = T.summary(s);
  ok(sm.dmg['冰霜'] === 21, '寒冰箭 3 级：冰霜伤害 +6%（每级 +2%）', sm.dmg['冰霜']);
  ok(T.damageBonusPct(s, '冰霜') === 21, '冰霜总加成 = 冰霜 + 全能');
  ok(sm.skillList.some(x => x.n.id === 'sk_mage_0' && x.r === 3), '已学技能列表包含 3 级寒冰箭');

  const s2 = makeState();
  T.addPoint(s2, 'gate_str');
  sm = T.summary(s2);
  ok(sm.dmg['物理'] === 5 && sm.attrs['力量'] === 20, '力量门：力量 +10、物理伤害 +5%');
  T.addPoint(s2, 'core_warrior');
  ok(T.summary(s2).stats['格挡'] === 5, '战士核心：格挡 +5%');
  T.addPoint(s2, 'gate_agi');
  ok(T.summary(s2).stats['爆击'] === 5 && T.summary(s2).attrs['敏捷'] === 20, '敏捷门：敏捷 +10、爆击 +5%');
}

/* ---------- 5. 与引擎/战斗联动 ---------- */
section('引擎与战斗加成');
{
  const s = makeState();
  const baseDmg = E.playerDamage(s);
  const baseMp = E.maxMp(s);
  T.addPoint(s, 'gate_str');
  ok(E.playerDamage(s) > baseDmg, '力量门使物理伤害提高（装备武器时生效）');
  ok(Math.abs(E.playerDamage(s) / baseDmg - 1.05) < 0.01, '力量门物理伤害 +5%');

  const s2 = makeState();
  T.addPoint(s2, 'gate_int'); T.addPoint(s2, 'core_mage');
  ok(E.maxMp(s2) > baseMp, '法力上限天赋提高法力上限');
  ok(E.maxMp(s2) === Math.round(20 * 1.1), '法力上限 +10% 计算正确');
  ok(E.attackInterval(s2) === E.attackInterval(E.newState()), '没有急速天赋时攻速不变');

  /* 武器特效：自然系加成 */
  const s3 = makeState();
  const proc = { chance: 1, min: 100, max: 100 };
  const origRandom = Math.random;
  Math.random = () => 0;
  const p0 = E.rollProc(proc, s3);
  T.addPoint(s3, 'gate_int');
  const p1 = E.rollProc(proc, s3);
  Math.random = origRandom;
  ok(p0 === 100, '无天赋时武器特效伤害 = 100');
  ok(p1 === 105, '智力门使自然系武器特效伤害 +5%（100→105）', p1);
}

/* ---------- 6. 推荐加点 ---------- */
section('推荐加点（法刀队 / 菜刀队）');
{
  const s = E.newState();
  s.charXp = E.xpTable[200];   /* 人物满级 200 级 → 199 点，被可投入上限 180 封顶 */
  ok(T.totalPoints(s) === 180, '高等级账号技能点封顶 180 点', T.totalPoints(s));
  const ra = T.applyPreset(s, 'a');
  ok(ra.ok, '「法刀队」推荐加点可套用', ra);
  ok(T.connectivityOK(s, s.talent), '「法刀队」加点保持连通');
  const smA = T.summary(s);
  ok(smA.ksList.some(x => x.n.id === 'ks_ele'), '「法刀队」包含核心天赋 元素共鸣');
  ok(smA.dmg['冰霜'] > 0 && smA.dmg['暗影'] > 0, '「法刀队」获得冰霜与暗影伤害加成');
  const rb = T.applyPreset(s, 'b');
  ok(rb.ok, '「菜刀队」推荐加点可套用', rb);
  ok(T.connectivityOK(s, s.talent), '「菜刀队」加点保持连通');
  const smB = T.summary(s);
  ok(smB.ksList.length === 2 && smB.ksList.some(x => x.n.id === 'ks_whirl') && smB.ksList.some(x => x.n.id === 'ks_bulwark'), '「菜刀队」包含 狂怒旋风 / 钢铁壁垒');
  ok(smB.attrs['力量'] === 20 && smB.attrs['敏捷'] === 20, '「菜刀队」通过力量与敏捷门');
  ok(smB.stats['爆击'] >= 10, '「菜刀队」获得爆击属性', smB.stats['爆击']);

  const low = E.newState();
  const rl = T.applyPreset(low, 'a');
  ok(!rl.ok, '技能点不足时推荐加点被拒绝并提示');
  ok(T.usedPoints(low) === 0, '推荐加点失败不留下半点');
}

console.log('');
if (failures) { console.log('❌ 失败 ' + failures + ' 项'); process.exit(1); }
console.log('✅ 全部通过');
