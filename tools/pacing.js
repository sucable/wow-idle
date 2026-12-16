/* 用新经验表估算练级节奏：node tools/pacing.js */
const fs = require('fs'), path = require('path'), vm = require('vm');
global.window = global;
const root = path.join(__dirname, '..');
for (const f of ['js/xptable.js', 'js/data.js', 'js/engine.js'])
  vm.runInThisContext(fs.readFileSync(path.join(root, f), 'utf8'), { filename: f });
const E = global.MWI_ENGINE, D = global.MWI_DATA;

const s = E.newState();
function bestAt(skill, lv) {
  const list = D.actionList.filter(a => a.skill === skill && a.level <= lv && !a.inputs.length);
  if (!list.length) return null;
  return list.reduce((a, b) => (b.xp / b.time) > (a.xp / a.time) ? b : a);
}
const TOP = Math.max.apply(null, D.actionList.map(a => a.level));

console.log('== 每个采集档位的经验值（按经验表标定） ==');
for (const skill of ['milking', 'foraging', 'woodcutting']) {
  const rows = D.actionList.filter(a => a.skill === skill).map(a =>
    'lv' + a.level + ':' + a.xp).join('  ');
  console.log('  ' + skill.padEnd(11) + rows);
}

console.log('\n== 纯采集练级耗时估算（只看无需材料的采集动作，满效率外忽略） ==');
for (const skill of ['milking', 'foraging', 'woodcutting']) {
  let t = 0; const marks = {};
  const targets = [10, 40, 72, 100, 200];
  for (let lv = 1; lv < 200; lv++) {
    const a = bestAt(skill, lv);
    if (!a) break;
    const rate = a.xp / (a.time / 1000);           // 经验/秒（等级 1 的效率）
    const need = E.xpNeeded(lv);
    t += need / rate;
    for (const lv2 of targets) if (lv2 === lv + 1) marks[lv2] = t;
  }
  const parts = Object.keys(marks).map(k => 'Lv' + k + ' ' + (marks[k] / 3600).toFixed(1) + 'h');
  console.log('  ' + skill + '：' + parts.join('  ') +
    (marks[200] ? '' : '   （内容只到 ' + TOP + ' 级动作，再往上没有更快动作，故更高等级为长期挂机目标）'));
}

console.log('\n== 怪物（区域等级 → 击杀经验 / 金币） ==');
D.zones.forEach(z => {
  z.monsters.forEach(id => {
    const m = D.monsters[id];
    console.log('  ' + z.name.padEnd(6) + ' Lv' + String(z.level).padStart(3) + '  ' +
      m.name.padEnd(7) + ' 经验 ' + String(m.xp).padStart(9) + '  金币 ' + m.coin);
  });
});
