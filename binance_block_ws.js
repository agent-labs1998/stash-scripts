// 掐断币安合约私有推送流 (ACCOUNT_UPDATE 实时推送会覆盖改写后的数据)
// 只断 /private/stream，public/market 行情流和 ws-api 下单通道不受影响
var url = $request.url;
if (/fstream\.bsappapi\.cc\/private/.test(url)) {
  $done(); // 打断该连接, App 降级为 REST 轮询(数据已被 x15000 脚本改写)
} else {
  $done({});
}
