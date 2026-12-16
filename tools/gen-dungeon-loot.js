#!/usr/bin/env node
/* =========================================================================
 * 生成器：把《无限图鉴》的副本首领与掉落装备数据注入 js/data.js
 *   源数据：C:\Users\Administrator\WorkBuddy\2026-12-11-08-17-06
 *     - 无限图鉴_四副本资料\掉落装备清单.csv  (怒焰裂谷 + 4 个新副本)
 *     - 无限图鉴_四副本资料\BOSS清单.csv
 *     - 无限图鉴_掉落装备\掉落装备清单.csv    (其余 7 个可玩副本)
 *     - 玛拉顿 不在游戏内，跳过
 *   资源：先跑 python tools/import-dungeon-assets.py 生成 webp
 *   生成物：js/data.js 里 BEGIN/END 标记之间的代码块（重新运行会整体替换）
 *   用法：node tools/gen-dungeon-loot.js
 * ========================================================================= */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.dirname(__dirname);
const SRC = 'C:\\Users\\Administrator\\WorkBuddy\\2026-12-11-08-17-06';
const P4 = path.join(SRC, '无限图鉴_四副本资料');
const PD = path.join(SRC, '无限图鉴_掉落装备');

/* ---------------- 读取现有数据 ---------------- */
const ctx = { window: {} };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/xptable.js'), 'utf8'), ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/data.js'), 'utf8'), ctx);
const D = ctx.window.MWI_DATA;

/* ---------------- CSV 解析 ---------------- */
function parseCsv(text) {
  const rows = [];
  let row = [], cur = '', inQ = false;
  text = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQ) {
      if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else inQ = false; }
      else cur += ch;
    } else if (ch === '"') inQ = true;
    else if (ch === ',') { row.push(cur); cur = ''; }
    else if (ch === '\n') { row.push(cur); cur = ''; if (row.length > 1 || row[0] !== '') rows.push(row); row = []; }
    else if (ch !== '\r') cur += ch;
  }
  if (cur !== '' || row.length) { row.push(cur); if (row.length > 1 || row[0] !== '') rows.push(row); }
  const head = rows.shift();
  return rows.map(r => { const o = {}; head.forEach((h, i) => o[h] = (r[i] || '').trim()); return o; });
}

/* ---------------- 映射表 ---------------- */
const DG_MAP = {
  '怒焰裂谷': 'ragefire', '死亡矿井': 'deadmines', '影牙城堡': 'shadowfang', '暴风城监狱': 'stormwind',
  '血色修道院': 'scarlet', '剃刀高地': 'razorfen', '祖尔法拉克': 'zulfarrak', '厄运之槌': 'diremaul',
  '黑石深渊': 'blackrockdepths', '通灵学院': 'scholomance', '斯坦索姆': 'stratholme', '黑石塔': 'blackrock'
};
const NEW_DGS = ['shadowfang', 'stormwind', 'razorfen', 'diremaul'];
const SLOT_MAP = {
  '头部': 'head', '肩部': 'shoulder', '胸甲': 'body', '长袍': 'body', '手腕': 'wrist', '手': 'hands',
  '腰带': 'waist', '腿部': 'legs', '脚': 'feet', '披风': 'back', '副手盾': 'offHand', '持握': 'offHand',
  '颈部': 'neck', '戒指': 'finger', '饰品': 'trinket', '圣物': 'relic', '衬衫': 'shirt', '背包': 'bag',
  '弹药': 'ammo',
  '主手': 'mainHand', '单手': 'mainHand', '双手': 'mainHand', '枪弓弩': 'mainHand', '远程': 'mainHand',
  '副手': 'mainHand', '投掷': 'mainHand'
};
const WEAPON_TYPES = new Set(['单手剑', '单手斧', '单手锤', '双手剑', '双手斧', '双手锤', '长柄武器', '法杖', '魔杖', '弓', '枪械', '弩', '匕首', '拳套', '投掷武器']);
const ARMOR_TYPES = new Set(['布甲', '皮甲', '锁甲', '板甲', '盾牌']);
const QUALITIES = new Set(['普通', '优秀', '精良', '史诗']);

/* ---------------- 读掉落 CSV ---------------- */
const dropRows = [];
[path.join(P4, '掉落装备清单.csv'), path.join(PD, '掉落装备清单.csv')].forEach(p => {
  parseCsv(fs.readFileSync(p, 'utf8')).forEach(r => {
    if (r['副本名称'] === '玛拉顿') return;
    dropRows.push(r);
  });
});
console.log('掉落明细行数（不含玛拉顿）:', dropRows.length);

const dgById = {}; D.dungeons.forEach(d => dgById[d.id] = d);
const items = {};        // 原物品ID -> { row, dgs:Set }
const dropsByDg = {};    // dgId -> { bossOrder -> { itemIdRaw -> chance } }
dropRows.forEach(r => {
  const dgId = DG_MAP[r['副本名称']];
  if (!dgId) throw new Error('未知副本: ' + r['副本名称']);
  const order = parseInt(r['首领顺序'], 10);
  const rawId = r['物品ID'];
  const slot = SLOT_MAP[r['部位']];
  if (!slot) throw new Error('未知部位: ' + r['部位'] + ' / ' + r['装备名称']);
  const ilvl = parseInt(r['物品等级'], 10);
  let req = parseInt(r['需求等级'], 10);
  if (isNaN(req)) req = Math.max(1, ilvl - 5);   // 少数行需求等级为空，按物品等级-5 兜底
  if (!rawId || isNaN(ilvl) || !r['装备名称']) throw new Error('字段缺失: ' + JSON.stringify(r));
  const q = r['品质']; if (!QUALITIES.has(q)) throw new Error('未知品质: ' + q);
  const wt = r['武器类型'], at = r['护甲类型'];
  if ((wt && !WEAPON_TYPES.has(wt)) || (at && !ARMOR_TYPES.has(at)) || (wt && at)) throw new Error('类型异常: ' + r['装备名称'] + ' wt=' + wt + ' at=' + at);
  if (items[rawId]) {
    const it = items[rawId];
    if (it.ilvl !== ilvl || it.req !== req || it.slot !== slot || it.q !== q || it.wt !== wt || it.at !== at || it.name !== r['装备名称']) {
      console.warn('  [警告] 物品属性不一致，保留首条:', rawId, r['装备名称'], 'vs', it.name);
    }
  } else {
    items[rawId] = { rawId, name: r['装备名称'], ilvl, req, slot, wt, at, q };
  }
  (dropsByDg[dgId] = dropsByDg[dgId] || {});
  const boss = (dropsByDg[dgId][order] = dropsByDg[dgId][order] || {});
  let chance;
  const rateStr = r['掉率(%)'];
  if (rateStr === '') chance = 0.15;                    // 缺失掉率：按 15% 处理
  else chance = Math.min(0.99, Math.max(0.001, parseFloat(rateStr) / 100));
  chance = Math.round(chance * 1000) / 1000;
  if (boss[rawId] != null && boss[rawId] !== chance) console.warn('  [警告] 同一首领同一物品掉率不同，取大值:', dgId, order, rawId);
  boss[rawId] = Math.max(boss[rawId] || 0, chance);
});
console.log('唯一物品数:', Object.keys(items).length);

/* ---------------- 首领校验 / 新副本首领生成 ---------------- */
const bossRows = parseCsv(fs.readFileSync(path.join(P4, 'BOSS清单.csv'), 'utf8'));
const newBosses = {};
const BASE_HP = { shadowfang: 288, stormwind: 320, razorfen: 432, diremaul: 608 };
const BASE = {};
NEW_DGS.forEach(dgId => {
  const rows = bossRows.filter(r => DG_MAP[r['副本名称']] === dgId)
    .sort((a, b) => parseInt(a['首领顺序'], 10) - parseInt(b['首领顺序'], 10));
  const n = rows.length;
  if (!n) throw new Error('BOSS清单缺少: ' + dgId);
  const base = BASE_HP[dgId];
  const list = rows.map((r, i) => {
    const order = parseInt(r['首领顺序'], 10);
    if (order !== i + 1) throw new Error('首领顺序不连续: ' + dgId + ' ' + order);
    const hp = jsR(base * (1 + 1.5 * i / (n - 1)));
    const atk = jsR(jsR(base / 8) * (1 + 0.8 * i / (n - 1)));
    const xp = jsR(hp / 4);
    const coin = jsR(jsR(base / 16) * (1 + 1.2 * i / (n - 1)));
    let sprite = 'monster_common.png';
    const rel = r['模型立绘文件'];
    if (rel) {
      if (!fs.existsSync(path.join(P4, rel))) throw new Error('首领模型缺失: ' + rel);
      sprite = 'bosses/' + dgId + '/' + pad2(i + 1) + '.webp';
      const outFile = path.join(ROOT, 'assets/battle', sprite);
      if (!fs.existsSync(outFile)) throw new Error('压缩后的首领立绘缺失（先跑 import-dungeon-assets.py）: ' + outFile);
    }
    return [dgId + '_' + pad2(i + 1), r['首领名称(中文)'], sprite, hp, atk, xp, coin];
  });
  newBosses[dgId] = list;
});
function jsR(x) { return Math.round(x); }
function pad2(n) { return String(n).padStart(2, '0'); }

/* 掉落 CSV 里的首领名 vs 游戏现有 / 新数据 首领名 */
Object.keys(dropsByDg).forEach(dgId => {
  const d = dgById[dgId];
  Object.keys(dropsByDg[dgId]).forEach(k => {
    const order = parseInt(k, 10);
    const csvName = [...new Set(dropRows.filter(r => DG_MAP[r['副本名称']] === dgId && parseInt(r['首领顺序'], 10) === order).map(r => r['首领名称']))];
    let gameName;
    if (NEW_DGS.indexOf(dgId) >= 0) {
      if (order < 1 || order > newBosses[dgId].length) throw new Error('掉落首领序号越界: ' + dgId + ' ' + order);
      gameName = newBosses[dgId][order - 1][1];
    } else {
      if (!d.monsters || order < 1 || order > d.monsters.length) throw new Error('掉落首领序号越界: ' + dgId + ' ' + order);
      gameName = d.monsters[order - 1].name;
    }
    if (csvName.length === 1 && csvName[0] && csvName[0] !== gameName) {
      console.warn('  [警告] 首领名不一致:', dgId, order, 'CSV=' + csvName[0], '游戏=' + gameName);
    }
  });
});

/* ---------------- 生成代码块 ---------------- */
const itemRows = Object.values(items).map(it => {
  const slot = SLOT_MAP[it.slot] || it.slot;
  // 部位映射后已是 slot id（SLOT_MAP 把 CSV 部位转成 id）
  return [it.rawId, it.name, it.ilvl, it.req, it.slot, it.wt, it.at, it.q];
});
const dropJs = {};
Object.keys(dropsByDg).forEach(dgId => {
  dropJs[dgId] = {};
  Object.keys(dropsByDg[dgId]).sort((a, b) => a - b).forEach(k => {
    dropJs[dgId][k] = Object.keys(dropsByDg[dgId][k]).sort().map(id => [id, dropsByDg[dgId][k][id]]);
  });
});

const lines = [];
lines.push('  /* === DUNGEON_LOOT_BEGIN (tools/gen-dungeon-loot.js 自动生成，勿手改；重跑脚本会整体替换) === */');
lines.push('  (function () {');
lines.push('    /* [物品ID, 名称, 物品等级, 需求等级, 部位key, 武器类型, 护甲类型, 品质] */');
lines.push('    const rows = [');
itemRows.forEach(r => lines.push('      ' + JSON.stringify(r).replace(/","/g, '","') + ','));
lines.push('    ];');
lines.push('    /* 掉落表：副本 → 首领序号(1 起) → [[物品ID, 掉率]] */');
lines.push('    const drops = ' + JSON.stringify(dropJs) + ';');
lines.push('    /* 新副本首领：[id, 名字, sprite, hp, atk, xp, coin] */');
lines.push('    const newBosses = ' + JSON.stringify(newBosses) + ';');
lines.push('    const QM = { \'普通\': 0.8, \'优秀\': 0.92, \'精良\': 1, \'史诗\': 1.12 };');
lines.push('    const VM = { \'普通\': 0.7, \'优秀\': 0.85, \'精良\': 1, \'史诗\': 1.5 };');
lines.push('    const STYLE = { \'法杖\': \'magic\', \'魔杖\': \'magic\', \'弓\': \'ranged\', \'枪械\': \'ranged\', \'弩\': \'ranged\' };');
lines.push('    const SPEED = { \'单手剑\': 2600, \'单手斧\': 2700, \'单手锤\': 2600, \'匕首\': 1700, \'拳套\': 1600, \'双手剑\': 3600, \'双手斧\': 3800, \'双手锤\': 3900, \'长柄武器\': 3500, \'法杖\': 3200, \'魔杖\': 1800, \'弓\': 2800, \'枪械\': 2900, \'弩\': 3100 };');
lines.push('    const DMF = { \'单手剑\': 1, \'单手斧\': 1.05, \'单手锤\': 1.1, \'匕首\': 0.7, \'拳套\': 0.72, \'双手剑\': 1.6, \'双手斧\': 1.65, \'双手锤\': 1.7, \'长柄武器\': 1.65, \'法杖\': 1.5, \'魔杖\': 0.85, \'弓\': 0.95, \'枪械\': 0.98, \'弩\': 1 };');
lines.push('    const ATF = { \'板甲\': 1.15, \'锁甲\': 0.95, \'皮甲\': 0.75, \'布甲\': 0.55, \'盾牌\': 1.0 };');
lines.push('    const SLF = { head: 0.9, shoulder: 0.8, body: 1.1, wrist: 0.55, hands: 0.65, waist: 0.6, legs: 0.95, feet: 0.7, back: 0.45, offHand: 1.0 };');
lines.push('    const SLOT_CN = { neck: \'颈部\', finger: \'戒指\', trinket: \'饰品\', relic: \'圣物\', offHand: \'持握物品\', shirt: \'衬衫\', bag: \'背包\', ammo: \'弹药\' };');
lines.push('    rows.forEach(r => {');
lines.push('      /* 2026-12-15：所有装备不再有等级需求（原来的第 4 列需求等级已废弃，统一忽略） */');
lines.push('      const rawId = r[0], name = r[1], ilvl = r[2], req = 0, slot = r[4], wt = r[5], at = r[6], q = r[7];');
lines.push('      const id = \'d_\' + rawId;');
lines.push('      const qm = QM[q] || 1;');
lines.push('      const tier = Math.max(1, Math.min(6, Math.round(ilvl / 10)));');
lines.push('      const opts = { type: \'armor\', tier: tier, value: Math.round(val(tier) * (VM[q] || 1)), stackable: true, slot: slot, icon: \'assets/gear/\' + rawId + \'.webp\' };');
lines.push('      if (wt) {');
lines.push('        const sp = SPEED[wt] || 2600;');
lines.push('        const dmg = Math.max(1, Math.round(ilvl * (DMF[wt] || 1) * qm));');
lines.push('        opts.type = \'weapon\'; opts.style = STYLE[wt] || \'melee\'; opts.speed = sp; opts.stats = { dmg: dmg };');
lines.push('        opts.desc = wt + \'，伤害 \' + dmg + \'，速度 \' + (sp / 1000).toFixed(1) + \' 秒。\';');
lines.push('      } else if (at) {');
lines.push('        const f = SLF[slot] || 0.8;');
lines.push('        const armor = Math.max(1, Math.round(ilvl * 0.5 * (ATF[at] || 0.7) * f * qm));');
lines.push('        const light = (at === \'布甲\' || at === \'皮甲\');');
lines.push('        const eva = light ? Math.max(1, Math.round(ilvl * 0.22 * f * qm)) : 0;');
lines.push('        opts.armorStyle = (light ? \'light\' : \'heavy\');');
lines.push('        opts.stats = { armor: armor }; if (eva) opts.stats.eva = eva;');
lines.push('        opts.desc = (at === \'盾牌\' ? \'盾牌\' : at + \'护甲\') + \'，护甲 \' + armor + (eva ? \'，闪避 +\' + eva : \'\') + \'。\';');
lines.push('      } else if (SLOT_CN[slot]) {');
lines.push('        const st = Math.max(1, Math.round(ilvl * 0.15 * qm));');
lines.push('        if (slot === \'shirt\' || slot === \'bag\' || slot === \'ammo\') {');
lines.push('          opts.stats = {};');
lines.push('          opts.desc = SLOT_CN[slot] + \'，外观/功能物品，无战斗属性。\';');
lines.push('        } else {');
lines.push('          opts.stats = { stamina: st };');
lines.push('          opts.desc = SLOT_CN[slot] + \'，耐力 +\' + st + \'（生命 +\' + (st * 80) + \'）。\';');
lines.push('        }');
lines.push('      } else {');
lines.push('        opts.stats = {}; opts.desc = \'\';');
lines.push('      }');
lines.push('      def(id, name, opts);');
lines.push('    });');
lines.push('    /* 新副本的首领 */');
lines.push('    Object.keys(newBosses).forEach(dgId => {');
lines.push('      const dg = DUNGEONS.find(d => d.id === dgId);');
lines.push('      if (!dg) throw new Error(\'缺少副本 \' + dgId);');
lines.push('      dg.monsters = newBosses[dgId].map(b => ({ id: b[0], name: b[1], sprite: b[2], hp: b[3], atk: b[4], xp: b[5], coin: b[6], drops: [] }));');
lines.push('      delete dg.wip;');
lines.push('      dg.clearBonus = { coin: 0, xp: 0 };');
lines.push('    });');
lines.push('    /* 掉落挂到首领上 */');
lines.push('    DUNGEONS.forEach(dg => {');
lines.push('      const d = drops[dg.id];');
lines.push('      if (!d || !dg.monsters) return;');
lines.push('      Object.keys(d).forEach(k => {');
lines.push('        const m = dg.monsters[parseInt(k, 10) - 1];');
lines.push('        if (!m) throw new Error(\'掉落首领序号越界: \' + dg.id + \' \' + k);');
lines.push('        m.drops = d[k].map(e => ({ item: \'d_\' + e[0], chance: e[1], min: 1, max: 1 }));');
lines.push('      });');
lines.push('    });');
lines.push('  })();');
lines.push('  /* === DUNGEON_LOOT_END === */');
const block = lines.join('\n');

/* ---------------- 注入 js/data.js ---------------- */
const dataPath = path.join(ROOT, 'js/data.js');
let src = fs.readFileSync(dataPath, 'utf8');
const eol = src.indexOf('\r\n') >= 0 ? '\r\n' : '\n';
const blockNative = block.split('\n').join(eol);
const re = /  \/\* === DUNGEON_LOOT_BEGIN[\s\S]*?=== DUNGEON_LOOT_END === \*\/\r?\n?/;
if (re.test(src)) {
  src = src.replace(re, blockNative + eol);
} else {
  const anchorRe = /\r?\n  return \{\r?\n    skills: skills,/;
  if (!anchorRe.test(src)) throw new Error('data.js 中找不到插入锚点');
  src = src.replace(anchorRe, m => eol + blockNative + m);
}
fs.writeFileSync(dataPath, src, 'utf8');
console.log('已注入 js/data.js：物品', itemRows.length, '件；副本掉落', Object.keys(dropJs).length, '个；新首领', Object.values(newBosses).reduce((a, b) => a + b.length, 0), '个');
console.log('新副本首领数:', Object.keys(newBosses).map(k => k + '=' + newBosses[k].length).join(' '));
