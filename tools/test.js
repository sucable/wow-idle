/* 引擎冒烟测试：node tools/test.js */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

global.window = global;
const root = path.join(__dirname, '..');
for (const f of ['js/xptable.js', 'js/data.js', 'js/talent.js', 'js/engine.js']) {
  const code = fs.readFileSync(path.join(root, f), 'utf8');
  vm.runInThisContext(code, { filename: f });
}

const E = global.MWI_ENGINE;
const D = global.MWI_DATA;
let failures = 0;
function ok(cond, msg, extra) {
  if (cond) console.log('  ✓ ' + msg);
  else { failures++; console.log('  ✗ ' + msg + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); }
}
function section(t) { console.log('\n== ' + t + ' =='); }

/* ---------- 1. 新号 ---------- */
section('新号');
let s = E.newState();
ok(E.lvl(s, 'milking') === 1, '初始剥皮（milking 技能槽）1 级');
ok(E.totalLevel(s) === 1, '人物初始等级 1 级（采药等动作有各自独立等级，不计入总等级）', E.totalLevel(s));
ok(s.coins === 50, '初始金币 50');
ok(!('combat' in s), '新号不再有旧挂机战斗状态');

/* ---------- 2. 采集与队列 ---------- */
section('采集动作');
const T0 = D.actions.a_skin_0.time;   /* 跟着全局倍率走，不写死秒数 */
E.enqueue(s, 'a_skin_0', 5);
ok(s.queue.length === 1, '队列 1 项');
let now = s.lastTick;
E.tick(s, now + T0 * 5 + 500);
ok(E.count(s, 'skin_0') >= 5, '5 次动作时长内剥到 ≥5 轻皮', E.count(s, 'skin_0'));
ok(s.cur === null || s.queue.length > 0, '队列状态正常');
const skinXp = s.skills.milking;
ok(skinXp > 0, '剥皮获得经验', skinXp);

/* 无限队列 */
E.enqueue(s, 'a_skin_0', -1);
now = s.lastTick;
E.tick(s, now + T0 * 10 + 500);
ok(E.count(s, 'skin_0') >= 14, '10 次动作时长内无限采集产出正常', E.count(s, 'skin_0'));
ok(s.queue.length === 1 && s.queue[0].remaining === -1, '无限队列仍保留');

/* ---------- 3. 熔炼 ---------- */
section('熔炼链');
s = E.newState();
E.addItem(s, 'log_0', 20);
E.enqueue(s, 'a_lumber_0', 5);
now = s.lastTick;
E.tick(s, now + 60000);
ok(E.count(s, 'lumber_0') === 5, '5 次熔炼得到 5 铜锭', E.count(s, 'lumber_0'));
ok(E.count(s, 'log_0') === 10, '消耗 10 铜矿', E.count(s, 'log_0'));
ok(s.skills.crafting > 0, '熔炼（锻造）获得经验');

/* 材料不足时跳过 */
s = E.newState();
E.addItem(s, 'log_0', 1);
E.enqueue(s, 'a_lumber_0', 3);
E.enqueue(s, 'a_log_0', 1);
now = s.lastTick;
E.tick(s, now + 30000);
ok(s.queue.length <= 1, '材料不足的动作被跳过', s.queue);

/* 队列：容量 */
section('队列细节');
{
  const q = E.newState();
  let n = 0;
  for (let i = 0; i < 40; i++) if (E.enqueue(q, 'a_skin_0', 1)) n++;
  ok(n === 30 && q.queue.length === 30, '队列最多 30 项', n);
  ok(E.enqueue(q, 'a_skin_0', 1) === false, '队列满后拒绝入队');
  E.clearQueue(q);
  ok(q.queue.length === 0 && q.cur === null, '清空队列');
}

/* 顶栏停止：只停止当前正在执行（排队第一）的动作，其余动作保留 */
section('停止当前动作');
{
  const q = E.newState();
  E.enqueue(q, 'a_skin_0', 1);
  E.enqueue(q, 'a_herb_0', 1);
  E.enqueue(q, 'a_log_0', 1);
  E.tick(q, q.lastTick + Math.floor(T0 / 2));      /* 第一个动作执行到一半 */
  ok(q.queue.length === 3 && q.cur && q.cur.actionId === 'a_skin_0', '第一个动作正在执行', q.cur);

  ok(E.stopCurrent(q) === true, '停止返回 true');
  ok(q.queue.length === 2, '只移除当前动作，其余保留', q.queue.length);
  ok(q.queue[0].id === 'a_herb_0', '下一个动作顶上队列第一', q.queue[0]);

  const herb0 = E.count(q, 'herb_0');
  const log0 = E.count(q, 'log_0');
  E.tick(q, q.lastTick + T0 * 4);                  /* 继续推进剩余两个动作 */
  ok(E.count(q, 'herb_0') > herb0, '其余动作继续执行（采到草药）', E.count(q, 'herb_0'));
  ok(E.count(q, 'log_0') > log0, '后续动作也执行（采到原木）', E.count(q, 'log_0'));
  ok(q.mode === 'idle', '队列清空后回到空闲');
  ok(E.stopCurrent(q) === false && q.cur === null, '没有动作时停止无副作用');
}

/* 队列置顶（moveQueue：把第 from 项移到第 to 项） */
section('队列置顶');
{
  const q = E.newState();
  E.enqueue(q, 'a_skin_0', 1);
  E.enqueue(q, 'a_herb_0', 2);
  E.enqueue(q, 'a_log_0', 3);
  ok(E.moveQueue(q, 2, 0) === true, '从队尾拖到队首');
  ok(q.queue[0].id === 'a_log_0' && q.queue[1].id === 'a_skin_0' && q.queue[2].id === 'a_herb_0',
    '顺序按置顶结果重排', q.queue.map(x => x.id));
  ok(q.queue[0].remaining === 3 && q.queue[1].remaining === 1, '次数跟随动作一起移动', q.queue.map(x => x.remaining));
  ok(E.moveQueue(q, 0, 0) === false, '拖到自己身上不变');

  E.tick(q, q.lastTick + 500);                    /* 新队首开始执行 */
  ok(q.cur && q.cur.actionId === 'a_log_0', '新队首开始执行', q.cur);
  E.moveQueue(q, 1, 2);                           /* 只动后面的项 */
  ok(q.queue[1].id === 'a_herb_0' && q.queue[2].id === 'a_skin_0', '后面两项互换', q.queue.map(x => x.id));
  ok(q.cur && q.cur.actionId === 'a_log_0', '移动非队首不影响当前进度', q.cur);

  ok(E.moveQueue(q, 0, 2) === true && q.cur === null, '把执行中的队首拖走后进度重置');
  ok(q.queue[2].id === 'a_log_0', '被拖走的队首排到末尾', q.queue.map(x => x.id));
  E.clearQueue(q);
}

/* ---------- 4. 等级 ---------- */
section('等级曲线（原版经验表）');
const TAB_SAMPLES = [[1, 0], [2, 33], [10, 791], [25, 6805], [40, 33697], [50, 93311],
  [75, 1065351], [100, 10000000], [125, 100000000], [150, 1376277458],
  [175, 12390995728], [200, 100000000000]];
TAB_SAMPLES.forEach(p => ok(E.xpTable[p[0]] === p[1], p[0] + ' 级 = ' + p[1] + ' 经验', E.xpTable[p[0]]));
let accXp = 0, mono = true;
for (let lv = 1; lv < 200; lv++) {
  const need = E.xpNeeded(lv);
  if (need <= 0) mono = false;
  accXp += need;
}
ok(mono, '每级升级需求 > 0');
ok(accXp === E.xpTable[200], '逐级累加 = 200 级经验', accXp);
ok(E.xpNeeded(200) === 0, '满级后不再需要经验');
ok(E.maxSkillLevel === 200, '满级 200');
ok(E.levelInfo(0).level === 1, '0 经验 => 1 级');
ok(E.levelInfo(33).level === 2, '33 经验 => 2 级');
ok(E.levelInfo(76).level === 3, '76 经验 => 3 级');
const li99 = E.levelInfo(E.xpTable[99]);
ok(li99.level === 99 && li99.into === 0, '99 级边界', li99);
const li99b = E.levelInfo(E.xpTable[98] + 1);
ok(li99b.level === 98 && li99b.into === 1, '98 级 +1 经验', li99b);
const liMax = E.levelInfo(E.xpTable[200]);
ok(liMax.level === 200 && liMax.need === 0, '200 级满级', liMax);
const liLast = E.levelInfo(E.xpTable[199] + 1);
ok(liLast.level === 199, '199 级差 1 点', liLast);
ok(E.levelInfo(E.xpNeeded(1) + E.xpNeeded(2)).level === 3, '恰好两级经验 => 3 级');

/* ---------- 5. 角色属性（供副本回合制战斗使用） ---------- */
section('角色属性');
{
  const c = E.newState();
  E.addItem(c, 'w_thunderfury', 1);
  ok(E.equip(c, 'w_thunderfury'), '装备雷霆之怒');
  ok(E.weaponOf(c) && E.weaponOf(c).name === '雷霆之怒，逐风者的祝福之剑', 'weaponOf 返回当前武器', E.weaponOf(c) && E.weaponOf(c).name);
  ok(E.maxHp(c) > 0 && E.maxMp(c) > 0, '生命/法力上限 > 0', [E.maxHp(c), E.maxMp(c)]);
  ok(E.attackInterval(c) > 0 && E.playerDamage(c) > 0, '攻击间隔/伤害 > 0');
  ok(E.mitigation(c) >= 0 && E.mitigation(c) < 1, '减伤在 0~1 之间（无护甲时为 0）', E.mitigation(c));
  /* 战斗属性技能（近战/远程/智力/攻击/防御/魔法）已移除：初始存档不再生成这些技能等级 */
  const sk = E.newState().skills;
  ok(['melee', 'ranged', 'magic', 'attack', 'defense', 'intelligence', 'stamina'].every(k => !(k in sk)), '初始技能只含生产技能，不含战斗属性技能');
  ok(Object.keys(sk).every(k => D.skills.some(x => x.id === k && x.group !== 'combat')), '初始技能的每一项都是可见的生产技能');
  /* 装备需求等级全部移除：力/智/敏门类装备不检查等级 */
  ok(Object.keys(D.items).every(id => !D.items[id].req), '所有装备无等级需求');
  ok(!E.startCombat && !E.stopCombat, '旧挂机战斗接口已移除');
}

/* ---------- 6. 离线结算 ---------- */
section('离线结算');
s = E.newState();
E.enqueue(s, 'a_log_0', -1);
s.lastTick = Date.now() - 3600 * 1000;
const sum = E.offline(s, Date.now());
ok(sum && sum.actions > 0, '离线 1 小时有动作完成', sum && sum.actions);
ok(E.count(s, 'log_0') > 0, '离线获得铜矿', E.count(s, 'log_0'));
ok(sum.elapsed >= 3600 * 1000 - 2000, '记录了离线时长');

/* 空闲离线（没有队列）：不应产生动作收益，也就不会弹窗 */
{
  const idle = E.newState();
  idle.lastTick = Date.now() - 3600 * 1000;
  const sum3 = E.offline(idle, Date.now());
  ok(!sum3 || sum3.actions === 0, '空闲离线不产生动作', sum3 && sum3.actions);
  ok(!sum3 || (sum3.items.length === 0 && sum3.coins === 0), '空闲离线没有收益');
}

/* ---------- 7. 市场 / 强化 ---------- */
section('市场与强化');
s = E.newState();
E.addItem(s, 'skin_0', 10);
const before = s.coins;
const got = E.sell(s, 'skin_0', 10);
ok(got > 0 && s.coins === before + got, '卖出获得金币', got);
ok(E.count(s, 'skin_0') === 0, '卖出后物品清空');

E.addItem(s, 'patch_0', 5);
s.coins = 10000;
E.addItem(s, 'w_thunderfury', 1);
E.equip(s, 'w_thunderfury');
const r = E.enhance(s, 'mainHand');
ok(r && r.error === '附魔功能暂未开放', '附魔未开放时强化返回提示', r);
ok(s.coins === 10000, '强化不可用时不消耗金币', s.coins);
ok(E.count(s, 'patch_0') === 5, '强化不可用时不消耗护甲片', E.count(s, 'patch_0'));

/* ---------- 8. 存档 ---------- */
section('存档');
const store = (() => { const m = {}; return { getItem: k => m[k] || null, setItem: (k, v) => { m[k] = v; }, removeItem: k => { delete m[k]; } }; })();
s = E.newState();
E.addItem(s, 'log_0', 7);
E.enqueue(s, 'a_log_0', -1);
const now2 = s.lastTick;
E.tick(s, now2 + 10000);
ok(E.save(s, store), '保存成功');
const s2 = E.load(store);
ok(s2 && E.count(s2, 'log_0') >= 7, '读档物品一致', s2 && E.count(s2, 'log_0'));
ok(s2 && s2.queue.length === 1, '读档队列一致');
ok(s2 && s2.skills.woodcutting === s.skills.woodcutting, '读档经验一致');

/* ---------- 9. 掉落日志 ---------- */
section('掉落日志');
{
  const lg = E.newState();
  lg.lastTick = Date.now();
  E.enqueue(lg, 'a_log_0', 5);
  let now = Date.now();
  for (let i = 0; i < 12; i++) { now += 2000; lg.lastTick = now - 2000; E.tick(lg, now); }
  const drops = lg.log.filter(l => l.kind === 'drop');
  ok(drops.length > 0, '采集会写入掉落日志', drops.length);
  ok(drops.some(d => d.text.indexOf('铜矿') >= 0), '掉落日志包含物品名');
  /* 后端保留完整历史：超过前端 200 条展示上限后仍然继续存储 */
  const many = E.newState();
  many.lastTick = Date.now();
  E.enqueue(many, 'a_log_0', -1);
  let t2 = Date.now();
  for (let i = 0; i < 40; i++) { t2 += 120000; many.lastTick = t2 - 120000; E.tick(many, t2); }
  const manyDrops = many.log.filter(l => l.kind === 'drop').length;
  ok(manyDrops > 200, '掉落日志后端保留超过 200 条', manyDrops);
  ok(many.log.length <= 2000, '日志存储上限 2000 条', many.log.length);
  /* 离线汇总成一条 */
  const off = E.newState();
  off.lastTick = Date.now() - 3600 * 1000;
  E.enqueue(off, 'a_log_0', -1);
  E.offline(off, Date.now());
  ok(off.log.some(l => l.kind === 'drop' && l.text.indexOf('离线') >= 0), '离线收益写入掉落日志');
}

/* ---------- 10. 数值平衡抽样（副本首领血量 vs 玩家 DPS） ---------- */
section('数值平衡抽样');
function dpsOf(weaponId) {
  const st = E.newState();
  if (weaponId) {
    E.addItem(st, weaponId, 1);
    E.equip(st, weaponId);
  }
  return E.playerDamage(st) / (E.attackInterval(st) / 1000);
}
const d1 = dpsOf(null);
const d70 = dpsOf('w_thunderfury');
const firstBoss = D.dungeons[0].monsters[0];
const lastDg = D.dungeons[D.dungeons.length - 1];
const lastBoss = lastDg.monsters[lastDg.monsters.length - 1];
console.log('  DPS: 空手=' + d1.toFixed(1) + '  雷霆之怒=' + d70.toFixed(1));
ok(d70 > d1 * 3, '装备雷霆之怒后 DPS 明显高于空手');
ok(firstBoss.hp / d1 < 120, '空手打第一个首领不超过 120 秒', firstBoss.hp / d1);
ok(lastBoss.hp / d70 < 900, '雷霆之怒打最终首领不超过 900 秒', lastBoss.hp / d70);

/* ---------- 11. 钓鱼：按地区随机出鱼 ---------- */
section('钓鱼');
{
  const f = E.newState();
  const origRandom = Math.random;
  /* 地区 0（杜隆塔尔）：美味小鱼 40% / 长嘴泥鳅 30% / 彩鳍鱼 29.99% / 石鳞鳗 0.01%，每次 1 条 */
  Math.random = () => 0.10;          /* 10% → 美味小鱼 ×1 */
  E.enqueue(f, 'a_fish_0', 1);
  E.tick(f, f.lastTick + 2000);
  ok(E.count(f, 'fish_tasty') === 1, '10% 抽到美味小鱼 ×1', E.count(f, 'fish_tasty'));

  Math.random = () => 0.50;          /* 50% → 长嘴泥鳅 ×1 */
  E.enqueue(f, 'a_fish_0', 1);
  E.tick(f, f.lastTick + 2000);
  ok(E.count(f, 'fish_mud') === 1, '50% 抽到长嘴泥鳅 ×1', E.count(f, 'fish_mud'));

  Math.random = () => 0.95;          /* 95% → 彩鳍鱼 ×1 */
  E.enqueue(f, 'a_fish_0', 1);
  E.tick(f, f.lastTick + 2000);
  ok(E.count(f, 'fish_rainbow') === 1, '95% 抽到彩鳍鱼 ×1', E.count(f, 'fish_rainbow'));

  /* 艾萨拉：夜鳞鲷鱼 30% / 夏日鲈鱼 40% / 红鳃鱼 20% / 石鳞鳗 10% */
  Math.random = () => 0.99;          /* 99% → 石鳞鳗 ×1 */
  f.skills.cheesesmithing = E.xpTable[60];
  E.enqueue(f, 'a_fish_5', 1);
  E.tick(f, f.lastTick + 2000);
  ok(E.count(f, 'fish_stone') === 1, '99% 抽到石鳞鳗 ×1', E.count(f, 'fish_stone'));
  Math.random = origRandom;

  ok(f.skills.cheesesmithing > 0, '钓鱼获得经验');
  const off = E.newState();
  off.lastTick = Date.now() - 3600 * 1000;
  E.enqueue(off, 'a_fish_0', -1);
  E.offline(off, Date.now());
  const fishGot = Object.keys(off.inventory).filter(id => id.indexOf('fish_') === 0);
  ok(fishGot.length > 0, '离线钓鱼也会产出鱼', fishGot);
}

/* ---------- 12. 制皮：护甲片 ---------- */
section('制皮');
{
  const p = E.newState();
  p.inventory.skin_0 = 10;
  E.enqueue(p, 'a_patch_0', 3);
  E.tick(p, p.lastTick + D.actions.a_patch_0.time * 3 + 500);
  ok(E.count(p, 'patch_0') >= 3, '2 野兽皮 做 1 护甲片，3 次做 3 片', E.count(p, 'patch_0'));
  ok(p.skills.brewing > 0, '制皮获得经验', p.skills.brewing);
  const before = E.mitigation(p);
  E.useItem(p, 'patch_0');
  ok(p.armorBonus === 5, '使用护甲片后永久护甲 +5', p.armorBonus);
  ok(E.mitigation(p) > before, '护甲片提升了减伤');
  ok(E.count(p, 'patch_0') === 2, '使用消耗 1 片', E.count(p, 'patch_0'));
}

/* ---------- 13. 聊天频道（本地消息，为联网预留） ---------- */
section('聊天频道');
{
  const c = E.newState();
  ok(Array.isArray(c.chat.world) && Array.isArray(c.chat.party) && Array.isArray(c.chat.whisper), '新存档带三个空聊天频道');
  ok(E.chatSend(c, 'world', '  你好  ') !== null && c.chat.world[0].text === '你好' && c.chat.world[0].from === '我', 'chatSend 去掉首尾空白并记录发送者');
  ok(E.chatSend(c, 'world', '   ') === null && c.chat.world.length === 1, '空消息不发送');
  ok(E.chatSend(c, 'party', 'x'.repeat(300)).text.length === 200, '单条消息最长 200 字');
  ok(E.chatSend(c, 'bad', 'x') === null && E.chatSend(c, 'drop', 'x') === null, '未知频道被拒绝');
  ok(E.chatReceive(c, 'whisper', '路人甲', '悄悄话') !== null && c.chat.whisper[0].from === '路人甲', 'chatReceive 可接收他人消息');
  for (let i = 0; i < 260; i++) E.chatSend(c, 'party', '刷屏 ' + i);
  ok(c.chat.party.length === 200 && c.chat.party[199].text === '刷屏 259', '每个频道只保留最近 200 条');
  /* 存档往返 */
  const mem = { m: {}, getItem(k) { return this.m[k]; }, setItem(k, v) { this.m[k] = v; }, removeItem(k) { delete this.m[k]; } };
  E.save(c, mem);
  const back = E.load(mem);
  ok(back && back.chat.world.length === 1 && back.chat.world[0].text === '你好' && back.chat.party.length === 200, '聊天记录随存档保存与读取');
  /* 旧存档没有 chat 字段时自动补全 */
  mem.m[E.SAVE_KEY] = JSON.stringify(Object.assign({}, JSON.parse(mem.m[E.SAVE_KEY]), { chat: undefined }));
  const old = E.load(mem);
  ok(old && Array.isArray(old.chat.world) && old.chat.world.length === 0, '旧存档读取时自动补全空频道');
}

console.log('\n' + (failures ? '❌ 失败 ' + failures + ' 项' : '✅ 全部通过'));
process.exit(failures ? 1 : 0);
