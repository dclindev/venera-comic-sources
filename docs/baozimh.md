# 包子漫画（baozimh）维护说明

当前版本：`1.0.1`（key `baozimh`）

## 历史问题和现状

### 1.0.0：被主站 TLS 重置

日志显示 VeneraNext 的 `rhttp` 访问 `https://cn.bzmgcn.com` 时在握手阶段收到
`ConnectionReset (os error 104)`，根本没拿到 HTTP 响应；本机的 curl 也能复现。
浏览器（Chromium/Chrome）访问同一域名则可能正常，这是客户端 TLS/HTTP2 特征而不同，不是代码解析问题。

### 1.0.1：镜像域名 + 自动切换

`cn.bzmgcn.com` 对 Venera 的 `rhttp` 会被重置，但包子漫画有同结构镜像站，`cn.webmota.com`
等站点可以直接用普通 HTTP 客户端访问，页面 DOM 一致。1.0.1 的 `BZ_BASES` 顺序为：

```text
cn.webmota.com → cn.kukuc.co → cn.twmanga.com → cn.dinnerku.com
→ cn.bzmgcn.com → cn.baozimhcn.com
```

`bzFetchHtml()` 对每个地址尝试请求；抛网络异常就切换下一个地址，成功后会把该地址
记成当前线路。章节页也走当前线路，不再使用 `cn.cnbzmg.com`。

旧版官方 `baozi.js` 在日志中对镜像返回 200 后报 `cannot read property 'text' of null`，
原因是它仍使用旧版 DOM 选择器（例如 `h2.comics-detail__author`）；当前网站用的是
`div.comics-detail__author`。本源的 `1.0.1` 已按当前页面结构验证。

## 已验证

- 搜索 `的`：`cn.webmota.com` 返回 79 条（`maxPage = 1`）
- 详情：`一人之下`，830 章，第一话 `0_0` / `1.姐姐1`，最后一话 `0_829` / `789 互生`
- 章节 `0_0`：17 张图片，图片 CDN 最终重定向到 `s1.baozimh.com`
- 分类 `热血 / 国漫 / 连载中 / 第1页`：36 条
- 首页：7 个推荐栏目
- 模拟前两个镜像 TLS 重置后自动切到第三个镜像仍成功

## 已知限制

- 最新话有时网页端只返回 APP 专享占位图。源码会抛出明确错误：
  `该章节仅限包子漫画 APP 内阅读，网页端暂不提供正文`。
- 搜索页无分页，一次返回全部结果（页面不提供 page 参数）。

## 如果以后又打不开

1. 看日志：如果是 `ConnectionReset` / `The TLS connection was interrupted`，多半还是域名问题。
2. 换一个镜像：浏览器打开 `https://www.baozimh.com/` 的“最新上架”等页面，观察实际域名，
   或在 `BZ_BASES` 顶部加新镜像后测试。
3. 如果报 HTML 解析错误：查看当前漫画详情页的 class 是否改变，更新 `bzParseDetailPage` /
   `bzParseChapterImages` 中的选择器。
4. 修好后递增 `sources/baozimh.js` 的 `version`，再 `npm run build:index` 和 `npm run check`。
