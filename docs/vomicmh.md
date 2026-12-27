# vomic漫（vomicmh）维护说明

当前版本：`1.0.0`（key `vomicmh`，最低要求 VeneraNext `1.20.0`）

入口文件：[sources/vomicmh.js](../sources/vomicmh.js)

## 站点限制

站点域名是 `https://www.vomicmh.com/`。首页、分类、搜索和漫画详情可以匿名访问，但章节阅读页由服务端检查 `_token` Cookie：

- 未登录访问 `/chapter/<漫画ID>/<章节ID>` 时，页面返回 `isLogin: false`、空章节数据和“请先登录”。
- 携带失效令牌访问时，页面会显示已登录状态，但不会返回章节图片。
- 章节接口 `getChapterInfo` 未登录时直接返回 HTTP 401 `{"message":"Unauthenticated."}`。

因此本源不提供绕过登录的匿名阅读方案。用户必须在 VeneraNext 的源账号面板登录 vomic漫账号后，章节才能加载；未登录时 `comic.loadEp` 会直接抛出“请先登录 vomic漫账号后阅读”，不会发起章节请求。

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
| 章节图片 | `GET getChapterInfo?...` | 需要登录；本站网页端与移动端使用过的参数名在源码中一并携带，兼容 `car_id`/`mid` 与 `id`/`chapter_id`/`chapterId`/`cid` |
| 添加/取消收藏 | `POST collect` | JSON：`{car_id,type}`，`type` 为 `add` 或 `delete` |
| 账号收藏列表 | `GET getMyCollectList?page=&limit=` | 返回条目中 `car_id` 是漫画 ID，`cartoon` 含标题、封面等 |

列表页使用每页 18 条，搜索使用每页 20 条。搜索结果、排行榜和全局探索列表的接口不提供可靠的 `total`，所以按当前页是否满页计算下一页；最后一页刚好多出整页数据时，可能出现一个空白的下一页，这是接口限制，不代表解析失败。

## 账号与 Cookie

- 登录成功后只保存令牌到源数据 `token`，不保存密码。
- API 请求使用 `Authorization: Bearer <token>`；同时把同一个令牌写入 Cookie Jar 的 `www.vomicmh.com/_token`，供章节页回退读取使用。
- 遇到 HTTP 401/403 或业务码 401 时，源码清理令牌、Cookie 与本地源数据，并抛出 `Login expired`，交给应用重新登录。
- 退出登录会清理上述令牌，以及 `www.vomicmh.com`、`vomicmh.com` 和 `api.vomicmh.com` 的 Cookie。
- 如果旧版 VeneraNext 没有 `Network.setCookies`，源码会在请求章节页时改用显式 `Cookie` 请求头兜底；本源最低版本仍以使用数组章节目录的 `1.20.0` 为准。

## 章节读取

`comic.loadEp(comicId, epId)` 的流程：

1. 没有令牌时立即报需要登录。
2. 优先请求 `getChapterInfo`，从 `data.img_list`（也兼容 `images` 等字段）读取 `{url}` 数组并保持顺序。
3. 章节接口遇到非鉴权类错误、没有返回图片时，回退请求 `https://www.vomicmh.com/chapter/<漫画ID>/<章节ID>`。
4. 章节页是 Next.js App Router 页面。源码会解码 `self.__next_f.push([1,"..."])` 分片，从 `"chapterData"` 后按括号配对取出章节对象，再读取 `img_list`；同时检查 `"isLogin"`。该解析器已用真实匿名页、真实失效令牌页和构造的已登录页数据验证。
5. 章节接口返回 401/403 时不会回退成匿名请求，而是按登录失效处理。

站点若再次调整 SSR 数据标记或章节字段，优先更新 `_parseChapterPage()` / `_imagesFromChapterData()`，并递增版本。

## 已验证（2026-12-27）

通过真实站点 API 和 Node VM 中的 VeneraNext 接口桩执行，17 项检查通过：

- 搜索“海贼”第 1、2 页各 20 条，`maxPage` 按满页续页；空关键词返回空列表。
- 探索“最新更新”“最新上架”第 1 页各 18 条；分类“冒险”共 8764 条、每页 18 条，`maxPage=487`；“已完结”筛选返回的漫画均带 `已完结` 标记。
- 热门榜第 1 页 18 条，`maxPage=2`。
- 《饥饿的灵魂永不安眠》（ID `138915`）：标题、封面、作者、状态、地区/标签、`2026-02-28` 更新时间和分组目录解析正常，共 1 章（章节 ID `601215`，标题“短篇”），匿名收藏状态为未收藏。
- 《中世纪玛丽苏》（ID `39842`）：接口返回 31 章且新章在前；源码按 `sort` 升序输出，首章为第一章（ID `41705`），末章为第三十一篇（ID `666101`）。
- 未登录调用 `loadEp` 直接拒绝且不发出章节网络请求；真实匿名章节页解析为 `isLogin:false`，真实失效令牌页解析为 `isLogin:true` 且无图片。
- 使用不存在的测试邮箱登录，真实接口返回业务码 400“账号未注册，请先注册”，源码正确拒绝且未保存令牌。
- 使用模拟响应验证了：登录保存令牌与 Cookie、带 Bearer 的详情/收藏状态/章节读取、图片顺序、章节页回退读取（含 Cookie 传递）、收藏列表解析与添加/删除请求体、401 清理登录并抛出 `Login expired`、退出清理，以及链接识别和分组章节排序。

## 仍未在线验证

当前环境没有可用的真实 vomic漫账号，因此以下真实写操作/鉴权读取没有对线上服务执行，只通过模拟响应验证了请求结构和分支：

- 真实邮箱/手机号账号登录及 `/pics/me` 的线上成功响应；
- 携带真实令牌调用 `getChapterInfo` 以及真实账号下的章节图片列表；
- 真实账号收藏列表、收藏/取消收藏；
- 真实失效账号令牌时线上接口的具体 HTTP/业务码组合（已按 401/403 与业务 401 两套分支处理）。

由于章节接口的真实参数名和成功响应结构未能用账号在线确认，源码同时实现了经过真实页面与失效令牌页验证的章节页回退。首次使用真实账号时，请先跑一遍“搜索 → 详情 → 目录 → 章节图片 → 收藏/取消收藏”，若主章节接口参数有变，回退路径仍应能读到章节页数据；若两条路径都失败，再根据返回信息和站点最新请求调整。

## 已知限制

- 没有实现评论、评分提交、阅读进度上报或签到；这些不是浏览目录和登录阅读的前置条件。
- 首页编辑推荐接口每次返回随机内容且固定 10 条，未用作分页来源；探索页改用可稳定续页的最新、人气、高分与完结列表。
- 站点未提供统一的总条数字段时，探索、搜索、榜单可能多显示一个空白尾页。
- 章节图片来自带 `sign` 和 `t` 的 CDN 地址，由章节接口或章节页在阅读时实时返回；不要把旧图片地址当作长期直链缓存到源数据里。
- 登录账号的源数据与 Cookie 由 VeneraNext 的应用数据目录保存；本源不会把账号、密码或令牌发送到上述 vomic 域名以外的地址。
