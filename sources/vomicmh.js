// vomic漫（vomicmh）VeneraNext 漫画源
// 搜索、分类、榜单和详情来自公开接口；章节图片与账号收藏需要登录。

const VOMIC_WEB = "https://www.vomicmh.com";
const VOMIC_API = "https://api.vomicmh.com/pics/c/";
const VOMIC_LOGIN = "https://api.vomicmh.com/pics/login";
const VOMIC_ME = "https://api.vomicmh.com/pics/me";
const VOMIC_PAGE_SIZE = 18;
const VOMIC_SEARCH_PAGE_SIZE = 20;
const VOMIC_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";
// 以下 App 请求头与签名参数还原自官方 vomic漫 1.3.0（versionCode 21）的 libapp.so。
const VOMIC_APP_VERSION = "1.3.0";
const VOMIC_APP_PLATFORM = "android";
const VOMIC_APP_UA = "Dart/3.13 (dart:io)";
const VOMIC_SIGN_SALT = "hhhasda";

// 2026-12-27 通过公开的 /pics/c/getCatList 核对。
const VOMIC_CATEGORIES = [
  [4, "冒险"],
  [5, "搞笑"],
  [6, "动作"],
  [7, "科幻"],
  [8, "爱情"],
  [9, "侦探"],
  [10, "竞技"],
  [11, "魔法"],
  [12, "校园"],
  [13, "百合"],
  [14, "耽美"],
  [15, "历史"],
  [16, "战争"],
  [17, "宅系"],
  [18, "治愈"],
  [20, "武侠"],
  [21, "职场"],
  [22, "神鬼"],
  [23, "奇幻"],
  [24, "生活"],
  [25, "其他"],
  [26, "热血"],
  [27, "古风"],
  [28, "悬疑"],
  [29, "都市"],
  [30, "架空"],
  [31, "青春"],
  [32, "剧情"],
  [34, "犯罪"],
  [35, "致郁"],
  [36, "纯爱"],
  [37, "恋爱"],
  [38, "体育"],
  [39, "末世"],
  [40, "少女"],
  [41, "重生"],
  [43, "美食"],
];

const VOMIC_CATEGORY_PARAMS = {};
const VOMIC_CATEGORY_NAMES = [];
for (const item of VOMIC_CATEGORIES) {
  VOMIC_CATEGORY_PARAMS[item[1]] = String(item[0]);
  VOMIC_CATEGORY_NAMES.push(item[1]);
}

// 2026-12-27 通过公开的 /pics/c/getRankList 核对。
const VOMIC_RANKS = [
  [1, "热门榜"],
  [2, "收藏榜"],
  [3, "漫评榜"],
  [4, "更新榜"],
  [7, "连载榜"],
  [8, "完结榜"],
  [9, "差评榜"],
  [10, "蹲蹲榜"],
];
const VOMIC_RANK_OPTIONS = VOMIC_RANKS.map((item) => `${item[0]}-${item[1]}`);

const VOMIC_SORT_OPTIONS = [
  "updated_at-最近更新",
  "created_at-最近上架",
  "hot_value-人气最高",
  "collect_num-收藏最多",
  "view_num-浏览最多",
  "score-评分最高",
];
const VOMIC_SORT_FIELDS = {
  updated_at: true,
  created_at: true,
  hot_value: true,
  collect_num: true,
  view_num: true,
  score: true,
};
const VOMIC_PROCESS_OPTIONS = ["all-全部", "已完结-已完结", "连载中-连载中"];

function vomicString(value) {
  return value == null ? "" : String(value);
}

function vomicDecodeEntities(text) {
  return text.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (match, code) => {
    const named = {
      amp: "&",
      apos: "'",
      gt: ">",
      lt: "<",
      nbsp: " ",
      quot: '"',
    };
    const lower = String(code).toLowerCase();
    if (named[lower] != null) return named[lower];
    if (code.charAt(0) === "#") {
      const hex = lower.charAt(1) === "x";
      const number = parseInt(code.slice(hex ? 2 : 1), hex ? 16 : 10);
      if (isFinite(number) && number > 0 && number <= 0x10ffff) {
        try {
          return String.fromCodePoint(number);
        } catch (error) {
          return match;
        }
      }
    }
    return match;
  });
}

function vomicText(value) {
  let text = vomicString(value);
  text = text.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]*>/g, "");
  text = vomicDecodeEntities(text);
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function vomicSingleLine(value) {
  return vomicText(value).replace(/\s+/g, " ").trim();
}

function vomicDateOnly(value) {
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(vomicString(value).trim());
  return match ? match[1] : "";
}

function vomicLatestChapterName(value) {
  let data = value;
  if (typeof data === "string") {
    const text = data.trim();
    if (!text || text === "[]" || text === "{}") return "";
    try {
      data = JSON.parse(text);
    } catch (error) {
      return "";
    }
  }
  if (Array.isArray(data)) {
    for (const item of data) {
      const name = vomicLatestChapterName(item);
      if (name) return name;
    }
    return "";
  }
  if (data && typeof data === "object") {
    return vomicSingleLine(data.name || data.chapter_name || data.title || "");
  }
  return "";
}

function vomicAddUnique(list, value) {
  const text = vomicSingleLine(value);
  if (text && list.indexOf(text) < 0) list.push(text);
}

function vomicParseJsonAt(text, start) {
  if (start < 0 || start >= text.length) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const ch = text.charAt(i);
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === "{" || ch === "[") {
      depth += 1;
    } else if (ch === "}" || ch === "]") {
      depth -= 1;
      if (depth === 0) {
        try {
          return JSON.parse(text.slice(start, i + 1));
        } catch (error) {
          return null;
        }
      }
    }
  }
  return null;
}

function vomicUtf8Bytes(value) {
  const text = vomicString(value);
  const bytes = [];
  for (let i = 0; i < text.length; i++) {
    let code = text.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff && i + 1 < text.length) {
      const next = text.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        code = 0x10000 + ((code - 0xd800) << 10) + (next - 0xdc00);
        i += 1;
      }
    }
    if (code < 0x80) {
      bytes.push(code);
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code < 0x10000) {
      bytes.push(
        0xe0 | (code >> 12),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f),
      );
    } else {
      bytes.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 0x3f),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f),
      );
    }
  }
  return bytes;
}

function vomicBase64Encode(bytes) {
  const alphabet =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let result = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const first = bytes[i];
    const hasSecond = i + 1 < bytes.length;
    const hasThird = i + 2 < bytes.length;
    const second = hasSecond ? bytes[i + 1] : 0;
    const third = hasThird ? bytes[i + 2] : 0;
    const value = (first << 16) | (second << 8) | third;
    result += alphabet.charAt((value >> 18) & 63);
    result += alphabet.charAt((value >> 12) & 63);
    result += hasSecond ? alphabet.charAt((value >> 6) & 63) : "=";
    result += hasThird ? alphabet.charAt(value & 63) : "=";
  }
  return result;
}

function vomicRotateLeft32(value, bits) {
  return ((value << bits) | (value >>> (32 - bits))) >>> 0;
}

// ParamUtil.getS：先以盐值初始化状态，再混入参数串，最后做一次收尾混淆；
// 结果是无符号 32 位整数的 8 位小写十六进制表示。
function vomicSignHash(text, timeText) {
  const saltBytes = vomicUtf8Bytes(VOMIC_SIGN_SALT);
  let hash = 0x9e3779b9;
  for (const byte of saltBytes) {
    hash = vomicRotateLeft32((hash ^ byte) >>> 0, 7);
  }
  const bytes = vomicUtf8Bytes(
    vomicString(text) + vomicString(timeText) + VOMIC_SIGN_SALT,
  );
  for (let i = 0; i < bytes.length; i++) {
    let mixed = vomicRotateLeft32((hash ^ bytes[i]) >>> 0, 5);
    const saltByte = saltBytes[i % saltBytes.length];
    const delta = (i & 1) === 0 ? (saltByte << 3) >>> 0 : saltByte >>> 1;
    hash = (mixed ^ delta) >>> 0;
  }
  for (const byte of saltBytes) {
    hash = vomicRotateLeft32((hash ^ ((byte << 4) >>> 0)) >>> 0, 9);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function vomicParamValue(value) {
  if (value == null) return "";
  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch (error) {
      return String(value);
    }
  }
  return String(value);
}

// 与 App 的 ParamUtil.getAllParamsSorted / getSortedParamString 对齐：
// query 先合并、data 覆盖同名键，再按 key 排序并拼接为 k=v&k=v。
function vomicSortedParamString(query, data) {
  const merged = {};
  for (const source of [query, data]) {
    if (!source || typeof source !== "object" || Array.isArray(source)) {
      continue;
    }
    for (const key of Object.keys(source)) {
      merged[key] = source[key];
    }
  }
  const keys = Object.keys(merged).sort();
  return keys.map((key) => key + "=" + vomicParamValue(merged[key])).join("&");
}

function vomicParseQueryString(query) {
  const result = {};
  if (!query) return result;
  for (const pair of vomicString(query).split("&")) {
    if (!pair) continue;
    const index = pair.indexOf("=");
    const rawKey = index >= 0 ? pair.slice(0, index) : pair;
    const rawValue = index >= 0 ? pair.slice(index + 1) : "";
    let key = rawKey;
    let value = rawValue;
    try {
      key = decodeURIComponent(rawKey.replace(/\+/g, " "));
      value = decodeURIComponent(rawValue.replace(/\+/g, " "));
    } catch (error) {
      // 保留原始片段，避免一个异常编码破坏整个请求。
    }
    result[key] = value;
  }
  return result;
}

function vomicBuildSignature(query, data, timestamp) {
  const timeText = vomicString(timestamp);
  const raw = timeText + vomicSortedParamString(query, data) + VOMIC_SIGN_SALT;
  const encoded = vomicBase64Encode(vomicUtf8Bytes(raw));
  return vomicSignHash(encoded, timeText);
}

class VomicmhSource extends ComicSource {
  name = "vomic漫";
  key = "vomicmh";
  version = "1.1.0";
  // 有序分组章节目录使用数组表达，依赖 VeneraNext 1.20.0+。
  minAppVersion = "1.20.0";
  url = "";

  init() {
    this.token = this.loadData("token") || "";
    this._cookieSynced = false;
  }

  _headers(extra) {
    return Object.assign(
      {
        "User-Agent": VOMIC_APP_UA,
        Accept: "application/json, text/plain, */*",
      },
      extra || {},
    );
  }

  _webHeaders() {
    return {
      "User-Agent": VOMIC_UA,
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "zh-CN,zh;q=0.9",
      Referer: VOMIC_WEB + "/",
    };
  }

  _signedHeaders(query, data) {
    const timestamp = Math.floor(Date.now() / 1000);
    return {
      store: "normal",
      version: VOMIC_APP_VERSION,
      auditPlatform: "default",
      platform: VOMIC_APP_PLATFORM,
      name: "pics",
      "hide-content": "0",
      t: String(timestamp),
      s: vomicBuildSignature(query, data, timestamp),
    };
  }

  _absoluteUrl(value) {
    const text = vomicString(value).trim();
    if (!text) return "";
    if (/^https?:\/\//i.test(text)) return text;
    if (text.indexOf("//") === 0) return "https:" + text;
    return VOMIC_WEB + (text.charAt(0) === "/" ? "" : "/") + text;
  }

  _errorMessage(response) {
    const body = vomicString(response && response.body);
    let message = "";
    try {
      const data = JSON.parse(body.replace(/^\uFEFF/, ""));
      if (data && typeof data === "object") {
        const raw = data.message || data.msg || data.errmsg || data.error || "";
        message =
          typeof raw === "string"
            ? raw
            : raw && raw.message
              ? raw.message
              : JSON.stringify(raw);
      }
    } catch (error) {
      message = body
        .replace(/<script[\s\S]*?<\/script>/gi, " ")
        .replace(/<style[\s\S]*?<\/style>/gi, " ")
        .replace(/<[^>]+>/g, " ");
    }
    message = vomicSingleLine(message);
    if (message.length > 220) message = message.slice(0, 220) + "…";
    return message
      ? `HTTP ${response && response.status}: ${message}`
      : `HTTP ${response && response.status}`;
  }

  _clearAuthData() {
    this.token = "";
    this._cookieSynced = false;
    this.deleteData("token");
    this._clearWebCookies();
  }

  _clearWebCookies() {
    if (typeof Network.deleteCookies !== "function") return;
    for (const url of [
      VOMIC_WEB + "/",
      "https://vomicmh.com/",
      "https://api.vomicmh.com/",
    ]) {
      try {
        Network.deleteCookies(url);
      } catch (error) {
        // 某个域名清理失败不影响其余退出流程。
      }
    }
  }

  _expireAuth() {
    this._clearAuthData();
  }

  _ensureWebCookie() {
    if (!this.token) return false;
    if (this._cookieSynced) return true;
    if (
      typeof Network.setCookies !== "function" ||
      typeof Cookie !== "function"
    ) {
      return false;
    }
    try {
      Network.setCookies(VOMIC_WEB + "/", [
        new Cookie({ name: "_token", value: this.token }),
      ]);
      this._cookieSynced = true;
      return true;
    } catch (error) {
      console.warn(
        "vomic漫写入登录 Cookie 失败:",
        error && error.message ? error.message : error,
      );
      return false;
    }
  }

  async _webGet(path) {
    const headers = this._webHeaders();
    if (!this._ensureWebCookie() && this.token) {
      // 极旧运行时没有 Cookie 接口时仍然把令牌带给站点页面。
      headers.Cookie = "_token=" + this.token;
    }
    return Network.get(VOMIC_WEB + path, headers);
  }

  _apiError(response, auth) {
    if (response.status === 401 || response.status === 403) {
      if (auth) this._expireAuth();
      return new Error("Login expired");
    }
    if (response.status < 200 || response.status >= 300) {
      return new Error("vomic漫接口请求失败：" + this._errorMessage(response));
    }
    let data;
    try {
      data = JSON.parse(vomicString(response.body).replace(/^\uFEFF/, ""));
    } catch (error) {
      return new Error("vomic漫接口返回的不是有效 JSON");
    }
    if (!data || typeof data !== "object") {
      return new Error("vomic漫接口返回的数据为空");
    }
    const payload = data;
    if (
      payload.code != null &&
      payload.code !== "" &&
      Number(payload.code) !== 200
    ) {
      const code = Number(payload.code);
      if (code === 401) {
        if (auth) this._expireAuth();
        return new Error("Login expired");
      }
      const message = vomicSingleLine(
        payload.message ||
          payload.msg ||
          payload.errmsg ||
          "code=" + payload.code,
      );
      return new Error("vomic漫接口请求失败：" + (message || "未知错误"));
    }
    return null;
  }

  async _api(path, options) {
    options = options || {};
    const method = options.method || "GET";
    const headers = this._headers(options.headers);
    if (options.auth && !this.token) {
      throw new Error("请先登录 vomic漫账号");
    }
    const withAuth = Boolean(this.token) && options.auth !== false;
    if (withAuth) headers.Authorization = "Bearer " + this.token;

    let body = null;
    let bodyData = null;
    if (options.body != null) {
      headers["Content-Type"] = "application/json;charset=utf-8";
      if (typeof options.body === "string") {
        body = options.body;
        try {
          const parsed = JSON.parse(body);
          if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
            bodyData = parsed;
          }
        } catch (error) {
          // 非 JSON 请求体不参与当前 App 的参数签名。
        }
      } else {
        bodyData = options.body;
        body = JSON.stringify(options.body);
      }
    }

    const queryIndex = path.indexOf("?");
    const query = vomicParseQueryString(
      queryIndex >= 0 ? path.slice(queryIndex + 1) : "",
    );
    Object.assign(headers, this._signedHeaders(query, bodyData));

    const url = /^https?:\/\//i.test(path) ? path : VOMIC_API + path;
    const response =
      method === "POST"
        ? await Network.post(url, headers, body)
        : await Network.get(url, headers);
    const error = this._apiError(response, withAuth);
    if (error) throw error;
    return JSON.parse(vomicString(response.body).replace(/^\uFEFF/, ""));
  }

  _parseComic(item) {
    item = item || {};
    const id = item.id != null ? item.id : item.car_id;
    const tags = [];
    vomicAddUnique(tags, item.process);
    if (Array.isArray(item.cat)) {
      for (const category of item.cat.slice(0, 2)) {
        if (category) vomicAddUnique(tags, category.name);
      }
    }
    const comic = {
      id: vomicString(id),
      title: vomicSingleLine(item.name || item.title) || vomicString(id),
      subtitle:
        vomicLatestChapterName(item.latestChapterInfo) ||
        vomicSingleLine(item.author),
      cover: this._absoluteUrl(item.cover),
      description: vomicText(item.intro || item.description),
      tags,
    };
    const stars = Number(item.score);
    if (isFinite(stars) && stars > 0) {
      comic.stars = Math.min(5, Math.max(0, stars));
    }
    return comic;
  }

  _nextMaxPage(count, page, limit) {
    if (count === 0) return Math.max(1, page - 1);
    return count >= limit ? page + 1 : page;
  }

  _parseComicList(json, page, limit) {
    const data = json && Array.isArray(json.data) ? json.data : [];
    const total = Number(json && json.total) || 0;
    const maxPage =
      total > 0
        ? Math.ceil(total / limit)
        : this._nextMaxPage(data.length, page, limit);
    return {
      comics: data.map((item) => this._parseComic(item)),
      maxPage: Math.max(1, maxPage),
    };
  }

  async _listPage(page, sort, process) {
    page = page > 0 ? page : 1;
    const sortField = VOMIC_SORT_FIELDS[sort] ? sort : "updated_at";
    let path =
      `getCartoonList?page=${page}&limit=${VOMIC_PAGE_SIZE}` +
      `&sort=${encodeURIComponent(sortField)}&order=desc`;
    if (process) path += "&process=" + encodeURIComponent(process);
    const json = await this._api(path);
    return this._parseComicList(json, page, VOMIC_PAGE_SIZE);
  }

  async _loadRank(rankId, page) {
    page = page > 0 ? page : 1;
    const valid = VOMIC_RANKS.some(
      (item) => String(item[0]) === String(rankId),
    );
    const id = valid ? String(rankId) : "1";
    const json = await this._api(
      `getCartoonByRank?rank_id=${encodeURIComponent(id)}&page=${page}&limit=${VOMIC_PAGE_SIZE}`,
    );
    return this._parseComicList(json, page, VOMIC_PAGE_SIZE);
  }

  _parseChapters(data) {
    const groups = [];
    const groupByName = {};
    const rawGroups =
      data && Array.isArray(data.chapter_list) ? data.chapter_list : [];
    for (const rawGroup of rawGroups) {
      const groupName =
        vomicSingleLine(rawGroup && (rawGroup.name || rawGroup.group_name)) ||
        "正篇";
      const values =
        rawGroup && Array.isArray(rawGroup.values)
          ? rawGroup.values.slice()
          : Array.isArray(rawGroup && rawGroup.chapters)
            ? rawGroup.chapters.slice()
            : [];
      if (values.length === 0) continue;
      values.forEach((chapter, index) => {
        chapter.__vomicIndex = index;
      });
      values.sort((left, right) => {
        const a = Number(left && left.sort);
        const b = Number(right && right.sort);
        if (isFinite(a) && isFinite(b) && a !== b) return a - b;
        if (isFinite(a) && !isFinite(b)) return -1;
        if (!isFinite(a) && isFinite(b)) return 1;
        return left.__vomicIndex - right.__vomicIndex;
      });
      let target = groupByName[groupName];
      if (!target) {
        target = { title: groupName, chapters: [] };
        groupByName[groupName] = target;
        groups.push(target);
      }
      for (const chapter of values) {
        if (!chapter || chapter.id == null) continue;
        const id = vomicString(chapter.id);
        if (!id) continue;
        target.chapters.push({
          id,
          title:
            vomicSingleLine(chapter.name || chapter.title) ||
            "第 " + (target.chapters.length + 1) + " 话",
        });
      }
    }
    return groups.filter((group) => group.chapters.length > 0);
  }

  _chapterDate(data) {
    const dates = [];
    const groups =
      data && Array.isArray(data.chapter_list) ? data.chapter_list : [];
    for (const group of groups) {
      const values = group && Array.isArray(group.values) ? group.values : [];
      for (const chapter of values) {
        const date = vomicDateOnly(
          chapter &&
            (chapter.updated_at ||
              chapter.chapter_updated_at ||
              chapter.created_at),
        );
        if (date) dates.push(date);
      }
    }
    dates.sort();
    if (dates.length > 0) return dates[dates.length - 1];
    return vomicDateOnly(data && (data.updated_at || data.created_at));
  }

  _isCollected(value) {
    if (value && typeof value === "object") {
      if (Object.prototype.hasOwnProperty.call(value, "is_collect")) {
        return this._isCollected(value.is_collect);
      }
      return Object.keys(value).length > 0;
    }
    if (typeof value === "boolean") return value;
    if (typeof value === "number") return value !== 0;
    const text = vomicString(value).trim().toLowerCase();
    return !["", "0", "false", "no", "null", "undefined", "none"].includes(
      text,
    );
  }

  _imageUrlFromItem(item) {
    if (typeof item === "string") return item;
    if (!item || typeof item !== "object") return "";
    return vomicString(
      item.url || item.img_url || item.image_url || item.src || item.path,
    );
  }

  _imagesFromChapterData(data) {
    if (!data) return [];
    if (Array.isArray(data)) {
      return this._imagesFromList(data);
    }
    const candidates = [
      data.img_list,
      data.images,
      data.image_list,
      data.chapter && data.chapter.img_list,
      data.info && data.info.img_list,
    ];
    for (let list of candidates) {
      if (typeof list === "string") {
        try {
          list = JSON.parse(list);
        } catch (error) {
          list = [];
        }
      }
      if (Array.isArray(list) && list.length > 0) {
        const images = this._imagesFromList(list);
        if (images.length > 0) return images;
      }
    }
    return [];
  }

  _imagesFromList(list) {
    const images = [];
    for (const item of list) {
      let url = vomicSingleLine(this._imageUrlFromItem(item));
      if (!url) continue;
      url = url.replace(/&amp;/gi, "&").replace(/\\\//g, "/");
      if (url.indexOf("//") === 0) {
        url = "https:" + url;
      } else if (url.charAt(0) === "/") {
        url = VOMIC_WEB + url;
      }
      if (/^https?:\/\//i.test(url)) images.push(url);
    }
    return images;
  }

  _decodeNextFlight(html) {
    const parts = [];
    const pattern =
      /<script>self\.__next_f\.push\(\[1,("(?:\\.|[^"\\])*")\]\)<\/script>/g;
    let match;
    while ((match = pattern.exec(html)) !== null) {
      try {
        parts.push(JSON.parse(match[1]));
      } catch (error) {
        // 单个分片解析失败时继续读取其余分片。
      }
    }
    return parts.join("");
  }

  _parseChapterPage(html) {
    const flight = this._decodeNextFlight(vomicString(html));
    const marker = '"chapterData":';
    const markerIndex = flight.indexOf(marker);
    if (markerIndex < 0) {
      return { chapterData: null, isLogin: false };
    }
    const start = markerIndex + marker.length;
    const chapterData = vomicParseJsonAt(flight, start);
    const tail = flight.slice(start, start + 200000);
    const loginMatch = /"isLogin":(true|false)/.exec(tail);
    return {
      chapterData,
      isLogin: Boolean(loginMatch && loginMatch[1] === "true"),
    };
  }

  _chapterQuery(epId) {
    const chapter = encodeURIComponent(vomicString(epId));
    let clarity = "gq";
    try {
      const saved = this.loadSetting("clarity");
      if (saved === "gq" || saved === "yh") clarity = saved;
    } catch (error) {
      // 使用 1.3.0 App 的默认清晰度。
    }
    // 官方 App 实际发送的参数只有 c_id（章节 ID）和 clarity。
    return `c_id=${chapter}&clarity=${clarity}`;
  }

  async _loadChapterFromSite(comicId, epId) {
    const response = await this._webGet(
      "/chapter/" +
        encodeURIComponent(vomicString(comicId)) +
        "/" +
        encodeURIComponent(vomicString(epId)),
    );
    if (response.status !== 200) {
      throw new Error("vomic漫章节页请求失败：" + this._errorMessage(response));
    }
    const parsed = this._parseChapterPage(response.body);
    if (!parsed.chapterData) {
      throw new Error("vomic漫章节页结构已变化，暂时无法解析图片");
    }
    const images = this._imagesFromChapterData(parsed.chapterData);
    if (images.length > 0) return images;
    if (!parsed.isLogin) {
      throw new Error("请先登录 vomic漫账号后阅读");
    }
    throw new Error("本章暂无可用图片，可能尚未发布或登录状态已失效");
  }

  account = {
    login: async (account, password) => {
      const email = vomicString(account).trim();
      const pass = vomicString(password);
      if (!email) throw new Error("请输入邮箱或手机号");
      if (!pass) throw new Error("请输入密码");
      try {
        const json = await this._api(VOMIC_LOGIN, {
          method: "POST",
          auth: false,
          body: { email, password: pass },
        });
        const token = vomicString(
          json.token || (json.data && json.data.token),
        ).trim();
        if (!token) throw new Error("登录响应中没有 token");

        await this._api(VOMIC_ME, {
          auth: false,
          headers: { Authorization: "Bearer " + token },
        });

        this.token = token;
        this._cookieSynced = false;
        this.saveData("token", token);
        this._ensureWebCookie();
        UI.showMessage("登录成功");
        return true;
      } catch (error) {
        const message =
          error && error.message ? error.message : vomicString(error);
        UI.showMessage("登录失败：" + message);
        throw error;
      }
    },

    logout: () => {
      this._clearAuthData();
    },

    registerWebsite: VOMIC_WEB + "/",
  };

  explore = [
    {
      title: "最新更新",
      type: "multiPageComicList",
      load: async (page) => this._listPage(page, "updated_at", ""),
    },
    {
      title: "最新上架",
      type: "multiPageComicList",
      load: async (page) => this._listPage(page, "created_at", ""),
    },
    {
      title: "人气推荐",
      type: "multiPageComicList",
      load: async (page) => this._listPage(page, "hot_value", ""),
    },
    {
      title: "高分漫画",
      type: "multiPageComicList",
      load: async (page) => this._listPage(page, "score", ""),
    },
    {
      title: "完结漫画",
      type: "multiPageComicList",
      load: async (page) => this._listPage(page, "updated_at", "已完结"),
    },
  ];

  category = {
    title: "vomic漫分类",
    parts: [
      {
        name: "分类",
        type: "fixed",
        categories: VOMIC_CATEGORY_NAMES,
        categoryParams: VOMIC_CATEGORY_NAMES.map(
          (name) => VOMIC_CATEGORY_PARAMS[name],
        ),
        itemType: "category",
      },
    ],
    enableRankingPage: true,
  };

  categoryComics = {
    optionList: [
      {
        label: "排序",
        options: VOMIC_SORT_OPTIONS,
        showWhen: VOMIC_CATEGORY_NAMES,
      },
      {
        label: "状态",
        options: VOMIC_PROCESS_OPTIONS,
        showWhen: VOMIC_CATEGORY_NAMES,
      },
    ],

    load: async (category, param, options, page) => {
      page = page > 0 ? page : 1;
      let catId = vomicString(param).trim();
      if (!catId) catId = VOMIC_CATEGORY_PARAMS[category] || "4";
      if (!/^\d+$/.test(catId)) catId = "4";
      const opts = Array.isArray(options) ? options : [];
      const sort =
        opts[0] && VOMIC_SORT_FIELDS[opts[0]] ? opts[0] : "updated_at";
      const process = ["已完结", "连载中"].includes(opts[1]) ? opts[1] : "";
      let path =
        `getCartoonList?page=${page}&limit=${VOMIC_PAGE_SIZE}` +
        `&cat_id=${encodeURIComponent(catId)}` +
        `&sort=${encodeURIComponent(sort)}&order=desc`;
      if (process) path += "&process=" + encodeURIComponent(process);
      const json = await this._api(path);
      return this._parseComicList(json, page, VOMIC_PAGE_SIZE);
    },

    ranking: {
      options: VOMIC_RANK_OPTIONS,
      load: async (option, page) => this._loadRank(option, page),
    },
  };

  search = {
    optionList: [],
    load: async (keyword, options, page) => {
      const text = vomicSingleLine(keyword);
      if (!text) return { comics: [], maxPage: 1 };
      page = page > 0 ? page : 1;
      const json = await this._api(
        `searchCartoon?keyword=${encodeURIComponent(
          text,
        )}&page=${page}&limit=${VOMIC_SEARCH_PAGE_SIZE}`,
      );
      return this._parseComicList(json, page, VOMIC_SEARCH_PAGE_SIZE);
    },
  };

  favorites = {
    multiFolder: false,

    addOrDelFavorite: async (comicId, folderId, isAdding) => {
      if (!this.token) throw new Error("请先登录 vomic漫账号");
      await this._api("collect", {
        method: "POST",
        auth: true,
        body: {
          car_id: vomicString(comicId),
          type: isAdding ? "add" : "delete",
        },
      });
      return "ok";
    },

    loadComics: async (page) => {
      if (!this.token) throw new Error("请先登录 vomic漫账号");
      page = page > 0 ? page : 1;
      const json = await this._api(
        `getMyCollectList?page=${page}&limit=${VOMIC_PAGE_SIZE}`,
        { auth: true },
      );
      let data = json.data;
      if (data && !Array.isArray(data) && Array.isArray(data.data)) {
        data = data.data;
      }
      const list = Array.isArray(data)
        ? data
        : Array.isArray(data && data.list)
          ? data.list
          : [];
      const total = Number(json.total) || Number(data && data.total) || 0;
      const comics = [];
      for (const entry of list) {
        if (!entry) continue;
        const cartoon =
          entry.cartoon && typeof entry.cartoon === "object"
            ? entry.cartoon
            : entry;
        const id =
          entry.car_id != null
            ? entry.car_id
            : cartoon.id != null
              ? cartoon.id
              : entry.id;
        if (id == null || vomicString(id) === "") continue;
        comics.push({
          id: vomicString(id),
          title: vomicSingleLine(cartoon.name || entry.name) || vomicString(id),
          subtitle:
            vomicLatestChapterName(cartoon.latestChapterInfo) ||
            vomicSingleLine(cartoon.author) ||
            vomicDateOnly(entry.updated_at),
          cover: this._absoluteUrl(cartoon.cover || entry.cover),
          description: vomicText(cartoon.intro || entry.intro),
        });
      }
      const maxPage =
        total > 0
          ? Math.ceil(total / VOMIC_PAGE_SIZE)
          : this._nextMaxPage(list.length, page, VOMIC_PAGE_SIZE);
      return { comics, maxPage: Math.max(1, maxPage) };
    },
  };

  comic = {
    idMatch: "^\\d+$",

    link: {
      domains: ["vomicmh.com", "www.vomicmh.com"],
      linkToId: (url) => {
        const match = /(?:www\.)?vomicmh\.com\/(?:detail|chapter)\/(\d+)/i.exec(
          vomicString(url),
        );
        return match ? match[1] : null;
      },
    },

    onClickTag: (namespace, tag) => {
      const text = vomicSingleLine(tag);
      if (!text) return null;
      return { page: "search", attributes: { text, options: [] } };
    },

    loadInfo: async (comicId) => {
      const id = vomicString(comicId).trim();
      if (!id) throw new Error("vomic漫：无效的漫画 ID");
      let json = null;
      let apiError = null;
      if (this.token) {
        try {
          json = await this._api(
            `getCartoonInfoV1?car_id=${encodeURIComponent(id)}`,
            { auth: true },
          );
        } catch (error) {
          apiError = error;
          if (!/Login expired/.test(vomicString(error && error.message))) {
            throw error;
          }
        }
      }
      if (!json) {
        json = await this._api(
          `getCartoonInfoV1?car_id=${encodeURIComponent(id)}`,
        );
      }
      const data = json && json.data;
      if (!data || typeof data !== "object") {
        throw new Error(
          "vomic漫详情数据异常" +
            (apiError && apiError.message ? "：" + apiError.message : ""),
        );
      }

      const chapters = this._parseChapters(data);
      const tagMap = {};
      const author = vomicSingleLine(data.author);
      if (author) tagMap["作者"] = [author];
      const status = vomicSingleLine(data.process);
      if (status) tagMap["状态"] = [status];
      const region = vomicSingleLine(data.region);
      if (region) tagMap["地区"] = [region];
      const types = [];
      if (Array.isArray(data.cat)) {
        for (const item of data.cat) {
          if (item) vomicAddUnique(types, item.name);
        }
      }
      if (types.length > 0) tagMap["类型"] = types;
      const labels = [];
      if (Array.isArray(data.tag)) {
        for (const item of data.tag) {
          if (typeof item === "string") vomicAddUnique(labels, item);
          else if (item) vomicAddUnique(labels, item.name);
        }
      }
      if (labels.length === 0) {
        for (const label of vomicString(data.tags).split(/[,，|/\s]+/)) {
          vomicAddUnique(labels, label);
        }
      }
      if (labels.length > 0) tagMap["标签"] = labels;

      let isFavorite = this._isCollected(data.is_collect);
      if (this.token) {
        try {
          const favJson = await this._api(
            `isCollect?car_id=${encodeURIComponent(id)}`,
            { auth: true },
          );
          isFavorite = this._isCollected(favJson.data);
        } catch (error) {
          // 收藏状态失败不应阻断详情；登录失效时保留接口给出的 is_collect。
          console.warn(
            "vomic漫读取收藏状态失败:",
            error && error.message ? error.message : error,
          );
        }
      }

      const title = vomicSingleLine(data.name);
      if (!title) throw new Error("vomic漫详情缺少漫画标题");
      const result = {
        title,
        cover: this._absoluteUrl(data.cover),
        description: vomicText(data.intro),
        tags: tagMap,
        updateTime: this._chapterDate(data),
        chapters,
        isFavorite,
        subId: id,
        url: VOMIC_WEB + "/detail/" + encodeURIComponent(id),
      };
      const stars = Number(data.score);
      if (isFinite(stars) && stars > 0) {
        result.stars = Math.min(5, Math.max(0, stars));
      }
      return result;
    },

    loadEp: async (comicId, epId) => {
      if (!this.token) throw new Error("请先登录 vomic漫账号后阅读");
      const comic = vomicString(comicId).trim();
      const chapter = vomicString(epId).trim();
      if (!comic) throw new Error("vomic漫：无效的漫画 ID");
      if (!chapter) throw new Error("vomic漫：无效的章节 ID");

      let firstError = null;
      try {
        const json = await this._api(
          "getChapterInfo?" + this._chapterQuery(chapter),
          { auth: true },
        );
        let data = json && json.data;
        if (data && data.chapter && typeof data.chapter === "object") {
          data = data.chapter;
        }
        const images = this._imagesFromChapterData(data);
        if (images.length > 0) return { images };
        firstError = new Error("章节接口没有返回图片");
      } catch (error) {
        firstError = error;
        if (/Login expired/.test(vomicString(error && error.message))) {
          throw error;
        }
      }

      try {
        const images = await this._loadChapterFromSite(comic, chapter);
        return { images };
      } catch (fallbackError) {
        const firstMessage =
          firstError && firstError.message
            ? firstError.message
            : "章节接口读取失败";
        const secondMessage =
          fallbackError && fallbackError.message
            ? fallbackError.message
            : "章节页读取失败";
        throw new Error(secondMessage + "（" + firstMessage + "）");
      }
    },
  };

  settings = {
    clarity: {
      title: "章节画质",
      type: "select",
      options: [
        { value: "gq", text: "高清" },
        { value: "yh", text: "原画" },
      ],
      default: "gq",
    },
  };
}
