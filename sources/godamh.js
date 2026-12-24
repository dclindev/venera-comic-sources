// GoDa 漫画（godamh）VeneraNext 漫画源
// 原 godamh.com 已无法访问；godamanga.com 会跳转到 G社漫畫（m.g-mh.org）。
// 页面列表通过 HTML 获取，完整章节、章节图片通过站点公开接口获取。

const GODA_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";

// 优先使用当前可访问的站点。后面保留用户提供的入口，若旧域名恢复可自动接上。
// 每个响应都会校验是否包含 G社漫畫页面特征，避免把停放页误当成漫画页。
const GODA_BASES = [
  "https://m.g-mh.org",
  "https://g-mh.org",
  "https://www.godamanga.com",
  "https://godamanga.com",
  "https://godamh.com",
  "https://cocomanga.org",
];
let godaBaseIndex = 0;

const GODA_API_ORIGIN = "https://v2.apikk.top";
const GODA_IMAGE_HOST_DEFAULT = "https://c-nd3-1.6wm.top";
const GODA_IMAGE_HOST_LINE2 = "https://c-nd2-1.6wm.top";
const GODA_FAVORITES_PAGE_SIZE = 20;

const GODA_WEB_HEADERS = {
  "User-Agent": GODA_UA,
  "Accept":
    "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
  "Accept-Language": "zh-CN,zh;q=0.9",
};

const GODA_API_HEADERS = {
  "User-Agent": GODA_UA,
  "Accept": "application/json, text/plain, */*",
  "Accept-Language": "zh-CN,zh;q=0.9",
  "Referer": "https://m.g-mh.org/",
};

const GODA_GENRE_CATEGORIES = [
  ["韩漫", "kr"],
  ["国漫", "cn"],
  ["日漫", "jp"],
  ["欧美", "ou-mei"],
  ["其他", "qita"],
  ["热门漫画", "hots"],
];

const GODA_TAG_CATEGORIES = [
  ["复仇", "fuchou"],
  ["古风", "gufeng"],
  ["奇幻", "qihuan"],
  ["逆袭", "nixi"],
  ["异能", "yineng"],
  ["宅向", "zhaixiang"],
  ["穿越", "chuanyue"],
  ["热血", "rexue"],
  ["纯爱", "chunai"],
  ["系统", "xitong"],
  ["重生", "zhongsheng"],
  ["冒险", "maoxian"],
  ["灵异", "lingyi"],
  ["大女主", "danvzhu"],
  ["剧情", "juqing"],
  ["恋爱", "lianai"],
  ["玄幻", "xuanhuan"],
  ["女神", "nvshen"],
  ["科幻", "kehuan"],
  ["魔幻", "mohuan"],
  ["推理", "tuili"],
  ["猎奇", "lieqi"],
  ["治愈", "zhiyu"],
  ["都市", "doushi"],
  ["异形", "yixing"],
  ["青春", "qingchun"],
  ["末日", "mori"],
  ["悬疑", "xuanyi"],
  ["修仙", "xiuxian"],
  ["战斗", "zhandou"],
];

const GODA_CATEGORY_PARAMS = {
  "全部漫画": "manga",
};
for (const item of GODA_GENRE_CATEGORIES) {
  GODA_CATEGORY_PARAMS[item[0]] = "manga-genre/" + item[1];
}
for (const item of GODA_TAG_CATEGORIES) {
  GODA_CATEGORY_PARAMS[item[0]] = "manga-tag/" + item[1];
}

const GODA_EXPLORE_LISTS = [
  ["最新上架", "/newss"],
  ["热门更新", "/dayup"],
  ["人气推荐", "/hots"],
  ["全部漫画", "/manga"],
];

function godaCurrentBase() {
  return GODA_BASES[godaBaseIndex] || GODA_BASES[0];
}

function godaClean(value) {
  let text = String(value == null ? "" : value);
  text = text
    .replace(/\\+&#39;/g, "'")
    .replace(/&#39;|&#x27;/gi, "'")
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/\\+'/g, "'")
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return text === "undefined" || text === "null" ? "" : text;
}

function godaLooksLikeSite(html) {
  if (typeof html !== "string" || html.length === 0) return false;
  return (
    html.indexOf("G社漫畫") >= 0 ||
    html.indexOf("G社漫画") >= 0 ||
    html.indexOf("g-mh.org") >= 0 ||
    html.indexOf("/manga-genre/") >= 0
  );
}

// 获取网页 HTML。连接失败、非 200 或不是 G社页面时自动切换下一个入口。
async function godaFetchHtml(path) {
  let lastError = null;
  const startIndex = godaBaseIndex;
  for (let offset = 0; offset < GODA_BASES.length; offset++) {
    const index = (startIndex + offset) % GODA_BASES.length;
    const base = GODA_BASES[index];
    const url = /^https?:\/\//i.test(path) ? path : base + path;
    try {
      const response = await Network.get(url, GODA_WEB_HEADERS);
      const body = typeof response.body === "string" ? response.body : "";
      if (response.status === 200 && godaLooksLikeSite(body)) {
        godaBaseIndex = index;
        return body;
      }
      lastError = new Error("HTTP " + response.status);
    } catch (error) {
      lastError = error;
    }
  }
  const message = lastError && lastError.message ? lastError.message : "所有入口均不可用";
  throw new Error("GoDa漫画页面请求失败：" + message);
}

function godaAbsoluteUrl(value) {
  const text = String(value == null ? "" : value).trim();
  if (!text) return "";
  if (/^https?:\/\//i.test(text)) return text;
  if (text.indexOf("//") === 0) return "https:" + text;
  return godaCurrentBase() + (text.charAt(0) === "/" ? "" : "/") + text;
}

function godaMainHtml(html) {
  const match = /<main\b[^>]*>([\s\S]*?)<\/main>/i.exec(String(html || ""));
  return match ? match[1] : String(html || "");
}

function godaErrorFromApi(response) {
  let data = null;
  try {
    data = JSON.parse(String(response.body || "").replace(/^\uFEFF/, ""));
  } catch (error) {
    data = null;
  }
  const errorInfo = data && data.error && typeof data.error === "object" ? data.error : null;
  const message =
    errorInfo
      ? String(errorInfo.message || errorInfo.name || "接口返回错误")
      : data && (data.message || data.msg || data.errmsg || data.error)
      ? String(data.message || data.msg || data.errmsg || data.error)
      : "HTTP " + response.status;
  const error = new Error("GoDa漫画接口请求失败：" + message);
  error.httpStatus = (errorInfo && Number(errorInfo.status)) || response.status;
  return error;
}

async function godaApiRequest(path, method, headers, body) {
  const url = GODA_API_ORIGIN + path;
  const requestHeaders = Object.assign({}, GODA_API_HEADERS, headers || {});
  let response;
  if (method === "POST") {
    response = await Network.post(url, requestHeaders, body);
  } else {
    response = await Network.get(url, requestHeaders);
  }
  if (response.status < 200 || response.status >= 300) {
    throw godaErrorFromApi(response);
  }

  let data;
  try {
    data = JSON.parse(String(response.body || "").replace(/^\uFEFF/, ""));
  } catch (error) {
    throw new Error("GoDa漫画接口返回的不是有效 JSON（HTTP " + response.status + "）");
  }
  if (!data || typeof data !== "object") {
    throw new Error("GoDa漫画接口返回的数据为空");
  }
  if (data.error && typeof data.error === "object") {
    const apiError = data.error;
    const message = String(apiError.message || apiError.name || "接口返回错误");
    const error = new Error("GoDa漫画接口请求失败：" + message);
    error.httpStatus = Number(apiError.status) || 0;
    error.apiErrorName = String(apiError.name || "");
    throw error;
  }
  if (data.code != null && Number(data.code) !== 200) {
    const message = String(data.message || data.msg || data.errmsg || ("code=" + data.code));
    const error = new Error("GoDa漫画接口请求失败：" + message);
    error.httpStatus = Number(data.code);
    throw error;
  }
  if (data.status === false) {
    const message = String(data.message || data.msg || "接口返回失败");
    throw new Error("GoDa漫画接口请求失败：" + message);
  }
  return data;
}

async function godaFetchMangaData(mid) {
  const query = "mid=" + encodeURIComponent(String(mid)) + "&mode=all";
  let firstError = null;
  try {
    const json = await godaApiRequest("/api/v2/manga/get?" + query, "GET");
    if (json.data && typeof json.data === "object") return json.data;
    firstError = new Error("GoDa漫画详情接口没有返回 data");
  } catch (error) {
    firstError = error;
  }
  try {
    const json = await godaApiRequest("/api/manga/get?" + query, "GET");
    if (json.data && typeof json.data === "object") return json.data;
  } catch (error) {
    // 两个接口都失败时优先抛出第一个接口的异常，便于定位主接口问题。
  }
  throw firstError || new Error("GoDa漫画详情接口请求失败");
}

async function godaFetchChapterData(mid, chapterId) {
  const json = await godaApiRequest(
    "/api/v2/chapter/getinfo?m=" +
      encodeURIComponent(String(mid)) +
      "&c=" +
      encodeURIComponent(String(chapterId)),
    "GET"
  );
  if (!json.data || typeof json.data !== "object") {
    throw new Error("GoDa漫画章节接口没有返回 data");
  }
  return json.data;
}

// ---------- 章节图片解码 ----------

const GODA_CUSTOM_ALPHABET =
  "_-9876543210abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
const GODA_IMAGE_PREFIX = "J7r";
const GODA_IMAGE_SUFFIX = "nQ";
const GODA_KEY_TAG = "kD";
const GODA_FOOTER_TAG = "W4s";
const GODA_CHUNK_SIZE = 7;

function godaBytesToUtf8(bytes) {
  let result = "";
  let index = 0;
  while (index < bytes.length) {
    const first = bytes[index++];
    let codePoint;
    if (first < 0x80) {
      codePoint = first;
    } else if ((first & 0xe0) === 0xc0) {
      if (index >= bytes.length) throw new Error("GoDa漫画图片数据 UTF-8 不完整");
      codePoint = ((first & 0x1f) << 6) | (bytes[index++] & 0x3f);
    } else if ((first & 0xf0) === 0xe0) {
      if (index + 1 >= bytes.length) throw new Error("GoDa漫画图片数据 UTF-8 不完整");
      codePoint =
        ((first & 0x0f) << 12) |
        ((bytes[index++] & 0x3f) << 6) |
        (bytes[index++] & 0x3f);
    } else if ((first & 0xf8) === 0xf0) {
      if (index + 2 >= bytes.length) throw new Error("GoDa漫画图片数据 UTF-8 不完整");
      codePoint =
        ((first & 0x07) << 18) |
        ((bytes[index++] & 0x3f) << 12) |
        ((bytes[index++] & 0x3f) << 6) |
        (bytes[index++] & 0x3f);
    } else {
      throw new Error("GoDa漫画图片数据包含无效的 UTF-8 字节");
    }

    if (codePoint > 0xffff) {
      const value = codePoint - 0x10000;
      result += String.fromCharCode(0xd800 + (value >> 10), 0xdc00 + (value & 0x3ff));
    } else {
      result += String.fromCharCode(codePoint);
    }
  }
  return result;
}

// 站内 chapter-decoder.js 的纯 JS 版本：
// J7r…nQ -> 用 kD/W4s 去掉哨兵并重排三段 -> 每 7 字符分块、奇数块反转
// -> 自定义 base64 字母表解码 -> UTF-8 JSON。
function godaDecodeImages(encoded) {
  if (typeof encoded !== "string") {
    throw new Error("GoDa漫画图片数据不是字符串");
  }
  if (
    encoded.indexOf(GODA_IMAGE_PREFIX) !== 0 ||
    encoded.length < GODA_IMAGE_PREFIX.length + GODA_IMAGE_SUFFIX.length ||
    encoded.slice(-GODA_IMAGE_SUFFIX.length) !== GODA_IMAGE_SUFFIX
  ) {
    throw new Error("GoDa漫画图片数据头尾标记不正确");
  }

  const body = encoded.slice(
    GODA_IMAGE_PREFIX.length,
    encoded.length - GODA_IMAGE_SUFFIX.length
  );
  const payloadLength = body.length - GODA_KEY_TAG.length - GODA_FOOTER_TAG.length;
  if (payloadLength < 0) {
    throw new Error("GoDa漫画图片数据长度不正确");
  }

  const tailLength = Math.floor(payloadLength / 3);
  const headLength = Math.floor((payloadLength - tailLength) / 2);
  const middleLength = payloadLength - tailLength - headLength;

  const head = body.slice(0, headLength);
  const key = body.slice(headLength, headLength + GODA_KEY_TAG.length);
  const middleStart = headLength + GODA_KEY_TAG.length;
  const middle = body.slice(middleStart, middleStart + middleLength);
  const footerStart = middleStart + middleLength;
  const footer = body.slice(footerStart, footerStart + GODA_FOOTER_TAG.length);
  const tail = body.slice(footerStart + GODA_FOOTER_TAG.length);
  if (
    key !== GODA_KEY_TAG ||
    footer !== GODA_FOOTER_TAG ||
    tail.length !== tailLength
  ) {
    throw new Error("GoDa漫画图片数据校验失败");
  }

  const combined = tail + head + middle;
  let decodedChars = "";
  for (let offset = 0, block = 0; offset < combined.length; offset += GODA_CHUNK_SIZE, block++) {
    const chunk = combined.slice(offset, offset + GODA_CHUNK_SIZE);
    decodedChars +=
      block % 2 === 1 ? chunk.split("").reverse().join("") : chunk;
  }

  const bytes = [];
  let buffer = 0;
  let bits = 0;
  for (let index = 0; index < decodedChars.length; index++) {
    const value = GODA_CUSTOM_ALPHABET.indexOf(decodedChars.charAt(index));
    if (value < 0) {
      throw new Error("GoDa漫画图片数据包含未知字符");
    }
    buffer = (buffer << 6) | value;
    bits += 6;
    while (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >> bits) & 0xff);
      buffer = bits === 0 ? 0 : buffer & ((1 << bits) - 1);
    }
  }

  let text;
  try {
    text = godaBytesToUtf8(bytes);
    const result = JSON.parse(text);
    if (!Array.isArray(result)) throw new Error("not array");
    return result;
  } catch (error) {
    throw new Error("GoDa漫画图片列表解析失败：" + (error && error.message ? error.message : error));
  }
}

// ---------- 页面解析 ----------

function godaFindMaxPage(html) {
  let maxPage = 1;
  const text = String(html || "");
  let match;
  const patterns = [/\/page\/(\d+)/g, /[?&]page=(\d+)/g];
  for (const pattern of patterns) {
    while ((match = pattern.exec(text)) !== null) {
      const value = parseInt(match[1], 10);
      if (isFinite(value) && value > maxPage) maxPage = value;
    }
  }
  return maxPage;
}

function godaParseCardList(html, currentPage) {
  const main = godaMainHtml(html);
  const recommendIndex = main.indexOf("您可能喜歡");
  const scopedHtml = recommendIndex >= 0 ? main.slice(0, recommendIndex) : main;
  const document = new HtmlDocument(scopedHtml);
  const comics = [];
  const seen = {};
  try {
    const anchors = document.querySelectorAll(".cardlist a");
    for (let index = 0; index < anchors.length; index++) {
      const anchor = anchors[index];
      const href = String((anchor.attributes && anchor.attributes.href) || "");
      const match = /^\/manga\/([^/?#]+)\/?(?:[?#].*)?$/.exec(href.trim());
      if (!match || seen[match[1]]) continue;
      const slug = match[1];
      const titleNode = anchor.querySelector("h3");
      const imageNode = anchor.querySelector("img");
      let title = godaClean(titleNode ? titleNode.text : "");
      if (!title && imageNode) {
        title = godaClean((imageNode.attributes && imageNode.attributes.alt) || "");
      }
      let cover = "";
      if (imageNode && imageNode.attributes) {
        cover = imageNode.attributes["data-src"] || imageNode.attributes.src || "";
        if (/^data:/i.test(cover)) {
          cover =
            imageNode.attributes["data-original"] ||
            imageNode.attributes["data-lazy-src"] ||
            "";
        }
      }
      seen[slug] = true;
      comics.push({
        id: slug,
        title: title || slug,
        cover: godaAbsoluteUrl(cover),
      });
    }
  } finally {
    document.dispose();
  }

  let maxPage = godaFindMaxPage(scopedHtml);
  if (comics.length === 0) {
    maxPage = Math.max(1, (currentPage || 1) - 1);
  } else if (maxPage < (currentPage || 1)) {
    maxPage = currentPage || 1;
  }
  return { comics, maxPage };
}

function godaFindComicLd(html) {
  const pattern =
    /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match;
  while ((match = pattern.exec(html)) !== null) {
    try {
      const data = JSON.parse(match[1].trim());
      if (data && data["@type"] === "ComicSeries") return data;
    } catch (error) {
      // 忽略损坏的 JSON-LD
    }
  }
  return null;
}

function godaDateOnly(value) {
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(String(value || "").trim());
  return match ? match[1] : "";
}

function godaImageValue(value) {
  if (typeof value === "string") return value;
  if (value && typeof value === "object") return value.url || value.contentUrl || "";
  return "";
}

function godaParseDetailMeta(html, slug) {
  const main = godaMainHtml(html);
  const ld = godaFindComicLd(html);
  const document = new HtmlDocument(main);
  const authors = [];
  const genres = [];
  const tags = [];
  let mid = "";
  let firstChapterId = "";
  try {
    const drawer = document.querySelector("#chapterDrawerConfig");
    if (drawer && drawer.attributes) {
      mid = String(drawer.attributes["data-mid"] || "").trim();
    }
    if (!mid) {
      const chapterBox = document.querySelector("#mangachapters");
      if (chapterBox && chapterBox.attributes) {
        mid = String(chapterBox.attributes["data-mid"] || "").trim();
      }
    }
    const firstButton = document.querySelector("#firstchap");
    if (firstButton && firstButton.attributes) {
      firstChapterId = String(firstButton.attributes["data-firstid"] || "").trim();
    }

    const anchors = document.querySelectorAll("a");
    for (let index = 0; index < anchors.length; index++) {
      const anchor = anchors[index];
      const href = String((anchor.attributes && anchor.attributes.href) || "");
      if (href.indexOf("/manga-author/") === 0) {
        const author = godaClean(anchor.text);
        if (author && authors.indexOf(author) < 0) authors.push(author);
      } else if (href.indexOf("/manga-genre/") === 0) {
        const genre = godaClean(anchor.text);
        if (genre && genres.indexOf(genre) < 0) genres.push(genre);
      } else if (href.indexOf("/manga-tag/") === 0) {
        const tag = godaClean(anchor.text).replace(/^#+\s*/, "");
        if (tag && tags.indexOf(tag) < 0) tags.push(tag);
      }
    }
  } finally {
    document.dispose();
  }

  if (!mid) {
    const midMatch = /\bdata-mid=["'](\d+)["']/i.exec(main);
    if (midMatch) mid = midMatch[1];
  }
  if (!mid) {
    throw new Error("GoDa漫画：未找到漫画 ID，可能漫画不存在或页面结构已变化（" + slug + "）");
  }

  if (ld) {
    if (Array.isArray(ld.author)) {
      for (const item of ld.author) {
        const name = godaClean(item && item.name);
        if (name && authors.indexOf(name) < 0) authors.push(name);
      }
    } else if (ld.author && typeof ld.author === "object") {
      const name = godaClean(ld.author.name);
      if (name && authors.indexOf(name) < 0) authors.push(name);
    }
    if (Array.isArray(ld.genre)) {
      for (const item of ld.genre) {
        const tag = godaClean(item).replace(/^#+\s*/, "");
        if (tag && tags.indexOf(tag) < 0) tags.push(tag);
      }
    }
  }

  return {
    mid: mid,
    firstChapterId: firstChapterId,
    title: godaClean(ld && ld.name),
    cover: godaClean(godaImageValue(ld && ld.image)),
    description: godaClean(ld && ld.description),
    authors: authors,
    genres: genres,
    tags: tags,
    statusText: godaClean(ld && ld.creativeWorkStatus),
    updateTime: godaDateOnly(ld && ld.dateModified),
  };
}

function godaBuildChapters(rawChapters, firstChapterId) {
  const list = [];
  const seen = {};
  const source = Array.isArray(rawChapters) ? rawChapters : [];
  for (let index = 0; index < source.length; index++) {
    const item = source[index] || {};
    const attrs = item.attributes || {};
    const id = String(item.id == null ? "" : item.id).trim();
    if (!id || seen[id]) continue;
    seen[id] = true;
    const order = Number(attrs.order);
    list.push({
      id: id,
      title: godaClean(attrs.title),
      order: isFinite(order) ? order : index,
      originalIndex: index,
    });
  }
  list.sort(function (left, right) {
    return left.order - right.order || left.originalIndex - right.originalIndex;
  });

  if (firstChapterId) {
    const firstIndex = list.findIndex(function (item) {
      return item.id === String(firstChapterId);
    });
    if (firstIndex > 0) {
      const first = list.splice(firstIndex, 1)[0];
      list.unshift(first);
    }
  }

  return list.map(function (item, index) {
    return {
      id: item.id,
      title: item.title || "第 " + (index + 1) + " 话",
    };
  });
}

function godaNormalizeSlug(value) {
  let text = String(value == null ? "" : value).trim();
  if (/^https?:\/\//i.test(text)) {
    text = text.replace(/^https?:\/\/[^/]+/i, "");
  }
  text = text.split("?")[0].split("#")[0].replace(/^\/+|\/+$/g, "");
  text = text.replace(/^manga\//, "");
  return text.split("/").filter(Boolean)[0] || "";
}

function godaStatusLabel(apiStatus, fallback) {
  if (String(apiStatus) === "0") return "连载中";
  if (String(apiStatus) === "1") return "已完结";
  return fallback || "";
}

function godaImageUrlFromInfo(info) {
  if (!info || typeof info !== "object") {
    throw new Error("GoDa漫画章节数据异常");
  }
  let decoded;
  let line = 0;
  const images = info.images;
  if (Array.isArray(images)) {
    decoded = images;
  } else {
    const encoded = typeof images === "string" ? images : images && images.images;
    line = Number(images && images.line) || 0;
    if (typeof encoded !== "string" || !encoded) {
      throw new Error("GoDa漫画本章没有图片数据");
    }
    decoded = godaDecodeImages(encoded);
  }

  const base = line === 2 ? GODA_IMAGE_HOST_LINE2 : GODA_IMAGE_HOST_DEFAULT;
  const sorted = decoded
    .map(function (item, index) {
      const url = String((item && (item.url || item.path)) || "").trim();
      const order = Number(item && item.order);
      return {
        url: url,
        order: isFinite(order) ? order : index,
        index: index,
      };
    })
    .filter(function (item) {
      return item.url.length > 0;
    })
    .sort(function (left, right) {
      return left.order - right.order || left.index - right.index;
    });

  return sorted.map(function (item) {
    if (/^https?:\/\//i.test(item.url)) return item.url;
    if (item.url.indexOf("//") === 0) return "https:" + item.url;
    return base + (item.url.charAt(0) === "/" ? "" : "/") + item.url;
  });
}

class GodamhSource extends ComicSource {
  name = "GoDa漫画";
  key = "godamh";
  version = "1.0.0";
  minAppVersion = "1.16.0";
  url = "";

  init() {
    this.jwt = this.loadData("jwt") || "";
    this._midBySlug = {};
    this._meCache = null;
    this._meCacheAt = 0;
  }

  gdAuthHeaders() {
    return this.jwt ? { Authorization: this.jwt } : {};
  }

  gdClearAuth() {
    this.jwt = "";
    this.deleteData("jwt");
    this._meCache = null;
    this._meCacheAt = 0;
  }

  async gdResolveMid(comicId) {
    const slug = godaNormalizeSlug(comicId);
    if (!slug) throw new Error("GoDa漫画：无效的漫画 ID");
    if (this._midBySlug[slug]) return this._midBySlug[slug];
    const html = await godaFetchHtml("/manga/" + encodeURIComponent(slug));
    const meta = godaParseDetailMeta(html, slug);
    this._midBySlug[slug] = meta.mid;
    return meta.mid;
  }

  async gdGetMe(force) {
    if (!this.jwt) throw new Error("请先登录 GoDa 漫画账号");
    if (!force && this._meCache && Date.now() - this._meCacheAt < 30000) {
      return this._meCache;
    }
    let json;
    try {
      json = await godaApiRequest("/api/user/me", "GET", this.gdAuthHeaders());
    } catch (error) {
      if (error.httpStatus === 401 || error.httpStatus === 403) {
        this.gdClearAuth();
        throw new Error("Login expired");
      }
      throw error;
    }
    const user = json.user && typeof json.user === "object" ? json.user : json;
    this._meCache = {
      id: user.id == null ? null : user.id,
      email: String(user.email || ""),
      username: String(user.username || user.name || ""),
      bookmarks: Array.isArray(json.bookmarks) ? json.bookmarks : [],
    };
    this._meCacheAt = Date.now();
    return this._meCache;
  }

  async gdIsFavorite(mid) {
    if (!this.jwt) return false;
    const me = await this.gdGetMe(false);
    return me.bookmarks.some(function (item) {
      return String(item && item.id) === String(mid);
    });
  }

  // 账号管理（站内使用邮箱 + 密码，未注册邮箱会自动注册）
  account = {
    login: async (username, password) => {
      const email = String(username == null ? "" : username).trim();
      const pass = String(password == null ? "" : password);
      if (!email) throw new Error("请输入邮箱");
      if (!pass) throw new Error("请输入密码");
      try {
        const body =
          "email=" + encodeURIComponent(email) + "&password=" + encodeURIComponent(pass);
        const json = await godaApiRequest(
          "/api/user/auth",
          "POST",
          { "Content-Type": "application/x-www-form-urlencoded;charset=utf-8" },
          body
        );
        const token = String(json.jwt || "");
        if (!token) throw new Error("登录响应中没有 token");
        this.jwt = token;
        this.saveData("jwt", token);
        this._meCache = null;
        this._meCacheAt = 0;
        UI.showMessage("登录成功");
        return true;
      } catch (error) {
        UI.showMessage("登录失败：" + (error && error.message ? error.message : error));
        throw error;
      }
    },
    logout: () => {
      this.gdClearAuth();
    },
  };

  search = {
    optionList: [],
    load: async (keyword, options, page) => {
      const text = godaClean(keyword);
      page = page > 0 ? page : 1;
      if (!text) return { comics: [], maxPage: 1 };
      let path = "/s/" + encodeURIComponent(text);
      if (page > 1) path += "?page=" + page;
      const html = await godaFetchHtml(path);
      return godaParseCardList(html, page);
    },
  };

  explore = GODA_EXPLORE_LISTS.map((item) => ({
    title: item[0],
    type: "multiPageComicList",
    load: async (page) => {
      page = page > 0 ? page : 1;
      let path = item[1];
      if (page > 1) path += "/page/" + page;
      const html = await godaFetchHtml(path);
      return godaParseCardList(html, page);
    },
  }));

  category = {
    title: "GoDa漫画分类",
    parts: [
      {
        name: "全部",
        type: "fixed",
        categories: ["全部漫画"],
        categoryParams: ["manga"],
        itemType: "category",
      },
      {
        name: "地区 / 分类",
        type: "fixed",
        categories: GODA_GENRE_CATEGORIES.map((item) => item[0]),
        categoryParams: GODA_GENRE_CATEGORIES.map((item) => "manga-genre/" + item[1]),
        itemType: "category",
      },
      {
        name: "热门标签",
        type: "fixed",
        categories: GODA_TAG_CATEGORIES.map((item) => item[0]),
        categoryParams: GODA_TAG_CATEGORIES.map((item) => "manga-tag/" + item[1]),
        itemType: "category",
      },
    ],
    enableRankingPage: false,
  };

  categoryComics = {
    optionList: [],
    load: async (category, param, options, page) => {
      page = page > 0 ? page : 1;
      let base = param || GODA_CATEGORY_PARAMS[category] || "manga";
      if (base.charAt(0) === "/") base = base.slice(1);
      base = base.replace(/^\/+|\/+$/g, "");
      if (!/^(manga|manga-genre\/[a-z-]+|manga-tag\/[a-z-]+)$/.test(base)) {
        base = "manga";
      }
      const path = "/" + base + (page > 1 ? "/page/" + page : "");
      const html = await godaFetchHtml(path);
      return godaParseCardList(html, page);
    },
  };

  favorites = {
    multiFolder: false,
    addOrDelFavorite: async (comicId, folderId, isAdding) => {
      if (!this.jwt) throw new Error("请先登录 GoDa 漫画账号");
      const mid = await this.gdResolveMid(comicId);
      let json;
      try {
        json = await godaApiRequest(
          "/api/user/bookmark",
          "POST",
          Object.assign({ "Content-Type": "application/json" }, this.gdAuthHeaders()),
          JSON.stringify({
            mids: [Number(mid)],
            action: isAdding ? "add" : "remove",
          })
        );
      } catch (error) {
        if (error.httpStatus === 401 || error.httpStatus === 403) {
          this.gdClearAuth();
          throw new Error("Login expired");
        }
        throw error;
      }
      if (json.status != null && Number(json.status) !== 200) {
        throw new Error("GoDa漫画收藏操作失败：" + String(json.message || json.status));
      }
      this._meCache = null;
      this._meCacheAt = 0;
      return "ok";
    },
    loadComics: async (page) => {
      page = page > 0 ? page : 1;
      const me = await this.gdGetMe(false);
      const start = (page - 1) * GODA_FAVORITES_PAGE_SIZE;
      const slice = me.bookmarks.slice(start, start + GODA_FAVORITES_PAGE_SIZE);
      const comics = [];
      for (const item of slice) {
        if (!item || typeof item !== "object") continue;
        const slug = String(item.slug || item.id || "");
        if (!slug) continue;
        comics.push({
          id: slug,
          title: godaClean(item.title) || slug,
          subTitle: godaClean(item.lastChapter),
          cover: godaAbsoluteUrl(item.cover),
        });
      }
      return {
        comics: comics,
        maxPage: Math.ceil(me.bookmarks.length / GODA_FAVORITES_PAGE_SIZE),
      };
    },
  };

  comic = {
    loadInfo: async (comicId) => {
      const slug = godaNormalizeSlug(comicId);
      if (!slug) throw new Error("GoDa漫画：无效的漫画 ID");
      const html = await godaFetchHtml("/manga/" + encodeURIComponent(slug));
      const meta = godaParseDetailMeta(html, slug);
      this._midBySlug[slug] = meta.mid;
      const api = await godaFetchMangaData(meta.mid);
      const chapters = godaBuildChapters(api.chapters, meta.firstChapterId);
      if (chapters.length === 0) {
        throw new Error("GoDa漫画：该漫画暂时没有可用章节");
      }

      let isFavorite = false;
      if (this.jwt) {
        try {
          isFavorite = await this.gdIsFavorite(meta.mid);
        } catch (error) {
          console.warn("GoDa漫画读取收藏状态失败:", error && error.message ? error.message : error);
        }
      }

      const statusText = godaStatusLabel(api.status, meta.statusText);
      const lastUpdated = (Array.isArray(api.chapters) ? api.chapters : [])
        .map((item) => godaDateOnly(item && item.attributes && item.attributes.updatedAt))
        .filter(Boolean)
        .sort()
        .pop();
      const tagMap = {};
      if (meta.authors.length > 0) tagMap["作者"] = meta.authors.slice();
      if (statusText) tagMap["状态"] = [statusText];
      if (meta.genres.length > 0) tagMap["地区"] = meta.genres;
      if (meta.tags.length > 0) tagMap["标签"] = meta.tags;

      return {
        title: meta.title || godaClean(api.title) || slug,
        cover: meta.cover || godaAbsoluteUrl(api.cover),
        description: meta.description || godaClean(api.desc),
        tags: tagMap,
        updateTime: meta.updateTime || lastUpdated || "",
        chapters: chapters,
        isFavorite: isFavorite,
        subId: String(meta.mid),
      };
    },

    loadEp: async (comicId, epId) => {
      const id = String(epId == null ? "" : epId).trim();
      if (!id) throw new Error("GoDa漫画：无效的章节 ID");
      const mid = await this.gdResolveMid(comicId);
      const data = await godaFetchChapterData(mid, id);
      const images = godaImageUrlFromInfo(data.info);
      if (images.length === 0) {
        throw new Error("GoDa漫画：本章没有可用图片");
      }
      return { images: images };
    },
  };
}
