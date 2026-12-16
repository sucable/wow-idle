/* 拍卖行（市场）逻辑 + 界面冒烟测试：node tools/test-auction.js */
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
global.setTimeout = function () { return 0; };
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
const A = global.MWI_AUCTION;
const UI = global.MWI_UI;

let failures = 0;
function ok(cond, msg, extra) {
  if (cond) console.log('  ✓ ' + msg);
  else { failures++; console.log('  ✗ ' + msg + (extra !== undefined ? ' -> ' + extra : '')); }
}
const html = id => (els[id] ? els[id].innerHTML : '');
const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

console.log('== 分类与子分类 ==');
ok(A.CATS.length === 8 && A.CATS.map(c => c.key).join(',') === UI.BAG_CATS.map(c => c.key).join(','), '拍卖行 8 个分类与背包分类完全一致');
ok(A.CATS.map(c => c.name).join(',') === UI.BAG_CATS.map(c => c.name).join(','), '分类名称与背包一致（含「强化物」「材料」）');
const slotTabs = A.slotTabs();
ok(slotTabs.length === 18, '装备部位子分类 18 个', slotTabs.length);
ok(slotTabs.some(s => s.key === 'finger') && slotTabs.some(s => s.key === 'trinket'), '戒指/饰品合并为一个子分类');
ok(A.itemsOf('equip', 'finger').length > 0 && A.itemsOf('equip', 'finger').every(id => D.items[id].slot === 'finger'), '按「戒指」子分类筛选正确');
ok(A.itemsOf('equip', 'finger').length < A.itemsOf('equip').length, '部位子分类比全部装备少');
for (const cat of A.CATS) {
  if (cat.key === 'equip') continue;
  const ids = A.itemsOf(cat.key);
  ok(ids.every(id => UI.itemCat(id) === cat.key), '分类 ' + cat.name + ' 内物品分类一致');
}
ok(A.itemsOf('all').length === Object.keys(D.items).length, '全部物品数量等于图鉴总数');

console.log('== 模糊查询 ==');
ok(A.fuzzyMatch('吸血鬼之牙', '吸血') && A.fuzzyMatch('吸血鬼之牙', '鬼牙') && A.fuzzyMatch('吸血鬼之牙', '血鬼牙'), '子串与子序列都能命中');
ok(!A.fuzzyMatch('吸血鬼之牙', '牙吸') && !A.fuzzyMatch('吸血鬼之牙', '魔王'), '顺序相反/无关词不命中');
ok(A.searchItems(['a'], '').length === 1, '空查询返回全部');
const q = A.searchItems(A.itemsOf('all'), '之牙');
ok(q.length > 0 && q.every(id => D.items[id].name.indexOf('之牙') >= 0), '搜索「之牙」返回名称含之牙的物品');
const q2 = A.searchItems(A.itemsOf('all'), 'd_2662');
ok(q2.indexOf('d_2662') >= 0, '搜索支持物品 ID');

console.log('== 市场价值 / 价格增量 / 可交易区间 ==');
const r = A.rangeOf('log_0');
ok(r.low <= r.mv && r.mv <= r.high, '区间包含市场价值');
ok(r.high - r.low >= r.tick * 2, '区间跨度至少 2 个价格增量');
ok((r.high - r.low) % r.tick === 0, '区间边界对齐到价格增量');
{
  const hiId = A.itemsOf('all').reduce((a, b) => (A.marketValue(b) > A.marketValue(a) ? b : a), 'log_0');
  const rh = A.rangeOf(hiId);
  ok(Math.abs(rh.tick / rh.mv - 0.004) < 0.001, '高价值物品价格增量约为市场价值的 0.4%');
}
ok(A.tickSize('log_0', 1) === A.tickSize('log_0', 0) * 5, '强化物品价格增量 ×5');
ok(A.marketValue('log_0') > D.items.log_0.value, '市场价值高于商人价格');
ok(JSON.stringify(A.searchItems(A.itemsOf('all'), '')) === JSON.stringify(A.searchItems(A.itemsOf('all'), '')), '物品列表顺序稳定');
ok(A.parsePrice('5k') === 5000 && A.parsePrice('1.2m') === 1200000 && A.parsePrice('3b') === 3000000000 && A.parsePrice('1t') === 1e12 && A.parsePrice('5w') === 50000 && A.parsePrice('2万') === 20000, '价格简写解析 5k/1.2m/3b/1t/5w/万');
ok(isNaN(A.parsePrice('abc')) && isNaN(A.parsePrice('')) && A.parsePrice('1,234') === 1234, '非法输入返回 NaN，千分位逗号可识别');

console.log('== 订单簿生成 ==');
{
  const s0 = E.newState();
  ok(A.book(s0, 'log_0') === A.book(s0, 'log_0'), '同一刷新周期内指令簿稳定');
}
{
  const s = E.newState();
  const b = A.book(s, 'log_0');
  ok(b.asks.length > 0 && b.bids.length > 0, '指令簿有卖单与买单');
  ok(b.asks.some(x => !x.out) && b.asks.some(x => x.out), '卖单含区间内与区间外（⏳）');
  ok(b.bids.some(x => !x.out) && b.bids.some(x => x.out), '买单含区间内与区间外（⏳）');
  ok(b.asks.every((x, i) => i === 0 || b.asks[i - 1].price <= x.price), '卖单按价格从低到高排列');
  ok(b.bids.every((x, i) => i === 0 || b.bids[i - 1].price >= x.price), '买单按价格从高到低排列');
  const rr = A.rangeOf('log_0');
  ok(b.asks.every(x => x.out || (x.price >= rr.low && x.price <= rr.high)), '区间内卖单价格在可交易区间内');
  ok(b.asks.every(x => !x.out || x.price > rr.high), '区间外卖单价格高于区间上限');
  ok(b.bids.every(x => !x.out || x.price < rr.low), '区间外买单价格低于区间下限');
  ok(b.asks.every(x => x.qty >= 1) && b.bids.every(x => x.qty >= 1), '每笔数量 ≥ 1');
  ok(A.bestAsk(s, 'log_0') <= A.rangeOf('log_0').high && A.bestBid(s, 'log_0') >= A.rangeOf('log_0').low, '最优买卖价位于区间内');
  const b2 = A.book(s, 'stone_0');
  ok(b2.asks.length > 0 && A.rangeOf('stone_0').tick >= 1, '低价物品价格增量最低为 1');
}

console.log('== 购买 ==');
{
  const s = E.newState();
  s.coins = 1e9;
  const id = 'log_0';
  const b = A.book(s, id);
  const best = b.asks[0];
  const take = Math.min(2, best.qty);
  const res = A.placeBuy(s, id, best.price, take);
  ok(!res.error && res.filled === take && res.resting === 0, '按最优卖价买入立即成交');
  ok((s.inventory[id] || 0) === take, '成交物品进入背包');
  ok(res.spent === take * best.price, '花费按卖单价计算');
  ok(s.coins === 1e9 - res.spent, '金币扣除等于成交额');

  const id2 = 'log_1';
  const b2 = A.book(s, id2);
  const lowPrice = Math.max(1, b2.asks[0].price - 10 * A.tickSize(id2, 0));
  const before = s.coins;
  const res2 = A.placeBuy(s, id2, lowPrice, 5);
  ok(!res2.error && res2.resting === 5 && res2.filled === 0, '限价低于卖一价：全部转为挂单');
  ok(s.coins === before - lowPrice * 5, '挂单托管金币 = 价格 × 数量');
  ok((s.auction.orders || []).length === 1 && s.auction.orders[0].side === 'buy', '挂单进入「我的挂牌」');
  const orderId = s.auction.orders[0].id;
  const c = A.cancel(s, orderId);
  ok(!c.error && s.coins === before && s.auction.orders.length === 0, '取消买单退回全部托管金币');

  const avail = A.availableAt(s, id, 'buy', best.price);
  const want = avail + 200000;
  const res3 = A.placeBuy(s, id, best.price, want);
  ok(!res3.error && res3.filled === avail && res3.resting === 200000, '数量超过该价位可卖量：部分成交、剩余挂单');
  ok(res3.order && res3.order.escrow === res3.order.price * 200000 && res3.order.remaining === 200000, '剩余挂单托管正确');
  const keepCoins = s.coins;
  s.coins = 0;
  const res4 = A.placeBuy(s, id, best.price, 1);
  ok(res4.error && res4.error.indexOf('金币不足') >= 0, '金币不足时报错');
  s.coins = keepCoins;
  const res5 = A.placeBuy(s, id, 0, 1);
  ok(res5.error, '价格非法时报错');
  const res6 = A.placeBuy(s, id, A.MAX_PRICE + 1, 1);
  ok(res6.error && res6.error.indexOf('1T') >= 0, '价格超过 1T 报错');
  const res7 = A.placeBuy(s, id, best.price, 0);
  ok(res7.error, '数量非法时报错');
}

console.log('== 刷新撮合（买单） ==');
{
  const s = E.newState();
  s.coins = 1e9;
  const id = 'log_0';
  const b = A.book(s, id);
  const best = b.asks[0];
  const res = A.placeBuy(s, id, A.rangeOf(id).high, 1000000);
  ok(res.resting > 0, '高价挂单有剩余');
  const before = s.inventory[id] || 0;
  const beforeCoins = s.coins;
  const rf = A.refresh(s);
  ok(rf.tick === 1, '刷新次数 +1');
  ok(rf.fills.length === 1 && rf.fills[0].side === 'buy', '刷新后挂单成交');
  ok((s.inventory[id] || 0) > before, '刷新成交的物品进入背包');
  ok(s.coins >= beforeCoins, '成交价优于限价时退回差价（不增加支出）');
  ok(s.auction.orders.every(o => o.remaining > 0), '已成交挂单移除/剩余保留');
}

console.log('== 出售 ==');
{
  const s = E.newState();
  s.coins = 0;
  const id = 'log_0';
  E.addItem(s, id, 100);
  const b = A.book(s, id);
  const bestBid = b.bids[0];
  const gross = bestBid.price * 1;
  const res = A.placeSell(s, id, bestBid.price, 1);
  ok(!res.error && res.filled === 1 && res.resting === 0, '按最优收购价卖出立即成交');
  ok(res.gross === gross && res.net === Math.floor(gross * 0.96) && res.tax === gross - res.net, '成交扣 4% 税');
  ok(s.coins === res.net, '到手金币 = 成交额 - 税');
  ok(s.inventory[id] === 99, '背包数量减少');
  const gross2 = bestBid.price;
  ok(Math.floor(84 * 0.96) === 80 && 84 - Math.floor(84 * 0.96) === 4, '参考示例：卖 84 → 获得 80（4% 税为 4）');

  const have = s.inventory[id];
  const res2 = A.placeSell(s, id, A.rangeOf(id).high + A.tickSize(id, 0), 10);
  ok(!res2.error && res2.resting === 10, '高于最高收购价的卖单进入挂单');
  ok(s.inventory[id] === have - 10, '挂单出售物品从背包扣除');
  const orderId = s.auction.orders[0].id;
  const c = A.cancel(s, orderId);
  ok(!c.error && s.inventory[id] === have, '取消卖单退回物品');

  const res3 = A.placeSell(s, id, bestBid.price, have + 50);
  ok(res3.error && res3.error.indexOf('背包数量不足') >= 0, '背包数量不足时报错');
  const res4 = A.placeSell(s, id, 0, 1);
  ok(res4.error, '卖单价格非法报错');

  /* 价格高于区间上限的卖单：无法当下成交，挂单后被刷新保留，取消可退回 */
  E.addItem(s, id, 5);
  const have2 = s.inventory[id];
  const highOut = A.rangeOf(id).high + A.tickSize(id, 0);
  const sellRes = A.placeSell(s, id, highOut, 3);
  ok(!sellRes.error && sellRes.resting === 3 && sellRes.filled === 0, '高于区间上限的卖单先挂单');
  ok(s.inventory[id] === have2 - 3, '高价挂单同样先扣背包物品');
  A.refresh(s);
  ok(s.auction.orders.some(o => o.side === 'sell' && o.item === id && o.remaining === 3), '刷新后卖单仍挂在「我的挂牌」');
  const cc = A.cancel(s, s.auction.orders[0].id);
  ok(!cc.error && s.inventory[id] === have2, '取消刷新后的卖单退回物品');
}

console.log('== 刷新重生成指令簿 ==');
{
  const s = E.newState();
  const b1 = A.book(s, 'log_0');
  const a1 = b1.asks[0].qty;
  A.refresh(s);
  const b2 = A.book(s, 'log_0');
  ok(b1 !== b2, '刷新后指令簿重新生成');
  ok(A.stateOf(s).tick === 1, '刷新次数记录在存档里');
}

console.log('== 3 界面（假 DOM） ==');
const s = E.newState();
s.coins = 1e9;
E.addItem(s, 'w_thunderfury', 1);
UI.init(s);
{
  UI.openCenterPage('auction');
  ok(!els.auctionPage.classList.contains('hidden'), '点击拍卖行显示拍卖行页（不再是未开放提示）');
  ok(html('auctionCats').indexOf('data-au-cat="equip"') >= 0 && html('auctionCats').indexOf('强化物') >= 0 && html('auctionCats').indexOf('材料') >= 0, '拍卖行有 8 个分类标签（与背包一致）');
  ok(html('auctionBody').indexOf('data-au-item="log_0"') >= 0, '商品列表默认显示全部物品图标墙');
  ok(html('auctionBody').indexOf('au-cell') >= 0, '图标墙带物品格子');
  ok(indexHtml.indexOf('id="auctionSearch"') >= 0 && indexHtml.indexOf('物品搜索') >= 0, 'index.html 有物品搜索框');
  ok(indexHtml.indexOf('id="auctionPage"') >= 0 && indexHtml.indexOf('js/auction.js') >= 0, 'index.html 已引入拍卖行页与 auction.js');
}
{
  UI.openAuctionModal('buy', 'log_0');
  ok(els.modalTitle.textContent.indexOf('立即购买') >= 0, '购买弹窗标题');
  ok(html('modalBody').indexOf('可交易区间') >= 0 && html('modalBody').indexOf('id="auPrice"') >= 0 && html('modalBody').indexOf('id="auQty"') >= 0, '购买弹窗含区间/价格/数量输入');
  ok(html('modalBody').indexOf('data-au-price="min"') >= 0 && html('modalBody').indexOf('data-au-price="high"') >= 0 && html('modalBody').indexOf('data-au-price="inc"') >= 0 && html('modalBody').indexOf('data-au-price="dec"') >= 0, '弹窗含 最低/-/+/最高');
  ok(html('modalBody').indexOf('data-au-qty="max"') >= 0 && html('modalBody').indexOf('此价格可用') >= 0, '弹窗含 数量/全部/此价格可用');
  ok(html('modalBody').indexOf('发布购买订单') >= 0, '弹窗含 发布购买订单 按钮');
  els.auPrice.value = '100';
  els.auQty.value = '1';
  UI.auctionModalStep('price', 'min');
  const rr = A.rangeOf('log_0');
  ok(Number(els.auPrice.value) === rr.low, '「最低」按钮设为可交易区间下限');
  UI.auctionModalStep('price', 'high');
  ok(Number(els.auPrice.value) === rr.high, '「最高」按钮设为可交易区间上限');
  UI.auctionModalStep('price', 'dec');
  ok(Number(els.auPrice.value) === rr.high - rr.tick, '「-」减去一个价格增量');
  UI.auctionModalStep('price', 'inc');
  ok(Number(els.auPrice.value) === rr.high, '「+」加上一个价格增量');
  els.auPrice.value = '1.2m';
  UI.auctionModalStep('price', 'inc');
  ok(Number(els.auPrice.value) > 1200000, '简写价格 + 增量后可继续调价');
  UI.auctionModalStep('price', 'min');
  UI.auctionModalStep('qty', 'one');
  ok(Number(els.auQty.value) === 1, '「1」按钮设数量为 1');
  UI.auctionModalStep('qty', 'inc');
  ok(Number(els.auQty.value) === 2, '「+」数量 +1');
  UI.auctionModalStep('qty', 'dec');
  ok(Number(els.auQty.value) === 1, '「-」数量 -1');
  UI.auctionModalStep('qty', 'max');
  ok(Number(els.auQty.value) >= 1, '「全部」设为可用数量');
  ok(els.auNote && els.auNote.innerHTML.indexOf('支付：') >= 0, '支付提示存在');
}
{
  UI.openAuctionModal('sell', 'w_thunderfury');
  ok(els.modalTitle.textContent.indexOf('立即出售') >= 0, '出售弹窗标题');
  ok(html('modalBody').indexOf('发布出售订单') >= 0, '弹窗含 发布出售订单 按钮');
  els.auPrice.value = '10';
  els.auQty.value = '1';
  UI.auctionModalStep('price', 'min');
  ok(Number(els.auPrice.value) === A.rangeOf('w_thunderfury').low, '出售弹窗同样有价格区间');
  ok(typeof UI.auctionModalStep === 'function' && typeof UI.auctionConfirm === 'function', '界面导出拍卖测试接口');
}
{
  /* 通过界面发布一笔卖单并取消 */
  const s2 = E.newState();
  s2.coins = 1e9;
  E.addItem(s2, 'log_0', 10);
  UI.init(s2);
  UI.openCenterPage('auction');
  UI.openAuctionModal('sell', 'log_0');
  els.auPrice.value = '';
  els.auQty.value = '1';
  UI.auctionModalStep('price', 'min');
  const p = Number(els.auPrice.value);
  ok(p === A.rangeOf('log_0').low, 'invalid输入也能回落到区间下限');
  els.auPrice.value = String(A.rangeOf('log_0').high + A.tickSize('log_0', 0));
  els.auQty.value = '2';
  UI.auctionConfirm();
  ok((s2.auction.orders || []).length === 1 && s2.auction.orders[0].side === 'sell' && s2.auction.orders[0].remaining === 2, '界面发布卖单成功并进入我的挂牌');
  ok(s2.inventory.log_0 === 8, '挂单后背包扣 2 个');
}
{
  /* 我的挂牌页渲染 */
  const s3 = E.newState();
  s3.coins = 1e9;
  UI.init(s3);
  UI.openCenterPage('auction');
  UI.openAuctionModal('buy', 'log_0');
  els.auPrice.value = String(A.rangeOf('log_0').low);
  els.auQty.value = '1';
  UI.auctionConfirm();
  ok((s3.auction.orders || []).length === 1, '买入挂单成功');
}

console.log(failures ? '\n❌ 失败 ' + failures + ' 项' : '\n✅ 全部通过');
process.exit(failures ? 1 : 0);
