# VeneraNext 漫画源仓库

用于长期维护多个 VeneraNext 漫画源，并通过 GitHub 以“源仓库”形式分发的模板化工作区。

## 当前收录

| key | 名称 | 版本 | 说明 | 文件 |
|---|---|---|---|---|
| `baozimh` | 包子漫画 | `1.0.1` | 搜索、分类、首页推荐、完整目录、章节图片；镜像自动切换 | [sources/baozimh.js](sources/baozimh.js) |
| `godamh` | GoDa漫画 | `1.0.0` | 搜索、分类、热门标签、最新/热门榜单、完整目录、章节图片、账号收藏；入口自动切换 | [sources/godamh.js](sources/godamh.js) |
| `jm` | 禁漫天堂 | `1.5.0` | 搜索、探索、分类、排行榜、完整目录、章节图片、账号收藏、评论、签到；线路与图片分流自动兜底（需 VeneraNext 1.20.0+） | [sources/jm.js](sources/jm.js) |
| `zaimanhua` | 再漫画 | `1.0.3` | 搜索、分类、排行榜、收藏、评论、章节图片、签到 | [sources/zaimanhua.js](sources/zaimanhua.js) |

包子漫画源的详细维护记录、已知限制和排障方法见 [docs/baozimh.md](docs/baozimh.md)。
GoDa漫画源的现行域名、接口、图片解码与排障说明见 [docs/godamh.md](docs/godamh.md)。
禁漫天堂源的线路、图片解码、账号操作和验证范围见 [docs/jm.md](docs/jm.md)。
再漫画源的维护记录、分类 ID 更新和已知限制见 [docs/zaimanhua.md](docs/zaimanhua.md)。

## 在 VeneraNext 中安装

把仓库推送到 GitHub 后，在 VeneraNext 的“漫画源 / 添加来源”里填写仓库索引地址：

```text
https://raw.githubusercontent.com/<GitHub用户名>/<仓库名>/main/index.json
```

或启用 GitHub Pages 后使用：

```text
https://<GitHub用户名>.github.io/<仓库名>/index.json
```

应用会按 `index.json` 下载 `fileName` 对应的脚本。源内的 `url` 留空即可，仓库列表就是分发和更新入口。

## 工作区结构

```text
.
├─ sources/                 真正的源脚本；一个源一个 .js
│  ├─ baozimh.js
│  ├─ godamh.js
│  ├─ jm.js
│  └─ zaimanhua.js
├─ index.json               VeneraNext 读取的仓库索引（由工具生成，不要手改）
├─ catalog-meta.json        index.json 中 description 的文案（按 key）
├─ tools/
│  ├─ sync-index.mjs        扫描 sources/*.js 的元数据并生成 index.json
│  └─ check.mjs             入口检查：元数据 + 索引同步 + JS 语法
├─ docs/
│  ├─ ADDING_A_SOURCE.md    新增/更新漫画源的步骤和约定
│  ├─ baozimh.md            包子漫画源的历史问题、排障和维护记录
│  ├─ godamh.md             GoDa漫画源的接口、镜像与维护记录
│  ├─ jm.md                 禁漫天堂源的优化记录、验证范围和排障
│  └─ zaimanhua.md          再漫画源的优化记录与维护说明
├─ .github/workflows/       推送后自动运行检查
├─ package.json
└─ README.md
```

## 日常维护命令

只需要 Node.js 20 及以上，无需安装第三方依赖：

```bash
npm run build:index   # 改了版本/新增源后，重新生成 index.json
npm run check         # 提交前检查：元数据、索引同步、node --check 语法
```

新增一个源或发布更新版本的完整步骤见 [docs/ADDING_A_SOURCE.md](docs/ADDING_A_SOURCE.md)。

## 发布到 GitHub

仓库已在本地初始化为 Git 仓库并完成首次提交。创建好远程空仓库后执行（把地址换成你自己的）：

```bash
git remote add origin https://github.com/<GitHub用户名>/<仓库名>.git
git push -u origin main
```

推送后 GitHub Actions 会自动跑 `npm run check`。之后每次更新：

1. 修改 `sources/<key>.js` 并递增 `version`（`key` 不变）；
2. `npm run build:index`；
3. `npm run check`；
4. `git add -A && git commit -m "update: <key> x.y.z" && git push`。

## 注意事项

- 修改脚本后一定要让 `index.json` 的 `version` 与脚本内 `version` 一致，否则应用不会把它当新版本或会校验失败。
- 不要改已发布源的 `key`；一个仓库中同一 `key` 不要出现两份。
- 本地单文件导入（`url` 为空）时点“更新”会提示需要 HTTP URL，这是正常的；从上面的在线仓库地址安装时则通过仓库索引更新。
- 如果日志同时出现旧的 `baozi.js` 与新的 `baozimh.js`，请断开/卸载旧源，避免两个源同时请求造成混乱和重复占用网络。
