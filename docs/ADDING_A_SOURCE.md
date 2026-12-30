# 新增或更新一个漫画源

## 目录约定

```text
sources/<key>.js    实际导入 VeneraNext 的源脚本（一个源一个文件）
catalog-meta.json   index.json 里的 description 文案（按 key 配置）
index.json          给 VeneraNext 仓库订阅使用的列表（自动生成，不要手改）
```

## 新增源

1. 在 `sources/` 新建 `<key>.js`，入口类继承 `ComicSource`，并保留类字段写法：

   ```js
   class MyNewSource extends ComicSource {
       name = "漫画源名称";
       key = "my_new_source";
       version = "1.0.0";
       minAppVersion = "1.16.0";
       url = "";
       // ...
   }
   ```

2. 在 `catalog-meta.json` 加一条：`"my_new_source": { "description": "一句话说明" }`。
3. 运行 `npm run build:index`，生成/更新 `index.json`。
4. 运行 `npm run check`，确认元数据、版本、语法和离线回归都通过。
5. 在 VeneraNext 里单文件导入并实际跑一遍：搜索 → 详情 → 目录 → 图片。
6. 提交并推送。

## 更新已有源

1. 修改 `sources/<key>.js`，同步递增 `version`（keep 原来的 `key` 不变）。
2. `npm run build:index`
3. `npm run check`
4. 提交并推送。VeneraNext 通过仓库的 `index.json` 比较版本并下载 `fileName` 指向的新脚本。

`fileName` 是相对 `index.json` 最终下载地址的路径；在 GitHub 上使用仓库时，
填 `sources/xxx.js` 即可，不需要写绝对地址。

## 注意

- `sources/` 里每个 `.js` 都会被当成一个源；草稿或备份不要直接放在这个目录，放到 `archive/`（需自行创建）或别处。
- `key` 全局唯一，发布后不要改；重复 key 会被 `npm run check` 拦下。
- `minAppVersion` 填实际验证过的最低应用版本；不要留空。
- 脚本 `url` 可以留空（由仓库列表分发）；如果填，必须是原始 JS 下载地址，不能是 GitHub blob 页面。
- 如果脚本 URL 保留为空，本地单文件导入后点“更新”会提示需要完整 URL 属于正常现象；从在线仓库安装时会按仓库更新。
