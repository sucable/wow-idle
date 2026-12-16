/* =========================================================================
 * 银河奶牛放置 · 离线复刻  ——  启动
 * ========================================================================= */
(function () {
  'use strict';

  const E = window.MWI_ENGINE;

  let S = E.load();
  const isNew = !S;
  if (!S) {
    S = E.newState();
    E.logEvent(S, '欢迎来到wow放置，先去「采药」或「采矿」收集材料吧。', 'level');
    E.logEvent(S, '提示：动作可以排进队列，最后一项设成 ∞ 就能一直挂机。', 'info');
  }

  /* 离线结算（新号几乎为 0，不会弹窗） */
  const summary = E.offline(S, Date.now());

  window.MWI_SAVE = S;
  window.MWI_UI.init(S);

  /* 离线结算：有实际收益才弹窗 */
  const gotGain = summary && (
    summary.actions > 0 || (summary.kills || 0) > 0 ||
    summary.skills.length > 0 || summary.items.some(i => i.qty > 0) || summary.coins > 0
  );
  if (gotGain) {
    window.MWI_UI.showOffline(summary);
  }

  /* 主循环：200ms 一跳，引擎内部按真实时间差推进 */
  let last = 0;
  setInterval(function () {
    const now = Date.now();
    if (now - last < 100) return;
    last = now;
    E.tick(S, now);
    window.MWI_UI.maybeRender();
  }, 150);

  /* 每 15 秒自动存档 */
  setInterval(function () { E.save(S); }, 15000);

  window.addEventListener('beforeunload', function () { E.save(S); });

  if (isNew) {
    setTimeout(function () { window.MWI_UI.logClient('存档会自动保存在浏览器本地（localStorage）'); }, 800);
  }
})();
