/* UI 渲染冒烟测试（假 DOM）：node tools/test-ui.js */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function mkEl(id) {
  const el = {
    id: id, innerHTML: '', textContent: '', value: '', dataset: {}, style: {},
    classList: (() => {
      const set = new Set();
      return {
        add(c) { set.add(c); }, remove(c) { set.delete(c); },
        toggle(c, f) { if (f === undefined) f = !set.has(c); if (f) set.add(c); else set.delete(c); return f; },
        contains(c) { return set.has(c); }
      };
    })(),
    addEventListener() { },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    closest() { return null; },
    focus() { }, select() { }
  };
  return el;
}

const els = {};
global.document = {
  getElementById(id) { if (!els[id]) els[id] = mkEl(id); return els[id]; },
  querySelectorAll() { return []; },
  addEventListener() { },
  hidden: false,
  body: mkEl('body')
};
global.window = global;
global.addEventListener = function () { };
global.setInterval = function () { return 0; };
global.setTimeout = function (fn) { return 0; };
global.location = { reload() { } };
global.localStorage = (() => {
  const m = {};
  return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } };
})();

const root = path.join(__dirname, '..');
for (const f of ['js/xptable.js', 'js/data.js', 'js/talent.js', 'js/auction.js', 'js/engine.js', 'js/ui.js']) {
  vm.runInThisContext(fs.readFileSync(path.join(root, f), 'utf8'), { filename: f });
}

const E = global.MWI_ENGINE;
const D = global.MWI_DATA;
const UI = global.MWI_UI;

let failures = 0;
function ok(cond, msg, extra) {
  if (cond) console.log('  ✓ ' + msg);
  else { failures++; console.log('  ✗ ' + msg + (extra !== undefined ? ' -> ' + extra : '')); }
}
const html = id => (els[id] ? els[id].innerHTML : '');
const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

const s = E.newState();
s.charXp = E.xpTable[18];   /* 人物 18 级 → 17 点技能点（每升 1 级 1 点） */
E.addItem(s, 'skin_0', 5);
E.addItem(s, 'w_thunderfury', 1);
UI.init(s);

console.log('== 首次渲染 ==');
ok(html('skillList').indexOf('剥皮') >= 0, '技能列表包含“剥皮”（原挤奶）');
ok(html('skillList').indexOf('钓鱼') >= 0, '技能列表包含“钓鱼”（原奶酪锻制）');
ok(html('skillList').indexOf('智力') < 0 && html('skillList').indexOf('近战') < 0, '左栏不显示隐藏的战斗属性');
ok(indexHtml.indexOf('data-nav="dungeon"') >= 0 && indexHtml.indexOf('data-nav="dungeon"') > indexHtml.indexOf('data-nav="quest"'), '「副本」入口移到左侧导航「任务」下面');
ok(html('skillList').indexOf('副本') < 0, '技能列表不再包含「副本」');
{
  const order = ['采药', '采矿', '剥皮', '钓鱼', '炼金', '锻造', '制皮', '裁缝', '附魔', '烹饪'];
  const h = html('skillList');
  let last = -1;
  let okOrder = true;
  order.forEach(n => { const p = h.indexOf(n); if (p <= last) okOrder = false; last = p; });
  ok(okOrder, '左栏技能顺序符合要求', order.join(' / '));
  ok((html('skillList').match(/class="sk-img"/g) || []).length === 10, '左边技能列表 10 项都使用图片图标');
}
ok(els['equipPage'] && !els['equipPage'].classList.contains('hidden') && els['actionList'].classList.contains('hidden'), '刷新后默认显示装备页');
{
  UI.selectSkill('milking');
  ok(html('actionList').indexOf('剥取轻皮') >= 0, '点技能后动作列表显示该技能动作');
}
console.log('== 左侧导航：装备 / 技能配置页（中间区域） ==');
ok(indexHtml.indexOf('data-nav="equip"') >= 0 && indexHtml.indexOf('data-nav="skills"') >= 0, '左侧导航新增「装备」「技能」');
{
  const iE = indexHtml.indexOf('data-nav="equip"'), iS = indexHtml.indexOf('data-nav="skills"');
  const iM = indexHtml.indexOf('data-nav="market"'), iQ = indexHtml.indexOf('data-nav="quest"');
  const iD = indexHtml.indexOf('data-nav="dungeon"');
  ok(iE >= 0 && iE < iS && iS < iM && iM < iQ && iQ < iD, '左侧导航顺序：装备 / 技能 / 拍卖行 / 任务 / 副本');
}
ok(indexHtml.indexOf('id="panelEquip"') < 0 && indexHtml.indexOf('id="panelSkills"') < 0, '右侧已移除装备/技能页');
ok((indexHtml.match(/class="rtab(?=[" ])/g) || []).length === 2, '右侧只剩「背包」「存档」两个标签');
ok(indexHtml.indexOf('id="equipPage"') >= 0 && indexHtml.indexOf('id="skillsPage"') >= 0, '中间区域有装备配置页与技能配置页');
{
  UI.openCenterPage('equip');
  UI.renderAll();
  const ep = els['equipPage'], sp = els['skillsPage'];
  ok(ep && !ep.classList.contains('hidden'), '点「装备」后中间显示装备配置页');
  ok(sp && sp.classList.contains('hidden'), '装备页时技能配置页隐藏');
  ok(html('actionList') === '', '装备页时动作列表隐藏并清空');
  ok(html('equipPanel').indexOf('主手') >= 0 && html('equipPanel').indexOf('data-slot') >= 0, '装备配置页显示部位');
  ok((html('equipPanel').match(/class="equip-slot/g) || []).length === 18, '装备配置页显示 18 个部位（戒指2 + 饰品2，取消最后五项）');
  ok(html('equipPanel').indexOf('戒指1') >= 0 && html('equipPanel').indexOf('戒指2') >= 0 && html('equipPanel').indexOf('饰品1') >= 0 && html('equipPanel').indexOf('饰品2') >= 0, '戒指/饰品各有 2 个部位');
  ok(html('equipPanel').indexOf('采矿工具') < 0 && html('equipPanel').indexOf('弹药') < 0 && html('equipPanel').indexOf('挤奶工具') < 0, '最后五项（背包/弹药/三种工具）不再显示');
  ok((els['bagCount'].textContent || '').indexOf('护甲') >= 0, '装备配置页显示属性汇总');
  UI.openCenterPage('skills');
  ok(!sp.classList.contains('hidden') && ep.classList.contains('hidden'), '点「技能」后中间显示技能树页面');
  ok(els['tpTotal'].textContent === String(E.totalLevel(UI.getState()) - 1), '技能点总数 = 人物等级 - 1（每升 1 级 1 点）');
  ok(els['tpTotal'].textContent === '17' && els['tpLeft'].textContent === '17', '18 级人物有 17 点技能点');
  ok(html('talentSide').indexOf('属性汇总') >= 0, '技能树右侧显示属性汇总');
  ok(html('talentLegend').indexOf('data-talent-cls="mage"') >= 0 && html('talentLegend').indexOf('data-talent-cls="hunter"') >= 0, '技能树图例列出九大职业');
  UI.selectTalent('gate_int');
  ok(html('talentSide').indexOf('data-talent-add="gate_int"') >= 0, '选中节点后出现加号按钮');
  UI.talentAdd('gate_int');
  ok(UI.getState().talent.gate_int === 1, '点加号后节点获得 1 点');
  ok(html('talentSide').indexOf('data-talent-refund="gate_int"') >= 0, '已学节点出现减号按钮');
  ok(els['tpLeft'].textContent === '16', '加点后剩余技能点减 1');
  UI.talentRefund('gate_int');
  ok(!UI.getState().talent.gate_int, '点减号后退回技能点');
  ok(els['tpLeft'].textContent === '17', '退点后剩余技能点恢复');
  UI.openCenterPage('equip');
  UI.selectSkill('cheesesmithing');
  ok(ep.classList.contains('hidden') && !els['actionList'].classList.contains('hidden'), '回动作页后动作列表恢复显示');
  UI.selectSkill('milking');
  UI.switchRightTab('inventory');
  ok(html('bagTabs').indexOf('data-cat="equip"') >= 0, '背包标签仍在右侧');
}
{
  const skinHtml = html('actionList');
  const cards = (skinHtml.match(/act-card/g) || []).length;
  const locks = (skinHtml.match(/lock/g) || []).length;
  ok(cards === 7, '剥皮显示 7 张动作卡片', cards);
  ok(locks >= 6, '1 级时剥皮有 6 档锁定', locks);
  ok(skinHtml.indexOf('assets/skins/01-light.png') >= 0, '剥皮卡片使用皮革图片图标');
  ok(skinHtml.indexOf('挤取牛奶') < 0, '剥皮的隐藏旧动作不出现在列表里');
}
{
  const htmlText = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const uiText = fs.readFileSync(path.join(root, 'js', 'ui.js'), 'utf8');
  ok(htmlText.indexOf('id="pageNotice"') >= 0, 'index.html 有“功能未开放”页容器');
  ok(htmlText.indexOf('功能暂未开放，请耐心等待。') >= 0, '未开放页文案正确');
  ok(htmlText.indexOf('id="btnCloseNotice"') >= 0, '未开放页有返回按钮');
  ok(uiText.indexOf("showNotice('任务')") >= 0, '点击任务进入未开放页');
  ok(uiText.indexOf("enhancing: '附魔'") >= 0 && uiText.indexOf("cooking: '烹饪'") >= 0, '附魔/烹饪设为未开放技能');
  ok(uiText.indexOf("if (NOT_OPEN_SKILL[id]) { showNotice(NOT_OPEN_SKILL[id]); return; }") >= 0, '点附魔/烹饪只弹未开放页、不切换列表');
  ok(D.actionList.every(a => a.skill !== 'cooking'), '烹饪动作已全部移除');
  ok(uiText.indexOf('openQuestModal') < 0, '旧的“任务/进度概览”弹窗已移除');
}
{
  UI.selectSkill('foraging');
  const herbHtml = html('actionList');
  const cards = (herbHtml.match(/act-card/g) || []).length;
  const locks = (herbHtml.match(/lock/g) || []).length;
  ok(cards === 7, '采药显示 7 张动作卡片', cards);
  ok(locks >= 6, '1 级时采药有 6 档锁定', locks);
  ok(herbHtml.indexOf('assets/herbs/01-silverleaf.png') >= 0, '采药卡片使用草药图片图标');
  UI.selectSkill('milking');
}
{
  UI.selectSkill('cheesesmithing');
  const fishHtml = html('actionList');
  const cards = (fishHtml.match(/act-card/g) || []).length;
  ok(cards === 7, '钓鱼显示 7 个地区卡片', cards);
  ok(fishHtml.indexOf('杜隆塔尔') >= 0 && fishHtml.indexOf('冬泉谷') >= 0, '钓鱼卡片显示地区名');
  ok(fishHtml.indexOf('垂钓杜隆塔尔') < 0 && fishHtml.indexOf('钓鱼杜隆塔尔') < 0, '地区名前面不加动词');
  ok(fishHtml.indexOf('assets/fishing/regions/01-durotar.png') >= 0, '地区卡片使用地区图标');
  ok(fishHtml.indexOf('鱼种') < 0 && fishHtml.indexOf('石鳞鳗') < 0 && fishHtml.indexOf('%') < 0, '卡片上不显示鱼种与掉率');
  ok(fishHtml.indexOf('空竿') < 0, '不再出现空竿');
  UI.openActionModal('a_fish_0');
  ok(html('modalBody').indexOf('随机鱼种') >= 0, '钓鱼弹窗只写“随机鱼种”');
  ok(html('modalBody').indexOf('美味小鱼') < 0 && html('modalBody').indexOf('石鳞鳗') < 0, '弹窗不列具体鱼种与掉率');
  UI.selectSkill('milking');
}
ok(html('inventory').indexOf('雷霆之怒') >= 0, '背包默认显示「装备」分类（雷霆之怒）');
ok(html('inventory').indexOf('轻皮') < 0, '默认「装备」分类不显示轻皮');
ok(html('bagTabs').indexOf('强化物') >= 0 && html('bagTabs').indexOf('材料') >= 0 && html('bagTabs').indexOf('data-cat="equip"') >= 0, '背包有 8 个分类标签');
{
  const anyGear = Object.keys(D.items).find(id => /^d_/.test(id) && D.items[id].slot);
  const cat = {
    'w_thunderfury': 'equip', 'patch_0': 'boost', [anyGear]: 'equip',
    'herb_0': 'herb', 'herb_6': 'herb',
    'log_0': 'ore', 'lumber_0': 'ore',
    'skin_0': 'hide', 'skin_6': 'hide',
    'fish_tasty': 'fish', 'fish_stone': 'fish',
    'cloth_0': 'cloth', 'cloth_4': 'cloth', 'bolt_0': 'cloth', 'bolt_5': 'cloth',
    'p_0101': 'boost', 'p_0201': 'boost', 'p_0403': 'boost', 'p_0102': 'material', 'p_0202': 'material',
    'no_such_item': 'material'
  };
  const bad = Object.keys(cat).filter(id => UI.itemCat(id) !== cat[id]);
  ok(bad.length === 0, '背包分类规则（装备/草/矿/皮/鱼/布/强化物/材料）', bad.slice(0, 5));
}
E.addItem(s, 'p_0102', 1);
UI.setBagCat('material');
ok(html('inventory').indexOf('初级治疗药水') >= 0, '「材料」分类显示初级治疗药水');
E.removeItem(s, 'p_0102', 1);
UI.setBagCat('equip');
ok(html('equipPanel').indexOf('主手') >= 0, '装备栏显示部位');
ok(html('queueBar').indexOf('队列为空') >= 0, '空队列提示');
ok(els['coins'].textContent !== '', '金币已填充');

console.log('== 排入队列 ==');
E.clearQueue(s);
E.enqueue(s, 'a_skin_0', 10);
UI.renderAll();
ok(html('queueBar').indexOf('轻皮') >= 0, '队列显示动作');
ok(html('queueBar').indexOf('10 次') >= 0, '队列显示次数');

console.log('== 推进后刷新 ==');
const t0 = s.lastTick;
E.tick(s, t0 + 20000);
UI.renderAll();
ok(E.count(s, 'skin_0') > 5, '推进后轻皮增加', E.count(s, 'skin_0'));
UI.setBagCat('hide');
ok(html('inventory').indexOf('轻皮') >= 0, '背包刷新后仍有轻皮');
UI.setBagCat('equip');
ok(html('skillList').indexOf('采药') >= 0, '技能列表刷新正常');

console.log('== 卡片弹窗：立即执行 / 加入队列 ==');
{
  UI.enqueueAction('a_skin_0', 10);
  ok(UI.getState().queue.some(q => q.id === 'a_skin_0' && q.remaining === 10), 'enqueueAction 加入队列');
  ok(html('queueBar').indexOf('10 次') >= 0, '加入队列后显示 10 次');
  UI.openActionModal('a_skin_0');
  ok(html('modalBody').indexOf('耗时') >= 0 && html('modalBody').indexOf('产出') >= 0, '弹窗显示耗时与产出');
  ok(html('modalFoot').indexOf('立即执行') >= 0, '弹窗有「立即执行」');
  ok(html('modalFoot').indexOf('加入队列') >= 0, '弹窗有「加入队列」');
  ok(html('modalFoot').indexOf('关闭') >= 0, '弹窗有「关闭」');
  ok(html('modalFoot').indexOf('加入队列∞') < 0 && html('modalFoot').indexOf('加入队列（输入次数）') < 0, '弹窗只有三个按钮');
  ok(html('modalBody').indexOf('执行次数') >= 0 && html('modalBody').indexOf('execCount') >= 0, '弹窗有执行次数输入框');
  ok(html('modalBody').indexOf('execInfinite') >= 0 && html('modalBody').indexOf('无限次数') >= 0, '弹窗有「∞ 无限次数」选项');
  UI.enqueueAction('a_skin_0', 7);
  ok(UI.getState().queue.some(q => q.id === 'a_skin_0' && q.remaining === 7), '按输入次数入队（7 次）');
  UI.enqueueAction('a_skin_0', -1);
  ok(UI.getState().queue.some(q => q.remaining === -1) && html('queueBar').indexOf('∞') >= 0, '∞ 入队显示无限');
  E.clearQueue(s);
  UI.enqueueAction('a_skin_0', 10);
  UI.runNow('a_skin_0', 5);
  ok(UI.getState().queue.length === 1 && UI.getState().queue[0].remaining === 5, '「立即执行」按填写的次数执行（5 次）');
  UI.runNow('a_skin_0', -1);
  ok(UI.getState().queue[0].remaining === -1, '「立即执行」勾选无限时无限循环');
  UI.runNow('a_skin_0');
  ok(UI.getState().queue[0].remaining === 1, '不带次数时默认执行 1 次');
  ok(UI.getState().mode !== 'combat', '非战斗状态可直接执行');
  E.clearQueue(s);
}

console.log('== 顶栏停止只停当前动作 ==');
{
  E.clearQueue(s);
  UI.enqueueAction('a_skin_0', 1);
  UI.enqueueAction('a_skin_0', 1);
  UI.enqueueAction('a_skin_0', 1);
  E.tick(s, s.lastTick + 300);                    /* 让第一个动作开始并执行一小段 */
  const n = UI.getState().queue.length;
  const before = E.count(s, 'skin_0');
  UI.stopTop();
  ok(UI.getState().queue.length === n - 1, '只停止当前动作，不清空整个队列', UI.getState().queue.length);
  ok(UI.getState().queue[0].id === 'a_skin_0', '下一个动作成为队列第一');
  E.tick(s, s.lastTick + 20000);
  ok(E.count(s, 'skin_0') > before, '其余动作继续执行（轻皮增加）', E.count(s, 'skin_0'));
  E.clearQueue(s);
}

console.log('== 队列置顶按钮 ==');
{
  E.clearQueue(s);
  UI.enqueueAction('a_skin_0', 1);
  UI.enqueueAction('a_skin_0', 2);
  UI.enqueueAction('a_skin_0', 3);
  UI.renderAll();
  ok(html('queueBar').indexOf('draggable') < 0, '队列项不能再拖动');
  ok(html('queueBar').indexOf('data-pin="1"') >= 0, '第 2 项带置顶按钮');
  ok(html('queueBar').indexOf('data-pin="2"') >= 0, '第 3 项带置顶按钮');
  ok(html('queueBar').indexOf('data-pin="0"') < 0, '第 1 项（正在执行）不带置顶按钮');
  ok(E.moveQueue(s, 2, 0) === true, '置顶到队首');
  UI.renderAll();
  const a2 = html('queueBar').indexOf('3 次');
  const a1 = html('queueBar').indexOf('1 次');
  ok(a2 >= 0 && a1 > a2, '置顶后重新渲染，顺序生效', [a2, a1]);
  E.clearQueue(s);
}

console.log('== 副本界面 ==');
UI.renderAll();
ok(html('combatPanel').indexOf('怒焰裂谷') >= 0, '副本页显示怒焰裂谷');
ok(html('combatPanel').indexOf('assets/dungeons/01-ragefire.webp') >= 0, '副本卡片使用怒焰裂谷图片');
ok(html('combatPanel').indexOf('data-dungeon="ragefire"') >= 0, '副本卡片可点击进入战斗');
ok((html('combatPanel').match(/class="dungeon-card/g) || []).length === 12, '副本页显示 12 张副本卡片');
ok(html('combatPanel').indexOf('施工中') < 0, '不再有施工中提示');
ok(html('combatPanel').indexOf('data-zone') < 0 && html('combatPanel').indexOf('data-fight') < 0, '副本页已清除旧动作选项');
ok(html('combatPanel').indexOf('停止战斗') < 0 && html('combatPanel').indexOf('hpbar') < 0, '旧挂机战斗界面已移除');
ok(D.dungeons.every(dg => dg.monsters.every(m => m.hp > 0 && m.atk > 0 && m.xp > 0 && m.drops.length > 0)), '每个首领都有战斗数值与掉落');

console.log('== 离线弹窗 ==');
UI.showOffline({
  elapsed: 3600 * 1000, capped: 3600 * 1000, mode: 'idle', coins: 123, actions: 88,
  skills: [{ id: 'milking', xp: 500 }],
  items: [{ id: 'skin_0', qty: 30 }]
});
ok(els['modalBody'].innerHTML.indexOf('离线结算') >= 0 || els['modalTitle'].textContent === '离线结算', '离线弹窗打开');
ok(els['modalBody'].innerHTML.indexOf('剥皮') >= 0, '离线弹窗列出技能经验');

console.log('== 日志展示上限 ==');
{
  s.log = [];
  for (let i = 0; i < 250; i++) s.log.push({ t: Date.now(), text: '系统测试 ' + i, kind: 'warn' });
  UI.renderAll();
  const shown = (html('logList').match(/class="l warn"/g) || []).length;
  ok(shown === 200, '日志最多展示 200 条', shown);
  ok(html('logList').indexOf('共 250 条') >= 0, '超出时提示总条数');
  ok(s.log.length === 250, '超出部分的日志仍保存在存档里', s.log.length);
}

console.log('== 下方功能区：系统 / 掉落 / 三个聊天频道 ==');
{
  const tabs = indexHtml.match(/data-ctab="[^"]+"/g) || [];
  ok(tabs.join(',') === 'data-ctab="all",data-ctab="drop",data-ctab="world",data-ctab="party",data-ctab="whisper"', '标签顺序：系统 / 掉落 / 综合频道 / 小队频道 / 密语频道', tabs.join(','));
  ok(indexHtml.indexOf('>系统</button>') >= 0 && indexHtml.indexOf('>聊天</button>') < 0, '「聊天」已改为「系统」');
  ok(indexHtml.indexOf('data-ctab="combat"') < 0 && indexHtml.indexOf('data-ctab="level"') < 0 && indexHtml.indexOf('data-ctab="warn"') < 0, '战斗 / 升级 / 旧系统标签已彻底移除');
  ok(indexHtml.indexOf('id="chatInput"') >= 0 && indexHtml.indexOf('id="btnChatSend"') >= 0, '有聊天输入框与发送按钮');

  UI.setChatTab('all');
  ok(els['chatInputRow'].classList.contains('hidden'), '系统标签不显示输入框');
  ok(html('logList').indexOf('共 250 条') >= 0, '系统标签仍显示原「聊天」的全部内容');

  UI.setChatTab('world');
  ok(!els['chatInputRow'].classList.contains('hidden'), '综合频道显示输入框');
  ok(els['chatInput'].placeholder.indexOf('综合频道') >= 0, '输入框提示当前频道');
  ok(html('logList').indexOf('综合频道暂无消息') >= 0, '综合频道空状态提示');
  E.chatSend(s, 'world', '大家好，这是综合频道');
  s.chat.party.push({ t: Date.now(), from: '队友甲', text: '集合了' });
  s.chat.whisper.push({ t: Date.now(), from: '路人乙', text: '悄悄话' });
  UI.renderLog();
  ok(html('logList').indexOf('大家好，这是综合频道') >= 0 && html('logList').indexOf('我：') >= 0, '综合频道显示自己发的消息');
  ok(html('logList').indexOf('队友甲') < 0, '综合频道不串小队消息');
  UI.setChatTab('party');
  ok(html('logList').indexOf('队友甲') >= 0 && html('logList').indexOf('集合了') >= 0, '小队频道显示小队消息');
  UI.setChatTab('whisper');
  ok(html('logList').indexOf('路人乙') >= 0 && html('logList').indexOf('悄悄话') >= 0, '密语频道显示密语消息');
  UI.setChatTab('drop');
  ok(els['chatInputRow'].classList.contains('hidden'), '掉落标签不显示输入框');

  UI.setChatTab('world');
  els['chatInput'].value = '  前端发送测试  ';
  UI.sendChat();
  ok(s.chat.world[s.chat.world.length - 1].text === '前端发送测试' && els['chatInput'].value === '', '发送后清空输入框并写入频道');
  els['chatInput'].value = '   ';
  UI.sendChat();
  ok(s.chat.world.length === 2, '空消息不会发送');
  s.chat.world.push({ t: Date.now(), from: '系统', text: '测试' });
  UI.setChatTab('all');
}

console.log('== 戒指1/戒指2 与 饰品1/饰品2 ==');
{
  /* 新规则：所有装备穿戴无等级限制（数据库里不再有任何需求等级） */
  ok(Object.keys(D.items).every(id => !D.items[id].req), '数据库里所有装备均无等级需求');
  const r1 = Object.keys(D.items).find(id => D.items[id].slot === 'finger' && D.items[id].icon);
  const r2 = Object.keys(D.items).find(id => D.items[id].slot === 'finger' && D.items[id].icon && id !== r1);
  const t1 = Object.keys(D.items).find(id => D.items[id].slot === 'trinket' && D.items[id].icon);
  ok(E.canEquip(s, r1).ok === true, '没有战斗属性技能也能穿戴任意装备');
  ok(D.slots.find(x => x.id === 'finger').name === '戒指1' && D.slots.find(x => x.id === 'finger2').name === '戒指2', '部位名称 戒指1/戒指2');
  ok(D.slots.find(x => x.id === 'trinket').name === '饰品1' && D.slots.find(x => x.id === 'trinket2').name === '饰品2', '部位名称 饰品1/饰品2');
  E.addItem(s, r1, 1); E.addItem(s, r2, 1); E.addItem(s, t1, 2);
  ok(E.equip(s, r1) && s.equipment.finger && s.equipment.finger.id === r1, '第一枚戒指进戒指1');
  ok(E.equip(s, r2) && s.equipment.finger2 && s.equipment.finger2.id === r2, '第二枚戒指自动进戒指2');
  ok(E.equip(s, t1, 'trinket2') && s.equipment.trinket2 && !s.equipment.trinket, '指定部位可把饰品直接放进饰品2');
  ok(E.equip(s, t1) && s.equipment.trinket && s.equipment.trinket.id === t1, '再装一个饰品填满饰品1');
  const stSum = [r1, r2, t1, t1].reduce((a, id) => a + (D.items[id].stats && D.items[id].stats.stamina || 0), 0);
  ok(stSum > 0 && E.gearStamina(s) === stSum, '两枚戒指/两个饰品的耐力都计入角色', E.gearStamina(s) + '/' + stSum);
  ok(E.unequip(s, 'finger2') && !s.equipment.finger2 && s.equipment.finger, '卸下戒指2不影响戒指1');
  s.equipment.finger = null; s.equipment.trinket = null; s.equipment.trinket2 = null;
}

console.log('== 背包装备点击查看属性 ==');
{
  const eqId = Object.keys(D.items).find(id => /^d_/.test(id) && D.items[id].slot === 'finger');
  E.addItem(s, eqId, 1);
  UI.setBagCat('equip');
  UI.renderAll();
  const inv = html('inventory');
  ok(inv.indexOf('data-info="' + eqId + '"') >= 0, '装备条目带 data-info 可点击');
  ok(inv.indexOf('inv-item clickable') >= 0, '装备条目带 clickable 样式');
  UI.openItemInfo(eqId);
  ok(els['modalTitle'].textContent === D.items[eqId].name, '弹窗标题是装备名');
  ok(html('modalBody').indexOf('部位：戒指') >= 0, '弹窗显示部位');
  ok(html('modalBody').indexOf('属性：') >= 0, '弹窗显示属性');
  ok(inv.indexOf('data-op="equip"') < 0 && inv.indexOf('data-op="sell1"') < 0, '装备条目悬停不再有 装备/卖 按钮');
  ok(html('modalFoot').indexOf('data-equip="' + eqId + '"') >= 0, '装备属性窗底部有「装备」按钮');
  ok(html('modalFoot').indexOf('data-split') >= 0 && html('modalFoot').indexOf('data-auction') >= 0 && html('modalFoot').indexOf('data-sell') >= 0 && html('modalFoot').indexOf('data-close') >= 0, '装备属性窗底部是 装备/分解/拍卖/售卖/关闭');
  ok(html('modalBody').indexOf('售卖价格：') >= 0 && html('modalBody').indexOf(String(Math.round(D.items[eqId].value)) + ' 金币') >= 0, '装备属性窗显示售卖价格');
  E.removeItem(s, eqId, 1);

  /* 非装备物品也可点击，底部只有 拍卖/售卖/关闭 */
  E.addItem(s, 'p_0102', 3);
  UI.setBagCat('material');
  UI.renderAll();
  const inv2 = html('inventory');
  ok(inv2.indexOf('data-info="p_0102"') >= 0 && inv2.indexOf('data-op=') < 0, '背包中非装备物品也可点击且无悬停按钮');
  UI.openItemInfo('p_0102');
  ok(html('modalBody').indexOf('数量：') >= 0 && html('modalBody').indexOf('售卖价格：') >= 0, '材料弹窗显示数量与售卖价格');
  ok(html('modalFoot').indexOf('data-auction') >= 0 && html('modalFoot').indexOf('data-sell') >= 0 && html('modalFoot').indexOf('data-close') >= 0 && html('modalFoot').indexOf('data-split') < 0, '非装备弹窗底部是 拍卖/售卖/关闭（无分解）');

  /* 未获得的物品：从动作卡片/动作弹窗的物品链接也能点开，并显示商店价格 */
  UI.selectSkill('foraging');
  UI.renderAll();
  ok(html('actionList').indexOf('data-item="herb_0"') >= 0, '动作卡片的产出物品名可点击');
  const potAct = D.actionList.find(a => a.outputs.some(o => o.item === 'p_0201'));
  UI.openActionModal(potAct.id);
  ok(html('modalBody').indexOf('data-item="p_0201"') >= 0, '动作弹窗里物品名也可点击');
  UI.openItemInfo('p_0201');
  ok(html('modalBody').indexOf('未获得') >= 0 && html('modalBody').indexOf('售卖价格：') >= 0 && html('modalBody').indexOf(String(Math.round(D.items['p_0201'].value)) + ' 金币') >= 0, '未获得物品显示未获得与售卖价格');
  UI.selectSkill('cheesesmithing');
  UI.setBagCat('equip');
  E.removeItem(s, 'p_0102', 3);
}

console.log('== 装备堆叠与售卖数量 ==');
{
  const eqId = Object.keys(D.items).find(id => /^d_/.test(id) && D.items[id].slot === 'finger');
  UI.setBagCat('equip');
  E.addItem(s, eqId, 1); E.addItem(s, eqId, 1);
  UI.renderAll();
  ok(html('inventory').split('data-info="' + eqId + '"').length - 1 === 1, '重复装备在背包中合并为一行');
  UI.openItemInfo(eqId);
  ok(html('modalBody').indexOf('数量：2') >= 0, '重复装备堆叠显示数量 2');
  ok(html('modalFoot').indexOf('id="sellQty"') >= 0 && html('modalFoot').indexOf('max="2"') >= 0 && html('modalFoot').indexOf('data-sellall="' + eqId + '"') >= 0, '装备弹窗有售卖数量输入框与全部售卖');
  E.removeItem(s, eqId, 2);

  const base = s.inventory['p_0201'] || 0;
  E.addItem(s, 'p_0201', 5);
  const total = base + 5;
  UI.setBagCat('material');
  UI.openItemInfo('p_0201');
  ok(html('modalFoot').indexOf('id="sellQty"') >= 0 && html('modalFoot').indexOf('max="' + total + '"') >= 0 && html('modalFoot').indexOf('data-sellall="p_0201"') >= 0, '物品弹窗有售卖数量输入与全部售卖');
  const c1 = E.sell(s, 'p_0201', 2);
  ok(c1 === Math.round(D.items['p_0201'].value * 2) && s.inventory['p_0201'] === total - 2, '按填写数量售卖 2 个');
  const c2 = E.sell(s, 'p_0201', total - 2);
  ok(total - 2 > 0 ? (c2 === Math.round(D.items['p_0201'].value * (total - 2)) && !s.inventory['p_0201']) : true, '全部售卖清空该物品');
  UI.openItemInfo('p_0201');
  ok(html('modalFoot').indexOf('id="sellQty"') < 0 && html('modalFoot').indexOf('data-sellall') < 0 && html('modalBody').indexOf('尚未获得') >= 0, '未获得物品不显示售卖输入与全部售卖');
  UI.setBagCat('equip');
}

console.log('== 存档导出 ==');
ok(E.save(s, localStorage), '写入 localStorage');
const s2 = E.load(localStorage);
ok(s2 && s2.skills.milking === s.skills.milking, '读档一致');

console.log('\n' + (failures ? '❌ 失败 ' + failures + ' 项' : '✅ 全部通过'));
process.exit(failures ? 1 : 0);
