/* 队列「置顶」按钮的事件级测试：直接驱动 ui.js 里 queueBar 的 click 处理器。
   node tools/test-queue-pin.js
   覆盖：置顶到第一位、第二项置顶、第一项（无按钮）不生效、删除、清空、重渲染后的编号与按钮。 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

let failures = 0;
function ok(cond, name, detail) {
  if (cond) console.log('    ✓ ' + name);
  else { failures++; console.log('    ✗ ' + name + (detail === undefined ? '' : '  →  ' + JSON.stringify(detail))); }
}
function eq(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
function ids(q) { return q.map(x => x.id); }

/* ---- 假 DOM：记录注册的监听器，供测试直接调用 ---- */
function mkEl(id) {
  const el = {
    id: id, innerHTML: '', textContent: '', value: '', dataset: {}, style: {},
    _ls: {},
    classList: { add() { }, remove() { }, toggle() { }, contains() { return false; } },
    addEventListener(t, fn) { (el._ls[t] = el._ls[t] || []).push(fn); },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    closest() { return null; },
    focus() { }, select() { }
  };
  return el;
}
const els = {};
const docLs = {};
global.document = {
  getElementById(id) { if (!els[id]) els[id] = mkEl(id); return els[id]; },
  querySelectorAll() { return []; },
  addEventListener(t, fn) { (docLs[t] = docLs[t] || []).push(fn); },
  hidden: false,
  body: mkEl('body')
};
global.window = global;
global.addEventListener = function () { };
global.setInterval = () => 0;
global.setTimeout = () => 0;
global.requestAnimationFrame = () => 0;
global.cancelAnimationFrame = () => 0;
global.location = { reload() { } };
global.localStorage = (() => {
  const m = {};
  return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } };
})();

const root = path.join(__dirname, '..');
for (const f of ['js/xptable.js', 'js/data.js', 'js/talent.js', 'js/engine.js', 'js/ui.js']) {
  vm.runInThisContext(fs.readFileSync(path.join(root, f), 'utf8'), { filename: f });
}
const E = global.MWI_ENGINE;
const D = global.MWI_DATA;
const UI = global.MWI_UI;

UI.init(E.newState());
const S = UI.getState();

/* 把技能经验拉高，保证任意动作都能进队列（skills 里存的是经验值） */
for (const k of Object.keys(S.skills)) S.skills[k] = 1e8;

const ACT = Object.keys(D.actions).filter(id => !D.actions[id].region && !D.actions[id].special).slice(0, 4);

/* 假的事件目标：按钮自己作为 closest 结果 */
function pinEl(idx) {
  const el = { dataset: { pin: String(idx) } };
  el.closest = sel => (sel === '[data-pin]' ? el : null);
  return el;
}
function delEl(val) {
  const el = { dataset: { del: String(val) } };
  el.closest = sel => (sel === '[data-del]' ? el : null);
  return el;
}
function btn() {
  const q = els.queueBar._ls.click[0];
  return function (target) { q({ preventDefault() { }, target: target }); };
}
const click = btn();
function html() { return els.queueBar.innerHTML; }

console.log('> == 队列置顶按钮（事件级） ==');
(
  function () {
    E.clearQueue(S);
    E.enqueue(S, ACT[0], 1); E.enqueue(S, ACT[1], 2); E.enqueue(S, ACT[2], 3);
    UI.renderAll();
    const base = ids(S.queue);
    ok(base.length === 3, '准备三条队列', base);
    ok(html().indexOf('draggable') < 0, '队列项不再可拖动');
    ok(html().indexOf('data-pin="1"') >= 0 && html().indexOf('data-pin="2"') >= 0, '第 2、3 项有置顶按钮');
    ok(html().indexOf('data-pin="0"') < 0, '第 1 项没有置顶按钮');

    /* 1) 置顶第 3 项 */
    click(pinEl(2));
    ok(eq(ids(S.queue), [base[2], base[0], base[1]]), '点第 3 项的 ↑ → 它排到第一位', ids(S.queue));

    /* 2) 置顶现在的第 2 项（原来的第 1 项） */
    const b2 = ids(S.queue);
    click(pinEl(1));
    ok(eq(ids(S.queue), [b2[1], b2[0], b2[2]]), '点第 2 项的 ↑ → 与队首交换', ids(S.queue));

    /* 3) 重渲染后编号与按钮重新计算 */
    ok(html().indexOf('data-pin="1"') >= 0 && html().indexOf('data-pin="0"') < 0, '重渲染后按钮位置正确');
    ok(html().indexOf('<b>1</b>') >= 0 && html().indexOf('<b>3</b>') >= 0, '重渲染后编号 1..3 正确');

    /* 4) 对第一项发置顶（理论上没有按钮）：顺序不变 */
    const same = ids(S.queue);
    click(pinEl(0));
    ok(eq(ids(S.queue), same), '置顶第一项：顺序不变', ids(S.queue));

    /* 5) 删除仍然可用 */
    const before = ids(S.queue);
    click(delEl(2));
    ok(eq(ids(S.queue), [before[0], before[1]]), '点 × 删除第 3 项', ids(S.queue));

    /* 6) 清空仍然可用 */
    click(delEl('all'));
    ok(S.queue.length === 0, '清空队列', S.queue.length);

    /* 7) 不再注册任何拖放监听器 */
    ok(!docLs.dragover && !docLs.drop && !docLs.dragend, '页面不再监听拖动事件');
  })();

console.log(failures === 0 ? '\n✅ 全部通过' : '\n❌ 有 ' + failures + ' 个断言失败');
process.exit(failures === 0 ? 0 : 1);
