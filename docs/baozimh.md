# 包子漫画（baozimh）维护说明

当前版本：`1.0.2`（key `baozimh`）

## 1.0.2：可用线路、跨站验证与完整长章

2026-12-30 实测发现，1.0.1 的问题不只是主域名换了一个：

### 1. 旧镜像入口已失效

`cn.webmota.com`、`cn.kukuc.co`、`cn.twmanga.com`、`cn.dinnerku.com` 均连接超时；
`www.baozimh.com` 可访问，但在本机 302 到 `cn.bzmgcn.com` 后 TLS 连接被重置。
同一套页面的直连边缘站 `cn.baozimhcn.com` 可访问，且能正常完成 gatekeeper 验证。

1.0.2 的网页线路顺序：

```text
cn.baozimhcn.com → www.baozimh.com → cn.dzmanga.com → cn.cnbzmg.com
```

已失效的旧镜像不再排在可用线路前面。`www.baozimh.com` 作为用户可访问的主入口保留；
如果它跳转到 `cn.bzmgcn.com` 后要求验证，脚本会对实际目标域名完成验证后再重试主入口。

### 2. gatekeeper 验证本身可用，问题是跨越了域名

当前挑战仍是 `gatekeeper-pow-v1`（挑战页实测 16 bit），原求解逻辑可以通过直连站的验证。
但章节入口 `/user/page_direct?...` 会跳到独立阅读站：

```text
https://cn.baozimhcn.com/user/page_direct?comic_id=...&section_slot=0&chapter_slot=0
  → https://cn.dzmanga.com/comic/chapter/{规范作品ID}/0_0.html
```

Venera 的 `Network.get` 自动跟随 302，返回值只有 `{status, headers, body}`，没有最终地址。
1.0.1 把相对验证地址拼回原请求域名，导致 Clearance Cookie 发给了旧站，原域名反复要求验证。
1.0.2 为别名记录跳转目标（`BZ_REDIRECT_TARGETS`），验证 GET/POST 都直接发给目标域名；
正文则直接请求独立阅读站，正常路径不再依赖跨站 302。

### 3. 长章节必须合并分页并去重

详情页的章节 ID 仍是 `section_chapter`（例如 `0_0`），但正文会拆成多页：

```text
/comic/chapter/{作品ID}/0_0.html    → 第 1 页，最多 50 张
/comic/chapter/{作品ID}/0_0_2.html  → 第 2 页
...
```

相邻页会重叠几张图片：例如长章 6 页分别有 50、54、54、54、54、11 个图片节点，
去重后是 257 张。1.0.2 会跟随页面上的“下一页”，按出现顺序合并并去重；
结合标题里的 `(当前页/总页数)` 校验连续性，缺页、跳页、跨作品或整页重复时明确报错，
不会把只读了第一页 50 张的半章当作完整章节返回。

## 已验证

以下为 2026-12-30 真网端到端结果（使用可访问的直连线路，运行的是实际源脚本）：

- 分类：全部 / 国漫 / 第 1 页返回 36 条，`maxPage = 795`；第 2 页也返回 36 条
- 分类筛选：热血 / 国漫 / 连载中返回 36 条，`maxPage = 51`
- 首页推荐：7 个栏目都能解析；「最新上架」列表返回 48 条
- 搜索 `一人之下`：3 条，首条为同名作品，作者动漫堂
- 详情 `一人之下`：标题、封面、作者、状态/地区/类型标签、更新时间 `2026-12-27`；
  共 831 章，首章 `0_0 / 1.姐姐1`，末章 `0_830 / 790 摊牌`
- 章节 `一人之下 / 0_0`：17 张，首尾为第 1、17 张；抽查首图最终 302 到 `s1.baozimh.com`，
  返回 `206 image/jpeg`
- 章节 `死灵法师！我即是天灾 / 0_0`：6 页合并后 257 张，全部唯一，首尾为第 1、257 张；
  服务端把旧作品 ID 规范成带 `_后缀` 的 ID 后也能继续翻页
- 章节 `一人之下 / 0_830`：网页只给单张其他作品占位图，源码明确抛出
  `该章节仅限包子漫画 APP 内阅读，网页端暂不提供正文`
- `npm test`：6 项离线回归通过，覆盖别名跨站验证、分页顺序/去重、规范 ID 变化、
  缺页、跳页、整页重复和 APP 占位图

说明：本机直连 `www.baozimh.com` 会在跳转到 `cn.bzmgcn.com` 时被重置，因此上述真网阅读链路
走的是同站直连入口 `cn.baozimhcn.com` 与阅读站 `cn.dzmanga.com`。
`www.baozimh.com` 的跳转后验证逻辑由离线回归覆盖，不能把本机结果表述为已对它完成真网验证。

## 历史问题

### 1.0.0：被主站 TLS 重置

日志显示 VeneraNext 的 `rhttp` 访问 `https://cn.bzmgcn.com` 时在握手阶段收到
`ConnectionReset (os error 104)`，没拿到 HTTP 响应。

### 1.0.1：镜像域名 + 自动切换

用 `cn.webmota.com` 等镜像绕过 TLS 重置，并修复了详情作者已从 `h2` 改为 `div` 的选择器。
当时可用的镜像在本次复测时已经全部超时，且没有覆盖跨站验证和章节分页。

## 已知限制

- 最新话有时网页端只返回 APP 专享占位图，脚本会给出明确错误，不返回其他作品的占位图。
- 搜索页无分页，一次返回全部结果。
- 离线测试使用宿主 API 桩和抓取到的页面特征；提交前仍建议在 VeneraNext 实机重新打开一个
  单页章节和一个长章节，确认客户端 Cookie 持久化与图片请求头正常。

## 如果以后又打不开

1. `ConnectionReset` / `TLS connection was interrupted` / 超时：先用浏览器确认实际域名，
   把可直接访问且验证后返回 200 的域名放进 `BZ_BASES`；正文入口单独维护在 `BZ_READ_BASES`。
2. 搜索、详情报 403 `challenge_required` 或验证循环：检查验证接口是否换了域名或算法。
   当前实现依赖 `gatekeeper-pow-v1` 和 `/__gatekeeper_challenge/verify`。
3. 分类/详情返回 200 但报解析失败：用浏览器查看 `.comics-card`、`.comics-detail__*`、
   `.tag-list .tag` 和 `.comic-contain__item` 是否变化。
4. 长章节缺图或串到下一话：核对标题的页码、`下一页`文案及 `_2.html`、`_3.html` 路由，
   并更新 `bzReadChapter` 的校验；不要只取第一页。
5. 修好后递增 `sources/baozimh.js` 的 `version`，再运行
   `npm run build:index`、`npm test`、`npm run check`。
