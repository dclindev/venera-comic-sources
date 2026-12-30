# vomic漫（vomicmh）维护说明

当前版本：`1.1.0`（key `vomicmh`，最低要求 VeneraNext `1.20.0`）

入口文件：[sources/vomicmh.js](../sources/vomicmh.js)

App 逆向基准：官方 Android `vomic.v1` 1.3.0（versionCode 21，APK SHA-256 `082F80E27EAA881ADB67E38778256AA5F131B1AA9F91D0A2E4FA98950823056A`）。重点检查了 APK 内 `lib/arm64-v8a/libapp.so` 的 `package:comic/common/utils/request/request_interceptor.dart`、`requestSign.dart` 与 `http.dart`。

## 1.1.0 更新内容

- 为 `/pics/c/` API 请求补齐 App 1.3.0 的公共请求头与参数签名 `s`，并改用 App 的 `Dart/3.13 (dart:io)` UA；不再把网页的 `Origin`、`Referer` 带给 App API。
- 修正 `getChapterInfo` 参数：官方 App 实际发送的是 `c_id`（章节 ID）与 `clarity`，不是此前猜测的 `car_id` / `id` / `chapter_id` 等别名。这是 App 专属章节此前无法读取的主要原因。
- 新增“章节画质”设置：`gq` 高清（800px WebP，App 默认值）与 `yh` 原画（原尺寸 WebP）。
- 保留章节页回退解析；接口 401/403 仍按登录失效处理，不降级成匿名读取。

## 站点与账号限制

站点域名是 `https://www.vomicmh.com/`。首页、分类、搜索和漫画详情可以匿名访问，但章节阅读由服务端检查登录：

- 未登录访问 `/chapter/<漫画ID>/<章节ID>` 时，页面返回 `isLogin: false`、空章节数据和“请先登录”。
- 携带失效令牌访问时，页面会显示已登录状态，但不会返回章节图片。
- App 章节接口 `getChapterInfo` 未登录时直接返回 HTTP 401 `{"message":"Unauthenticated."}`。
- 部分漫画的章节由 App 接口及 App 专属请求头控制，网页端可能不提供可读图片。

因此本源不提供绕过登录的方案。用户必须在 VeneraNext 的源账号面板登录 vomic漫账号后，章节才能加载；未登录时 `comic.loadEp` 会直接抛出“请先登录 vomic漫账号后阅读”，不会发起章节请求。VIP、付费、审核状态等账号权益仍由站点决定，本源不做绕过。

## 接口清单

接口根地址：`https://api.vomicmh.com/pics/c/`

| 用途 | 接口 | 说明 |
|---|---|---|
| 登录 | `POST https://api.vomicmh.com/pics/login` | JSON：`{email,password}`；响应返回 `token`、`ttl`、`data`，失败通常仍为 HTTP 200，以 `code: 400` 和 `message` 表示 |
| 校验令牌 | `GET https://api.vomicmh.com/pics/me` | 请求头 `Authorization: Bearer <token>` |
| 搜索 | `GET searchCartoon?keyword=&page=&limit=` | 不返回总条数，按当前页是否满页续页 |
| 分类/探索 | `GET getCartoonList?page=&limit=&cat_id=&sort=&order=desc&process=` | `sort` 使用数据库列名，如 `updated_at`、`created_at`、`hot_value`、`collect_num`、`view_num`、`score`；`process` 使用站点原文 `已完结` / `连载中` |
| 榜单种类 | `GET getRankList` | 返回 8 个榜单：热门、收藏、漫评、更新、连载、完结、差评、蹲蹲 |
| 榜单漫画 | `GET getCartoonByRank?rank_id=&page=&limit=` | 无总条数 |
| 分类列表 | `GET getCatList` | 当前 37 个分类，源码中的分类表和 ID 已按此核对 |
| 详情 | `GET getCartoonInfoV1?car_id=` | 含分组目录 `chapter_list`、`is_collect`、`updated_at` 等；章节值带 `sort` 且通常新章在前 |
| 收藏状态 | `GET isCollect?car_id=` | 需要登录；网页端将非 `"no"` 的结果视为已收藏 |
| 章节图片 | `GET getChapterInfo?c_id=<章节ID>&clarity=gq\|yh` | 需要登录；1.3.0 App 的 `_ReadingState.requestImgList` 构建的参数只有 `c_id` 和 `clarity` |
| 添加/取消收藏 | `POST collect` | JSON：`{car_id,type}`，`type` 为 `add` 或 `delete`；与 1.3.0 App 的 `ComicFollowController.toggle` 一致 |
| 账号收藏列表 | `GET getMyCollectList?page=&limit=` | 沿用网页端登录后可用的接口；返回条目中 `car_id` 是漫画 ID，`cartoon` 含标题、封面等 |

列表页使用每页 18 条，搜索使用每页 20 条。搜索结果、排行榜和全局探索列表的接口不提供可靠的 `total`，所以按当前页是否满页计算下一页；最后一页刚好多出整页数据时，可能出现一个空白的下一页，这是接口限制，不代表解析失败。

## App 1.3.0 公共请求头

`request_interceptor.dart` 的 `RequestInterceptor.onRequest` 会读取本地 `token`，随后给每个请求写入以下头（字段名和值均来自 APK 对象池/代码）：

```text
User-Agent: Dart/3.13 (dart:io)
Accept: application/json, text/plain, */*
Authorization: Bearer <token>       # 仅登录后
store: normal
version: 1.3.0
auditPlatform: default
platform: android                   # 源码在没有 platform 时写入 android
name: pics
hide-content: 0
t: <当前 Unix 秒级时间戳>
s: <8 位小写十六进制签名>
```

没有额外的设备号、IMEI、OAID、设备指纹或每设备密钥。登录令牌是唯一的用户凭据；上面的固定字段用于让服务端识别 App 版本、平台和内容审计模式。

源码对所有 `/pics/c/` 请求（列表、搜索、详情、章节、收藏状态、收藏增删、收藏列表）以及登录/`/pics/me` 统一加上述请求头并计算签名；有令牌时还会在所有 API 请求上带 `Authorization: Bearer <token>`，与 App 拦截器一致。网页版 UA 和 Cookie 只用于章节页回退请求。

## 参数签名算法

来源：`request_interceptor.dart` 调用 `ParamUtil.getSortedParamString(data, queryParameters, t)`；`requestSign.dart` 中实现参数排序、Base64 和 `getS`。还原后的过程如下。

1. 取 `RequestOptions.data`（JSON 请求体，GET 时为 null）与 `queryParameters`（URL 查询参数），先合并 query，再用 data 覆盖同名键。
2. 按 key 的字典序升序排序，逐项拼成 `key=value`，再用 `&` 连接。值使用 App 的字符串表示；数字、字符串均与服务器收到的文本一致。
3. 令 `t` 为与请求头 `t` 相同的秒级时间戳，计算：

   ```text
   raw  = str(t) + sortedParamString + "hhhasda"
   b64  = base64(utf8(raw))
   s    = getS(b64, str(t))
   ```

4. `getS(first, second)` 的实际计算：
   - `salt = utf8("hhhasda")`，`text = utf8(first + second + "hhhasda")`；
   - 初始 `h = 0x9e3779b9`；
   - 遍历 salt 每个字节 `b`：`h = rotl32(h ^ b, 7)`；
   - 遍历 text 第 `i` 个字节 `b`：
     `x = rotl32(h ^ b, 5)`，
     `h = x ^ (i 为偶数 ? (salt[i % 7] << 3) : (salt[i % 7] >> 1))`；
   - 再遍历 salt 每个字节 `b`：`h = rotl32(h ^ (b << 4), 9)`；
   - 将 `h` 按无符号 32 位整数输出为 8 位小写十六进制并左侧补零。

这里的 `rotl32` 为 32 位循环左移，`^` 为按位异或。源码中的 `vomicBuildSignature()` 与 `vomicSignHash()` 是上述过程的纯 JS 实现，不依赖设备环境。

章节实际请求为：

```text
GET https://api.vomicmh.com/pics/c/getChapterInfo?c_id=601215&clarity=gq
Authorization: Bearer <token>
store: normal
version: 1.3.0
auditPlatform: default
platform: android
name: pics
hide-content: 0
t: <秒级时间戳>
s: <按 c_id、clarity 两个参数计算>
User-Agent: Dart/3.13 (dart:io)
```

`clarity=gq` 对应 App 默认“高清”：后续图片地址会带 `&imageMogr2/thumbnail/800x/format/webp/quality/75`；`clarity=yh` 对应“原画”：带 `&imageMogr2/format/webp`。查询参数只发送 `c_id`、`clarity`，与 1.3.0 App 的请求构造一致。

## 账号与 Cookie

- 登录成功后只保存令牌到源数据 `token`，不保存密码。
- API 请求使用 `Authorization: Bearer <token>`；同时把同一个令牌写入 Cookie Jar 的 `www.vomicmh.com/_token`，供章节页回退读取使用。
- 遇到 HTTP 401/403 或业务码 401 时，源码清理令牌、Cookie 与本地源数据，并抛出 `Login expired`，交给应用重新登录。
- 退出登录会清理上述令牌，以及 `www.vomicmh.com`、`vomicmh.com` 和 `api.vomicmh.com` 的 Cookie。
- 如果旧版 VeneraNext 没有 `Network.setCookies`，源码会在请求章节页时改用显式 `Cookie` 请求头兜底；本源最低版本仍以使用数组章节目录的 `1.20.0` 为准。

## 章节读取

`comic.loadEp(comicId, epId)` 的流程：

1. 没有令牌时立即报需要登录。
2. 优先请求 `getChapterInfo?c_id=<章节ID>&clarity=<gq|yh>`，从 `data.img_list`（也兼容 `images` 等字段）读取 `{url}` 数组并保持顺序。
3. 章节接口遇到非鉴权类错误、没有返回图片时，回退请求 `https://www.vomicmh.com/chapter/<漫画ID>/<章节ID>`。
4. 章节页是 Next.js App Router 页面。源码会解码 `self.__next_f.push([1,"..."])` 分片，从 `"chapterData"` 后按括号配对取出章节对象，再读取 `img_list`；同时检查 `"isLogin"`。该解析器已用真实匿名页、真实失效令牌页和构造的已登录页数据验证。
5. 章节接口返回 401/403 时不会回退成匿名请求，而是按登录失效处理。

站点若再次调整 App 版本、SSR 数据标记或章节字段，优先更新 `VOMIC_APP_VERSION`、`_signedHeaders()`、`_parseChapterPage()` / `_imagesFromChapterData()`，并递增源版本。

## 已验证（2026-12-30）

1.0.0 阶段已用真实站点 API 和 Node VM 桩完成 17 项公开接口与回退路径检查（搜索、分类、榜单、详情、分组目录、未登录拦截、章节页解析、模拟登录/章节/收藏/401 等）；1.1.0 又完成 11 项检查：

- 从官方 APK 1.3.0 的 Flutter AOT 快照还原了 `RequestInterceptor.onRequest`、`ParamUtil.getSortedParamString/getS/getAllParamsSorted`、`Https_get/post` 与阅读页 `requestImgList` 的调用关系。
- 签名算法在 Node 与独立 Python 实现中对同一组测试向量得到一致结果：`2fea61dc`、`a76a8d98`、`837c38e9`。
- 真实调用公开搜索接口时携带还原出的 `store/version/auditPlatform/platform/name/hide-content/t/s` 和 App UA，请求成功；实际请求头中的 `s` 与按查询参数重新计算的值一致，且没有网页 `Origin`/`Referer`。
- 真实无效账号登录在加上 App 请求头和签名后仍返回业务码 400“账号未注册，请先注册”，说明登录请求格式有效。
- 模拟响应验证：登录保存令牌与 Cookie；`getChapterInfo` 的实际查询仅含 `c_id`、`clarity` 两个字段；`gq`/`yh` 切换生效；Bearer、公共头、`t`、`s`、POST 收藏体签名、收藏列表签名、401 清理登录、章节页回退 Cookie 传递和画质设置均正常。
- **真实账号实机确认**：用户反馈登录真实 vomic 账号后已可在 VeneraNext 中正常观看，确认真实登录、服务端对 App 1.3.0 请求头与参数签名的校验、`getChapterInfo?c_id=&clarity=` 以及章节图片主路径均在线可用。

## 尚未单独验证

真实账号登录与章节阅读已由用户实机确认；以下分支没有单独做线上测试，仍按代码与模拟响应覆盖：

- 真实账号收藏列表、收藏/取消收藏；
- 真实失效账号令牌时线上接口的具体 HTTP/业务码组合（源码已按 401/403 与业务 401 两套分支处理）。

如果后续阅读再次失败：

1. 先确认错误信息是登录失效、签名失败还是“需要 VIP/无权限”。签名失败优先检查设备时间是否偏差过大（`t` 为秒级时间戳），以及请求参数是否与源码构造的一致。
2. 若服务器已更新 App 请求头或签名规则，需要在抓包中对照 `api.vomicmh.com/pics/c/getChapterInfo` 的真实 `store/version/auditPlatform/platform/name/hide-content/t/s`，更新对应的 `VOMIC_APP_VERSION` 与 `_signedHeaders()` / 签名函数。
3. 章节页回退只适用于网页端仍返回图片的漫画；App 专属漫画应走修正后的 `getChapterInfo` 主路径。

## 已知限制

- 没有实现评论、评分提交、阅读进度上报或签到；这些不是浏览目录和登录阅读的前置条件。
- 首页编辑推荐接口每次返回随机内容且固定 10 条，未用作分页来源；探索页改用可稳定续页的最新、人气、高分与完结列表。
- 站点未提供统一的总条数字段时，探索、搜索、榜单可能多显示一个空白尾页。
- 章节图片来自带 `sign` 和 `t` 的 CDN 地址，由章节接口或章节页在阅读时实时返回；不要把旧图片地址当作长期直链缓存到源数据里。
- 公开分类/搜索/榜单接口目前对错误签名也返回数据；受保护章节的真实签名校验已随用户实机阅读通过确认，但以后调整签名逻辑时仍应以真实账号阅读结果为准。
- 账号画质、VIP、付费与地区/审核限制由站点决定，本源不会绕过这些限制。
- 登录账号的源数据与 Cookie 由 VeneraNext 的应用数据目录保存；本源不会把账号、密码或令牌发送到上述 vomic 域名以外的地址。
