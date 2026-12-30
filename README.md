# VeneraNext 漫画源仓库

用于长期维护并分发多个 VeneraNext 漫画源。

## 订阅链接

把下面任一 URL 贴进 VeneraNext 的“漫画源 / 添加来源”即可：

```text
# GitHub raw（改了立刻生效）
https://raw.githubusercontent.com/dclindev/venera-comic-sources/main/index.json

# jsDelivr（CDN 加速,与官方链接有几h延迟）
https://cdn.jsdelivr.net/gh/dclindev/venera-comic-sources@main/index.json
```

应用会按 `index.json` 下载 `fileName` 对应的脚本。源内 `url` 留空，统一由本仓库的索引分发和更新。

## 当前收录

| key | 名称 | 版本 | 说明 | 文件 |
|---|---|---|---|---|
| `baozimh` | 包子漫画 | `1.0.2` | 搜索、分类、首页推荐、完整目录、章节图片；可用线路自动切换、访问验证、长章分页合并 | [sources/baozimh.js](sources/baozimh.js) |
| `comemh8` | 来漫画 | `1.0.0` | 搜索、首页推荐、最新更新、排行榜、12 个题材与 A–Z 索引、完整目录、章节图片；图床失败自动切换（需 VeneraNext 1.20.0+） | [sources/comemh8.js](sources/comemh8.js) |
| `godamh` | GoDa漫画 | `1.0.0` | 搜索、分类、热门标签、最新/热门榜单、完整目录、章节图片、账号收藏；入口自动切换 | [sources/godamh.js](sources/godamh.js) |
| `jm` | 禁漫天堂 | `1.0.0` | 搜索、探索、分类、排行榜、完整目录、章节图片、账号收藏、评论、签到；线路与图片分流自动兜底（需 VeneraNext 1.20.0+） | [sources/jm.js](sources/jm.js) |
| `longjm` | 龙禁漫 | `1.0.0` | 搜索、首页推荐、最新/新书/推荐、热搜与四个排行榜、分类/进度/排序筛选、完整目录、章节图片；连接失败自动切换备用域名 | [sources/longjm.js](sources/longjm.js) |
| `manhuahao` | 漫画号 | `1.0.0` | 搜索、首页推荐、最近更新、五个排行榜、题材与组合筛选、完整目录、章节图片（需 VeneraNext 1.20.0+） | [sources/manhuahao.js](sources/manhuahao.js) |
| `manhuaku` | 漫画库 | `1.0.0` | 搜索、首页推荐、最近更新、人气/新作/收藏榜、地区/题材/进度分类、完整目录、章节图片与备用图片线路（需 VeneraNext 1.20.0+） | [sources/manhuaku.js](sources/manhuaku.js) |
| `vomicmh` | vomic漫 | `1.1.0` | 搜索、分类、最新/人气探索、多个排行榜、完整目录、账号收藏；按 App 1.3.0 请求头与参数签名读取登录后章节（含原画/高清） | [sources/vomicmh.js](sources/vomicmh.js) |
| `zaimanhua` | 再漫画 | `1.0.0` | 搜索、分类、排行榜、收藏、评论、章节图片、签到 | [sources/zaimanhua.js](sources/zaimanhua.js) |

包子漫画源的详细维护记录、已知限制和排障方法见 [docs/baozimh.md](docs/baozimh.md)。
来漫画源的网页结构、章节图片解码、图床规则与验证范围见 [docs/comemh8.md](docs/comemh8.md)。
GoDa漫画源的现行域名、接口、图片解码与排障说明见 [docs/godamh.md](docs/godamh.md)。
禁漫天堂源的线路、图片解码、账号操作和验证范围见 [docs/jm.md](docs/jm.md)。
龙禁漫源的页面结构、搜索与分类参数、线路切换和验证范围见 [docs/longjm.md](docs/longjm.md)。
漫画号源的网页结构、章节参数解密、图片选择规则和已知限制见 [docs/manhuahao.md](docs/manhuahao.md)。
漫画库源的接口、完整章节目录读取、分类筛选、图片恢复线路与验证范围见 [docs/manhuaku.md](docs/manhuaku.md)。
vomic漫源的接口、登录阅读限制、章节读取与验证范围见 [docs/vomicmh.md](docs/vomicmh.md)。
再漫画源的维护记录、分类 ID 更新和已知限制见 [docs/zaimanhua.md](docs/zaimanhua.md)。

## 工作区结构

```text
.
├─ sources/                 真正的源脚本；一个源一个 .js
│  ├─ baozimh.js
│  ├─ comemh8.js
│  ├─ godamh.js
│  ├─ jm.js
│  ├─ longjm.js
│  ├─ manhuahao.js
│  ├─ manhuaku.js
│  ├─ vomicmh.js
│  └─ zaimanhua.js
├─ index.json               VeneraNext 读取的仓库索引（由工具生成，不要手改）
├─ catalog-meta.json        index.json 中 description 的文案（按 key）
├─ tools/
│  ├─ sync-index.mjs        扫描 sources/*.js 的元数据并生成 index.json
│  ├─ check.mjs             入口检查：元数据 + 索引同步 + JS 语法
│  └─ test-baozimh.mjs      包子源的离线回归：跨站验证、分页、去重与错误处理
├─ docs/
│  ├─ ADDING_A_SOURCE.md    新增/更新漫画源的步骤和约定
│  ├─ baozimh.md            包子漫画源的历史问题、排障和维护记录
│  ├─ comemh8.md            来漫画源的网页结构、章节解码、图床规则与验证范围
│  ├─ godamh.md             GoDa漫画源的接口、镜像与维护记录
│  ├─ jm.md                 禁漫天堂源的优化记录、验证范围和排障
│  ├─ longjm.md             龙禁漫源的网页结构、线路切换与验证范围
│  ├─ manhuahao.md           漫画号源的网页结构、章节解密与维护说明
│  ├─ manhuaku.md            漫画库源的接口、分类、完整目录与图片恢复说明
│  ├─ vomicmh.md            vomic漫源的接口、登录阅读与验证记录
│  └─ zaimanhua.md          再漫画源的优化记录与维护说明
├─ .github/workflows/       推送后自动运行检查
├─ package.json
└─ README.md
```

## 日常维护命令

只需要 Node.js 20 及以上，无需安装第三方依赖：

```bash
npm run build:index   # 改了版本/新增源后，重新生成 index.json
npm test              # 包子源离线回归：PoW、跨站验证、分页合并与异常分页
npm run check         # 提交前检查：元数据、索引同步、JS 语法和离线回归
```

新增一个源或发布更新版本的完整步骤见 [docs/ADDING_A_SOURCE.md](docs/ADDING_A_SOURCE.md)。

## 更新与发布

推送到 `main` 后，GitHub Actions 会自动运行 `npm run check`。发布一次更新：

1. 修改 `sources/<key>.js` 并递增 `version`（`key` 不变）；
2. `npm run build:index`；
3. `npm run check`；
4. `git add -A && git commit -m "update: <key> x.y.z" && git push`。

## 注意事项

- 修改脚本后一定要让 `index.json` 的 `version` 与脚本内 `version` 一致，否则应用不会把它当新版本或会校验失败。
- 不要改已发布源的 `key`；一个仓库中同一 `key` 不要出现两份。
- 本地单文件导入（`url` 为空）时点“更新”会提示需要 HTTP URL，这是正常的；使用上面的订阅链接安装时则通过仓库索引更新。
- 如果日志同时出现旧的 `baozi.js` 与新的 `baozimh.js`，请断开/卸载旧源，避免两个源同时请求造成混乱和重复占用网络。
