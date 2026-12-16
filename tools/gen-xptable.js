/**
 * 从 _research/xptable_raw.txt 生成 js/xptable.js
 * 原始数据：200 级累计经验表（"n 级所需累计经验"）
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const raw = fs.readFileSync(path.join(root, '_research', 'xptable_raw.txt'), 'utf8');

const table = new Array(201).fill(0);
let count = 0;
for (const line of raw.split(/\r?\n/)) {
  const m = /^\s*(\d+)\s*:\s*([\d,]+)\s*$/.exec(line);
  if (!m) continue;
  const lv = Number(m[1]);
  const xp = Number(m[2].replace(/,/g, ''));
  if (lv < 1 || lv > 200) throw new Error('等级越界: ' + line);
  if (table[lv] !== 0 || lv === 1) { /* 允许 1 级为 0 */ }
  table[lv] = xp;
  count++;
}
if (count !== 200) throw new Error('行数不是 200，而是 ' + count);
// 校验单调不减
let prev = -1;
for (let lv = 1; lv <= 200; lv++) {
  if (table[lv] < prev) throw new Error('经验表不是单调递增, 等级 ' + lv);
  prev = table[lv];
}
if (table[1] !== 0) throw new Error('1 级应为 0');

// 每 10 级打一行，方便人肉核对
const lines = [];
for (let lv = 0; lv <= 200; lv += 10) {
  lines.push('  ' + table[lv] + ',  // ' + lv);
}
let body = '';
for (let lv = 0; lv <= 200; lv += 10) {
  const chunk = [];
  for (let i = lv; i < Math.min(lv + 10, 201); i++) chunk.push(String(table[i]));
  body += '  ' + chunk.join(', ') + ',  // ' + lv + '-' + Math.min(lv + 9, 200) + '\n';
}
const out = '/* =========================================================================\n' +
  ' * 银河奶牛放置 · 离线复刻  ——  等级经验表（原版数据）\n' +
  ' * XP_TABLE[n] = 达到 n 级所需的累计经验值。1 级 = 0，200 级满级 = 1e11。\n' +
  ' * 本文件由 tools/gen-xptable.js 从 _research/xptable_raw.txt 生成，请勿手改。\n' +
  ' * ========================================================================= */\n' +
  'window.MWI_XP_TABLE = [\n' + body + '];\n';
fs.writeFileSync(path.join(root, 'js', 'xptable.js'), out, 'utf8');
console.log('OK 生成 js/xptable.js，共 ' + count + ' 级；样例: ' +
  ['2', '10', '40', '100', '125', '200'].map(l => l + '级=' + table[l]).join(', '));
