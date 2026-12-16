/* 数据完整性检查：node tools/test-data.js */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

global.window = global;
for (const f of ['js/xptable.js', 'js/data.js', 'js/talent.js', 'js/engine.js']) {
  vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), { filename: f });
}
const D = global.MWI_DATA;
const E = global.MWI_ENGINE;

let bad = 0;
function fail(msg) { bad++; console.log('  ✗ ' + msg); }

console.log('== 物品引用 ==');
const has = id => !!D.items[id];

D.actionList.forEach(a => {
  if (!D.skills.some(s => s.id === a.skill)) fail('动作 ' + a.id + ' 的技能不存在：' + a.skill);
  a.inputs.forEach(i => { if (!has(i.item)) fail('动作 ' + a.id + ' 引用了不存在的输入物品：' + i.item); });
  a.outputs.forEach(o => { if (!has(o.item)) fail('动作 ' + a.id + ' 引用了不存在的输出物品：' + o.item); });
  if (!(a.time > 0)) fail('动作 ' + a.id + ' 耗时不合法：' + a.time);
  if (!(a.xp >= 0)) fail('动作 ' + a.id + ' 经验不合法：' + a.xp);
});

Object.values(D.items).forEach(it => {
  if (it.slot && D.slots.every(s => s.id !== it.slot)) fail('物品 ' + it.id + ' 的 slot 不存在：' + it.slot);
  if (!(it.value >= 0)) fail('物品 ' + it.id + ' 价值不合法');
  if (typeof it.name !== 'string' || !it.name) fail('物品 ' + it.id + ' 缺少名称');
  if (it.buff && it.type === 'food' && !(it.buff.hp > 0 || it.buff.eff > 0)) fail('食物 ' + it.id + ' buff 空');
});

(D.dungeons || []).forEach(dg => (dg.monsters || []).forEach(m => {
  m.drops.forEach(d => { if (!has(d.item)) fail('副本 ' + dg.name + ' 首领 ' + m.name + ' 掉落不存在的物品：' + d.item); });
  if (m.hp > 0 && m.maxHp !== undefined && m.maxHp !== m.hp) fail('首领 ' + m.id + ' 血量不合法');
  if (!(m.xp > 0 || m.xp === undefined)) fail('首领 ' + m.id + ' 经验不合法');
}));

console.log('== 遗留物品/行动清理 ==');
const legacyItem = /^(milk_|cheese_|hide_|leather_|fiber_|fabric_|berry_|bean_|wheat$|egg$|essence$|tea_|w_melee|w_ranged|w_magic|ar_|tool_|food_|drink_)/;
const legacyLeft = Object.keys(D.items).filter(id => legacyItem.test(id) || (D.items[id].name && ['野兽皮', '爬虫皮', '粗皮', '星辰精华', '牛奶', '奶酪'].indexOf(D.items[id].name) >= 0));
if (legacyLeft.length) fail('遗留物品仍存在：' + legacyLeft.join(', '));
const legacyAct = D.actionList.filter(a => /挤奶|挤取|伐木/.test(a.name) || /^a_milk_|^a_wood_/.test(a.id));
if (legacyAct.length) fail('遗留行动仍存在：' + legacyAct.map(a => a.id).join(', '));
if (D.zones || D.monsters) fail('旧挂机战斗表（zones/monsters）应已删除');
if (!D.dungeons || D.dungeons.length !== 12) fail('应有 12 个副本，实际 ' + (D.dungeons || []).length);
if (Object.prototype.hasOwnProperty.call(D.items, 'milk_0') || Object.prototype.hasOwnProperty.call(D.items, 'hide_0')) fail('milk_0/hide_0 应已删除');

console.log('== 动作覆盖 ==');
D.skills.forEach(sk => {
  if (sk.group === 'combat') return;
  const list = D.actionList.filter(a => a.skill === sk.id);
  console.log('  ' + sk.name + '：' + list.length + ' 个动作，等级 ' + list.map(a => a.level).join('/'));
  if (sk.id === 'enhancing' || sk.id === 'cooking') return; // 附魔靠强化装备获得经验；烹饪功能暂未开放
  if (!list.length) fail('技能 ' + sk.id + ' 没有任何动作');
  if (!list.some(a => a.level <= 1)) fail('技能 ' + sk.id + ' 在 1 级时没有任何可用动作（会导致练不上去）');
  const top = Math.max.apply(null, list.map(a => a.level));
  for (let lv = 10; lv <= top; lv += 10) {
    if (!list.some(a => a.level <= lv)) fail('技能 ' + sk.id + ' 在 ' + lv + ' 级前没有可用动作');
  }
});

console.log('== 物品可产出性 ==');
const produced = new Set();
D.actionList.forEach(a => {
  a.outputs.forEach(o => produced.add(o.item));
  (a.drops || []).forEach(d => produced.add(d.item));
});
(D.dungeons || []).forEach(dg => (dg.monsters || []).forEach(m => (m.drops || []).forEach(d => {
  produced.add(d.item);
})));
const unproduced = Object.keys(D.items).filter(id => !produced.has(id));
if (unproduced.length) fail('这些物品没有任何产出途径：' + unproduced.join(', '));

console.log('== 商店/掉落可达性 ==');
const gatherable = new Set();
D.actionList.forEach(a => { if (a.skill === 'milking' || a.skill === 'foraging' || a.skill === 'woodcutting') a.outputs.forEach(o => gatherable.add(o.item)); });

console.log('== 采药 7 子行动 ==');
const visHerb = D.actionList.filter(a => a.skill === 'foraging' && !a.hidden);
if (visHerb.length !== 7) fail('采药应有 7 个可见动作，实际 ' + visHerb.length);
['银叶草', '野钢花', '枯叶草', '盲目草', '太阳草', '冰盖草', '黑莲花'].forEach((n, i) => {
  const it = D.items['herb_' + i];
  if (!it) fail('缺少草药 herb_' + i);
  else if (it.name !== n) fail('herb_' + i + ' 名称应为 ' + n + '，实际 ' + it.name);
  if (visHerb[i] && visHerb[i].outputs[0].item !== 'herb_' + i) fail('第 ' + (i + 1) + ' 个采药动作产物不对');
});

console.log('== 剥皮 7 子行动 ==');
const visSkin = D.actionList.filter(a => a.skill === 'milking' && !a.hidden);
if (visSkin.length !== 7) fail('剥皮应有 7 个可见动作，实际 ' + visSkin.length);
['轻皮', '中皮', '重皮', '厚皮', '硬甲皮', '魔暴龙皮', '黑龙鳞片'].forEach((n, i) => {
  const it = D.items['skin_' + i];
  if (!it) fail('缺少皮革 skin_' + i);
  else if (it.name !== n) fail('skin_' + i + ' 名称应为 ' + n + '，实际 ' + it.name);
  if (visSkin[i] && visSkin[i].outputs[0].item !== 'skin_' + i) fail('第 ' + (i + 1) + ' 个剥皮动作产物不对');
});

console.log('== 钓鱼 7 地区 ==');
const visFish = D.actionList.filter(a => a.skill === 'cheesesmithing' && !a.hidden);
if (visFish.length !== 7) fail('钓鱼应有 7 个地区动作，实际 ' + visFish.length);
const FISH_REGION_NAMES = ['杜隆塔尔', '湿地', '湖畔镇', '荆棘谷', '菲拉斯', '艾萨拉', '冬泉谷'];
const FISH_REGION_LV = [1, 10, 20, 32, 45, 58, 72];
FISH_REGION_NAMES.forEach((n, i) => {
  const a = visFish[i];
  if (!a) return;
  if (a.name !== n) fail('第 ' + (i + 1) + ' 个钓鱼地区应为「' + n + '」，实际「' + a.name + '」');
  if (a.level !== FISH_REGION_LV[i]) fail(n + ' 等级应为 ' + FISH_REGION_LV[i] + '，实际 ' + a.level);
  if (a.time !== 1000) fail(n + ' 耗时应为 1 秒（1000ms），实际 ' + a.time);
  if (a.inputs.length) fail(n + ' 不应有材料消耗');
  if (!a.drops || !a.drops.length) { fail(n + ' 缺少鱼种掉落表'); return; }
  let sum = 0;
  a.drops.forEach(d => {
    sum += d.weight;
    if (!has(d.item)) fail(n + ' 掉落了不存在的鱼：' + d.item);
    if (d.qty !== undefined && d.qty !== 1) fail(n + ' ' + d.item + ' 单次数量应为 1，实际 ' + d.qty);
  });
  if (Math.abs(sum - 100) > 0.001) fail(n + ' 掉率之和应为 100%，实际 ' + sum);
  if (!a.icon || !fs.existsSync(path.join(__dirname, '..', a.icon))) fail(n + ' 地区图标缺失：' + a.icon);
});
/* 地区 1 的兜底规则：石鳞鳗 0.01% */
if (visFish[0] && visFish[0].drops[3] && visFish[0].drops[3].item !== 'fish_stone') fail('杜隆塔尔应能钓到石鳞鳗');

console.log('== 炼金 9 种药水（04 档） ==');
const visAlc = D.actionList.filter(a => a.skill === 'alchemy' && !a.hidden);
if (visAlc.length !== 9) fail('炼金应有 9 个可见制作动作，实际 ' + visAlc.length);
const ALC_CODES = ['0101', '0102', '0201', '0202', '0301', '0302', '0401', '0402', '0403'];
const ALC_NAMES = ['初级法力药水', '初级治疗药水', '中级法力药水', '中级治疗药水', '高级法力药水', '高级治疗药水', '猫鼬药剂', '法能药剂', '防御药剂'];
const ALC_LEVELS = [1, 1, 10, 10, 20, 20, 32, 32, 32];
ALC_CODES.forEach((code, i) => {
  const it = D.items['p_' + code];
  if (!it) fail('缺少药水 p_' + code);
  else if (it.name !== ALC_NAMES[i]) fail('p_' + code + ' 名称应为 ' + ALC_NAMES[i] + '，实际 ' + it.name);
  const a = visAlc[i];
  if (!a) fail('缺少第 ' + (i + 1) + ' 个炼金动作');
  else {
    if (a.name !== '制作' + ALC_NAMES[i]) fail('炼金动作名应为 制作' + ALC_NAMES[i] + '，实际 ' + a.name);
    if (a.level !== ALC_LEVELS[i]) fail(ALC_NAMES[i] + ' 等级应为 ' + ALC_LEVELS[i] + '，实际 ' + a.level);
    if (a.outputs[0].item !== 'p_' + code) fail('炼金动作产物不对：' + a.outputs[0].item);
    if (!a.inputs.length) fail(ALC_NAMES[i] + ' 缺少材料');
    a.inputs.forEach(inp => { if (!D.items[inp.item]) fail(ALC_NAMES[i] + ' 的材料缺失：' + inp.item); });
  }
});
// 0101/0102 同档同级、同材料
if (visAlc[0].level !== visAlc[1].level) fail('0101 与 0102 应同等级');
if (visAlc[0].inputs[0].item !== visAlc[1].inputs[0].item) fail('0101 与 0102 应共用同一草药');
// 药水效果：治疗=食物回血，法力/药剂=饮品 buff
if (D.items.p_0102.type !== 'food' || !D.items.p_0102.heal) fail('初级治疗药水应为回血食物');
if (D.items.p_0101.type !== 'drink' || !D.items.p_0101.buff.eff) fail('初级法力药水应为饮品 buff');
if (!D.items.p_0403.buff.armor) fail('防御药剂应带 armor buff');

console.log('== 图标文件 ==');
const iconIds = Object.keys(D.items).filter(id => D.items[id].icon && D.items[id].icon.indexOf('/') >= 0);
iconIds.forEach(id => {
  if (!fs.existsSync(path.join(__dirname, '..', D.items[id].icon))) fail('物品 ' + id + ' 的图标文件缺失：' + D.items[id].icon);
});
console.log('  检查 ' + iconIds.length + ' 个图片图标');
D.skills.forEach(sk => {
  if (sk.icon && sk.icon.indexOf('/') >= 0 && !fs.existsSync(path.join(__dirname, '..', sk.icon))) fail('技能 ' + sk.name + ' 的图标文件缺失：' + sk.icon);
});

console.log('\n' + (bad ? '❌ 失败 ' + bad + ' 项' : '✅ 数据完整'));
process.exit(bad ? 1 : 0);
