// 龙禁漫（longjm.com）VeneraNext 漫画源
// 站点为服务端渲染 HTML；章节图片地址直接位于章节页的 data-src 属性中。
// 主站连接失败时会切换到页脚提供的备用域名，网页入口与图片域名均不写死。

const LJ_BASES = [
  "https://longjm.com",
  "https://long52.com",
  "https://long92.org",
  "https://long91.xyz",
  "https://long91.org",
  "https://longjm.org",
  "https://52longjm.com",
];

// 页脚公布的全部备用域名，用于识别从任意入口分享的漫画链接。
const LJ_LINK_DOMAINS = [];
const LJ_SITE_DOMAINS = [
  "longjm.com",
  "long52.com",
  "long92.org",
  "long91.xyz",
  "long91.org",
  "long91.com",
  "long7.org",
  "long5.org",
  "longjm.org",
  "52longjm.com",
  "long9.xyz",
  "long6.xyz",
  "long82.com",
  "long81.com",
  "long7.xyz",
];
for (let i = 0; i < LJ_SITE_DOMAINS.length; i++) {
  LJ_LINK_DOMAINS.push(LJ_SITE_DOMAINS[i]);
  LJ_LINK_DOMAINS.push("www." + LJ_SITE_DOMAINS[i]);
}

const LJ_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";

const LJ_IMAGE_ACCEPT =
  "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8";

// 分类路径来自 /bookcata 的“分类 / 进度 / 排序”筛选器。
const LJ_CATEGORY_ITEMS = [
  { key: "all", label: "全部", path: "all" },
  { key: "hanman", label: "韩漫", path: "韩漫" },
  { key: "riman", label: "日漫", path: "日漫" },
  { key: "3d", label: "3D漫画", path: "3D漫画" },
  { key: "meinv", label: "美女", path: "美女" },
  { key: "danben", label: "单本", path: "单本" },
];
const LJ_CATEGORY_BY_KEY = {};
const LJ_CATEGORY_BY_LABEL = {};
for (let i = 0; i < LJ_CATEGORY_ITEMS.length; i++) {
  LJ_CATEGORY_BY_KEY[LJ_CATEGORY_ITEMS[i].key] = LJ_CATEGORY_ITEMS[i];
  LJ_CATEGORY_BY_LABEL[LJ_CATEGORY_ITEMS[i].label] = LJ_CATEGORY_ITEMS[i];
}

const LJ_STATUS_VALUES = ["all", "completed", "serialized"];
const LJ_SORT_VALUES = ["time", "hits"];

const LJ_EXPLORE_LISTS = [
  ["最新更新", "/newbook"],
  ["新书发布", "/newbook/newbook"],
  ["站长推荐", "/newbook/recommend"],
  ["热搜榜", "/hotsearch"],
  ["周榜", "/bookrank/weekly"],
  ["日榜", "/bookrank/daily"],
  ["月榜", "/bookrank/monthly"],
  ["总榜", "/bookrank/all"],
];

let ljBaseIndex = 0;

function ljCurrentBase() {
  return LJ_BASES[ljBaseIndex] || LJ_BASES[0];
}

function ljClean(value) {
  return String(value == null ? "" : value).replace(/\s+/g, " ").trim();
}

function ljDecodeHtml(value) {
  return String(value == null ? "" : value).replace(
    /&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi,
    function (all, token) {
      const lower = String(token).toLowerCase();
      if (lower === "amp") return "&";
      if (lower === "lt") return "<";
      if (lower === "gt") return ">";
      if (lower === "quot") return '"';
      if (lower === "apos") return "'";
      if (lower === "nbsp") return " ";
      let code = 0;
      if (lower.indexOf("#x") === 0) code = parseInt(lower.slice(2), 16);
      else if (lower.charAt(0) === "#") code = parseInt(lower.slice(1), 10);
      if (code > 0 && code <= 0x10ffff) return String.fromCodePoint(code);
      return all;
    }
  );
}

function ljAttr(node, name) {
  if (!node || !node.attributes) return "";
  const value = node.attributes[name];
  return value == null ? "" : ljDecodeHtml(String(value)).trim();
}

function ljAbsoluteUrl(value) {
  const text = String(value == null ? "" : value).trim();
  if (!text) return "";
  if (/^data:/i.test(text)) return "";
  if (/^https?:\/\//i.test(text)) return text;
  if (text.indexOf("//") === 0) return "https:" + text;
  if (text.charAt(0) === "/") return ljCurrentBase() + text;
  return ljCurrentBase() + "/" + text;
}

function ljIsPlaceholderImage(value) {
  const text = String(value == null ? "" : value).trim();
  if (!text) return true;
  if (/^data:image\//i.test(text)) return true;
  if (/\/imgs\/error\.(?:gif|png|jpe?g|webp)(?:[?#]|$)/i.test(text)) return true;
  if (/\/template\//i.test(text)) return true;
  if (/(?:^|\/)(?:loading|loading_s|pic_loading)\.(?:gif|png|jpe?g|webp)(?:[?#]|$)/i.test(text)) {
    return true;
  }
  return false;
}

function ljImageSource(image) {
  if (!image) return "";
  const names = [
    "data-original",
    "data-src",
    "data-lazy-src",
    "data-url",
    "src",
  ];
  for (let i = 0; i < names.length; i++) {
    const raw = ljAttr(image, names[i]);
    if (!raw || ljIsPlaceholderImage(raw)) continue;
    const absolute = ljAbsoluteUrl(raw);
    if (absolute) return absolute;
  }
  return "";
}

function ljPageNumber(page) {
  const value = Number(page);
  return isFinite(value) && value >= 1 ? Math.floor(value) : 1;
}

function ljSleep(ms) {
  return new Promise(function (resolve) {
    setTimeout(resolve, ms);
  });
}

function ljExtractComicId(value) {
  let text = String(value == null ? "" : value).trim();
  if (!text) return "";
  if (/^https?:\/\//i.test(text) || text.indexOf("//") === 0) {
    text = text.replace(/^https?:\/\//i, "").replace(/^\/\//, "");
    const slash = text.indexOf("/");
    if (slash < 0) return "";
    text = text.slice(slash);
  }
  text = text.split("#")[0].split("?")[0];
  const pathMatch = /\/manhua\/(\d+)(?:\.html)?(?:\/|$)/i.exec(text);
  if (pathMatch) return pathMatch[1];
  const bare = text.replace(/^\/+|\/+$/g, "").replace(/\.html?$/i, "");
  return /^\d+$/.test(bare) ? bare : "";
}

function ljNormalizeChapterId(value) {
  let text = String(value == null ? "" : value).trim();
  if (!text) return "";
  const isPath =
    /^https?:\/\//i.test(text) ||
    text.indexOf("//") === 0 ||
    text.charAt(0) === "/";
  if (isPath && (/^https?:\/\//i.test(text) || text.indexOf("//") === 0)) {
    text = text.replace(/^https?:\/\//i, "").replace(/^\/\//, "");
    const slash = text.indexOf("/");
    if (slash < 0) return "";
    text = text.slice(slash);
  }
  text = text.split("#")[0].split("?")[0];
  if (!isPath && text.indexOf("/") >= 0) return "";
  const parts = text.split("/").filter(function (part) {
    return !!part;
  });
  if (parts.length === 0) return "";
  let candidate = parts[parts.length - 1];
  candidate = candidate.replace(/\.html?$/i, "");
  try {
    candidate = decodeURIComponent(candidate);
  } catch (error) {
    return "";
  }
  return /^[A-Za-z0-9_-]+$/.test(candidate) ? candidate : "";
}

function ljMirrorError(error, noMirror) {
  if (error && noMirror) error.ljNoMirror = true;
  return error;
}

async function ljFetchFromBase(base, path) {
  const url = /^https?:\/\//i.test(path) ? path : base + path;
  let lastError = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    let response = null;
    try {
      response = await Network.get(url, {
        "User-Agent": LJ_UA,
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
        "Accept-Language": "zh-CN,zh;q=0.9",
        Referer: base + "/",
        "cache-time": "no",
      });
    } catch (error) {
      const message = error && error.message ? error.message : String(error);
      lastError = new Error("龙禁漫：网络请求失败（" + message + "）");
      if (attempt < 3) {
        await ljSleep(400 * attempt);
        continue;
      }
      break;
    }

    const status = Number(response && response.status);
    const body = response && response.body != null ? String(response.body) : "";
    if (status === 200 && body) return body;
    if (status === 200) {
      lastError = new Error("龙禁漫：站点返回了空页面");
      if (attempt < 3) {
        await ljSleep(300 * attempt);
        continue;
      }
      break;
    }
    if (status === 404) {
      throw ljMirrorError(
        new Error("龙禁漫：页面不存在或作品已下架（HTTP 404）"),
        true
      );
    }
    if (status === 429) {
      lastError = new Error("龙禁漫：请求过于频繁，请稍后再试（HTTP 429）");
      if (attempt < 3) {
        await ljSleep(2500 * attempt);
        continue;
      }
      throw ljMirrorError(lastError, true);
    }
    if (status === 403) {
      lastError = new Error("龙禁漫：站点拒绝了请求（HTTP 403）");
      if (attempt < 2) {
        await ljSleep(500);
        continue;
      }
      break;
    }
    if (status >= 500 && status <= 599) {
      lastError = new Error("龙禁漫：站点暂时不可用（HTTP " + status + "）");
      if (attempt < 3) {
        await ljSleep(500 * attempt);
        continue;
      }
      break;
    }
    throw ljMirrorError(
      new Error("龙禁漫：站点请求失败（HTTP " + status + "）"),
      true
    );
  }
  if (lastError) throw lastError;
  throw new Error("龙禁漫：网络请求失败");
}

async function ljFetchHtml(path) {
  let lastError = null;
  const startIndex = ljBaseIndex;
  for (let offset = 0; offset < LJ_BASES.length; offset++) {
    const index = (startIndex + offset) % LJ_BASES.length;
    const base = LJ_BASES[index];
    try {
      const html = await ljFetchFromBase(base, path);
      ljBaseIndex = index;
      return html;
    } catch (error) {
      if (error && error.ljNoMirror) throw error;
      lastError = error;
    }
  }
  if (lastError) throw lastError;
  throw new Error("龙禁漫：所有线路都无法连接");
}

function ljComicsFromNodes(nodes) {
  const comics = [];
  const seen = {};
  if (!nodes) return comics;
  for (let i = 0; i < nodes.length; i++) {
    const anchor = nodes[i];
    if (!anchor) continue;
    const href = ljAttr(anchor, "href");
    const id = ljExtractComicId(href);
    if (!id || seen[id]) continue;

    const image = anchor.querySelector("img");
    const cover = ljImageSource(image);
    let title = ljClean(ljAttr(anchor, "title"));
    if (!title) {
      const titleNode = anchor.querySelector(".module-poster-item-title");
      title = titleNode ? ljClean(titleNode.text) : "";
      title = title.replace(/^\d+\.\s*/, "");
    }
    if (!title && image) title = ljClean(ljAttr(image, "alt"));
    if (!title) title = id;

    const comic = { id: id, title: title, cover: cover };
    const subtitleNode = anchor.querySelector(".module-item-note");
    const subtitle = subtitleNode ? ljClean(subtitleNode.text) : "";
    if (subtitle && subtitle !== title) comic.subtitle = subtitle;
    seen[id] = true;
    comics.push(comic);
  }
  return comics;
}

function ljParseMaxPage(doc, page) {
  let maxPage = page;
  const links = doc.querySelectorAll(".page-link");
  for (let i = 0; i < links.length; i++) {
    const href = ljAttr(links[i], "href");
    let match = /\/page\/(\d+)(?:[?#]|$)/.exec(href);
    if (!match) match = /[?&]page=(\d+)(?:[&#]|$)/.exec(href);
    if (!match) continue;
    const value = parseInt(match[1], 10);
    if (isFinite(value) && value > maxPage) maxPage = value;
  }
  return maxPage;
}

function ljParseComicList(html, page) {
  const current = ljPageNumber(page);
  const doc = new HtmlDocument(html);
  try {
    const nodes = doc.querySelectorAll(".module-poster-item");
    return {
      comics: ljComicsFromNodes(nodes),
      maxPage: ljParseMaxPage(doc, current),
    };
  } finally {
    doc.dispose();
  }
}

function ljParseHome(html) {
  const doc = new HtmlDocument(html);
  try {
    const sections = [];
    const modules = doc.querySelectorAll(".module");
    for (let i = 0; i < modules.length; i++) {
      const block = modules[i];
      const heading = block.querySelector(".module-title");
      if (!heading) continue;
      let title = ljClean(heading.text);
      const en = heading.querySelector(".module-title-en");
      if (en) {
        const enText = ljClean(en.text);
        if (enText && title.slice(-enText.length) === enText) {
          title = title.slice(0, title.length - enText.length).trim();
        }
      }
      title = title.replace(/(newbook|recommend|completed)$/i, "").trim();
      if (!title) continue;

      const nodes = block.querySelectorAll(".module-poster-item");
      if (!nodes || nodes.length === 0) continue;
      const comics = ljComicsFromNodes(nodes);
      if (comics.length === 0) continue;
      sections.push({ title: title, comics: comics, viewMore: null });
    }
    if (sections.length === 0) {
      throw new Error("龙禁漫：首页结构已变化，未能读取推荐分区");
    }
    return sections;
  } finally {
    doc.dispose();
  }
}

function ljFormatDate(date) {
  if (!date || isNaN(date.getTime())) return "";
  const year = date.getFullYear();
  const month = ("0" + (date.getMonth() + 1)).slice(-2);
  const day = ("0" + date.getDate()).slice(-2);
  return year + "-" + month + "-" + day;
}

function ljMakeDate(year, month, day) {
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

function ljMonthDayDate(month, day) {
  const now = new Date();
  let date = ljMakeDate(now.getFullYear(), month, day);
  if (!date) return "";
  if (date.getTime() > now.getTime() + 2 * 24 * 60 * 60 * 1000) {
    date = ljMakeDate(now.getFullYear() - 1, month, day);
  }
  return date ? ljFormatDate(date) : "";
}

function ljNormalizeUpdateTime(value) {
  const text = ljClean(value);
  if (!text) return "";
  let match = /^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})(?:$|[ T])/.exec(text);
  if (match) {
    return ljFormatDate(ljMakeDate(Number(match[1]), Number(match[2]), Number(match[3])));
  }
  match = /^(\d{4})年(\d{1,2})月(\d{1,2})日/.exec(text);
  if (match) {
    return ljFormatDate(ljMakeDate(Number(match[1]), Number(match[2]), Number(match[3])));
  }
  match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  if (match) {
    return ljFormatDate(ljMakeDate(Number(match[3]), Number(match[1]), Number(match[2])));
  }
  match = /^(\d{1,2})[-\/.](\d{1,2})$/.exec(text);
  if (match) return ljMonthDayDate(Number(match[1]), Number(match[2]));
  match = /^(\d{1,2})月(\d{1,2})日$/.exec(text);
  if (match) return ljMonthDayDate(Number(match[1]), Number(match[2]));

  const now = new Date();
  if (/^刚刚|^今天/.test(text)) return ljFormatDate(now);
  if (/^昨天/.test(text)) {
    return ljFormatDate(new Date(now.getTime() - 24 * 60 * 60 * 1000));
  }
  if (/^前天/.test(text)) {
    return ljFormatDate(new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000));
  }
  match = /(\d+)\s*(秒|分钟|分|小时|天|日|周|个月|月|年)(?:之前|前)/.exec(text);
  if (match) {
    const amount = Number(match[1]);
    const unit = match[2];
    let milliseconds = 0;
    if (unit === "秒") milliseconds = amount * 1000;
    else if (unit === "分钟" || unit === "分") milliseconds = amount * 60 * 1000;
    else if (unit === "小时") milliseconds = amount * 60 * 60 * 1000;
    else if (unit === "天" || unit === "日") milliseconds = amount * 24 * 60 * 60 * 1000;
    else if (unit === "周") milliseconds = amount * 7 * 24 * 60 * 60 * 1000;
    else if (unit === "个月" || unit === "月") milliseconds = amount * 30 * 24 * 60 * 60 * 1000;
    else if (unit === "年") milliseconds = amount * 365 * 24 * 60 * 60 * 1000;
    if (milliseconds > 0) {
      return ljFormatDate(new Date(now.getTime() - milliseconds));
    }
  }
  return "";
}

function ljParseUpdateField(value) {
  const text = ljClean(value);
  if (!text) return { status: "", dateText: "" };
  const labels = [
    "连载暂停",
    "連載暫停",
    "连载中",
    "連載中",
    "已完结",
    "已完結",
    "完结",
    "完結",
    "休刊",
    "暂停",
    "连载",
    "連載",
  ];
  for (let i = 0; i < labels.length; i++) {
    if (text.indexOf(labels[i]) === 0) {
      return {
        status: labels[i],
        dateText: text.slice(labels[i].length).trim(),
      };
    }
  }
  const parts = text.split(/\s+/);
  if (
    parts.length > 1 &&
    /(?:载|載|完|結|结|休|停)/.test(parts[0]) &&
    !/\d/.test(parts[0])
  ) {
    return {
      status: parts[0],
      dateText: parts.slice(1).join(" ").trim(),
    };
  }
  return { status: "", dateText: text };
}

function ljStripBookMarks(value) {
  let text = ljClean(value);
  const match = /^《([\s\S]*)》$/.exec(text);
  if (match) text = match[1].trim();
  return text;
}

function ljParseDetail(html, comicId) {
  const doc = new HtmlDocument(html);
  try {
    const info = doc.querySelector(".module-info");
    const heading =
      doc.querySelector(".module-info-heading h1") || doc.querySelector("h1");
    if (!info || !heading) {
      throw new Error("龙禁漫：漫画不存在或页面结构已变化");
    }
    const title = ljStripBookMarks(heading.text);
    if (!title) throw new Error("龙禁漫：无法读取漫画标题");

    const coverImage = doc.querySelector(".module-info-poster img");
    const cover = ljImageSource(coverImage);

    let author = "";
    let updateText = "";
    const fields = info.querySelectorAll(".module-info-item");
    for (let i = 0; i < fields.length; i++) {
      const field = fields[i];
      const labelNode = field.querySelector(".module-info-item-title");
      if (!labelNode) continue;
      const label = ljClean(labelNode.text).replace(/[:：]\s*$/, "");
      const content = field.querySelector(".module-info-item-content");
      const value = content ? ljClean(content.text) : "";
      if (label === "作者" || label === "作者名" || label === "漫画作者") {
        author = value;
      } else if (label === "更新" || label === "更新时间" || label === "状态") {
        updateText = value;
      }
    }

    const authors = [];
    const authorText = author.replace(/[\/／\s]+$/g, "").trim();
    if (authorText) {
      const authorParts = authorText.split(/[,，、&＆/／]+/);
      for (let i = 0; i < authorParts.length; i++) {
        const name = ljClean(authorParts[i]);
        if (name && authors.indexOf(name) < 0) authors.push(name);
      }
    }

    const genres = [];
    const genreNodes = doc.querySelectorAll(".module-info-tag-link a");
    for (let i = 0; i < genreNodes.length; i++) {
      const genre = ljClean(genreNodes[i].text).replace(/[\/／]+$/, "").trim();
      if (genre && genres.indexOf(genre) < 0) genres.push(genre);
    }

    const update = ljParseUpdateField(updateText);
    const updateTime = ljNormalizeUpdateTime(update.dateText);
    const tags = {};
    if (authors.length > 0) tags["作者"] = authors;
    if (update.status) tags["状态"] = [update.status];
    if (genres.length > 0) tags["标签"] = genres;

    let description = "";
    const introNode = doc.querySelector(".module-info-introduction-content");
    if (introNode) {
      const paragraphs = introNode.querySelectorAll("p");
      const lines = [];
      for (let i = 0; i < paragraphs.length; i++) {
        const line = ljClean(paragraphs[i].text);
        if (line) lines.push(line);
      }
      description = lines.length > 0 ? lines.join("\n") : ljClean(introNode.text);
    }

    const chapters = [];
    const seenChapters = {};
    const chapterNodes = doc.querySelectorAll(".module-play-list-link");
    for (let i = 0; i < chapterNodes.length; i++) {
      const link = chapterNodes[i];
      const chapterId = ljNormalizeChapterId(ljAttr(link, "href"));
      if (!chapterId || seenChapters[chapterId]) continue;
      seenChapters[chapterId] = true;
      const span = link.querySelector("span");
      let chapterTitle = span ? ljClean(span.text) : "";
      if (!chapterTitle) chapterTitle = ljClean(link.text);
      if (!chapterTitle) chapterTitle = ljClean(ljAttr(link, "title"));
      const prefixes = [title + "-", "《" + title + "》-"];
      for (let j = 0; j < prefixes.length; j++) {
        if (chapterTitle.indexOf(prefixes[j]) === 0) {
          chapterTitle = chapterTitle.slice(prefixes[j].length).trim();
          break;
        }
      }
      if (!chapterTitle) chapterTitle = "第" + (chapters.length + 1) + "话";
      chapters.push({ id: chapterId, title: chapterTitle });
    }

    const recommendations = ljComicsFromNodes(
      doc.querySelectorAll(".module-poster-item")
    ).filter(function (item) {
      return item.id !== comicId;
    });

    const result = {
      title: title,
      cover: cover,
      tags: tags,
      chapters: chapters,
      url: ljCurrentBase() + "/manhua/" + comicId + ".html",
    };
    if (description) result.description = description;
    if (updateTime) result.updateTime = updateTime;
    if (chapters.length > 0) {
      result.subtitle = chapters[chapters.length - 1].title;
    }
    if (recommendations.length > 0) result.recommend = recommendations;
    return result;
  } finally {
    doc.dispose();
  }
}

function ljParseChapterImages(html) {
  const doc = new HtmlDocument(html);
  try {
    let nodes = doc.querySelectorAll(".img-wrap img");
    if (!nodes || nodes.length === 0) {
      nodes = doc.querySelectorAll(".content center img");
    }
    if (!nodes || nodes.length === 0) {
      nodes = doc.querySelectorAll(".content img");
    }
    const indexed = [];
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      const url = ljImageSource(node);
      if (!url) continue;
      const rawIndex = ljAttr(node, "data-index");
      const parsedIndex = rawIndex === "" ? NaN : Number(rawIndex);
      const index =
        isFinite(parsedIndex) && parsedIndex >= 0 ? Math.floor(parsedIndex) : i;
      indexed.push({ index: index, order: i, url: url });
    }
    indexed.sort(function (left, right) {
      if (left.index !== right.index) return left.index - right.index;
      return left.order - right.order;
    });
    const images = [];
    for (let i = 0; i < indexed.length; i++) images.push(indexed[i].url);
    if (images.length === 0) {
      throw new Error("龙禁漫：本章暂无可用图片或章节已下架");
    }
    return images;
  } finally {
    doc.dispose();
  }
}

function ljResolveCategoryKey(param, category) {
  const rawParam = ljClean(param);
  if (rawParam) {
    if (Object.prototype.hasOwnProperty.call(LJ_CATEGORY_BY_KEY, rawParam)) {
      return rawParam;
    }
    const byLabel = LJ_CATEGORY_BY_LABEL[rawParam];
    if (byLabel) return byLabel.key;
    for (let i = 0; i < LJ_CATEGORY_ITEMS.length; i++) {
      if (LJ_CATEGORY_ITEMS[i].path === rawParam) {
        return LJ_CATEGORY_ITEMS[i].key;
      }
    }
  }
  const label = ljClean(category);
  if (label && LJ_CATEGORY_BY_LABEL[label]) return LJ_CATEGORY_BY_LABEL[label].key;
  return "";
}

function ljOptionValue(options, index, allowed, fallback) {
  const raw = Array.isArray(options) ? String(options[index] || "") : "";
  return allowed.indexOf(raw) >= 0 ? raw : fallback;
}

function ljBuildCategoryPath(key, status, sort, page) {
  const item = LJ_CATEGORY_BY_KEY[key];
  const current = ljPageNumber(page);
  let path =
    "/bookcata/" +
    encodeURIComponent(item.path) +
    "/ob/" +
    encodeURIComponent(sort) +
    "/st/" +
    encodeURIComponent(status);
  if (current > 1) path += "/page/" + current;
  return path;
}

function ljCategoryTarget(item) {
  return {
    page: "category",
    attributes: { category: item.label, param: item.key },
  };
}

const LJ_CATEGORY_PARTS = [
  {
    name: "分类",
    type: "fixed",
    categories: LJ_CATEGORY_ITEMS.map(function (item) {
      return { label: item.label, target: ljCategoryTarget(item) };
    }),
  },
];

function ljImageHeaders() {
  return {
    "User-Agent": LJ_UA,
    Referer: ljCurrentBase() + "/",
    Accept: LJ_IMAGE_ACCEPT,
    "Accept-Language": "zh-CN,zh;q=0.9",
  };
}

class LongjmSource extends ComicSource {
  name = "龙禁漫";
  key = "longjm";
  version = "1.0.0";
  minAppVersion = "1.20.0";
  url = "";

  search = {
    optionList: [],
    load: async (keyword, options, page) => {
      const text = ljClean(keyword);
      const current = ljPageNumber(page);
      if (!text) return { comics: [], maxPage: 1 };
      const path =
        current === 1
          ? "/cata.php?key=" + encodeURIComponent(text)
          : "/search/" + encodeURIComponent(text) + "/page/" + current;
      const html = await ljFetchHtml(path);
      return ljParseComicList(html, current);
    },
  };

  explore = [
    {
      title: "首页推荐",
      type: "multiPartPage",
      load: async () => ljParseHome(await ljFetchHtml("/")),
    },
  ].concat(
    LJ_EXPLORE_LISTS.map(function (entry) {
      return {
        title: entry[0],
        type: "multiPageComicList",
        load: async (page) => {
          const current = ljPageNumber(page);
          if (current > 1) return { comics: [], maxPage: 1 };
          const html = await ljFetchHtml(entry[1]);
          const result = ljParseComicList(html, 1);
          result.maxPage = 1;
          return result;
        },
      };
    })
  );

  category = {
    title: "龙禁漫分类",
    parts: LJ_CATEGORY_PARTS,
    enableRankingPage: false,
  };

  categoryComics = {
    optionList: [
      {
        label: "进度",
        options: ["all-全部", "completed-已完结", "serialized-更新中"],
      },
      {
        label: "排序",
        options: ["time-按时间", "hits-按阅读"],
      },
    ],
    load: async (category, param, options, page) => {
      const key = ljResolveCategoryKey(param, category);
      if (!key) throw new Error("龙禁漫：未知的分类");
      const current = ljPageNumber(page);
      const status = ljOptionValue(options, 0, LJ_STATUS_VALUES, "all");
      const sort = ljOptionValue(options, 1, LJ_SORT_VALUES, "time");
      const html = await ljFetchHtml(
        ljBuildCategoryPath(key, status, sort, current)
      );
      return ljParseComicList(html, current);
    },
  };

  comic = {
    link: {
      domains: LJ_LINK_DOMAINS,
      linkToId: (url) => {
        const text = String(url == null ? "" : url).trim();
        if (!text) return null;
        const match = /^(?:https?:\/\/)?([^\/?#]+)(\/[^?#]*)?/i.exec(text);
        if (!match) return null;
        const host = String(match[1]).toLowerCase().replace(/:\d+$/, "");
        if (LJ_LINK_DOMAINS.indexOf(host) < 0) return null;
        const path = match[2] || "";
        const idMatch = /^\/manhua\/(\d+)(?:\.html)?(?:\/|$)/i.exec(path);
        return idMatch ? idMatch[1] : null;
      },
    },

    onClickTag: (namespace, tag) => {
      const label = ljClean(tag);
      if (!label) return null;
      const ns = ljClean(namespace).toLowerCase();
      if (
        ns === "作者" ||
        ns === "author" ||
        ns === "authors" ||
        ns === "artist" ||
        ns === "artists" ||
        ns === "画师"
      ) {
        return {
          page: "search",
          attributes: { text: label, options: [] },
        };
      }
      if (
        ns === "状态" ||
        ns === "status" ||
        ns === "连载状态" ||
        ns === "連載狀態"
      ) {
        return null;
      }
      if (
        ns === "标签" ||
        ns === "tag" ||
        ns === "tags" ||
        ns === "分类" ||
        ns === "题材" ||
        ns === "类型" ||
        ns === "genre" ||
        ns === "category"
      ) {
        const category = LJ_CATEGORY_BY_LABEL[label];
        if (category) return ljCategoryTarget(category);
        return {
          page: "search",
          attributes: { text: label, options: [] },
        };
      }
      return null;
    },

    loadInfo: async (id) => {
      const comicId = ljExtractComicId(id);
      if (!comicId) throw new Error("龙禁漫：无效的漫画 ID");
      const html = await ljFetchHtml("/manhua/" + comicId + ".html");
      return ljParseDetail(html, comicId);
    },

    loadEp: async (comicId, epId) => {
      const cid = ljExtractComicId(comicId);
      const chapterId = ljNormalizeChapterId(epId);
      if (!cid) throw new Error("龙禁漫：无效的漫画 ID");
      if (!chapterId) throw new Error("龙禁漫：无效的章节 ID");
      const html = await ljFetchHtml(
        "/manhua/" +
          encodeURIComponent(cid) +
          "/" +
          encodeURIComponent(chapterId) +
          ".html"
      );
      return { images: ljParseChapterImages(html) };
    },

    onImageLoad: (url) => ({
      url: url,
      headers: ljImageHeaders(),
    }),

    onThumbnailLoad: (url) => ({
      url: url,
      headers: ljImageHeaders(),
    }),
  };
}
