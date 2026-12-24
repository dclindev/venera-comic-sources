#!/usr/bin/env node
// 本地 / CI 通用检查：入口元数据 + index.json 是否同步 + JS 语法。

import { spawnSync } from "node:child_process";
import { readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildIndex } from "./sync-index.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourcesDir = path.join(root, "sources");

try {
  const entries = await buildIndex({ check: true });
  const files = (await readdir(sourcesDir)).filter(name => name.endsWith(".js")).sort();
  for (const file of files) {
    const result = spawnSync(process.execPath, ["--check", path.join(sourcesDir, file)], {
      stdio: "inherit"
    });
    if (result.status !== 0) process.exit(result.status || 1);
  }
  console.log(`OK：${entries.length} 个源，index.json 已同步，JS 语法检查通过。`);
} catch (error) {
  console.error(error.userFacing ? error.message : error);
  process.exit(1);
}
