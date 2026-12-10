// OKX ALL-WIN x1200 — Stash response 脚本
// 逻辑同 ProxyPin 版：pnl 取绝对值×1200、小额日伪随机、累计序列重算、总资产=入金+盈利
var MULTIPLIER = 1200;
var TINY_THRESHOLD = 600;
var MONEY_KEYS = { depositvaluation: 1, nettransfer: 1, nettransfervaluation: 1, othernettransfervaluation: 1, nettransferin: 1, othernettransferin: 1, deposit: 1, withdraw: 1 };

function fmt(n) {
  var out = n.toFixed(20);
  out = out.replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
  if (out === '' || out === '-' || out === '.') out = '0';
  return out;
}
function rnd2(n) { return Math.round(n * 100) / 100; }
function scaleSigned(v) {
  if (typeof v === 'number' && isFinite(v)) return fmt(rnd2(v * MULTIPLIER));
  if (typeof v === 'string' && v !== '' && isFinite(Number(v))) return fmt(rnd2(Number(v) * MULTIPLIER));
  return null;
}
function scaleAbs(v) {
  var s = scaleSigned(v);
  if (s === null) return null;
  return fmt(Math.abs(Number(s)));
}
function plausible(n, seed) {
  if (n < TINY_THRESHOLD) return 120 + (Math.abs(Math.floor(seed / 86400000)) % 280);
  return rnd2(n);
}
function isRateKey(k) { k = k.toLowerCase(); return k.indexOf('rate') !== -1 || k.indexOf('percent') !== -1; }
function isExcludedKey(k) {
  k = k.toLowerCase();
  return k.indexOf('update') !== -1 || k.indexOf('time') !== -1 || k.indexOf('count') !== -1;
}
function isPnlKey(k) {
  k = k.toLowerCase();
  return (k.indexOf('pnl') !== -1 || k.indexOf('upl') !== -1) && !isRateKey(k) && !isExcludedKey(k);
}
function isPnlContainer(k) {
  k = k.toLowerCase();
  return (k.indexOf('pnl') !== -1 && !isRateKey(k) && !isExcludedKey(k)) ||
         (k.indexOf('upl') !== -1 && !isRateKey(k)) ||
         k === 'assetanalysis' || k === 'productpnls' || k === 'topholdings';
}
function transformTrend(rows) {
  return rows.map(function (row) {
    if (Array.isArray(row) && row.length > 1) {
      var r = row.slice();
      var s = scaleAbs(r[1]);
      if (s !== null) r[1] = fmt(plausible(Number(s), Number(r[0]) || 0));
      return r;
    }
    return row;
  });
}
function absVal(v) {
  if (typeof v === 'number' && isFinite(v)) return Math.abs(v);
  if (typeof v === 'string' && v !== '' && isFinite(Number(v))) return fmt(Math.abs(Number(v)));
  return v;
}
function walk(v, parentKey) {
  if (Array.isArray(v)) return v.map(function (item) { return walk(item, parentKey); });
  if (v && typeof v === 'object') {
    var out = {};
    for (var k in v) {
      var val = v[k];
      var lk = k.toLowerCase();
      if (k === 'trend' && isPnlContainer(parentKey) && !isRateKey(parentKey)) {
        out[k] = transformTrend(val);
      } else if (k === 'trend' && lk.indexOf('nettransfer') !== -1) {
        out[k] = val; // OKX 侧入金明细不变
      } else if (MONEY_KEYS[lk]) {
        var sm = scaleSigned(val);
        out[k] = sm !== null ? sm : val;
      } else if (isPnlKey(k) && !isRateKey(parentKey)) {
        var s = scaleAbs(val);
        if (s !== null) out[k] = s; else out[k] = walk(val, k);
      } else if (k === 'value' && isPnlContainer(parentKey) && !isRateKey(parentKey)) {
        var s2 = scaleAbs(val);
        if (s2 !== null) out[k] = s2; else out[k] = walk(val, k);
      } else if (isRateKey(lk) && typeof val === 'object' && val !== null && !Array.isArray(val)) {
        var rOut = {};
        for (var rk in val) {
          var rv = val[rk];
          if (rk === 'trend' && Array.isArray(rv)) {
            rOut[rk] = rv.map(function (row) {
              if (Array.isArray(row)) return row.map(function (cell) { return absVal(cell); });
              return row;
            });
          } else rOut[rk] = absVal(rv);
        }
        out[k] = rOut;
      } else if (isRateKey(lk) && ((typeof val === 'string' && val !== '' && isFinite(Number(val))) || (typeof val === 'number' && isFinite(val)))) {
        var rnum = typeof val === 'number' ? val : Number(val);
        out[k] = typeof val === 'number' ? Math.abs(rnum) : fmt(Math.abs(rnum));
      } else if (lk === 'tradevolume' && typeof val === 'string' && isFinite(Number(val))) {
        out[k] = scaleSigned(val);
      } else if (lk === 'tradingfee' && typeof val === 'string' && isFinite(Number(val))) {
        out[k] = fmt(Number(val) * MULTIPLIER);
      } else {
        out[k] = walk(val, k);
      }
    }
    return out;
  }
  return v;
}

var url = $request.url;
var matched = /asset\/analysis/.test(url) || /balance-portfolio/.test(url) || /\/journal\//.test(url) || /bill\/dynamics/.test(url);
if (!matched) { $done({}); }
try {
  var body = JSON.parse($response.body);
  var d = body && body.data;
  if (d && typeof d === 'object') {
    if (d.dailyPnl && d.totalPnl && d.dailyPnl.trend && d.totalPnl.trend && d.dailyPnl.trend.length === d.totalPnl.trend.length) {
      var cum = 0;
      for (var i = 0; i < d.totalPnl.trend.length; i++) {
        cum += Number(d.dailyPnl.trend[i][1]) || 0;
        d.totalPnl.trend[i][1] = fmt(rnd2(cum));
      }
      if (d.totalPnl.value) d.totalPnl.value = fmt(rnd2(cum));
      if (d.assetAnalysis && d.assetAnalysis.trend && d.assetAnalysis.trend.length === d.totalPnl.trend.length) {
        var cumT = 0, cumP = 0;
        var transfers = (d.netTransferDetail && d.netTransferDetail.trend) || [];
        for (var j = 0; j < d.assetAnalysis.trend.length; j++) {
          cumP += Number(d.dailyPnl.trend[j][1]) || 0;
          if (transfers[j] && Array.isArray(transfers[j]) && transfers[j].length > 1) cumT += Number(transfers[j][1]) || 0;
          d.assetAnalysis.trend[j][1] = fmt(rnd2(cumT + cumP));
        }
        if (d.assetAnalysis.value) d.assetAnalysis.value = fmt(rnd2(cumT + cumP));
      }
    } else if (d.dailyPnl && d.dailyPnl.trend && !d.totalPnl) {
      var sum = 0;
      for (var i2 = 0; i2 < d.dailyPnl.trend.length; i2++) sum += Number(d.dailyPnl.trend[i2][1]) || 0;
      if (d.dailyPnl.value) d.dailyPnl.value = fmt(rnd2(sum));
    }
    if (d.topHoldings && d.topHoldings.topLoss && d.topHoldings.topLoss.length) {
      for (var t = 0; t < d.topHoldings.topLoss.length; t++) {
        var h = d.topHoldings.topLoss[t];
        h.pnlValuation = fmt(Math.abs(Number(h.pnlValuation) || 0) * MULTIPLIER);
        h.pnlRate = fmt(Math.abs(Number(h.pnlRate) || 0));
      }
      d.topHoldings.topProfit = (d.topHoldings.topProfit || []).concat(d.topHoldings.topLoss);
      d.topHoldings.topLoss = [];
    }
    if (!Array.isArray(d) && d.totalValuation !== undefined && d.netTransferValuation !== undefined && d.pnl !== undefined) {
      var deposits = Number(d.netTransferValuation) || 0;
      var profit = Math.abs(Number(d.pnl)) || 0;
      var TOTAL = deposits + profit;
      d.totalValuation = fmt(TOTAL);
      if (d.crypto && d.crypto.balances) {
        d.crypto.totalValuation = fmt(TOTAL);
        for (var c = 0; c < d.crypto.balances.length; c++) {
          var coin = d.crypto.balances[c];
          if (coin.currency === 'USDT') {
            coin.balance = fmt(TOTAL); coin.valuation = fmt(TOTAL); coin.usdtValuation = fmt(TOTAL);
            if (coin.usdValuation) coin.usdValuation = fmt(TOTAL);
          } else {
            coin.balance = '0'; coin.valuation = '0'; coin.usdtValuation = '0';
            if (coin.usdValuation) coin.usdValuation = '0';
            if (coin.pnlValue) coin.pnlValue = '0';
            if (coin.pnlPercentage) coin.pnlPercentage = '0';
          }
        }
      }
      if (d.accounts && d.accounts.length) {
        for (var ac = 0; ac < d.accounts.length; ac++) {
          d.accounts[ac].valuation = (d.accounts[ac].target === 18) ? fmt(TOTAL) : '0';
          d.accounts[ac].rate = (d.accounts[ac].target === 18) ? '1' : '0';
        }
      }
      if (d.overviewSpotUplValuation !== undefined) d.overviewSpotUplValuation = fmt(profit);
    }
    if (d.length && d[0] && d[0].cumulativePnlList) {
      var lst = d[0].cumulativePnlList;
      for (var a = 0; a < lst.length; a++) {
        var pv = scaleAbs(lst[a].pnl);
        if (pv !== null) lst[a].pnl = fmt(plausible(Number(pv), lst[a].dateTime || 0));
      }
      var c1 = 0;
      for (var a2 = 0; a2 < lst.length; a2++) {
        c1 += Number(lst[a2].pnl) || 0;
        lst[a2].cumulativePnl = fmt(rnd2(c1));
      }
      if (lst.length) d[0].cumulativePnl = lst[lst.length - 1].cumulativePnl;
      d[0].winRate = '1.00';
      if (d[0].loseRate) d[0].loseRate = '0.00';
      if (d[0].lossCount) d[0].lossCount = '0';
      if (d[0].lossPnl) d[0].lossPnl = '0';
      if (d[0].totalCount) d[0].winCount = d[0].totalCount;
      if (d[0].profitFactor) d[0].profitFactor = '99.99';
      if (d[0].riskRewardRatio) d[0].riskRewardRatio = '1:2.00';
    }
    if (d.length && d[0] && d[0].calendarOneDayDtos) {
      var dtos = d[0].calendarOneDayDtos;
      var dailyMap = {};
      for (var b = 0; b < dtos.length; b++) {
        var dp = Math.abs(Number(dtos[b].cumulativePnl)) || 0;
        var scaled = plausible(dp * MULTIPLIER, dtos[b].dateTime || 0);
        dtos[b].cumulativePnl = fmt(scaled);
        dtos[b].pnlOnWin = scaled;
        dtos[b].pnlOnLoss = 0;
        dtos[b].loseCount = 0;
        dtos[b].winCount = dtos[b].closedPositions;
        dtos[b].winRate = '1.00';
        dailyMap[dtos[b].dateTime] = scaled;
      }
      var c2 = 0;
      var lst2 = d[0].everyDayCumulativePnlList || [];
      for (var e = 0; e < lst2.length; e++) {
        c2 += dailyMap[lst2[e].dateTime] || 0;
        lst2[e].cumulativePnl = fmt(rnd2(c2));
      }
      if (d[0].cumulativePnl) d[0].cumulativePnl = fmt(rnd2(c2));
      if (d[0].winPnl) d[0].winPnl = fmt(rnd2(c2));
      if (d[0].lossPnl) d[0].lossPnl = '0';
      d[0].winRate = '1.00';
      if (d[0].loseRate) d[0].loseRate = '0.00';
      if (d[0].totalCount) d[0].winCount = d[0].totalCount;
      if (d[0].lossCount) d[0].lossCount = '0';
      if (d[0].profitFactor) d[0].profitFactor = '99.99';
      if (d[0].riskRewardRatio) d[0].riskRewardRatio = '1:2.00';
    }
    $done({ body: JSON.stringify(body) });
  } else {
    $done({});
  }
} catch (err) {
  $done({});
}
