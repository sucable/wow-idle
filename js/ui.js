/* =========================================================================
 * 银河奶牛放置 · 离线复刻 — UI 层（按原版界面重排）
 * ========================================================================= */
window.MWI_UI = (function () {
  'use strict';

  const D = window.MWI_DATA;
  const E = window.MWI_ENGINE;
  const A = window.MWI_AUCTION || null;
  const $ = id => document.getElementById(id);

  let S = null;
  let selectedSkill = 'milking';
  let rightTab = 'inventory';
  let centerPage = 'equip';      /* 中间区域：actions=技能动作 / equip=装备配置 / skills=技能配置（刷新默认回到装备页） */
  let bagCat = 'equip';          /* 背包分类：默认「装备」 */
  /* 拍卖行（市场）界面状态 */
  let auctionTab = 'list';       /* list=商品列表 / mine=我的挂牌 */
  let auctionView = 'grid';      /* grid=图标墙 / book=单个物品订单簿 */
  let auctionItem = null;
  let auctionCat = 'equip';
  let auctionSlot = 'all';
  let auctionQuery = '';
  let auctionShowAll = true;     /* 默认显示所有物品 */
  let auModal = null;            /* 当前拍卖弹窗：{ side: 'buy'|'sell', item } */
  let chatTab = 'all';
  /* 日志标签：all=系统（原「聊天」的内容）/ drop=掉落 / 三个客户端聊天频道 */
  const CHAT_CHANNELS = E.CHAT_CHANNELS || ['world', 'party', 'whisper'];
  const CHAT_NAMES = { world: '综合频道', party: '小队频道', whisper: '密语频道' };
  let lastSig = '';
  let lastOutHtml = '';
  const LOG_DISPLAY_MAX = 200;   /* 日志每个标签页最多展示 200 条，更早的只存不显示 */

  /* 背包分类标签（顺序固定；完全找不到分类的归入「材料」） */
  const BAG_CATS = [
    { key: 'equip',    name: '装备' },
    { key: 'herb',     name: '草' },
    { key: 'ore',      name: '矿' },
    { key: 'hide',     name: '皮' },
    { key: 'fish',     name: '鱼' },
    { key: 'cloth',    name: '布' },
    { key: 'boost',    name: '强化物' },
    { key: 'material', name: '材料' }
  ];
  /* 物品 → 背包分类。强化物 = 增强人物属性或装备属性的物品（护甲片/带增益的药剂饮品）。 */
  function itemCat(id) {
    const it = D && D.items ? D.items[id] : null;
    if (!it) return 'material';
    if (it.slot && (it.type === 'weapon' || it.type === 'armor' || it.type === 'tool')) return 'equip';
    const us = id.indexOf('_');
    const p = us >= 0 ? id.slice(0, us) : id;
    if (p === 'herb') return 'herb';
    if (p === 'log' || p === 'lumber') return 'ore';
    if (p === 'skin') return 'hide';
    if (p === 'fish') return 'fish';
    if (p === 'cloth' || p === 'bolt') return 'cloth';
    if (p === 'patch' || (it.type === 'drink' && it.buff)) return 'boost';
    return 'material';
  }

  /* 物品图标（按物品 id 前缀给 emoji） */
  const ICO = [
    ['log_', '🪨'], ['lumber_', '🔩'], ['herb_', '🌿'], ['fish_', '🐟'],
    ['cloth_', '🧵'], ['bolt_', '🧶'], ['patch_', '🛡'], ['skin_', '🟫'],
    ['p_', '🧪'], ['w_thunderfury', '⚔'], ['d_', '⚔']
  ];

  /* 技能图标：既支持 emoji，也支持图片路径（如采矿的镐子图标） */
  function skillIcon(sk) {
    if (sk && sk.icon && sk.icon.indexOf('/') >= 0) {
      return '<img class="sk-img" src="' + sk.icon + '" alt="">';
    }
    return sk ? sk.icon : '';
  }

  function itemIcon(id) {
    if (!id) return '📦';
    const it = D.items[id];
    /* 物品自定义图片（矿石/草药/药剂/鱼等）优先于 emoji；鱼类的图片显示为其它物品的两倍大 */
    if (it && it.icon && it.icon.indexOf('/') >= 0) {
      const fish = id.indexOf('fish_') === 0 ? ' fish-img' : '';
      return '<img class="it-img' + fish + '" src="' + it.icon + '" alt="" loading="lazy" decoding="async">';
    }
    for (const [p, e] of ICO) if (id.indexOf(p) === 0) return e;
    if (!it) return '📦';
    if (it.type === 'food') return '🍰';
    if (it.type === 'drink') return '🍵';
    if (it.slot) return '🗡';
    return '📦';
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function fmt(n) {
    if (n >= 1e9) return (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return (n / 1e6).toFixed(2) + 'M';
    if (n >= 1e4) return (n / 1e4).toFixed(2) + 'W';
    return String(Math.round(n));
  }
  function fmtTime(ms) {
    const s = Math.round(ms / 1000);
    if (s < 60) return s + '秒';
    const m = Math.floor(s / 60);
    if (m < 60) return m + '分' + (s % 60) + '秒';
    return Math.floor(m / 60) + '小时' + (m % 60) + '分';
  }
  function itemName(id) { const it = D.items[id]; return it ? it.name : id; }

  /* ------------------------------------------------------------------
   * 初始化
   * ------------------------------------------------------------------ */
  function init(state) {
    S = state;
    if (!S.profile) S.profile = { name: '探险家', id: String(10000 + Math.floor(Math.random() * 89999)) };
    const activeSkills = D.skills.filter(s => s.group !== 'combat');
    if (!activeSkills.some(s => s.id === selectedSkill)) selectedSkill = activeSkills[0].id;
    bindEvents();
    renderAll();
    startBarLoop();
    setInterval(updateDynamic, 200);
    setInterval(() => doSave(false), 15000);
    window.addEventListener('beforeunload', () => doSave(true));
    document.addEventListener('visibilitychange', () => { if (document.hidden) doSave(true); });
  }

  function doSave(showToast) {
    E.save(S);
    if (showToast) logClient('已保存');
  }

  function logClient(text) {
    S.log.unshift({ t: Date.now(), text: text, kind: 'info' });
    if (S.log.length > 2000) S.log.length = 2000;
    renderLog();
  }

  /* 轻提示（未开放副本等） */
  let toastTimer = null;
  function showToast(text) {
    const t = $('toast');
    if (!t || typeof t.classList === 'undefined') { logClient(text); return; }
    t.textContent = text;
    t.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.add('hidden'); }, 1600);
  }

  /* ------------------------------------------------------------------
   * 事件
   * ------------------------------------------------------------------ */
  function bindEvents() {
    /* 左侧技能 */
    $('skillList').addEventListener('click', e => {
      const row = e.target.closest('[data-skill]');
      if (!row) return;
      selectSkill(row.dataset.skill);
    });

    /* 左侧导航 */
    $('sideNav').addEventListener('click', e => {
      const b = e.target.closest('[data-nav]');
      if (!b) return;
      const nav = b.dataset.nav;
      if (nav === 'market') openCenterPage('auction');
      else if (nav === 'quest') showNotice('任务');
      else if (nav === 'dungeon') selectSkill('stamina');
      else if (nav === 'equip' || nav === 'skills') openCenterPage(nav);
    });

    /* 中间：装备配置页（点部位 → 详情弹窗；查看属性） */
    const equipPageEl = $('equipPage');
    if (equipPageEl) equipPageEl.addEventListener('click', e => {
      const slot = e.target.closest('[data-slot]');
      if (slot) { openEquipModal(slot.dataset.slot); return; }
      if (e.target.closest('#btnViewStats')) openStatsModal();
    });
    /* 中间：技能树（星盘）交互 */
    bindTalentEvents();

    /* 中间：拍卖行（商品列表 / 我的挂牌 / 图标墙 / 订单簿） */
    const auPage = $('auctionPage');
    if (auPage) {
      auPage.addEventListener('click', e => {
        if (!A) return;
        const tg = e.target;
        if (!tg || !tg.closest) return;
        let b;
        if ((b = tg.closest('[data-au-tab]'))) {
          auctionTab = b.dataset.auTab; auctionView = 'grid'; auctionItem = null; renderAll(); return;
        }
        if ((b = tg.closest('#btnAuctionAll'))) {
          auctionShowAll = true; auctionView = 'grid'; auctionItem = null; auctionQuery = ''; renderAll(); return;
        }
        if ((b = tg.closest('#btnAuctionRefresh'))) { refreshAuction(); return; }
        if ((b = tg.closest('[data-au-cat]'))) {
          auctionShowAll = false; auctionCat = b.dataset.auCat; auctionSlot = 'all'; auctionView = 'grid'; auctionItem = null; renderAll(); return;
        }
        if ((b = tg.closest('[data-au-slot]'))) { auctionSlot = b.dataset.auSlot; renderAll(); return; }
        if ((b = tg.closest('[data-au-item]'))) {
          auctionItem = b.dataset.auItem; auctionView = 'book'; auctionTab = 'list'; renderAll(); return;
        }
        if ((b = tg.closest('[data-au-back]'))) { auctionItem = null; auctionView = 'grid'; renderAll(); return; }
        if ((b = tg.closest('[data-au-buy]'))) { if (auctionItem) openAuctionModal('buy', auctionItem, Number(b.dataset.auBuy)); return; }
        if ((b = tg.closest('[data-au-sell]'))) { if (auctionItem) openAuctionModal('sell', auctionItem, Number(b.dataset.auSell)); return; }
        if ((b = tg.closest('[data-au-newbuy]'))) { if (auctionItem) openAuctionModal('buy', auctionItem); return; }
        if ((b = tg.closest('[data-au-newsell]'))) { if (auctionItem) openAuctionModal('sell', auctionItem); return; }
        if ((b = tg.closest('[data-au-cancel]'))) {
          const r = A.cancel(S, b.dataset.auCancel);
          if (!r.error) {
            logClient('取消挂单：' + itemName(r.order.item) + (r.order.side === 'buy'
              ? '（已退回托管 ' + fmt(r.order.price * r.order.remaining) + ' 金币）'
              : '（' + fmt(r.order.remaining) + ' 个已退回背包）'));
          }
          renderAll(); return;
        }
      });
      auPage.addEventListener('mouseover', showAuctionTip);
      auPage.addEventListener('mouseout', hideAuctionTip);
      auPage.addEventListener('mousemove', moveAuctionTip);
    }
    const auSearch = $('auctionSearch');
    if (auSearch) {
      auSearch.addEventListener('input', e => {
        auctionQuery = (e.target && e.target.value) || '';
        auctionShowAll = true; auctionView = 'grid'; auctionItem = null;
        renderAll();
      });
    }

    /* 动作卡片 */
    $('actionList').addEventListener('click', e => {
      /* 材料/产出里的物品名：点开物品属性 */
      const itemLink = e.target.closest('[data-item]');
      if (itemLink) { openItemInfo(itemLink.dataset.item); return; }
      /* 卡片上的 1 / ×10 / ∞ 按钮：直接入队 */
      const b = e.target.closest('[data-enqueue]');
      if (b) {
        enqueueAction(b.dataset.enqueue, parseInt(b.dataset.count, 10));
        return;
      }
      /* 点卡片其它位置：询问 立即执行 / 加入队列 */
      const card = e.target.closest('[data-action]');
      if (!card) return;
      const a = D.actions[card.dataset.action];
      if (!a) return;
      if (E.lvl(S, a.skill) < a.level) { logClient('等级不足：' + a.name + ' 需要 Lv.' + a.level); return; }
      openActionModal(card.dataset.action);
    });

    /* 队列 */
    $('queueBar').addEventListener('click', e => {
      /* 置顶：把这一项挪到第一位 */
      const pin = e.target.closest('[data-pin]');
      if (pin) {
        const i = parseInt(pin.dataset.pin, 10);
        if (E.moveQueue(S, i, 0)) renderAll();
        return;
      }
      const x = e.target.closest('[data-del]');
      if (!x) return;
      if (x.dataset.del === 'all') E.clearQueue(S);
      else {
        const i = parseInt(x.dataset.del, 10);
        if (i === 0) E.stopCurrent(S);
        else S.queue.splice(i, 1);
      }
      renderAll();
    });


    /* 顶栏停止：只停止当前正在执行（排队第一）的动作，其余排队动作保留并继续 */
    $('btnStopTop').addEventListener('click', stopTop);

    /* 背包 */
    $('inventory').addEventListener('click', e => {
      const b = e.target.closest('[data-op]');
      if (b) { handleItemOp(b.dataset.op, b.dataset.id); return; }
      /* 点击装备条目查看属性 */
      const info = e.target.closest('[data-info]');
      if (info) openItemInfo(info.dataset.info);
    });
    /* 背包分类标签 */
    const bagTabsEl = $('bagTabs');
    if (bagTabsEl) bagTabsEl.addEventListener('click', e => {
      const b = e.target.closest('[data-cat]');
      if (!b) return;
      setBagCat(b.dataset.cat);
    });

    /* 装备 */
    $('equipPanel').addEventListener('click', e => {
      const slot = e.target.closest('[data-slot]');
      if (slot) openEquipModal(slot.dataset.slot);
    });
    $('btnViewStats').addEventListener('click', openStatsModal);

    /* 战斗 */
    $('combatPanel').addEventListener('click', e => {
      const dg = e.target.closest('[data-dungeon]');
      if (dg) {
        const def = (D.dungeons || []).find(x => x.id === dg.dataset.dungeon);
        if (!def || def.wip) { showToast('施工中'); return; }
        if (window.MWI_BATTLE && window.MWI_BATTLE.open(dg.dataset.dungeon, S)) renderAll();
        return;
      }
    });

    /* 右侧标签页 */
    $('rightTabs').addEventListener('click', e => {
      const b = e.target.closest('[data-rtab]');
      if (b) switchRightTab(b.dataset.rtab);
    });

    /* 日志标签页 */
    $('chatTabs').addEventListener('click', e => {
      const b = e.target.closest('[data-ctab]');
      if (!b) return;
      chatTab = b.dataset.ctab;
      renderLog();
    });
    /* 频道聊天：发送按钮 / 回车 */
    if ($('btnChatSend')) $('btnChatSend').addEventListener('click', sendChat);
    if ($('chatInput')) $('chatInput').addEventListener('keydown', e => {
      if (e.key === 'Enter') { if (e.preventDefault) e.preventDefault(); sendChat(); }
    });

    /* 存档 */
    $('btnSave').addEventListener('click', () => { doSave(false); logClient('已保存到本地'); });
    $('btnExport').addEventListener('click', exportSave);
    $('btnImport').addEventListener('click', importSave);
    $('btnReset').addEventListener('click', confirmReset);

    $('modal').addEventListener('click', e => {
      if (e.target.id === 'modal' || e.target.closest('[data-close]')) { closeModal(); return; }
      /* ∞ 复选：勾上时禁用数字框 */
      if (e.target.id === 'execInfinite') {
        const inp = document.getElementById('execCount');
        if (inp) inp.disabled = !!e.target.checked;
        return;
      }
      const eqb = e.target.closest('[data-equip]');
      if (eqb) {
        const ce = E.canEquip(S, eqb.dataset.equip);
        if (!ce.ok) { showToast(ce.reason); return; }
        if (E.equip(S, eqb.dataset.equip, eqb.dataset.eslot)) { closeModal(); renderAll(); }
        return;
      }
      /* 弹窗里的物品名：点开物品属性 */
      const itemLink = e.target.closest('[data-item]');
      if (itemLink) { openItemInfo(itemLink.dataset.item); return; }
      /* 物品属性窗底部：分解 / 拍卖 暂未开放；售卖支持填写数量与全部售卖 */
      if (e.target.closest('[data-split]')) { showToast('分解功能暂未开放'); return; }
      const auBtn = e.target.closest('[data-auction]');
      if (auBtn) {
        const auId = auBtn.dataset.auction;
        closeModal();
        centerPage = 'auction';
        hideNotice();
        if (A && D.items[auId]) {
          auctionTab = 'list'; auctionView = 'book'; auctionItem = auId;
          auctionCat = A.itemCat(auId); auctionSlot = 'all'; auctionQuery = ''; auctionShowAll = true;
        }
        renderAll();
        return;
      }
      /* 拍卖行弹窗：价格 / 数量微调、发布 */
      const auP = e.target.closest('[data-au-price]');
      if (auP) { auctionModalStep('price', auP.dataset.auPrice); return; }
      const auQ = e.target.closest('[data-au-qty]');
      if (auQ) { auctionModalStep('qty', auQ.dataset.auQty); return; }
      if (e.target.closest('[data-au-confirm]')) { auctionConfirm(); return; }
      const sellBtn = e.target.closest('[data-sell]');
      const sellAllBtn = e.target.closest('[data-sellall]');
      if (sellBtn || sellAllBtn) {
        const sid = (sellBtn || sellAllBtn).dataset[sellBtn ? 'sell' : 'sellall'];
        const sit = D.items[sid];
        if (!sit) return;
        const have = S.inventory[sid] || 0;
        if (have < 1) { showToast('尚未获得该物品，无法售卖'); return; }
        let n;
        if (sellAllBtn) n = have;
        else {
          const inp = document.getElementById('sellQty');
          n = inp ? Math.floor(Number(inp.value)) : 1;
          if (!isFinite(n) || n < 1) { showToast('请输入有效的售卖数量'); return; }
          if (n > have) n = have;
        }
        const c = E.sell(S, sid, n);
        if (c) logClient('卖出 ' + sit.name + ' ×' + n + '，获得 ' + fmt(c) + ' 金币');
        closeModal(); renderAll(); return;
      }
      const now = e.target.closest('[data-now]');
      if (now) { const n = readExecCount(); closeModal(); runNow(now.dataset.now, n); return; }
      const add = e.target.closest('[data-add]');
      if (add) { const n = readExecCount(); closeModal(); enqueueAction(add.dataset.add, n); return; }
    });

    /* 功能未开放页：返回 */
    $('btnCloseNotice').addEventListener('click', hideNotice);
    $('pageNotice').addEventListener('click', e => { if (e.target.id === 'pageNotice') hideNotice(); });

    /* 拍卖行弹窗：改价 / 改数量时实时刷新可用数量与预计支付 */
    $('modal').addEventListener('input', e => {
      if (auModal && e.target && (e.target.id === 'auPrice' || e.target.id === 'auQty')) auctionModalRefresh();
    });
  }

  function showNotice(title) {
    $('noticeTitle').textContent = title;
    $('pageNotice').classList.remove('hidden');
  }

  function hideNotice() {
    $('pageNotice').classList.add('hidden');
  }

  /* 动作卡片：立即执行 / 加入队列 */
  function enqueueAction(id, count) {
    const a = D.actions[id];
    if (!a) return;
    if (E.enqueue(S, id, count)) {
      renderAll();
    } else {
      logClient('无法加入队列：等级不足、特殊动作，或队列已满（最多 30 项）');
    }
  }

  /* 读取弹窗里的「执行次数」（∞ → -1） */
  function readExecCount() {
    const inf = document.getElementById('execInfinite');
    if (inf && inf.checked) return -1;
    const inp = document.getElementById('execCount');
    let n = parseInt(inp ? inp.value : '1', 10);
    if (!isFinite(n) || n < 1) n = 1;
    if (n > 9999) n = 9999;
    return n;
  }

  function runNow(id, count) {
    const a = D.actions[id];
    if (!a) return;
    if (E.lvl(S, a.skill) < a.level) { logClient('等级不足：' + a.name + ' 需要 Lv.' + a.level); return; }
    const n = (count === undefined || count === null) ? 1 : count;
    S.cur = null;
    S.queue = [{ id: id, remaining: n }];
    S.mode = 'idle';
    logClient('立即执行：' + a.name + (n < 0 ? '（∞）' : '（' + n + ' 次）'));
    renderAll();
  }

  /* 动作卡片/弹窗里可点击的物品名（未获得的物品也能点开看属性与价格） */
  function itemLink(item, qty) {
    return '<span class="item-link" data-item="' + item + '">' + esc(itemName(item)) + ' ×' + qty + '</span>';
  }

  function openActionModal(id) {
    const a = D.actions[id];
    if (!a) return;
    const t = E.actionTime(S, a);
    const ins = a.inputs.length ? a.inputs.map(i => itemLink(i.item, i.qty)).join('、') : '无';
    const outs = a.drops && a.drops.length
      ? '随机鱼种 ×1（每次完成按该地区掉率出一种）'
      : (a.outputs.length ? a.outputs.map(o => itemLink(o.item, o.qty)).join('、') : '—');
    const enough = a.inputs.every(i => (S.inventory[i.item] || 0) >= i.qty);
    openModal('是否立即执行「' + a.name + '」？',
      '<div style="line-height:2;font-size:12.5px">' +
      '<div>耗时：<b>' + (t / 1000).toFixed(1) + 's</b>　经验：<b>+' + a.xp + '</b></div>' +
      '<div>消耗：' + ins + (enough ? '' : ' <span style="color:var(--red)">（材料不足）</span>') + '</div>' +
      '<div>产出：' + outs + '</div>' +
      '<div class="modal-count"><label for="execCount">执行次数</label>' +
      '<input id="execCount" type="number" min="1" max="9999" step="1" value="1">' +
      '<label class="inf-check"><input type="checkbox" id="execInfinite"> ∞ 无限次数</label></div>' +
      '<div style="color:var(--muted);font-size:11.5px;margin-top:6px">「立即执行」会停下手上的动作/战斗，马上按上面的次数执行；「加入队列」排到当前任务后面依次执行。次数可以手填，也可以勾选「∞ 无限次数」。</div>' +
      '</div>',
      '<button class="btn blue" data-now="' + a.id + '">立即执行</button>' +
      '<button class="btn" data-add="' + a.id + '">加入队列</button>');
  }

  /* 「功能暂未开放」的技能：点击只弹提示弹窗，不切换动作列表（参照拍卖行/任务） */
  const NOT_OPEN_SKILL = { enhancing: '附魔', cooking: '烹饪' };
  function selectSkill(id) {
    const sk = D.skills.find(x => x.id === id);
    if (!sk) return;
    if (NOT_OPEN_SKILL[id]) { showNotice(NOT_OPEN_SKILL[id]); return; }
    hideNotice();
    centerPage = 'actions';
    selectedSkill = id;
    renderAll();
  }

  /* 左侧导航「装备 / 技能」：在中间区域显示配置页 */
  function openCenterPage(page) {
    if (page !== 'equip' && page !== 'skills' && page !== 'auction') return;
    centerPage = page;
    hideNotice();
    renderAll();
  }

  function switchRightTab(tab) {
    if (tab !== 'inventory' && tab !== 'save') tab = 'inventory';
    rightTab = tab;
    const all = $('rightTabs').querySelectorAll('.rtab');
    for (let i = 0; i < all.length; i++) all[i].classList.toggle('active', all[i].dataset.rtab === tab);
    ['inventory', 'save'].forEach(t => {
      const p = $('panel' + t.charAt(0).toUpperCase() + t.slice(1));
      if (p) p.classList.toggle('hidden', t !== tab);
    });
    renderAll();
  }

  /* ------------------------------------------------------------------
   * 物品操作
   * ------------------------------------------------------------------ */
  function handleItemOp(op, id) {
    const it = D.items[id];
    if (!it) return;
    if (op === 'equip') {
      const ce = E.canEquip(S, id);
      if (!ce.ok) { showToast(ce.reason); return; }
      if (E.equip(S, id)) { logClient('装备了 ' + it.name); renderAll(); }
      return;
    }
    if (op === 'use') {
      if (E.useItem(S, id)) {
        const verb = it.type === 'use' ? '使用 ' : '喝下 ';
        logClient(verb + it.name + (it.armor ? '（永久护甲 +' + it.armor + '）' : ''));
        renderAll();
      }
      return;
    }
    if (op === 'sell1') {
      const c = E.sell(S, id, 1);
      if (c) logClient('卖出 ' + it.name + ' ×1，获得 ' + fmt(c) + ' 金币');
      renderAll(); return;
    }
    if (op === 'sellall') {
      const q = E.count(S, id);
      const c = E.sell(S, id, q);
      if (c) logClient('卖出 ' + it.name + ' ×' + q + '，获得 ' + fmt(c) + ' 金币');
      renderAll(); return;
    }
    /* 2026-12-15 数值正常化：旧炼金「点金 / 转化」已移除 */
  }

  /* ------------------------------------------------------------------
   * 顶栏
   * ------------------------------------------------------------------ */
  function renderTop() {
    const lv = E.totalLevel(S);
    $('coins').textContent = fmt(S.coins);
    $('totalLv2').textContent = lv;
    $('charName').textContent = S.profile.name;
    $('charLv').textContent = 'Lv.' + lv;
    $('profileName').textContent = S.profile.name;
    $('activeCharId').textContent = S.profile.id;
    updateDynamic();
  }

  function updateDynamic() {
    if (!S) return;
    updateBarNow();
    const outs = $('actionOutputs');
    if (S.cur) {
      const a = D.actions[S.cur.actionId];
      if (a) {
        const o = a.outputs.map(x => itemName(x.item) + '×' + x.qty).join('、');
        setOutputs(esc(a.name) + (o ? ' · 产出 <b>' + esc(o) + '</b>' : ''));
      }
    } else {
      setOutputs('选择左侧技能，点动作卡片开始挂机');
    }

    const qs = document.querySelectorAll('[data-qcount]');
    for (let i = 0; i < qs.length; i++) {
      const el = qs[i];
      const q = S.queue[parseInt(el.dataset.qcount, 10)];
      if (q && el.dataset.base) el.textContent = q.remaining < 0 ? '∞' : (q.remaining + ' 次');
    }
  }

  function setOutputs(html) {
    if (html === lastOutHtml) return;
    lastOutHtml = html;
    const el = $('actionOutputs');
    if (el && el.innerHTML !== html) el.innerHTML = html;
  }

  /* 顶栏进度条：用 rAF 逐帧插值（引擎每 150ms 才推进一次 progress）
   * 这里用 lastTick 之后流逝的时间做外推，肉眼看是连续滑动） */
  function updateBarNow() {
    if (!S) return;
    const fill = $('actionBarFill');
    if (!fill) return;
    const eta = $('actionEta');

    if (!S.cur) {
      fill.style.width = '0%';
      if (eta) eta.textContent = '空闲';
      return;
    }
    const a = D.actions[S.cur.actionId];
    if (!a) return;
    const t = E.actionTime(S, a);
    const drift = Math.max(0, Date.now() - (S.lastTick || Date.now()));
    const live = Math.min(t, S.cur.progress + drift);
    fill.style.width = Math.min(100, (live / t) * 100) + '%';
    if (eta) eta.textContent = (Math.max(0, t - live) / 1000).toFixed(1) + 's';
  }

  function startBarLoop() {
    if (typeof requestAnimationFrame !== 'function') return;
    const step = function () {
      updateBarNow();
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  /* ------------------------------------------------------------------
   * 左侧技能列表
   * ------------------------------------------------------------------ */
  function renderSkills() {
    let html = '';
    D.skills.forEach(sk => {
      if (sk.hidden || sk.navOnly) return;   /* 隐藏的战斗属性、已移到左侧导航的副本不显示在技能列表里 */
      const info = E.levelInfo(S.skills[sk.id] || 0);
      const maxed = info.level >= E.maxSkillLevel;
      const pct = maxed ? 100 : Math.min(100, (info.into / info.need) * 100);
      const isCombat = sk.group === 'combat';
      const active = sk.id === selectedSkill;
      html += '<div class="skill-item ' + (active ? 'active' : '') + '" data-skill="' + sk.id + '">' +
        '<span class="ico">' + skillIcon(sk) + '</span>' +
        '<div class="meta">' +
        '<div class="row1"><span class="nm">' + esc(sk.name) + '</span>' +
        (isCombat ? '' : '<span class="pct">' + pct.toFixed(2) + '%</span>') + '</div>' +
        '<div class="row2"><div class="xpbar"><i style="width:' + pct.toFixed(1) + '%"></i></div>' +
        '<span class="lv">' + info.level + '</span></div>' +
        '</div></div>';
    });
    $('skillList').innerHTML = html;

    const bb = $('buffBox');
    if (!S.buffs.length) bb.innerHTML = '';
    else {
      bb.innerHTML = S.buffs.map(b => {
        const it = D.items[b.item];
        const left = Math.max(0, b.until - Date.now());
        return '<div class="buff-item">' + esc(it ? it.name : b.item) + ' · ' + fmtTime(left) + '</div>';
      }).join('');
    }
  }

  /* ------------------------------------------------------------------
   * 中间：动作卡片
   * ------------------------------------------------------------------ */
  function renderActions() {
    const sk = D.skills.find(s => s.id === selectedSkill);
    if (!sk) return;
    const isCombat = sk.group === 'combat';
    /* 中间区域当前显示：动作 / 装备配置 / 技能配置 */
    const showActions = centerPage === 'actions';
    const ep = $('equipPage'), sp = $('skillsPage');
    if (ep) ep.classList.toggle('hidden', centerPage !== 'equip');
    if (sp) sp.classList.toggle('hidden', centerPage !== 'skills');
    const ap = $('auctionPage');
    if (ap) ap.classList.toggle('hidden', centerPage !== 'auction');
    $('actionHeader').classList.toggle('hidden', !showActions || isCombat);
    $('actionList').classList.toggle('hidden', !showActions || isCombat);
    $('combatPanel').classList.toggle('hidden', !showActions || !isCombat);
    if (!showActions) { $('actionList').innerHTML = ''; return; }
    if (isCombat) { $('actionList').innerHTML = ''; return; }

    const info = E.levelInfo(S.skills[sk.id] || 0);
    const lv = info.level;
    $('actionHeader').innerHTML =
      '<div class="title">' + skillIcon(sk) + ' ' + esc(sk.name) +
      ' <span class="lvtag">Lv.' + lv + '</span></div>' +
      '<div class="sub">' + esc(sk.desc) + ' · ' +
      (lv >= E.maxSkillLevel ? '已满级' : '经验 ' + fmt(info.into) + ' / ' + fmt(info.need)) +
      ' · 点击卡片：立即执行 / 加入队列</div>';

    const list = D.actionList.filter(a => !a.hidden && a.skill === sk.id).sort((a, b) => a.level - b.level);
    if (NOT_OPEN_SKILL[sk.id]) {
      $('actionList').innerHTML = '<div class="inv-empty" style="grid-column:1/-1">功能暂未开放，请耐心等待。</div>';
      return;
    }
    let html = '';
    list.forEach(a => {
      const locked = lv < a.level;
      const time = E.actionTime(S, a);
      const ins = a.inputs.map(i => itemLink(i.item, i.qty)).join('、');
      const outs = a.outputs.map(o => itemLink(o.item, o.qty)).join('、');
      const isCur = S.cur && S.cur.actionId === a.id;
      const iconId = a.outputs.length ? a.outputs[0].item : (a.inputs.length ? a.inputs[0].item : null);
      const iconHtml = (a.icon && a.icon.indexOf('/') >= 0)
        ? '<img class="it-img' + (a.skill === 'cheesesmithing' ? ' fish-region-img' : '') + '" src="' + a.icon + '" alt="">'
        : (iconId ? itemIcon(iconId) : skillIcon(sk));
      let detail = (time / 1000).toFixed(1) + 's · ' + a.xp + ' 经验';
      if (ins) detail += '<br><span class="in">材料 ' + ins + '</span>';
      if (outs) detail += '<br><span class="out">' + outs + '</span>';
      const btns = locked ? '' :
        '<button class="btn btn-sm" data-enqueue="' + a.id + '" data-count="1">1</button>' +
        '<button class="btn btn-sm" data-enqueue="' + a.id + '" data-count="10">×10</button>' +
        '<button class="btn btn-sm inf-btn" data-enqueue="' + a.id + '" data-count="-1">∞</button>';
      html += '<div class="act-card ' + (locked ? 'locked ' : '') + (isCur ? 'active' : '') + '" data-action="' + a.id + '">' +
        '<div class="icon"><span class="ico-wrap">' + iconHtml +
        (locked ? '<span class="lock-badge" title="需要 Lv.' + a.level + '">🔒' + a.level + '</span>' : '') +
        '</span></div>' +
        '<div class="aname">' + esc(a.name) + '</div>' +
        '<div class="detail">' + detail + '</div>' +
        '<div class="act-btns">' + btns + '</div></div>';
    });
    $('actionList').innerHTML = html || '<div class="inv-empty">该技能暂无动作</div>';
  }

  /* ------------------------------------------------------------------
   * 队列
   * ------------------------------------------------------------------ */
  function renderQueue() {
    const cur = S.cur ? D.actions[S.cur.actionId] : null;
    let html = '<div class="q-title"><span>动作队列' +
      (S.queue.length ? ' · ' + S.queue.length + ' 项' : '') + '</span>' +
      (S.queue.length ? '<span class="clr" data-del="all">清空</span>' : '<span></span>') + '</div>';
    html += '<div class="q-list">';
    if (!S.queue.length) {
      html += '<span class="q-empty">队列为空 · 点动作卡片可「立即执行」或「加入队列」</span>';
    } else {
      S.queue.forEach((q, i) => {
        const a = D.actions[q.id];
        if (!a) return;
        const isCur = i === 0 && !!S.cur;
        html += '<span class="q-chip ' + (isCur ? 'cur' : '') +
          '" title="' + esc(a.name) + ' · 第 ' + (i + 1) + ' 项">' +
          '<b>' + (i + 1) + '</b>' +
          (isCur ? '<i class="play">▶</i>' : '') +
          '<span class="qn">' + esc(a.name) + '</span>' +
          '<em>' + (q.remaining < 0 ? '∞' : q.remaining + ' 次') + '</em>' +
          (i > 0 ? '<span class="pin" data-pin="' + i + '" title="置顶：移到第一位">↑</span>' : '') +
          '<span class="x" data-del="' + i + '">×</span></span>';
      });
    }
    html += '</div>';
    if (cur && cur.name) html += '<div class="q-now">当前：' + esc(cur.name) + '</div>';
    $('queueBar').innerHTML = html;
  }

  /* ------------------------------------------------------------------
   * 右侧：背包 / 存档（装备与技能配置在中间区域）
   * ------------------------------------------------------------------ */
  function renderRight() {
    const pages = { inventory: 'panelInventory', save: 'panelSave' };
    Object.keys(pages).forEach(k => {
      const p = $(pages[k]);
      if (p) p.classList.toggle('hidden', k !== rightTab);
    });
    const tabs = $('rightTabs').querySelectorAll('.rtab');
    for (let i = 0; i < tabs.length; i++) tabs[i].classList.toggle('active', tabs[i].dataset.rtab === rightTab);

    /* 背包、装备配置页的内容都渲染（隐藏页也保持最新） */
    renderInventory();
    renderEquip();
  }

  function renderEquip() {
    let html = '';
    /* 背包/弹药没有可穿戴装备，不展示；其余 18 个部位全部显示 */
    D.slots.filter(sl => sl.id !== 'bag' && sl.id !== 'ammo').forEach(sl => {
      const eq = S.equipment[sl.id];
      if (!eq) {
        html += '<div class="equip-slot empty" data-slot="' + sl.id + '" title="' + esc(sl.name) + '">' +
          '<div class="sl">' + esc(sl.name) + '</div><div class="it">—</div></div>';
      } else {
        const it = D.items[eq.id];
        html += '<div class="equip-slot" data-slot="' + sl.id + '" title="' + esc(sl.name) + '">' +
          '<div class="sl">' + esc(sl.name) + (eq.enh ? ' <span class="en">+' + eq.enh + '</span>' : '') + '</div>' +
          '<div class="it">' + itemIcon(eq.id) + ' ' + esc(it.name) + '</div></div>';
      }
    });
    $('equipPanel').innerHTML = html;
    const gs = E.gearArmor(S);
    $('bagCount').textContent = '生命 ' + Math.round(E.maxHp(S)) + ' · 伤害 ' + Math.round(E.playerDamage(S)) +
      ' · 护甲 ' + gs.armor + ' · 闪避 ' + gs.eva + '%';
  }

  function setBagCat(cat) {
    if (!BAG_CATS.some(c => c.key === cat)) return;
    bagCat = cat;
    renderInventory();
  }

  function renderBagTabs(counts) {
    let html = '';
    BAG_CATS.forEach(c => {
      html += '<button class="bag-tab' + (c.key === bagCat ? ' active' : '') + '" data-cat="' + c.key + '">' +
        c.name + (counts[c.key] ? '<i>' + counts[c.key] + '</i>' : '') + '</button>';
    });
    const el = $('bagTabs');
    if (el) el.innerHTML = html;
  }

  function renderInventory() {
    const ids = Object.keys(S.inventory).filter(id => S.inventory[id] > 0 && D.items[id]);
    /* 各分类物品数量（种数） */
    const counts = {};
    const byCat = {};
    ids.forEach(id => {
      const c = itemCat(id);
      counts[c] = (counts[c] || 0) + 1;
      (byCat[c] = byCat[c] || []).push(id);
    });
    renderBagTabs(counts);
    const sum = $('bagSummary');
    if (sum) sum.textContent = ids.length ? ('共 ' + ids.length + ' 种物品') : '背包为空';
    const list = byCat[bagCat] || [];
    if (!list.length) {
      const cname = (BAG_CATS.find(c => c.key === bagCat) || {}).name || '';
      $('inventory').innerHTML = '<div class="inv-empty">' + (ids.length ? '「' + esc(cname) + '」分类下还没有物品' : '背包是空的') + '</div>';
      return;
    }
    list.sort((a, b) => {
      const A = D.items[a], B = D.items[b];
      return (B.tier - A.tier) || A.name.localeCompare(B.name, 'zh');
    });
    let html = '';
    list.forEach(id => {
      const it = D.items[id];
      const qty = S.inventory[id];
      html += '<div class="inv-item clickable" data-info="' + id + '">' +
        '<span class="ico">' + itemIcon(id) + '</span>' +
        '<span class="nm">' + esc(it.name) + '</span>' +
        '<span class="qt">' + fmt(qty) + '</span></div>';
    });
    $('inventory').innerHTML = html;
  }

  /* ------------------------------------------------------------------
   * 技能树（天赋星盘）：SVG 星盘 + 右侧详情/属性汇总 + 加点规则（MWI_TALENT）
   * ------------------------------------------------------------------ */
  const TAL = (typeof window !== 'undefined' && window.MWI_TALENT) ? window.MWI_TALENT : null;
  const TAL_GEO = {
    hub: { r: 44, labelY: 68, ring: 56, glyph: 30 },
    gate: { r: 34, labelY: 58, ring: 45, glyph: 27 },
    core: { r: 30, labelY: 50, ring: 41, glyph: 22 },
    skill: { r: 25, labelY: 45, ring: 35, glyph: 22 },
    keystone: { r: 33, labelY: 56, ring: 45, glyph: 22 }
  };
  let talentBuilt = false;
  let talentSel = null;
  let talentQuery = '';
  let talentFocusCls = null;
  let talentView = { k: 1, tx: 0, ty: 0 };
  let talentEls = null;          /* { svg, viewport, nodeEls, edgeEls } */
  let talentSize = { w: 0, h: 0 };
  let talentDrag = null;
  let talentMoved = false;

  function talentSvgEl(tag, attrs, parent) {
    const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
    if (attrs) for (const k in attrs) {
      if (k === 'text') e.textContent = attrs[k]; else e.setAttribute(k, attrs[k]);
    }
    if (parent) parent.appendChild(e);
    return e;
  }

  function talentSetView() {
    if (!talentEls) return;
    talentEls.viewport.setAttribute('transform', 'translate(' + talentView.tx.toFixed(1) + ',' + talentView.ty.toFixed(1) + ') scale(' + talentView.k.toFixed(3) + ')');
    if (talentEls.svg) talentEls.svg.setAttribute('data-zoom', talentView.k < 0.48 ? 'far' : 'near');
  }
  function talentMeasure() {
    const wrap = $('talentWrap');
    if (!wrap || typeof wrap.getBoundingClientRect !== 'function') return false;
    const r = wrap.getBoundingClientRect();
    if (!r || !r.width || !r.height) return false;
    talentSize = { w: r.width, h: r.height };
    return true;
  }
  function fitTalent() {
    if (!talentMeasure()) return;
    const k = Math.min(talentSize.w, talentSize.h) / 1660;
    talentView.k = Math.max(0.26, Math.min(2.6, k));
    talentView.tx = talentSize.w / 2;
    talentView.ty = talentSize.h / 2;
    talentSetView();
  }
  function zoomTalentAt(mx, my, factor) {
    const k = Math.max(0.26, Math.min(2.6, talentView.k * factor));
    if (k === talentView.k) return;
    const wx = (mx - talentView.tx) / talentView.k, wy = (my - talentView.ty) / talentView.k;
    talentView.k = k;
    talentView.tx = mx - wx * k; talentView.ty = my - wy * k;
    talentSetView();
  }

  function buildTalentSvg() {
    if (talentBuilt || !TAL || typeof document === 'undefined' || !document.createElementNS) return;
    const svg = $('talentStage');
    if (!svg || !svg.setAttribute) return;
    talentBuilt = true;
    const viewport = talentSvgEl('g', { id: 'talentViewport' }, svg);
    /* 装饰符文环 */
    talentSvgEl('circle', { r: 128, class: 'rune r1', 'stroke-width': 1, 'stroke-dasharray': '2 10' }, viewport);
    talentSvgEl('circle', { r: 100, class: 'rune r2', 'stroke-width': 1, 'stroke-dasharray': '14 8 2 8' }, viewport);
    talentSvgEl('circle', { r: 72, class: 'rune r1', 'stroke-width': 0.8, 'stroke-dasharray': '1 6' }, viewport);
    const edgesLayer = talentSvgEl('g', {}, viewport);
    const nodesLayer = talentSvgEl('g', {}, viewport);
    const edgeEls = [];
    TAL.edges.forEach(function (pair) {
      const na = TAL.nodeMap[pair[0]], nb = TAL.nodeMap[pair[1]];
      const line = talentSvgEl('line', { x1: na.x, y1: na.y, x2: nb.x, y2: nb.y, class: 'edge' }, edgesLayer);
      line.style.stroke = nb.color || na.color || '#d9b45b';
      edgeEls.push({ a: pair[0], b: pair[1], el: line });
    });
    const nodeEls = {};
    TAL.nodes.forEach(function (n) {
      const g = TAL_GEO[n.type] || TAL_GEO.skill;
      const gEl = talentSvgEl('g', { class: 'node', 'data-id': n.id, 'data-type': n.type, transform: 'translate(' + n.x + ',' + n.y + ')' }, nodesLayer);
      gEl.style.color = n.color;
      if (n.cls) gEl.setAttribute('data-cls', n.cls);
      talentSvgEl('circle', { class: 'hit', r: g.ring }, gEl);
      talentSvgEl('circle', { class: 'pulse', r: g.ring }, gEl);
      talentSvgEl('circle', { class: 'matchRing', r: g.ring + 5 }, gEl);
      if (n.type === 'keystone') {
        talentSvgEl('rect', { class: 'shape', x: -23.5, y: -23.5, width: 47, height: 47, rx: 7, transform: 'rotate(45)' }, gEl);
        talentSvgEl('circle', { class: 'halo', r: 44 }, gEl);
      } else {
        talentSvgEl('circle', { class: 'shape', r: g.r }, gEl);
        if (n.type === 'hub') talentSvgEl('circle', { class: 'halo', r: 38 }, gEl);
        else if (n.type === 'core') talentSvgEl('circle', { class: 'halo', r: g.r + 5 }, gEl);
      }
      talentSvgEl('text', { class: 'glyph', 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': g.glyph, text: n.glyph }, gEl);
      const rec = { g: gEl, badge: null };
      if (n.type === 'skill') {
        const badge = talentSvgEl('g', { class: 'badge', transform: 'translate(7,13)' }, gEl);
        talentSvgEl('rect', { x: 0, y: 0, width: 38, height: 17, rx: 8.5 }, badge);
        rec.badge = talentSvgEl('text', { x: 19, y: 12.5, text: '' }, badge);
      }
      if (n.type === 'core') {
        talentSvgEl('text', { class: 'lbl lbl-cls', x: 0, y: 44, text: TAL.classMap[n.cls].name }, gEl);
        talentSvgEl('text', { class: 'lbl lbl-sub', x: 0, y: 66, text: n.name }, gEl);
      } else {
        talentSvgEl('text', { class: 'lbl', x: 0, y: g.labelY, text: n.name }, gEl);
      }
      nodeEls[n.id] = rec;
    });
    talentEls = { svg: svg, viewport: viewport, nodeEls: nodeEls, edgeEls: edgeEls };
  }

  function talentMatch(n) {
    const q = talentQuery.trim().toLowerCase();
    if (q) {
      const c = n.cls ? TAL.classMap[n.cls] : null;
      const hay = (n.name + ' ' + (n.en || '') + ' ' + (c ? c.name + ' ' + c.en : '') + ' ' + n.id).toLowerCase();
      if (hay.indexOf(q) < 0) return false;
    }
    if (talentFocusCls) {
      if (n.type === 'core' || n.type === 'skill') return n.cls === talentFocusCls;
      if (n.type === 'gate') { const c = TAL.classMap[talentFocusCls]; return !!(c && n.attr === c.attr); }
      return true;
    }
    return true;
  }

  function talentStatus(s, n) {
    if (n.type === 'hub') return { text: '起点 · 默认已学', cls: '' };
    const cur = TAL.rank(s, n.id);
    if (cur >= n.max) return { text: '已达最高等级', cls: 'ok' };
    if (cur > 0) return { text: '已学习 · 可继续升级', cls: 'ok' };
    const adj = TAL.adjacentAllocated(s, n.id);
    if (adj && TAL.availablePoints(s) > 0) return { text: '可学习 · 点击「＋」消耗 1 技能点', cls: 'ok' };
    if (adj) return { text: '已解锁，但技能点不足', cls: 'warn' };
    return { text: '未解锁 · 需先学习相连的技能', cls: '' };
  }

  function talentSideHtml(s) {
    let html = '';
    const sel = talentSel ? TAL.nodeMap[talentSel] : null;
    if (sel) {
      const cur = TAL.rank(s, sel.id);
      const c = sel.cls ? TAL.classMap[sel.cls] : null;
      const color = sel.color || '#e8c877';
      const typeName = sel.type === 'hub' ? '起点' : sel.type === 'gate' ? '主属性' : sel.type === 'core' ? '职业核心' : sel.type === 'skill' ? '职业技能' : '核心天赋';
      html += '<div class="ts-sec-title">' + typeName + '</div><div class="ts-card">';
      html += '<div class="ts-head"><span class="ts-ico' + (sel.type === 'keystone' ? ' diamond' : '') + '" style="background:' + color + '"><span>' + esc(sel.glyph || '') + '</span></span>' +
        '<div><div class="ts-name">' + esc(sel.name) + '</div><div class="ts-en">' + esc(sel.en || '') + '</div></div></div>';
      let tags = '';
      if (c) tags += '<span class="ts-tag">' + esc(c.name) + '</span>';
      if (sel.type === 'skill') tags += '<span class="ts-tag">主动技能</span>';
      if (sel.dmg) tags += '<span class="ts-tag type">' + esc(sel.dmg) + '伤害</span>';
      if (sel.tags) sel.tags.forEach(t => { tags += '<span class="ts-tag">' + esc(t) + '</span>'; });
      if (sel.type === 'keystone') tags += '<span class="ts-tag type">核心天赋</span>';
      if (tags) html += '<div class="ts-tags">' + tags + '</div>';
      if (sel.desc) html += '<div class="ts-desc">' + esc(sel.desc) + '</div>';
      if (sel.type === 'skill') {
        let pips = '';
        for (let i = 0; i < sel.max; i++) pips += i < cur ? '●' : '○';
        const mult = cur > 0 ? (100 + (cur - 1) * (sel.scale || 0)) : 100;
        html += '<div class="ts-rankline"><span class="ts-pips">' + pips + '</span><b>' + cur + ' / ' + sel.max + '</b>' +
          (sel.scale ? '<span class="ts-mult">技能倍率 ' + mult + '%</span>' : '') + '</div>';
        if (sel.up) html += '<div class="ts-up">每级提升：' + esc(sel.up) + '</div>';
      } else if (sel.type === 'core') {
        html += '<div class="ts-effect">使你的' + esc(c ? c.name : '') + '技能伤害提高 10%<br>加成伤害：' + esc((sel.types || []).join('、')) + '</div>';
        let st = '';
        for (const k in (sel.stats || {})) st += (st ? '，' : '') + k + ' +' + sel.stats[k];
        if (st) html += '<div class="ts-up">附加属性：' + esc(st) + '</div>';
      } else if (sel.type === 'gate') {
        const unlock = TAL.CLASSES.filter(x => x.attr === sel.attr).map(x => x.name).join(' / ');
        html += '<div class="ts-effect">可解锁职业：' + esc(unlock) + '</div>';
      } else if (sel.type === 'keystone') {
        if (sel.effect) html += '<div class="ts-effect">' + esc(sel.effect) + '</div>';
        if (sel.penalty) html += '<div class="ts-penalty">代价：' + esc(sel.penalty) + '</div>';
      }
      const st = talentStatus(s, sel);
      html += '<div class="ts-status ' + st.cls + '">' + esc(st.text) + '</div>';
      if (sel.type !== 'hub') {
        const canAdd = TAL.canAdd(s, sel.id), canRefund = cur > 0;
        html += '<div class="ts-actions">' +
          '<button class="btn btn-sm" data-talent-add="' + sel.id + '"' + (canAdd ? '' : ' disabled') + '>＋ 加点</button>' +
          '<button class="btn btn-sm ghost" data-talent-refund="' + sel.id + '"' + (canRefund ? '' : ' disabled') + '>－ 退点</button></div>';
      }
      html += '</div>';
    } else {
      html += '<div class="ts-sec-title">技能树</div><div class="ts-empty">点击星盘上的节点查看详情，再点右侧「＋ / －」加点或退点；右键节点可快速退点。<br><br>技能点来自人物等级：人物初始 1 级，每升 1 级获得 1 点技能点（副本战斗经验升级；采药等动作各自独立升级，不计入人物等级）。点亮职业技能后，会在副本战斗界面下方出现并可选使用。重置可全额返还。</div>';
    }
    /* 属性汇总 */
    const sm = TAL.summary(s);
    html += '<div class="ts-sec-title">属性汇总</div>';
    html += '<div class="ts-attrs">' + Object.keys(sm.attrs).map(k => '<div class="ts-attr"><b>' + sm.attrs[k] + '</b><span>' + k + '</span></div>').join('') + '</div>';
    html += '<div class="ts-chips">' + TAL.DMG_TYPES.map(t => '<span class="ts-chip' + ((sm.dmg[t] || 0) > 0 ? '' : ' zero') + '">' + t + '伤害 <b>+' + (sm.dmg[t] || 0) + '%</b></span>').join('') + '</div>';
    const statKeys = TAL.STAT_KEYS.filter(k => (sm.stats[k] || 0) > 0);
    if (statKeys.length) html += '<div class="ts-chips" style="margin-top:6px">' + statKeys.map(k => '<span class="ts-chip">' + k + ' <b>+' + sm.stats[k] + '%</b></span>').join('') + '</div>';
    /* 已学技能 */
    html += '<div class="ts-sec-title">已学技能' + (sm.skillList.length ? '（' + sm.skillList.length + '）' : '') + '</div>';
    if (sm.skillList.length) {
      sm.skillList.forEach(function (it) {
        const n = it.n, cc = TAL.classMap[n.cls];
        const mult = it.r > 0 ? (100 + (it.r - 1) * (n.scale || 0)) : 100;
        html += '<div class="ts-skill-row"><span class="ts-skill-ico" style="background:' + cc.color + '">' + esc(n.glyph || '') + '</span>' +
          '<span class="ts-skill-name">' + esc(n.name) + ' <span style="color:var(--dim)">· ' + esc(cc.name) + '</span></span>' +
          '<span class="ts-skill-mult">' + (n.scale ? mult + '%' : '') + '</span>' +
          '<span class="ts-skill-lv">' + it.r + '/' + n.max + '</span></div>';
      });
    } else {
      html += '<div class="ts-empty">尚未学习任何职业技能</div>';
    }
    /* 核心天赋 */
    if (sm.ksList.length) {
      html += '<div class="ts-sec-title">已学核心天赋（' + sm.ksList.length + '）</div>';
      sm.ksList.forEach(function (it) {
        html += '<div class="ts-ks"><b>' + esc(it.n.name) + '</b><span>' + esc(it.n.effect || '') + '</span>' +
          (it.n.penalty ? '<span style="color:#ffb3b3">代价：' + esc(it.n.penalty) + '</span>' : '') + '</div>';
      });
    }
    return html;
  }

  function refreshTalent() {
    if (!TAL) return;
    buildTalentSvg();
    const s = S;
    const total = TAL.totalPoints(s), used = TAL.usedPoints(s), left = TAL.availablePoints(s);
    const setTxt = (id, v) => { const e = $(id); if (e) e.textContent = String(v); };
    setTxt('tpUsed', used); setTxt('tpTotal', total); setTxt('tpLeft', left);
    const bar = $('tpBar'); if (bar && bar.style) bar.style.width = Math.min(100, total > 0 ? (used / total) * 100 : 0) + '%';
    /* 图例：职业筛选 */
    const legend = $('talentLegend');
    if (legend && legend.innerHTML !== undefined) {
      let lh = '<button class="talent-chip' + (talentFocusCls ? '' : ' active') + '" data-talent-cls="">全部</button>';
      TAL.CLASSES.forEach(c => {
        lh += '<button class="talent-chip' + (talentFocusCls === c.id ? ' active' : '') + '" data-talent-cls="' + c.id + '"><i style="background:' + c.color + '"></i>' + esc(c.name) + '</button>';
      });
      legend.innerHTML = lh;
    }
    /* 星盘节点 / 边 */
    if (talentEls) {
      TAL.nodes.forEach(function (n) {
        const rec = talentEls.nodeEls[n.id]; if (!rec) return;
        const cls = rec.g.classList;
        const cur = TAL.rank(s, n.id);
        const alloc = TAL.isAllocated(s, n.id);
        const adj = n.type === 'hub' ? true : TAL.adjacentAllocated(s, n.id);
        const match = talentMatch(n);
        cls.toggle('alloc', alloc);
        cls.toggle('locked', !alloc && !adj);
        cls.toggle('available', !alloc && adj && left > 0);
        cls.toggle('frontier', !alloc && adj && left <= 0);
        cls.toggle('sel', talentSel === n.id);
        cls.toggle('match', !!talentQuery.trim() && match);
        cls.toggle('dim', !match);
        if (rec.badge) rec.badge.textContent = cur > 0 ? cur + '/' + n.max : '';
      });
      const na = TAL.nodeMap;
      talentEls.edgeEls.forEach(function (ee) {
        const on = TAL.isAllocated(s, ee.a) && TAL.isAllocated(s, ee.b);
        const dim = !talentMatch(na[ee.a]) || !talentMatch(na[ee.b]);
        ee.el.classList.toggle('on', on);
        ee.el.classList.toggle('dim', dim);
      });
    }
    const side = $('talentSide');
    if (side) side.innerHTML = talentSideHtml(s);
  }

  function renderTalent() {
    if (!TAL) return;
    buildTalentSvg();
    if (centerPage === 'skills') {
      const had = talentSize.w > 0;
      const ok = talentMeasure();
      if (ok && !had) fitTalent();
    }
    refreshTalent();
  }

  function selectTalent(id) {
    talentSel = (id && TAL && TAL.nodeMap[id]) ? id : null;
    refreshTalent();
  }
  function talentAdd(id) {
    if (!TAL) return false;
    const r = TAL.addPoint(S, id);
    if (!r.ok) showToast(r.msg);
    else talentSel = id;
    refreshTalent();
    return r.ok;
  }
  function talentRefund(id) {
    if (!TAL) return false;
    const r = TAL.refundPoint(S, id);
    if (!r.ok) showToast(r.msg); else showToast('已退回 1 点技能点');
    if (r.ok) talentSel = id;
    refreshTalent();
    return r.ok;
  }
  function locateTalentMatch() {
    const q = talentQuery.trim().toLowerCase();
    if (!q || !TAL) return;
    for (let i = 0; i < TAL.nodes.length; i++) {
      const n = TAL.nodes[i];
      if (n.id !== 'hub' && talentMatch(n)) {
        talentSel = n.id;
        if (talentMeasure()) {
          centerTalentOn(n, Math.max(talentView.k, 0.9));
        }
        refreshTalent();
        return;
      }
    }
  }
  function centerTalentOn(node, targetK) {
    talentView.k = Math.max(0.26, Math.min(2.6, targetK));
    talentView.tx = talentSize.w / 2 - node.x * talentView.k;
    talentView.ty = talentSize.h / 2 - node.y * talentView.k;
    talentSetView();
  }

  function bindTalentEvents() {
    if (!TAL) return;
    const stage = $('talentStage');
    if (stage && stage.addEventListener) {
      stage.addEventListener('click', function (e) {
        if (talentMoved) { talentMoved = false; return; }
        const nodeEl = e.target && e.target.closest ? e.target.closest('.node') : null;
        if (nodeEl) { selectTalent(nodeEl.getAttribute('data-id')); return; }
        selectTalent(null);
      });
      stage.addEventListener('contextmenu', function (e) {
        const nodeEl = e.target && e.target.closest ? e.target.closest('.node') : null;
        if (!nodeEl) return;
        e.preventDefault();
        talentRefund(nodeEl.getAttribute('data-id'));
      });
      stage.addEventListener('wheel', function (e) {
        if (!talentEls || !talentMeasure()) return;
        e.preventDefault();
        const r = $('talentWrap').getBoundingClientRect();
        zoomTalentAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * 0.0012));
      }, { passive: false });
      /* 拖拽平移（按住空白处拖动；点节点不触发） */
      stage.addEventListener('pointerdown', function (e) {
        if (e.target && e.target.closest && e.target.closest('.node')) return;
        if (e.button !== undefined && e.button !== 0) return;
        talentDrag = { x: e.clientX, y: e.clientY, tx: talentView.tx, ty: talentView.ty };
        talentMoved = false;
        if (stage.classList) stage.classList.add('dragging');
      });
      stage.addEventListener('pointermove', function (e) {
        if (!talentDrag) return;
        const dx = e.clientX - talentDrag.x, dy = e.clientY - talentDrag.y;
        if (Math.abs(dx) + Math.abs(dy) > 4) talentMoved = true;
        talentView.tx = talentDrag.tx + dx; talentView.ty = talentDrag.ty + dy;
        talentSetView();
      });
      const endDrag = function () {
        talentDrag = null;
        if (stage.classList) stage.classList.remove('dragging');
      };
      stage.addEventListener('pointerup', endDrag);
      stage.addEventListener('pointercancel', endDrag);
    }
    /* 右侧详情里的「＋ / －」 */
    const side = $('talentSide');
    if (side && side.addEventListener) side.addEventListener('click', function (e) {
      const add = e.target && e.target.closest ? e.target.closest('[data-talent-add]') : null;
      if (add) { talentAdd(add.getAttribute('data-talent-add')); return; }
      const ref = e.target && e.target.closest ? e.target.closest('[data-talent-refund]') : null;
      if (ref) { talentRefund(ref.getAttribute('data-talent-refund')); return; }
    });
    /* 图例：职业筛选 */
    const legend = $('talentLegend');
    if (legend && legend.addEventListener) legend.addEventListener('click', function (e) {
      const b = e.target && e.target.closest ? e.target.closest('[data-talent-cls]') : null;
      if (!b) return;
      const cid = b.getAttribute('data-talent-cls') || '';
      talentFocusCls = (cid === talentFocusCls) ? null : (cid || null);
      refreshTalent();
    });
    const bindBtn = (id, fn) => { const b = $(id); if (b && b.addEventListener) b.addEventListener('click', fn); };
    bindBtn('btnTalentReset', function () {
      if (!TAL.usedPoints(S)) { showToast('还没有投入技能点'); return; }
      TAL.reset(S); talentSel = null; refreshTalent(); showToast('已重置技能树，技能点全部返还');
    });
    bindBtn('btnTalentPresetA', function () {
      const r = TAL.applyPreset(S, 'a'); showToast(r.ok ? '已套用推荐加点「法刀队」' : r.msg);
      talentSel = null; refreshTalent();
    });
    bindBtn('btnTalentPresetB', function () {
      const r = TAL.applyPreset(S, 'b'); showToast(r.ok ? '已套用推荐加点「菜刀队」' : r.msg);
      talentSel = null; refreshTalent();
    });
    bindBtn('btnTalentZoomIn', function () { zoomTalentAt(talentSize.w / 2, talentSize.h / 2, 1.25); });
    bindBtn('btnTalentZoomOut', function () { zoomTalentAt(talentSize.w / 2, talentSize.h / 2, 0.8); });
    bindBtn('btnTalentZoomFit', function () { fitTalent(); });
    const search = $('talentSearch');
    if (search && search.addEventListener) {
      search.addEventListener('input', function () {
        talentQuery = search.value || '';
        const clr = $('btnTalentSearchClear');
        if (clr && clr.classList) clr.classList.toggle('hidden', !talentQuery);
        refreshTalent();
      });
      search.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') {
          search.value = ''; talentQuery = '';
          const clr = $('btnTalentSearchClear'); if (clr && clr.classList) clr.classList.add('hidden');
          refreshTalent();
        } else if (e.key === 'Enter') locateTalentMatch();
      });
    }
    bindBtn('btnTalentSearchClear', function () {
      const sEl = $('talentSearch'); if (sEl) sEl.value = '';
      talentQuery = '';
      const clr = $('btnTalentSearchClear'); if (clr && clr.classList) clr.classList.add('hidden');
      refreshTalent();
    });
    if (typeof window !== 'undefined' && window.addEventListener) {
      let rt = null;
      window.addEventListener('resize', function () {
        if (centerPage !== 'skills') return;
        clearTimeout(rt);
        rt = setTimeout(function () { if (centerPage === 'skills') fitTalent(); }, 120);
      });
    }
  }

  /* ------------------------------------------------------------------
   * 战斗
   * ------------------------------------------------------------------ */
  function renderCombat() {
    const box = $('combatPanel');
    const gs = E.gearArmor(S);
    const strip = '<div class="stat-strip">' + [
      ['生命', Math.round(E.maxHp(S))],
      ['伤害', Math.round(E.playerDamage(S))],
      ['护甲', gs.armor],
      ['减伤', (E.mitigation(S) * 100).toFixed(1) + '%'],
      ['攻速', (1000 / E.attackInterval(S)).toFixed(2) + '/秒'],
      ['闪避', (gs.eva * 100).toFixed(0) + '%']
    ].map(x => '<span><em>' + x[0] + '</em><b>' + x[1] + '</b></span>').join('') + '</div>';

    /* 副本页：只保留副本列表，点击副本进入回合制战斗 */
    const dungeons = D.dungeons || [];
    let html = '<div class="dungeon-head"><b class="dungeon-title">副本</b><span class="dungeon-tip">点击副本进入回合制战斗</span></div>';
    if (!dungeons.length) {
      html += '<div class="inv-empty">暂无可挑战的副本</div>';
    } else {
      html += '<div class="dungeon-grid">';
      dungeons.forEach(dg => {
        const monsters = dg.monsters || [];
        const last = monsters[monsters.length - 1];
        const coverBadge = dg.wip ? '施工中' : monsters.length + ' 波';
        const footLeft = dg.wip ? '施工中' : ('首领 ' + esc(last ? last.name : '—'));
        html += '<div class="dungeon-card' + (dg.wip ? ' wip' : '') + '" data-dungeon="' + dg.id + '">' +
          '<div class="dg-cover" style="background-image:url(\'' + dg.image + '\')"><span class="dg-count">' + coverBadge + '</span></div>' +
          '<div class="dg-body">' +
            '<b class="dg-name">' + esc(dg.name) + '</b>' +
            '<div class="dg-desc">' + esc(dg.desc || '') + '</div>' +
            '<div class="dg-foot"><span>' + footLeft + '</span>' +
            '<button class="btn btn-sm gold" data-dungeon="' + dg.id + '">进入</button></div>' +
          '</div></div>';
      });
      html += '</div>';
    }
    box.innerHTML = html;
  }

  /* ------------------------------------------------------------------
   * 日志
   * ------------------------------------------------------------------ */
  function fmtLogTime(t) {
    const d = new Date(t);
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + ':' + String(d.getSeconds()).padStart(2, '0');
  }

  function renderLog() {
    const tabs = $('chatTabs').querySelectorAll('.ctab');
    for (let i = 0; i < tabs.length; i++) tabs[i].classList.toggle('active', tabs[i].dataset.ctab === chatTab);
    const isChannel = CHAT_CHANNELS.indexOf(chatTab) >= 0;
    const row = $('chatInputRow');
    if (row) row.classList.toggle('hidden', !isChannel);
    if (isChannel) {
      const inp = $('chatInput');
      if (inp) inp.placeholder = '在' + CHAT_NAMES[chatTab] + '说点什么…';
      const msgs = (S.chat && S.chat[chatTab]) || [];
      const items = msgs.slice(-LOG_DISPLAY_MAX).map(m =>
        '<div class="l chat">[' + fmtLogTime(m.t) + '] <span class="who">' + esc(m.from) + '：</span>' + esc(m.text) + '</div>').join('');
      const empty = CHAT_NAMES[chatTab] + '暂无消息，在下方输入框说点什么吧。';
      const box = $('logList');
      box.innerHTML = items || '<div class="l">' + empty + '</div>';
      box.scrollTop = box.scrollHeight;
      return;
    }
    const all = S.log.filter(l => {
      const k = l.kind || 'info';
      if (chatTab === 'all') return k !== 'drop';   /* 掉落在独立标签页里看 */
      return k === chatTab;
    });
    const list = all.slice(0, LOG_DISPLAY_MAX)
      .map(l => '<div class="l ' + (l.kind || 'info') + '">[' + fmtLogTime(l.t) + '] ' + esc(l.text) + '</div>').join('');
    const empty = chatTab === 'drop'
      ? '这里会记录采矿、采集、制作与离线收益的掉落明细。'
      : '这里会显示动作产出、副本战斗与升级记录。';
    const more = all.length > LOG_DISPLAY_MAX
      ? '<div class="l log-more">仅显示最近 ' + LOG_DISPLAY_MAX + ' 条，共 ' + all.length + ' 条；更早的记录已保留在存档中</div>'
      : '';
    $('logList').innerHTML = (list || '<div class="l">' + empty + '</div>') + more;
  }

  function setChatTab(tab) { chatTab = tab; renderLog(); }

  function sendChat() {
    if (CHAT_CHANNELS.indexOf(chatTab) < 0) return;
    const inp = $('chatInput');
    if (!inp) return;
    const msg = E.chatSend(S, chatTab, inp.value);
    if (!msg) { showToast('请输入要发送的内容'); return; }
    inp.value = '';
    renderLog();
  }

  /* ------------------------------------------------------------------
   * 中间：拍卖行（市场）
   * ------------------------------------------------------------------ */
  function auctionVisibleIds() {
    if (!A) return [];
    const q = auctionQuery.trim();
    if (q) return A.searchItems(A.itemsOf('all'), q);
    if (auctionShowAll) return A.itemsOf('all');
    return A.itemsOf(auctionCat, auctionCat === 'equip' ? auctionSlot : 'all');
  }

  function renderAuction() {
    if (!A) return;
    const page = $('auctionPage');
    if (!page) return;
    const show = centerPage === 'auction';
    page.classList.toggle('hidden', !show);
    if (!show) return;
    const tabs = $('auctionTabs');
    if (tabs) {
      const btns = tabs.querySelectorAll('.au-tab');
      for (let i = 0; i < btns.length; i++) btns[i].classList.toggle('active', btns[i].dataset.auTab === auctionTab);
    }
    const search = $('auctionSearch');
    if (search && search.value !== auctionQuery) search.value = auctionQuery;
    /* 分类标签（与背包一致，8 个） */
    const catsEl = $('auctionCats');
    if (catsEl) {
      let h = '';
      A.CATS.forEach(c => {
        h += '<button class="au-cat' + (!auctionShowAll && auctionCat === c.key ? ' active' : '') +
          '" data-au-cat="' + c.key + '">' + c.name + '</button>';
      });
      catsEl.innerHTML = h;
      catsEl.classList.toggle('hidden', auctionView !== 'grid' || auctionTab !== 'list');
    }
    /* 装备部位子分类 */
    const slotsEl = $('auctionSlots');
    if (slotsEl) {
      const showSlots = auctionView === 'grid' && auctionTab === 'list' && auctionCat === 'equip' && !auctionShowAll;
      slotsEl.classList.toggle('hidden', !showSlots);
      if (showSlots) {
        let hs = '<button class="au-slot' + (auctionSlot === 'all' ? ' active' : '') + '" data-au-slot="all">全部</button>';
        A.slotTabs().forEach(s => {
          hs += '<button class="au-slot' + (auctionSlot === s.key ? ' active' : '') + '" data-au-slot="' + s.key + '">' + s.name + '</button>';
        });
        slotsEl.innerHTML = hs;
      }
    }
    const body = $('auctionBody');
    if (body) body.innerHTML = renderAuctionBody();
    const allBtn = $('btnAuctionAll');
    if (allBtn) allBtn.classList.toggle('hidden', auctionView !== 'book' || auctionTab !== 'list');
    const refBtn = $('btnAuctionRefresh');
    if (refBtn) refBtn.classList.toggle('hidden', auctionView !== 'book' || auctionTab !== 'list');
  }

  function renderAuctionBody() {
    if (auctionTab === 'mine') return auctionMineHtml();
    if (auctionView === 'book' && auctionItem) return auctionBookHtml(auctionItem);
    const ids = auctionVisibleIds();
    if (!ids.length) return '<div class="inv-empty">没有找到匹配的物品</div>';
    let h = '<div class="au-grid">';
    ids.forEach(id => { h += '<div class="au-cell" data-au-item="' + id + '">' + itemIcon(id) + '</div>'; });
    h += '</div>';
    return h;
  }

  function auctionBookHtml(id) {
    const it = D.items[id];
    if (!it) return '<div class="inv-empty">物品不存在</div>';
    const r = A.rangeOf(id);
    const b = A.book(S, id);
    function colHtml(rows, side) {
      const label = side === 'buy' ? '购买' : '出售';
      let h = '', inIdx = 0, outOpen = false;
      rows.forEach(row => {
        const sfx = row.out ? '⏳' : (inIdx > 0 ? '↑' : '');
        if (row.out && !outOpen) { outOpen = true; h += '<div class="au-divider">超出当前可交易区间</div>'; }
        if (!row.out) inIdx++;
        h += '<div class="au-row' + (row.out ? ' out' : '') + '">' +
          '<span class="au-qty">' + fmt(row.qty) + '</span>' +
          '<span class="au-price">' + fmt(row.price) + ' <i class="au-coin"></i></span>' +
          '<span class="au-op"><button class="au-btn ' + side + '" data-au-' + side + '="' + row.price + '">' +
          label + sfx + '</button></span></div>';
      });
      return h;
    }
    return '<div class="au-book-head">' +
      '<button class="au-back" data-au-back="1">← 返回</button>' +
      '<span class="au-book-item">' + itemIcon(id) + '<span>' + esc(it.name) + '</span></span>' +
      '<span class="au-range-box">可交易区间：<b>' + fmt(r.low) + ' - ' + fmt(r.high) + '</b></span>' +
      '<span class="au-mkt">市场价值 ' + fmt(r.mv) + ' · 价格增量 ' + fmt(r.tick) + ' · 税率 ' + Math.round(A.TAX * 100) + '%</span>' +
      '</div>' +
      '<div class="au-book-ops">' +
      '<button class="btn btn-sm gold" data-au-newsell="1">+ 新出售挂牌</button>' +
      '<button class="btn btn-sm teal" data-au-newbuy="1">+ 新购买挂牌</button>' +
      '</div>' +
      '<div class="au-cols">' +
      '<div class="au-col"><div class="au-col-head"><span>数量</span><span class="au-qty">出售价</span><span class="au-op">操作</span></div>' +
      colHtml(b.asks, 'buy') + '</div>' +
      '<div class="au-col"><div class="au-col-head"><span>数量</span><span class="au-qty">收购价</span><span class="au-op">操作</span></div>' +
      colHtml(b.bids, 'sell') + '</div>' +
      '</div>';
  }

  function auctionMineHtml() {
    const orders = (S.auction && S.auction.orders) || [];
    if (!orders.length) return '<div class="inv-empty">暂无挂牌订单：在「商品列表」点击物品，即可挂牌买入或卖出。</div>';
    let h = '<div class="au-mine"><div class="au-mine-head"><span>类型</span><span>物品</span><span>单价</span><span>剩余数量</span><span>操作</span></div>';
    orders.forEach(o => {
      const it = D.items[o.item];
      if (!it) return;
      h += '<div class="au-mine-row">' +
        '<span class="au-side ' + o.side + '">' + (o.side === 'buy' ? '收购' : '出售') + '</span>' +
        '<span class="au-itemname">' + itemIcon(o.item) + ' ' + esc(it.name) + '</span>' +
        '<span class="au-price">' + fmt(o.price) + '</span>' +
        '<span>' + fmt(o.remaining) + '</span>' +
        '<span><button class="au-btn cancel" data-au-cancel="' + o.id + '">取消</button></span></div>';
    });
    return h + '</div>';
  }

  function openAuctionModal(side, id, prefill) {
    if (!A || !D.items[id]) return;
    const r = A.rangeOf(id);
    auModal = { side: side, item: id };
    const price = (prefill && prefill > 0) ? prefill : (side === 'buy' ? A.bestAsk(S, id) : A.bestBid(S, id));
    const body =
      '<div class="au-modal">' +
      '<div class="au-modal-icon">' + itemIcon(id) + '</div>' +
      '<div class="au-modal-name">' + esc(D.items[id].name) + '</div>' +
      '<div class="au-modal-range">可交易区间：<b>' + fmt(r.low) + ' - ' + fmt(r.high) + '</b></div>' +
      '<div class="au-modal-label">价格</div>' +
      '<div class="au-price-row">' +
      '<button class="au-step lim" data-au-price="min">最低</button>' +
      '<button class="au-step" data-au-price="dec">-</button>' +
      '<input id="auPrice" type="text" inputmode="numeric" value="' + price + '" autocomplete="off">' +
      '<button class="au-step" data-au-price="inc">+</button>' +
      '<button class="au-step lim" data-au-price="high">最高</button>' +
      '</div>' +
      '<div class="au-modal-label">数量（此价格可用：<b id="auAvail">0</b>）</div>' +
      '<div class="au-qty-row">' +
      '<button class="au-step lim" data-au-qty="one">1</button>' +
      '<button class="au-step" data-au-qty="dec">-</button>' +
      '<input id="auQty" type="text" inputmode="numeric" value="1">' +
      '<button class="au-step" data-au-qty="inc">+</button>' +
      '<button class="au-step lim" data-au-qty="max">全部</button>' +
      '</div>' +
      '<div class="au-note" id="auNote"></div>' +
      '<button class="au-confirm" data-au-confirm="1">' + (side === 'buy' ? '发布购买订单' : '发布出售订单') + '</button>' +
      '</div>';
    openModal(side === 'buy' ? '立即购买' : '立即出售', body, '');
    auctionModalRefresh();
  }

  function auctionModalRefresh() {
    if (!auModal) return;
    const id = auModal.item, side = auModal.side;
    const priceInp = document.getElementById('auPrice');
    const qtyInp = document.getElementById('auQty');
    if (!priceInp || !qtyInp) return;
    const price = A.parsePrice(priceInp.value);
    const qty = Math.floor(Number(qtyInp.value));
    const avail = (isFinite(price) && price > 0) ? A.availableAt(S, id, side, price) : 0;
    const av = document.getElementById('auAvail');
    if (av) av.textContent = fmt(avail);
    const note = document.getElementById('auNote');
    if (!note) return;
    if (!isFinite(price) || price < 1) { note.innerHTML = '<span style="color:var(--red)">请输入有效的价格</span>'; return; }
    if (!isFinite(qty) || qty < 1) { note.innerHTML = '<span style="color:var(--red)">请输入有效的数量</span>'; return; }
    if (price > A.MAX_PRICE) { note.innerHTML = '<span style="color:var(--red)">挂单价格不能超过 1T</span>'; return; }
    if (side === 'buy') {
      const total = price * qty;
      note.innerHTML = (S.coins < total ? '<span style="color:var(--red)">金币不足</span> · ' : '') +
        '支付：<b>' + fmt(total) + '</b> 金币<br><span style="font-size:11.5px">（更少，如果有更好的报价）</span>';
    } else {
      const net = Math.floor(price * (1 - A.TAX));
      note.innerHTML = (qty > (S.inventory[id] || 0) ? '<span style="color:var(--red)">背包数量不足</span> · ' : '') +
        '获得：<b>' + fmt(net) + '</b> 金币 <span style="color:var(--muted)">（' + Math.round(A.TAX * 100) + '% 税）</span><br>' +
        '<span style="font-size:11.5px">（更多，如果有更好的报价）</span>';
    }
  }

  function auctionModalStep(kind, val) {
    if (!auModal) return;
    const id = auModal.item, side = auModal.side;
    const r = A.rangeOf(id);
    const priceInp = document.getElementById('auPrice');
    const qtyInp = document.getElementById('auQty');
    if (!priceInp || !qtyInp) return;
    if (kind === 'price') {
      let p = A.parsePrice(priceInp.value);
      if (!isFinite(p)) p = side === 'buy' ? A.bestAsk(S, id) : A.bestBid(S, id);
      if (val === 'min') p = r.low;
      else if (val === 'high') p = r.high;
      else if (val === 'inc') p = p + r.tick;
      else p = p - r.tick;
      /* 对齐到价格增量 */
      p = Math.max(r.tick, Math.min(A.MAX_PRICE, Math.round(p / r.tick) * r.tick));
      priceInp.value = p;
    } else {
      let q = Math.floor(Number(qtyInp.value));
      if (!isFinite(q) || q < 1) q = 1;
      const price = A.parsePrice(priceInp.value);
      const avail = (isFinite(price) && price > 0) ? A.availableAt(S, id, side, price) : 0;
      const have = side === 'sell' ? (S.inventory[id] || 0) : avail;
      if (val === 'one') q = 1;
      else if (val === 'inc') q = q + 1;
      else if (val === 'dec') q = Math.max(1, q - 1);
      else q = Math.max(1, have);
      q = Math.max(1, Math.min(q, side === 'sell' ? Math.max(1, have) : 999999999));
      qtyInp.value = q;
    }
    auctionModalRefresh();
  }

  function auctionConfirm() {
    if (!auModal) return;
    const id = auModal.item, side = auModal.side;
    const priceInp = document.getElementById('auPrice');
    const qtyInp = document.getElementById('auQty');
    const price = A.parsePrice(priceInp ? priceInp.value : '');
    const qty = Math.floor(Number(qtyInp ? qtyInp.value : 1));
    const res = side === 'buy' ? A.placeBuy(S, id, price, qty) : A.placeSell(S, id, price, qty);
    if (res.error) { showToast(res.error); return; }
    const nm = itemName(id);
    if (side === 'buy') {
      let msg = '发布购买订单：' + nm;
      if (res.filled > 0) msg += '，立即成交 ' + fmt(res.filled) + ' 个（花费 ' + fmt(res.spent) + ' 金币）';
      if (res.resting > 0) msg += '，剩余 ' + fmt(res.resting) + ' 个以 ' + fmt(price) + ' 金币 / 个挂单托管（托管 ' + fmt(price * res.resting) + ' 金币）';
      logClient(msg + '。');
    } else {
      let msg = '发布出售订单：' + nm;
      if (res.filled > 0) msg += '，立即成交 ' + fmt(res.filled) + ' 个（成交额 ' + fmt(res.gross) + '，税 ' + fmt(res.tax) + '，到手 ' + fmt(res.net) + ' 金币）';
      if (res.resting > 0) msg += '，剩余 ' + fmt(res.resting) + ' 个以 ' + fmt(price) + ' 金币 / 个挂单';
      logClient(msg + '。');
    }
    auModal = null;
    closeModal();
    renderAll();
  }

  function refreshAuction() {
    if (!A) return;
    const res = A.refresh(S);
    (res.fills || []).forEach(f => {
      if (f.side === 'buy') logClient('拍卖行成交：买入 ' + itemName(f.item) + ' ×' + fmt(f.qty) + '，花费 ' + fmt(f.gross) + ' 金币');
      else logClient('拍卖行成交：卖出 ' + itemName(f.item) + ' ×' + fmt(f.qty) + '，成交额 ' + fmt(f.gross) + '，税 ' + fmt(f.tax) + '，到手 ' + fmt(f.net) + ' 金币');
    });
    if (!res.fills.length) logClient('已刷新拍卖行（第 ' + res.tick + ' 次刷新）');
    renderAll();
  }

  function auctionTipHtml(id) {
    const it = D.items[id];
    if (!it) return '';
    const r = A.rangeOf(id);
    const qty = S.inventory[id] || 0;
    let h = '<div class="au-tip-h">' + esc(it.name) + '</div>' +
      '<div class="au-tip-row">数量：<b>' + fmt(qty) + '</b></div>' +
      '<div class="au-tip-row">商人价格：<b>' + fmt(it.value) + '</b></div>' +
      '<div class="au-tip-row">市场价格：<b>' + fmt(r.mv) + '</b></div>';
    if (it.desc) h += '<div class="au-tip-row">' + esc(it.desc) + '</div>';
    if (it.slot) {
      const sl = D.slots.find(x => x.id === it.slot);
      h += '<div class="au-tip-row">部位：<b>' + esc(sl ? (sl.key ? A.slotName(sl.key) : sl.name) : it.slot) + '</b> · 档位：T' + ((it.tier || 0) + 1) + '</div>';
    }
    return h;
  }
  function showAuctionTip(e) {
    const tip = $('auctionTip');
    if (!tip) return;
    const cell = e.target && e.target.closest ? e.target.closest('[data-au-item]') : null;
    if (!cell) { hideAuctionTip(); return; }
    tip.innerHTML = auctionTipHtml(cell.dataset.auItem);
    tip.classList.remove('hidden');
    moveAuctionTip(e);
  }
  function moveAuctionTip(e) {
    const tip = $('auctionTip');
    if (!tip || tip.classList.contains('hidden')) return;
    const w = (typeof window !== 'undefined' && window.innerWidth) || 1200;
    const hgt = (typeof window !== 'undefined' && window.innerHeight) || 800;
    let x = (e.clientX || 0) + 16, y = (e.clientY || 0) + 16;
    if (x + 290 > w) x = Math.max(4, (e.clientX || 0) - 300);
    if (y + 160 > hgt) y = Math.max(8, (e.clientY || 0) - 160);
    tip.style.left = x + 'px';
    tip.style.top = y + 'px';
  }
  function hideAuctionTip() { const tip = $('auctionTip'); if (tip) tip.classList.add('hidden'); }

  /* ------------------------------------------------------------------
   * 渲染入口
   * ------------------------------------------------------------------ */
  function signature() {
    return JSON.stringify({
      q: S.queue.map(q => q.id + ':' + q.remaining),
      cur: S.cur ? S.cur.actionId : null,
      inv: S.inventory,
      eq: S.equipment,
      mode: S.mode,
      tab: rightTab,
      page: centerPage,
      chat: chatTab,
      skill: selectedSkill,
      buffs: S.buffs.map(b => b.item + ':' + Math.ceil((b.until - Date.now()) / 60000)),
      logLen: S.log.length,
      chatLen: CHAT_CHANNELS.map(c => ((S.chat && S.chat[c]) || []).length).join(','),
      levelSig: Object.keys(S.skills).map(k => E.lvl(S, k)).join(','),
      coins: S.coins,
      au: auctionTab + '/' + auctionView + '/' + (auctionItem || '') + '/' + auctionCat + '/' + auctionSlot + '/' +
        auctionQuery + '/' + (auctionShowAll ? 1 : 0) + '/' +
        (S.auction ? (S.auction.tick + ':' + S.auction.orders.length) : '0'),
      stats: S.stats.kills + '/' + S.stats.deaths
    });
  }

  /* 左侧导航高亮：装备 / 技能配置页，或中间正在显示「副本」 */
  function renderSideNav() {
    const nav = $('sideNav');
    if (!nav) return;
    const noticeEl = $('pageNotice');
    const noticeOn = noticeEl && !noticeEl.classList.contains('hidden');
    const links = nav.querySelectorAll('[data-nav]');
    for (let i = 0; i < links.length; i++) {
      const n = links[i].dataset.nav;
      let on = false;
      if (n === 'equip' || n === 'skills') on = centerPage === n;
      else if (n === 'market') on = centerPage === 'auction';
      else if (n === 'dungeon') on = centerPage === 'actions' && selectedSkill === 'stamina';
      links[i].classList.toggle('active', !!on && !noticeOn);
    }
  }

  function renderAll() {
    renderTop();
    renderSideNav();
    renderSkills();
    renderActions();
    renderQueue();
    renderRight();
    renderTalent();
    renderAuction();
    renderCombat();
    renderLog();
    lastSig = signature();
  }

  function maybeRender() {
    if (signature() !== lastSig) renderAll();
  }

  /* 顶栏停止：只停止当前正在执行（排队第一）的动作，其余排队动作保留并继续 */
  function stopTop() {
    E.stopCurrent(S);
    renderAll();
  }

  /* ------------------------------------------------------------------
   * 弹窗
   * ------------------------------------------------------------------ */
  function openModal(title, bodyHtml, footHtml) {
    $('modalTitle').textContent = title;
    $('modalBody').innerHTML = bodyHtml;
    $('modalFoot').innerHTML = (footHtml || '') + '<button class="btn" data-close="1">关闭</button>';
    $('modal').classList.remove('hidden');
  }
  function closeModal() { $('modal').classList.add('hidden'); }

  function openStatsModal() {
    const gs = E.gearArmor(S);
    const rows = [
      ['生命上限', Math.round(E.maxHp(S))],
      ['攻击伤害', Math.round(E.playerDamage(S))],
      ['攻击间隔', (E.attackInterval(S) / 1000).toFixed(2) + ' 秒'],
      ['护甲', gs.armor],
      ['护甲减伤', (E.mitigation(S) * 100).toFixed(1) + '%'],
      ['闪避', (gs.eva * 100).toFixed(1) + '%'],
      ['金币', fmt(S.coins)],
      ['总等级', E.totalLevel(S)],
      ['击杀 / 死亡', S.stats.kills + ' / ' + S.stats.deaths]
    ];
    openModal('角色属性', '<div class="summary-grid" style="grid-template-columns:1fr 1fr">' +
      rows.map(r => '<div style="display:flex;justify-content:space-between;padding:4px 8px;border-bottom:1px solid rgba(96,122,190,.15)"><span style="color:var(--muted)">' + r[0] + '</span><b style="color:var(--gold)">' + r[1] + '</b></div>').join('') +
      '</div>');
  }

  /* 物品属性弹窗：在背包里点击装备条目时查看部位/档位/属性/描述 */
  function openItemInfo(id) {
    const it = D.items[id];
    if (!it) return;
    const slot = it.slot ? D.slots.find(sl => sl.id === it.slot) : null;
    const slotName = slot ? (({ finger: '戒指', trinket: '饰品' })[slot.id] || slot.name) : '';
    const qty = S.inventory[id] || 0;
    const STAT_CN = { dmg: '攻击伤害', armor: '护甲', eva: '闪避', eff: '效率', stamina: '耐力' };
    let body = '<div class="item-info" style="line-height:1.9;font-size:12.5px">';
    body += '<div style="display:flex;align-items:center;gap:10px;margin-bottom:6px">' +
      '<span class="ico" style="width:44px;height:44px;display:inline-flex;align-items:center;justify-content:center">' + itemIcon(id) + '</span>' +
      '<b>' + esc(it.name) + '</b></div>';
    if (slotName) body += '<div>部位：' + esc(slotName) + ' · 档位：T' + (it.tier + 1) + '</div>';
    body += '<div>数量：' + (qty > 0 ? fmt(qty) : '未获得') + ' · 售卖价格：<b style="color:var(--gold)">' + fmt(it.value) + ' 金币</b></div>';
    if (it.stats) {
      const parts = Object.keys(it.stats).filter(k => k !== 'proc').map(k =>
        (STAT_CN[k] || k) + ' ' + (k === 'stamina' ? it.stats[k] + '（生命 +' + it.stats[k] * 80 + '）' : it.stats[k]));
      if (it.stats.proc) parts.push('特效：' + Math.round(it.stats.proc.chance * 100) + '% 几率造成 ' + it.stats.proc.min + '~' + it.stats.proc.max + ' 伤害');
      body += '<div>属性：' + (parts.length ? parts.join(' · ') : '无') + '</div>';
    }
    if (it.desc) body += '<div style="color:var(--muted)">' + esc(it.desc) + '</div>';
    if (it.slot) body += '<div style="margin-top:8px;color:var(--muted)">点本窗底部「装备」可直接穿戴，也可在左侧「装备」页对应部位选择；本窗底部可分解、拍卖或售卖。</div>';
    if (qty < 1) body += '<div style="margin-top:6px;color:var(--muted)">尚未获得该物品，无法穿戴或售卖。</div>';
    body += '</div>';
    let foot = (it.slot && qty > 0 ? '<button class="btn gold" data-equip="' + id + '">装备</button>' : '') +
      (it.slot ? '<button class="btn ghost" data-split="' + id + '">分解</button>' : '') +
      '<button class="btn ghost" data-auction="' + id + '">拍卖</button>';
    if (qty > 0) {
      foot += '<span class="sell-box"><label for="sellQty">售卖数量</label>' +
        '<input id="sellQty" class="sell-qty" type="number" min="1" max="' + qty + '" step="1" value="1" inputmode="numeric">' +
        '</span>' +
        '<button class="btn gold" data-sell="' + id + '">售卖</button>' +
        '<button class="btn gold" data-sellall="' + id + '">全部售卖</button>';
    }
    openModal(it.name, body, foot);
  }

  function openEquipModal(slotId) {
    const eq = S.equipment[slotId];
    const slot = D.slots.find(s => s.id === slotId);
    if (!slot) return;
    if (!eq) {
      /* 空部位：列出背包里可穿戴到该部位的装备（同组：戒指1/戒指2 共用，饰品1/饰品2 共用） */
      const grp = slot.key || slot.id;
      const slotKeyOf = id => {
        const sl = D.slots.find(x => x.id === D.items[id].slot);
        return sl ? (sl.key || sl.id) : D.items[id].slot;
      };
      const avail = Object.keys(S.inventory).filter(id => S.inventory[id] > 0 && D.items[id] && D.items[id].slot && slotKeyOf(id) === grp)
        .sort((a, b) => D.items[b].tier - D.items[a].tier);
      let body = '<p style="color:var(--muted)">该部位没有装备。</p>';
      if (avail.length) {
        body += '<div class="eq-pick">' + avail.map(id =>
          '<button class="btn btn-sm" data-equip="' + id + '" data-eslot="' + slotId + '">' +
          itemIcon(id) + ' ' + esc(D.items[id].name) + ' ×' + fmt(S.inventory[id]) + '</button>').join('') + '</div>';
      } else {
        body += '<p style="color:var(--muted)">「背包」的「装备」分类里没有可穿戴到该部位的装备。</p>';
      }
      openModal(slot.name, body);
      return;
    }
    const it = D.items[eq.id];
    const body = '<div style="line-height:1.9;font-size:12.5px">' +
      '<div>名称：<b>' + esc(it.name) + (eq.enh ? ' <span style="color:var(--gold)">+' + eq.enh + '</span>' : '') + '</b></div>' +
      '<div>部位：' + esc(slot.name) + ' · 档位：T' + (it.tier + 1) + '</div>' +
      (it.stats ? '<div>属性：' + Object.keys(it.stats).filter(k => k !== 'proc').map(k => ({ dmg: '攻击伤害', armor: '护甲', eva: '闪避', eff: '效率', stamina: '耐力' }[k] || k) + ' ' + (k === 'stamina' ? it.stats[k] + '（生命 +' + it.stats[k] * 80 + '）' : it.stats[k])).join(' · ') + '</div>' : '') +
      (it.desc ? '<div style="color:var(--muted)">' + esc(it.desc) + '</div>' : '') +
      '<div style="margin-top:10px;color:var(--muted)">附魔功能暂未开放，装备强化暂不可用。</div>' +
      '</div>';
    openModal('装备详情', body,
      '<button class="btn ghost" data-unequip="' + slotId + '">卸下</button>');
    $('modalFoot').querySelector('[data-unequip]').addEventListener('click', () => {
      E.unequip(S, slotId); closeModal(); renderAll();
    });
  }

  /* ------------------------------------------------------------------
   * 离线结算
   * ------------------------------------------------------------------ */
  function showOffline(summary) {
    if (!summary) return;
    const totalXp = summary.skills.reduce((a, s) => a + (s.xp || 0), 0);
    const gains = summary.items.filter(i => i.qty > 0);
    const skillLines = summary.skills.slice(0, 12).map(s => {
      const def = D.skills.find(x => x.id === s.id);
      return '<li>' + esc(def ? def.name : s.id) + ' +' + fmt(s.xp) + ' 经验</li>';
    }).join('') || '<li>—</li>';
    const itemLines = gains
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 12)
      .map(i => '<li>' + esc(itemName(i.id)) + ' ×' + fmt(i.qty) + '</li>').join('') ||
      '<li>—</li>';
    const statLabel = '完成动作';
    const statValue = summary.actions;
    const itemMore = gains.length > 12 ? '<li style="color:var(--muted)">… 共 ' + gains.length + ' 种物品</li>' : '';
    const body = '<div style="color:var(--muted);margin-bottom:12px">离线时长 ' + fmtTime(summary.elapsed) +
      (summary.capped < summary.elapsed ? '（最多结算 24 小时）' : '') + '，结算模式：挂机动作</div>' +
      '<div style="margin-bottom:12px">共获得 <b style="color:var(--gold)">经验 +' + fmt(totalXp) + '</b>、' +
      '<b style="color:var(--teal)">物品 ' + gains.length + ' 种</b></div>' +
      '<div class="summary-grid"><div class="summary-col"><h4>金币</h4>' +
      '<div style="font-size:22px;color:var(--gold)">+' + fmt(summary.coins) + '</div></div>' +
      '<div class="summary-col"><h4>' + statLabel + '</h4><div style="font-size:22px;color:var(--blue)">' + fmt(statValue) + '</div></div></div>' +
      '<div class="summary-grid" style="margin-top:14px"><div class="summary-col"><h4>技能经验</h4><ul>' + skillLines + '</ul></div>' +
      '<div class="summary-col"><h4>物品收益</h4><ul>' + itemLines + itemMore + '</ul></div></div>';
    openModal('离线结算', body);
  }

  /* ------------------------------------------------------------------
   * 导入 / 导出 / 重置
   * ------------------------------------------------------------------ */
  function exportSave() {
    const raw = JSON.stringify(S);
    openModal('导出存档',
      '<p style="color:var(--muted);font-size:11.5px">复制下面的文本保存好，换电脑时用「导入」恢复。</p>' +
      '<textarea class="io" readonly>' + esc(raw) + '</textarea>');
    setTimeout(() => {
      const ta = $('modalBody').querySelector('textarea');
      if (ta) { ta.focus(); ta.select(); }
    }, 30);
  }

  function importSave() {
    openModal('导入存档',
      '<p style="color:var(--muted);font-size:11.5px">把之前导出的存档文本粘贴进来。</p>' +
      '<textarea class="io" placeholder="粘贴存档 JSON"></textarea>',
      '<button class="btn gold" data-doimport="1">导入并覆盖</button>');
    $('modalFoot').querySelector('[data-doimport]').addEventListener('click', () => {
      const text = $('modalBody').querySelector('textarea').value.trim();
      try {
        const obj = JSON.parse(text);
        if (!obj || !obj.skills || !obj.inventory) throw new Error('bad');
        S = obj;
        D.skills.forEach(sk => { if (!(sk.id in S.skills)) S.skills[sk.id] = 0; });
        D.slots.forEach(sl => { if (!(sl.id in S.equipment)) S.equipment[sl.id] = null; });
        S.lastTick = Date.now();
        window.MWI_SAVE = S;
        E.save(S);
        closeModal();
        renderAll();
        logClient('存档导入成功，正在重新载入…');
        setTimeout(function () { location.reload(); }, 600);
      } catch (e) {
        logClient('导入失败：不是有效的存档 JSON');
      }
    });
  }

  function confirmReset() {
    openModal('重置存档', '<p>确定要清空所有进度重新开始吗？此操作不可撤销。</p>',
      '<button class="btn danger" data-doreset="1">确认重置</button>');
    $('modalFoot').querySelector('[data-doreset]').addEventListener('click', () => {
      E.reset();
      location.reload();
    });
  }

  /* ------------------------------------------------------------------
   * 对外
   * ------------------------------------------------------------------ */
  return {
    init: init,
    renderAll: renderAll,
    maybeRender: maybeRender,
    showOffline: showOffline,
    logClient: logClient,
    selectSkill: selectSkill,
    switchRightTab: switchRightTab,
    openCenterPage: openCenterPage,
    openAuctionModal: openAuctionModal,
    auctionModalStep: auctionModalStep,
    auctionConfirm: auctionConfirm,
    refreshAuction: refreshAuction,
    renderAuction: renderAuction,
    setBagCat: setBagCat,
    itemCat: itemCat,
    BAG_CATS: BAG_CATS,
    enqueueAction: enqueueAction,
    runNow: runNow,
    stopTop: stopTop,
    openActionModal: openActionModal,
    openItemInfo: openItemInfo,
    selectTalent: selectTalent,
    talentAdd: talentAdd,
    talentRefund: talentRefund,
    refreshTalent: refreshTalent,
    renderTalent: renderTalent,
    setChatTab: setChatTab,
    sendChat: sendChat,
    renderLog: renderLog,
    getState: () => S,
    setState: st => { S = st; }
  };
})();
