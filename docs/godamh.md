# GoDa 漫画（godamh）维护说明

当前版本：`1.0.0`（key `godamh`）

入口文件：[sources/godamh.js](../sources/godamh.js)

## 域名与入口

截至 2026-12-24 的实测情况：

- `https://godamh.com`：连接超时，当前不能作为可用入口。
- `https://www.godamanga.com`：302 跳转到 `https://m.g-mh.org/`；该站现显示的品牌是「G社漫畫」，数据结构与 GoDa 相同。
- `https://cocomanga.org`：停放域名页面，已没有漫画内容。
- `https://m.g-mh.org` 与 `https://g-mh.org`：可直接访问。

源码的 `GODA_BASES` 把当前可用入口放在最前面，同时保留用户提供的旧域名，
以便旧域名恢复后自动接上。`godaFetchHtml()` 会检查响应是否包含
`G社漫畫`、`g-mh.org` 或 `/manga-genre/` 等站点特征，因此停放页和错误页不会被误认为成功，
而会继续尝试下一个入口。当前正常使用时只会访问 `m.g-mh.org`。

如果以后 `m.g-mh.org` 也失效：

1. 用浏览器打开用户提供的入口，观察最终跳转到了哪个域名。
2. 确认新域名首页包含「G社漫畫」，详情页路径仍为 `/manga/<slug>`。
3. 把新域名加到 `GODA_BASES` 最前面；图片接口和解析逻辑通常不需要改。

## 功能与数据来源

- **发现页**：最新上架 `/newss`、热门更新 `/dayup`、人气推荐 `/hots`、全部漫画 `/manga`，
  均按站点分页（`/page/2`、`/page/3` …）读取。
- **分类**：全部漫画、地区/分类（韩漫、国漫、日漫、欧美、其他、热门漫画）和站点导航中的
  30 个热门标签；标签路径为 `/manga-tag/<slug>`。
- **搜索**：`/s/<encodeURIComponent(关键词)>`，第 2 页起追加 `?page=N`。
  从结果卡片读取漫画；从分页链接读取 `maxPage`，避开页面末尾的推荐卡片。
- **详情**：详情 HTML 用于提取 `mid`、首章 ID、作者、地区、标签和更新日期；
  完整章节目录来自公开接口：
  - `GET https://v2.apikk.top/api/v2/manga/get?mid=<mid>&mode=all`
  - 失败时回退到 `/api/manga/get?mid=<mid>&mode=all`

  章节按 `attributes.order` 升序排列，并像站内「开始阅读」按钮一样把 `#firstchap`
  指向的官方首章移到最前。
- **章节图片**：
  - `GET https://v2.apikk.top/api/v2/chapter/getinfo?m=<mid>&c=<章节数字 ID>`
  - 返回的 `data.info.images.images` 是 `J7r…nQ` 包裹的混淆数据，解码后得到 `[{order, url}]`。
  - `line === 2` 使用 `https://c-nd2-1.6wm.top`，其余使用 `https://c-nd3-1.6wm.top`。
- **账号与收藏**（沿用站点网页端实际调用的接口）：
  - 登录/注册：`POST /api/user/auth`，表单字段 `email`、`password`；
  - 当前账号与书架：`GET /api/user/me`，请求头 `Authorization: <jwt>`；
  - 收藏/取消：`POST /api/user/bookmark`，JSON `{ "mids": [数字 mid], "action": "add" | "remove" }`。

## 图片解码算法

站内 `/_chunks/getChapter.*.js` 会把图片字段交给
`/assets/runtime/chapter-decoder.js`。源码里的 `godaDecodeImages()` 是它的纯 JS 实现，
不依赖 `atob`、`TextDecoder` 或 DOM：

1. 去掉 `J7r` 前缀和 `nQ` 后缀。
2. 去掉 `kD`、`W4s` 两个哨兵，把余下内容分成头部、中段、尾部三段并校验长度。
3. 按 `尾部 + 头部 + 中段` 重排。
4. 每 7 个字符一块，块下标从 0 开始计数，下标为奇数的块反转。
5. 用自定义字母表 `_-9876543210abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ`
   做 base64 解码，再按 UTF-8 解成 JSON。

站内解码器还有一道 `window.location.hostname` 白名单检查；源码不执行浏览器脚本，
因此不需要这道限制，但保留了所有数据完整性校验。若站点以后升级编码，
先在浏览器 Network 面板确认新的编码脚本，再更新 `godaDecodeImages()` 和本说明。

## 已验证（2026-12-24）

通过真实站点和 Node 环境中的 Venera 接口桩运行：

- 搜索「海贼」16 条、`maxPage=1`；搜索「的」第 1/2 页各 30 条、`maxPage=34`；
  无结果关键词返回空列表。
- 发现页四个入口第 1 页各 18 条；「最新上架」第 2 页 18 条。
- 「全部漫画」「日漫」「穿越」第 1 页各 18 条；「穿越」第 2 页和 `maxPage=67` 正常。
- 《老夫老妻重返青春》（`laofulaoqizhongfanqingchun-xintiaoxianbakayarou`，mid `6905`）：
  标题、封面、简介、作者、连载状态、日漫地区、标签、更新时间均解析成功；
  目录 133 章，官方首章为「第1卷」，末章为「第247话」。
- 该作第 1 章（ID `1257666`，线路 2）解出 148 张图，图片主机为 `c-nd2`；
  第 247 话（ID `1816146`，线路 3）解出 6 张图，图片主机为 `c-nd3`，首张图片实际下载为 200。
- 另测《八女帝全背叛，重生悔到肠断》：详情 30 章，首章解出 221 张图，说明无标签/无地区时也不会崩。
- 未登录读取书架会提示需要登录；带伪造 token 请求 `/api/user/me` 返回
  `{"data":null,"error":{"status":401,"name":"UnauthorizedError"}}` 时会清空 token 并抛出
  `Login expired`。
- 账号登录、书架列表、收藏新增、收藏取消及退出登录的请求结构，用模拟响应覆盖。

## 仍未在线验证

没有可用的真实站内账号，因此邮箱登录/自动注册、读取真实书架、真实新增或取消收藏
没有做写入测试；它们依据站点登录页脚本 `authHelper.*.js`、`bookmarkStorage.*.js`
及 Breeze 的 G站插件实现接入。若接口以后调整，优先检查这两个站点脚本。

## 已知限制

- 搜索页的「總數」由站点截到 1000，页数也以站点实际分页链接为准。
- 分类页只收录站点导航展示的 30 个热门标签，没有做全站标签抓取。
- 网站没有评论、点赞接口，所以没有实现评论和点赞。
- 图片线路由接口的 `images.line` 决定；脚本按站点规则选择 `c-nd2` / `c-nd3`，
  不在 Venera 的静态图片列表里做逐张跨线路重试。
- `cocomanga.org` 当前是停放页；`godamh.com` 当前连接超时。若以后恢复，
  入口校验会把它们重新纳入自动切换。
- 图片字段是混淆编码而非普通 URL，站点更换解码器时章节页会报错；
  需按上面的步骤重新逆向并提升源版本。
