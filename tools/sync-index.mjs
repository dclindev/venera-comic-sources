#!/usr/bin/env node
// 扫描 sources/*.js 的入口元数据并生成 index.json。
// 用法：
//   node tools/sync-index.mjs          生成并写入 index.json
//   node tools/sync-index.mjs --check  只检查 index.json 是否已同步

import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourcesDir = path.join(root, "sources");
const indexPath = path.join(root, "index.json");
const metaPath = path.join(root, "catalog-meta.json");

const KEY_RE = /^[a-zA-Z_][a-zA-Z0-9_]*$/;
const VERSION_RE = /^\d+\.\d+\.\d+(?:[.-][0-9A-Za-z.-]+)?$/;
const MIN_APP_RE = /^\d+\.\d+\.\d+$/;

function fail(message) {
  const error = new Error(message);
  error.userFacing = true;
  throw error;
}

function readStringField(code, field, file) {
  const pattern = new RegExp(
    String.raw`(?:^|\n)\s*${field}\s*=\s*("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|` + "`(?:\\\\.|[^`\\\\])*`" + String.raw`)\s*;`,
    "m"
  );
  const match = pattern.exec(code);
  if (!match) {
    fail(`${file}: 找不到静态字段 ${field} = "..."。入口类成员必须使用类字段写法。`);
  }
  const raw = match[1];
  if (raw.startsWith('"')) {
    try {
      return JSON.parse(raw);
    } catch {
      fail(`${file}: 字段 ${field} 的字符串字面量无法解析。`);
    }
  }
  return raw.slice(1, -1).replace(/\\'/g, "'").replace(/\\`/g, "`").replace(/\\\\/g, "\\");
}

function validateSource(meta, file) {
  const errors = [];
  if (!meta.name || !meta.name.trim()) errors.push("name 不能为空");
  if (!KEY_RE.test(meta.key)) errors.push("key 必须匹配 ^[a-zA-Z_][a-zA-Z0-9_]*$");
  if (!VERSION_RE.test(meta.version)) errors.push("version 必须为三段数字版本，可带后缀，例如 1.0.0 / 1.0.1-beta");
  if (!MIN_APP_RE.test(meta.minAppVersion)) errors.push("minAppVersion 必须为三段数字版本，例如 1.16.0");
  if (meta.url && !/^https?:\/\//i.test(meta.url)) errors.push("url 必须为空或 http(s) 地址");
  if (meta.url && /github\.com\/.*\/blob\//i.test(meta.url)) {
    errors.push("url 不能填写 GitHub blob 展示页，应使用原始下载地址");
  }
  if (!/class\s+[A-Za-z_$][\w$]*\s+extends\s+ComicSource\s*\{/.test(meta.code)) {
    errors.push("必须声明继承 ComicSource 的入口类");
  }
  if (!/comic\s*=\s*\{/.test(meta.code)) errors.push("缺少 comic 对象");
  if (!/loadInfo\s*:/.test(meta.code)) errors.push("缺少 comic.loadInfo");
  if (!/loadEp\s*:/.test(meta.code)) errors.push("缺少 comic.loadEp");
  if (errors.length > 0) {
    fail(`${file}: 元数据校验失败：\n  - ${errors.join("\n  - ")}`);
  }
}

export async function buildIndex({ check = false } = {}) {
  const fileNames = (await readdir(sourcesDir))
    .filter(name => name.endsWith(".js"))
    .sort((a, b) => a.localeCompare(b));

  if (fileNames.length === 0) fail("sources/ 目录里没有 .js 漫画源");

  let metaMap = {};
  try {
    metaMap = JSON.parse(await readFile(metaPath, "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT") fail(`读取 catalog-meta.json 失败：${error.message}`);
  }

  const entries = [];
  const seenKeys = new Map();

  for (const fileName of fileNames) {
    const fullPath = path.join(sourcesDir, fileName);
    const code = await readFile(fullPath, "utf8");
    const relativeFile = path.posix.join("sources", fileName);
    const meta = {
      name: readStringField(code, "name", relativeFile).trim(),
      key: readStringField(code, "key", relativeFile).trim(),
      version: readStringField(code, "version", relativeFile).trim(),
      minAppVersion: readStringField(code, "minAppVersion", relativeFile).trim(),
      url: readStringField(code, "url", relativeFile).trim(),
      code
    };

    validateSource(meta, relativeFile);
    if (seenKeys.has(meta.key)) {
      fail(`重复的 key "${meta.key}"：${seenKeys.get(meta.key)} 与 ${relativeFile}`);
    }
    seenKeys.set(meta.key, relativeFile);

    const extra = metaMap[meta.key] || {};
    const entry = {
      name: meta.name,
      key: meta.key,
      version: meta.version,
      fileName: relativeFile
    };
    if (extra.description) entry.description = String(extra.description);
    entries.push(entry);
  }

  entries.sort((a, b) => a.key.localeCompare(b.key));
  for (const key of Object.keys(metaMap)) {
    if (!seenKeys.has(key)) {
      console.warn(`[warn] catalog-meta.json 中的 "${key}" 没有对应的 sources/*.js`);
    }
  }

  const text = JSON.stringify(entries, null, 2) + "\n";
  if (check) {
    let current = "";
    try {
      current = await readFile(indexPath, "utf8");
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    if (current !== text) {
      fail("index.json 与 sources/ 中的元数据不一致，请运行 npm run build:index");
    }
  } else {
    await writeFile(indexPath, text, "utf8");
  }
  return entries;
}

async function main() {
  const check = process.argv.includes("--check");
  try {
    const entries = await buildIndex({ check });
    console.log(`${check ? "OK" : "已生成 index.json"}：${entries.length} 个源`);
    for (const entry of entries) {
      console.log(`  ${entry.key}@${entry.version}  ${entry.fileName}  ${entry.name}`);
    }
  } catch (error) {
    console.error(error.userFacing ? error.message : error);
    process.exit(1);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
