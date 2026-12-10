// Binance 缓存击穿 — 剥 If-None-Match / If-Modified-Since，强制服务器返回 200 全量响应
// 命中: get-all-max-withdraw-amount / wallet-group / futures/statistics / avgCost (这些接口 304 时无 body 可改写)
var url = $request.url;
var need = /get-all-max-withdraw-amount/.test(url) ||
           /wallet\/wallet-group/.test(url) ||
           /finance\/futures\/statistics/.test(url) ||
           /pnl\/overview\/avgCost/.test(url);
if (!need) { $done({}); }
var headers = $request.headers || {};
var cleaned = {};
for (var k in headers) {
  var lk = k.toLowerCase();
  if (lk === 'if-none-match' || lk === 'if-modified-since') continue;
  cleaned[k] = headers[k];
}
$done({ headers: cleaned });
