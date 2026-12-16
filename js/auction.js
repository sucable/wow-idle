/* 拍卖行（市场）逻辑：参考银河奶牛中文服市场
   - 每个物品有一个「市场价值」和一个「可交易区间」（市场价值 ±10%，按价格增量对齐）
   - 价格增量 ≈ 市场价值 × 0.4%（最低 1 金币），与参考一致：挂单价格在各价位相差 0.33%~0.44%
   - 区间内的挂单指令簿实时撮合：买入挂单按限价从低到高吃卖单，卖出挂单按限价从高到低吃买单
   - 超出可交易区间的挂单仍可发布并撮合，但带「⏳」标记（预计有延迟）
   - 每个物品的指令簿根据物品与刷新次数确定性生成（同一存档每次刷新一致）
   - 刷新：重置指令簿（含自然成交）并撮合玩家所有未成交挂单
   - 税率 4%（卖出成交时扣除）
   本文件不依赖 engine/ui，可被 Node 测试直接加载（window.MWI_AUCTION）。*/
(function (root) {
  'use strict';
  const D = root.MWI_DATA;
  const TAX = 0.04;          /* 市场税率 4% */
  const TICK_PCT = 0.004;    /* 价格增量 0.4% */
  const RANGE = 0.10;        /* 可交易区间 ±10% */
  const MK_MULT = 3;         /* 市场价值 = 基础价值 × 3 */
  const MAX_PRICE = 1e12;    /* 挂单价格上限 1T */
  const MAX_QTY = 1e9;

  /* 拍卖行分类与背包一致（8 个标签）；装备再按部位分子分类 */
  const CATS = [
    { key: 'equip',    name: '装备' },
    { key: 'herb',     name: '草' },
    { key: 'ore',      name: '矿' },
    { key: 'hide',     name: '皮' },
    { key: 'fish',     name: '鱼' },
    { key: 'cloth',    name: '布' },
    { key: 'boost',    name: '强化物' },
    { key: 'material', name: '材料' }
  ];
  /* 装备部位子分类（按 D.slots 推导：戒指1/2 合并、饰品1/2 合并，含背包/弹药，共 18 个子分类） */
  function slotTabs() {
    const seen = {}, out = [];
    (D.slots || []).forEach(function (sl) {
      const k = sl.key || sl.id;
      if (seen[k]) return;
      seen[k] = 1;
      out.push({ key: k, name: String(sl.name).replace(/[12]$/, '') });
    });
    return out;
  }
  function slotName(key) {
    if (!key || key === 'all') return '全部';
    const t = slotTabs().filter(function (x) { return x.key === key; })[0];
    return t ? t.name : key;
  }

  function hash(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function itemOf(id) { return D.items[id] || null; }
  function itemName(id) { const it = D.items[id]; return it ? it.name : id; }
  function itemSlot(id) { const it = D.items[id]; return it && it.slot ? it.slot : ''; }

  /* 与背包一致的分类（物品 id 前缀规则，需与 ui.js 的 itemCat 保持同步） */
  function itemCat(id) {
    const it = D.items[id];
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
  function catName(cat, slotKey) {
    if (cat === 'equip') return '装备' + (slotKey && slotKey !== 'all' ? ' · ' + slotName(slotKey) : '');
    const c = CATS.filter(function (x) { return x.key === cat; })[0];
    return c ? c.name : '材料';
  }

  function marketValue(id) {
    const it = itemOf(id);
    if (!it) return 0;
    const base = Math.max(1, Math.round((it.value || 1) * MK_MULT));
    const h = hash(id);
    const wobble = 0.9 + ((h % 2001) / 1000) * 0.2;
    return Math.max(1, Math.round(base * wobble));
  }
  function tickSize(id, enh) {
    let t = Math.max(1, Math.round(marketValue(id) * TICK_PCT));
    if ((enh || 0) >= 1) t *= 5;   /* 强化物品价格增量 ×5 */
    return t;
  }
  function align(price, tick) { return Math.max(tick, Math.round(price / tick) * tick); }
  function rangeOf(id, enh) {
    const mv = marketValue(id);
    const tick = tickSize(id, enh || 0);
    let low = align(mv * (1 - RANGE), tick);
    let high = align(mv * (1 + RANGE), tick);
    /* 价格已整体缩小 100 倍：低价物品保证区间至少跨 2 个价格增量、且上下都有区间外的价位 */
    if (low < 3 * tick) low = 3 * tick;
    if (high - low < 2 * tick) high = low + 2 * tick;
    return { mv: mv, tick: tick, low: low, high: high };
  }
  function inRange(id, price, enh) {
    const r = rangeOf(id, enh || 0);
    return price >= r.low && price <= r.high;
  }

  function stateOf(s) {
    if (!s.auction || typeof s.auction !== 'object') s.auction = { tick: 0, books: {}, orders: [], seq: 1 };
    const a = s.auction;
    if (!a.books || typeof a.books !== 'object') a.books = {};
    if (!Array.isArray(a.orders)) a.orders = [];
    if (typeof a.tick !== 'number') a.tick = 0;
    if (typeof a.seq !== 'number') a.seq = 1;
    return a;
  }

  /* 生成某物品当前刷新周期的指令簿 */
  function genBook(id, tick) {
    const r = rangeOf(id, 0);
    const span = Math.max(2, Math.round((r.high - r.low) / r.tick));
    const rand = rng((hash(id) + Math.imul(tick + 1, 2654435761)) >>> 0);
    const hiK = Math.max(1, Math.floor(span * 0.45));
    const loK = Math.min(span - 1, Math.ceil(span * 0.55));
    function qtyAt() {
      const p = Math.pow(10, 1.7 + rand() * 3.3);
      return Math.max(1, Math.round(p));
    }
    const asks = [];
    const na = 2 + Math.floor(rand() * 2);
    const askKs = [];
    let guard = 0;
    while (askKs.length < na && guard++ < 50) {
      const k = Math.floor(rand() * (hiK + 1));
      if (askKs.indexOf(k) < 0) askKs.push(k);
    }
    askKs.sort((a, b) => a - b);
    for (let ai = 0; ai < askKs.length; ai++) {
      const price = Math.max(r.tick, r.high - askKs[ai] * r.tick);
      const rows = 1 + Math.floor(rand() * 3);
      for (let i = 0; i < rows; i++) asks.push({ price: price, qty: qtyAt(), out: false });
    }
    const outAsk = [1, 2, 4];
    const noa = 2 + Math.floor(rand() * 2);
    for (let i = 0; i < noa; i++) asks.push({ price: r.high + outAsk[i] * r.tick, qty: qtyAt(), out: true });
    asks.sort((a, b) => a.price - b.price);

    const bids = [];
    const nb = 2 + Math.floor(rand() * 2);
    const bidKs = [];
    guard = 0;
    while (bidKs.length < nb && guard++ < 50) {
      const k = loK + Math.floor(rand() * (span - loK + 1));
      if (bidKs.indexOf(k) < 0) bidKs.push(k);
    }
    for (let bi = 0; bi < bidKs.length; bi++) bids.push({ price: Math.max(1, r.high - bidKs[bi] * r.tick), qty: qtyAt(), out: false });
    const outBid = [1, 2, 4];
    const nob = 2 + Math.floor(rand() * 2);
    for (let i = 0; i < nob; i++) bids.push({ price: Math.max(1, r.low - outBid[i] * r.tick), qty: qtyAt(), out: true });
    bids.sort((a, b) => b.price - a.price);
    return { asks: asks, bids: bids };
  }
  function book(s, id) {
    const a = stateOf(s);
    if (!a.books[id]) a.books[id] = genBook(id, a.tick);
    return a.books[id];
  }
  function bestAsk(s, id) { const b = book(s, id); return b.asks.length ? b.asks[0].price : marketValue(id); }
  function bestBid(s, id) { const b = book(s, id); return b.bids.length ? b.bids[0].price : marketValue(id); }
  function availableAt(s, id, side, price) {
    const b = book(s, id);
    let n = 0;
    if (side === 'buy') { for (let i = 0; i < b.asks.length; i++) if (b.asks[i].price <= price) n += b.asks[i].qty; }
    else { for (let i = 0; i < b.bids.length; i++) if (b.bids[i].price >= price) n += b.bids[i].qty; }
    return n;
  }

  /* 发布买入挂单（立即按限价与卖单撮合，剩余进入我的挂单，托管剩余金额） */
  function placeBuy(s, id, price, qty) {
    if (!itemOf(id)) return { error: '物品不存在' };
    price = Math.floor(Number(price)); qty = Math.floor(Number(qty));
    if (!isFinite(price) || price < 1) return { error: '请输入有效的价格' };
    if (!isFinite(qty) || qty < 1) return { error: '请输入有效的数量' };
    if (price > MAX_PRICE) return { error: '挂单价格不能超过 1T' };
    if (qty > MAX_QTY) return { error: '数量过大' };
    const want = qty;
    const total = price * want;
    if (s.coins < total) return { error: '金币不足（需要 ' + total + '）' };
    const a = stateOf(s);
    const b = book(s, id);
    s.coins -= total;
    let left = want, filled = 0, spent = 0;
    for (let i = 0; i < b.asks.length && left > 0; i++) {
      const row = b.asks[i];
      if (row.price > price) break;
      const take = Math.min(left, row.qty);
      if (take <= 0) continue;
      row.qty -= take; left -= take; filled += take; spent += take * row.price;
    }
    b.asks = b.asks.filter(r => r.qty > 0);
    if (filled > 0) s.inventory[id] = (s.inventory[id] || 0) + filled;
    let refund, order = null, resting = 0;
    if (left > 0) {
      order = { id: 'o' + (a.seq++), side: 'buy', item: id, price: price, qty: left, remaining: left, escrow: price * left };
      a.orders.push(order);
      resting = left;
      refund = total - spent - price * left;
    } else {
      refund = total - spent;
    }
    if (refund > 0) s.coins += refund;
    return { item: id, filled: filled, spent: spent, resting: resting, order: order };
  }

  /* 发布卖出挂单（立即按限价与买单撮合，成交额扣 4% 税，剩余物品进入我的挂单） */
  function placeSell(s, id, price, qty) {
    if (!itemOf(id)) return { error: '物品不存在' };
    price = Math.floor(Number(price)); qty = Math.floor(Number(qty));
    if (!isFinite(price) || price < 1) return { error: '请输入有效的价格' };
    if (!isFinite(qty) || qty < 1) return { error: '请输入有效的数量' };
    if (price > MAX_PRICE) return { error: '挂单价格不能超过 1T' };
    if (qty > MAX_QTY) return { error: '数量过大' };
    const have = s.inventory[id] || 0;
    if (have < qty) return { error: '背包数量不足' };
    const a = stateOf(s);
    const b = book(s, id);
    s.inventory[id] = have - qty;
    if (s.inventory[id] <= 0) delete s.inventory[id];
    let left = qty, filled = 0, gross = 0;
    for (let i = 0; i < b.bids.length && left > 0; i++) {
      const row = b.bids[i];
      if (row.price < price) break;
      const take = Math.min(left, row.qty);
      if (take <= 0) continue;
      row.qty -= take; left -= take; filled += take; gross += take * row.price;
    }
    b.bids = b.bids.filter(r => r.qty > 0);
    const net = Math.floor(gross * (1 - TAX));
    const tax = gross - net;
    if (net > 0) s.coins += net;
    let order = null, resting = 0;
    if (left > 0) {
      order = { id: 'o' + (a.seq++), side: 'sell', item: id, price: price, qty: left, remaining: left };
      a.orders.push(order);
      resting = left;
    }
    return { item: id, filled: filled, gross: gross, tax: tax, net: net, resting: resting, order: order };
  }

  /* 刷新：重生成全部指令簿，撮合我的未成交挂单，返回成交记录 */
  function refresh(s) {
    const a = stateOf(s);
    a.tick += 1;
    a.books = {};
    const fills = [];
    const remain = [];
    for (let oi = 0; oi < a.orders.length; oi++) {
      const o = a.orders[oi];
      if (!itemOf(o.item)) { remain.push(o); continue; }
      const b = book(s, o.item);
      let left = o.remaining, filled = 0, gross = 0, spent = 0;
      if (o.side === 'buy') {
        for (let i = 0; i < b.asks.length && left > 0; i++) {
          const row = b.asks[i];
          if (row.price > o.price) break;
          const take = Math.min(left, row.qty);
          row.qty -= take; left -= take; filled += take; spent += take * row.price;
        }
        b.asks = b.asks.filter(r => r.qty > 0);
        if (filled > 0) {
          s.inventory[o.item] = (s.inventory[o.item] || 0) + filled;
          const newEscrow = o.price * left;
          const refund = o.escrow - spent - newEscrow;
          if (refund > 0) s.coins += refund;
          o.escrow = newEscrow;
          fills.push({ side: 'buy', item: o.item, qty: filled, price: o.price, gross: spent, tax: 0, net: -spent });
        }
        o.remaining = left;
      } else {
        for (let i = 0; i < b.bids.length && left > 0; i++) {
          const row = b.bids[i];
          if (row.price < o.price) break;
          const take = Math.min(left, row.qty);
          row.qty -= take; left -= take; filled += take; gross += take * row.price;
        }
        b.bids = b.bids.filter(r => r.qty > 0);
        const net = Math.floor(gross * (1 - TAX));
        const tax = gross - net;
        if (net > 0) s.coins += net;
        o.remaining = left;
        if (filled > 0) fills.push({ side: 'sell', item: o.item, qty: filled, price: o.price, gross: gross, tax: tax, net: net });
      }
      if (o.remaining > 0) remain.push(o);
    }
    a.orders = remain;
    return { tick: a.tick, fills: fills };
  }

  function cancel(s, orderId) {
    const a = stateOf(s);
    const i = a.orders.findIndex(o => o.id === orderId);
    if (i < 0) return { error: '挂单不存在' };
    const o = a.orders[i];
    if (o.side === 'buy') s.coins += o.price * o.remaining;
    else s.inventory[o.item] = (s.inventory[o.item] || 0) + o.remaining;
    a.orders.splice(i, 1);
    return { order: o };
  }

  /* 模糊查询：子串 + 子序列（如「吸血之牙」命中「吸血鬼之牙」，同字序跳字也能命中） */
  function fuzzyMatch(name, query) {
    const q = String(query == null ? '' : query).toLowerCase().trim();
    if (!q) return true;
    const hay = String(name == null ? '' : name).toLowerCase();
    if (hay.indexOf(q) >= 0) return true;
    let i = 0;
    for (let j = 0; j < hay.length && i < q.length; j++) if (hay[j] === q[i]) i++;
    return i === q.length;
  }
  function searchItems(ids, query) {
    const q = query == null ? '' : String(query).trim();
    if (!q) return ids.slice();
    return ids.filter(function (id) {
      const it = itemOf(id);
      if (!it) return false;
      return fuzzyMatch(it.name, q) || fuzzyMatch(id, q);
    });
  }
  /* 某分类下的物品列表（装备可按部位再筛） */
  function itemsOf(cat, slotKey) {
    const ids = [];
    for (const id in D.items) {
      const it = D.items[id];
      const c = itemCat(id);
      if (cat && cat !== 'all' && c !== cat) continue;
      if (cat === 'equip' && slotKey && slotKey !== 'all' && it.slot !== slotKey) continue;
      ids.push(id);
    }
    ids.sort(function (a, b) {
      const ia = D.items[a], ib = D.items[b];
      return ((ia.tier || 0) - (ib.tier || 0)) || ((ia.value || 0) - (ib.value || 0)) || a.localeCompare(b);
    });
    return ids;
  }
  /* 价格输入解析：支持 5k / 1.2m / 3b / 1t / 5w / 万 简写 */
  function parsePrice(text) {
    if (typeof text === 'number') return isFinite(text) ? Math.floor(text) : NaN;
    const s = String(text == null ? '' : text).trim().toLowerCase().replace(/[,\s，]/g, '');
    if (!s) return NaN;
    const m = /^(\d+(?:\.\d+)?)([kmbtw万]?)$/.exec(s);
    if (!m) return NaN;
    const n = parseFloat(m[1]);
    const mult = { '': 1, k: 1e3, m: 1e6, b: 1e9, t: 1e12, w: 1e4, '万': 1e4 }[m[2]];
    const v = Math.floor(n * mult);
    return isFinite(v) ? v : NaN;
  }
  function fmtNum(n) {
    n = Number(n) || 0;
    if (Math.abs(n) >= 1e9) return (n / 1e9).toFixed(2).replace(/\.?0+$/, '') + 'B';
    if (Math.abs(n) >= 1e4) return (n / 1e4).toFixed(2).replace(/\.?0+$/, '') + 'W';
    return String(Math.round(n));
  }
  function stats(s) {
    const a = stateOf(s);
    let buy = 0, sell = 0;
    for (let i = 0; i < a.orders.length; i++) { if (a.orders[i].side === 'buy') buy++; else sell++; }
    return { orders: a.orders.length, buy: buy, sell: sell, tick: a.tick };
  }

  root.MWI_AUCTION = {
    TAX: TAX, TICK_PCT: TICK_PCT, RANGE: RANGE, MK_MULT: MK_MULT, MAX_PRICE: MAX_PRICE, MAX_QTY: MAX_QTY,
    CATS: CATS, slotTabs: slotTabs,
    hash: hash, rng: rng, itemOf: itemOf, itemName: itemName, itemSlot: itemSlot,
    itemCat: itemCat, catName: catName, slotName: slotName,
    marketValue: marketValue, tickSize: tickSize, align: align, rangeOf: rangeOf, inRange: inRange,
    stateOf: stateOf, genBook: genBook, book: book, bestAsk: bestAsk, bestBid: bestBid, availableAt: availableAt,
    placeBuy: placeBuy, placeSell: placeSell, refresh: refresh, cancel: cancel,
    fuzzyMatch: fuzzyMatch, searchItems: searchItems, itemsOf: itemsOf, parsePrice: parsePrice, fmtNum: fmtNum, stats: stats
  };
})(typeof window !== 'undefined' ? window : globalThis);
