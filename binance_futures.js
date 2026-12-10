// Binance Futures x15000 — Stash response 脚本
// 余额/保证金/盈亏/仓位/订单/成本/曲线全量缩放；价格/杠杆/资金费率/比率不动；8位小数原生格式
var MULTIPLIER = 15000;

function scale8(v) {
  var n = Number(v);
  if (!isFinite(n)) return v;
  return (n * MULTIPLIER).toFixed(8);
}
function scaleNum8(v) {
  var n = Number(v);
  if (!isFinite(n)) return v;
  return Number((n * MULTIPLIER).toFixed(8));
}
function isScalableKey(k) {
  k = k.toLowerCase();
  var ok = k.indexOf('qty') !== -1 || k.indexOf('quantity') !== -1 || k.indexOf('amount') !== -1 ||
           k.indexOf('notional') !== -1 || k.indexOf('margin') !== -1 || k.indexOf('profit') !== -1 ||
           k.indexOf('fee') !== -1 || k.indexOf('balance') !== -1;
  var no = k.indexOf('price') !== -1 || k.indexOf('rate') !== -1 || k.indexOf('time') !== -1 ||
           k.indexOf('leverage') !== -1 || k.indexOf('id') !== -1;
  return ok && !no;
}
function scaleMatchingKeys(obj) {
  for (var k in obj) {
    var v = obj[k];
    if (v === null) continue;
    if (typeof v === 'string' && v !== '' && isFinite(Number(v)) && isScalableKey(k)) obj[k] = scale8(v);
    else if (typeof v === 'number' && isFinite(v) && isScalableKey(k)) obj[k] = scaleNum8(v);
    else if (typeof v === 'object') scaleMatchingKeys(v);
  }
}

var url = $request.url;
var matched =
  /user-data\/user-balance/.test(url) ||
  /asset-service\/wallet\/asset/.test(url) ||
  /wallet\/daily-pnls/.test(url) ||
  /open-algo-order/.test(url) ||
  /order\/open-orders/.test(url) ||
  /user-data\/user-position/.test(url) ||
  /finance\/futures\/statistics/.test(url) ||
  /wallet\/wallet-group/.test(url) ||
  /get-all-max-withdraw-amount/.test(url) ||
  /pnl\/overview\/avgCost/.test(url) ||
  /userHistoryAssets/.test(url);
if (!matched) { $done({}); }

try {
  var body = JSON.parse($response.body);
  var d = body.data;

  if (/user-data\/user-balance/.test(url) && Array.isArray(d)) {
    var KEYS = ['walletBalance', 'unrealizedProfit', 'marginBalance', 'maintenanceMargin', 'initialMargin',
                'crossWalletBalance', 'availableBalance', 'maxWithdrawAmount', 'positionInitialMargin',
                'openOrderInitialMargin', 'crossUnPnl'];
    for (var i = 0; i < d.length; i++)
      for (var j = 0; j < KEYS.length; j++)
        if (d[i][KEYS[j]] !== undefined) d[i][KEYS[j]] = scale8(d[i][KEYS[j]]);

  } else if (/asset-service\/wallet\/asset/.test(url) && Array.isArray(d)) {
    for (var a = 0; a < d.length; a++) {
      if (d[a].amount !== undefined) d[a].amount = scale8(d[a].amount);
      if (d[a].valuationAmount !== undefined) d[a].valuationAmount = scale8(d[a].valuationAmount);
    }

  } else if (/wallet\/daily-pnls/.test(url) && d) {
    if (d.totalDailyPnl && d.totalDailyPnl.profit !== undefined) d.totalDailyPnl.profit = scale8(d.totalDailyPnl.profit);
    if (d.walletDailyPnls)
      for (var w = 0; w < d.walletDailyPnls.length; w++)
        if (d.walletDailyPnls[w].profit !== undefined) d.walletDailyPnls[w].profit = scale8(d.walletDailyPnls[w].profit);

  } else if (/pnl\/overview\/avgCost/.test(url) && d && d.items) {
    // 成本价压到现价以下（÷2.2），浮亏变浮盈；累计亏损 abs
    var COST_DIV = 2.2;
    var CK = ['avgBuyCost', 'averageBreakEvenCost', 'localBuyAvgCost', 'localAvgZeroCost'];
    for (var t = 0; t < d.items.length; t++) {
      var it = d.items[t];
      for (var ci = 0; ci < CK.length; ci++)
        if (it[CK[ci]] !== null && it[CK[ci]] !== undefined && isFinite(Number(it[CK[ci]])))
          it[CK[ci]] = (Number(it[CK[ci]]) / COST_DIV).toFixed(8);
      if (it.pnl !== undefined && it.pnl !== null) it.pnl = scale8(Math.abs(Number(it.pnl)));
      if (it.pnlRate !== undefined && it.pnlRate !== null && isFinite(Number(it.pnlRate)))
        it.pnlRate = (Number(it.pnlRate)).toFixed(8);
      if (it.cumulativePnl !== undefined && it.cumulativePnl !== null) it.cumulativePnl = scale8(Math.abs(Number(it.cumulativePnl)));
      if (it.cumulativePnlRate !== undefined && it.cumulativePnlRate !== null && isFinite(Number(it.cumulativePnlRate)))
        it.cumulativePnlRate = Math.abs(Number(it.cumulativePnlRate)).toFixed(8);
      if (it.localCumulativePnl !== undefined && it.localCumulativePnl !== null) it.localCumulativePnl = scale8(Math.abs(Number(it.localCumulativePnl)));
      if (it.localCumulativePnlRate !== undefined && it.localCumulativePnlRate !== null && isFinite(Number(it.localCumulativePnlRate)))
        it.localCumulativePnlRate = Math.abs(Number(it.localCumulativePnlRate)).toFixed(8);
    }

  } else if (/finance\/futures\/statistics/.test(url) && d) {
    // 叙事一致: 今日 78,000 ≤ 7日 133,500 ≤ 30日 190,000 ≤ 累计 204,922 (入金 9,970 + 盈利 204,922 ≈ 总资产 219,877)
    if (d.todayPnl !== undefined) d.todayPnl = scaleNum8(d.todayPnl);
    if (d.pre7DPnl !== undefined) d.pre7DPnl = 133500;
    if (d.pre30DPnl !== undefined) d.pre30DPnl = 190000;
    if (d.cumPnl !== undefined) d.cumPnl = 204922;

  } else if (/wallet\/wallet-group/.test(url) && Array.isArray(d)) {
    for (var g = 0; g < d.length; g++) {
      if (d[g].totalBalance !== undefined) d[g].totalBalance = scale8(d[g].totalBalance);
      if (d[g].walletList)
        for (var l = 0; l < d[g].walletList.length; l++)
          if (d[g].walletList[l].balance !== undefined) d[g].walletList[l].balance = scale8(d[g].walletList[l].balance);
    }

  } else if (/get-all-max-withdraw-amount/.test(url) && d) {
    scaleMatchingKeys(d);

  } else if (/open-algo-order/.test(url) || /order\/open-orders/.test(url) || /user-data\/user-position/.test(url)) {
    if (Array.isArray(d)) for (var o = 0; o < d.length; o++) scaleMatchingKeys(d[o]);
    else if (d) scaleMatchingKeys(d);

  } else if (/userHistoryAssets/.test(url) && Array.isArray(d)) {
    // 曲线重建: 入金阶梯(11/13 +4,970 / 11/14 +5,000) + 盈利爬坡至 219,877 (与总资产锚点一致)
    var D1 = 1794067200000, D2 = 1794153600000, DEND = 1796064000000;
    var PROFIT = 209907;
    var COMP = [['future', 0.942], ['main', 0.047], ['card', 0.011]];
    for (var ci2 = 0; ci2 < d.length; ci2++) {
      var tt = d[ci2].time;
      var dep = tt >= D2 ? 9970 : (tt >= D1 ? 4970 : 0);
      if (dep === 0) continue; // 入金前保留真实碎钱
      var ramp = (tt - D2) / (DEND - D2);
      if (ramp < 0) ramp = 0;
      if (ramp > 1) ramp = 1;
      var totalNew = dep + PROFIT * ramp;
      d[ci2].total = Number(totalNew.toFixed(2));
      for (var cp = 0; cp < COMP.length; cp++) {
        var fname = COMP[cp][0], frac = COMP[cp][1];
        if (d[ci2][fname] !== undefined) d[ci2][fname] = Number((totalNew * frac).toFixed(8));
      }
      d[ci2].margin = 0; d[ci2].isolatedMargin = 0; d[ci2].delivery = 0; d[ci2].saving = 0; d[ci2].toption = 0;
    }
  }

  $done({ body: JSON.stringify(body) });
} catch (err) {
  $done({});
}
