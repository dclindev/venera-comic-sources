// 漫画库（www.manhuaku.com.cn）VeneraNext 漫画源
// 站点为服务端渲染网页；详情页仅输出最近 12 话，完整目录由 POST /comic/{id} 补齐。
// 章节图片直接位于阅读页的 data-src 中，主图床失败时按 VeneraNext 的恢复接口切换备用域名。

const MHK_BASE = "https://www.manhuaku.com.cn";
const MHK_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";
const MHK_IMAGE_ACCEPT =
  "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8";

// 2026-12-30 实测主线路及两条备用线路可访问；线路接口中的 image3 对当前图片返回 404，故不纳入恢复链。
const MHK_IMAGE_BASES = [
  "https://image1.manhuaku.com.cn",
  "https://us2.manhuaku.com.cn",
  "https://us1.manhuaku.com.cn",
];

const MHK_REGIONS = [
  { key: "category:1", label: "日本漫画", categoryId: "1" },
  { key: "category:2", label: "韩国漫画", categoryId: "2" },
  { key: "category:3", label: "大陆漫画", categoryId: "3" },
];

// 来自 /categories 的“标签”筛选器，保持站点原始顺序；id 79 与 id 43 同名，是站点独立标签。
const MHK_TAGS = [
  ["1", "节操"], ["2", "冒險"], ["3", "轻小说"], ["4", "爱情"],
  ["5", "魔幻"], ["6", "冒险"], ["7", "轻改"], ["8", "竞技"],
  ["9", "励志"], ["10", "奇幻"], ["11", "校园"], ["12", "搞笑"],
  ["13", "欢乐"], ["14", "萌系"], ["15", "热血"], ["16", "悬疑"],
  ["17", "性转"], ["18", "历史"], ["19", "战争"], ["20", "伪娘"],
  ["21", "格斗"], ["22", "科幻"], ["23", "后宫"], ["24", "生活"],
  ["25", "百合"], ["26", "四格"], ["27", "音乐"], ["28", "舞蹈"],
  ["29", "美食"], ["30", "职场"], ["31", "灵异"], ["32", "惊悚"],
  ["33", "治愈"], ["34", "耽美"], ["35", "重生"], ["36", "异界"],
  ["37", "机战"], ["38", "恐怖"], ["39", "末世"], ["40", "末日"],
  ["41", "战斗"], ["42", "玄幻"], ["43", "穿越"], ["44", "游戏"],
  ["45", "都市"], ["46", "系统"], ["47", "修仙"], ["48", "诡异"],
  ["49", "复仇"], ["50", "宫廷"], ["51", "女主"], ["52", "异能"],
  ["53", "逆袭"], ["54", "武侠"], ["55", "侦探"], ["56", "舰娘"],
  ["57", "AA"], ["58", "生存"], ["59", "转生"], ["60", "东方"],
  ["61", "长篇"], ["62", "仙侠"], ["63", "言情"], ["64", "性转换"],
  ["65", "病娇"], ["66", "魔法"], ["67", "歡樂向"], ["68", "推理"],
  ["69", "愛情"], ["70", "宅系"], ["71", "TL"], ["72", "C105"],
  ["73", "C108"], ["74", "爱倩"], ["75", "古风"], ["76", "其他"],
  ["77", "神鬼"], ["78", "网游"], ["79", "穿越"], ["80", "日常"],
];

const MHK_CATEGORY_BY_KEY = {};
const MHK_REGION_BY_LABEL = {};
const MHK_TAG_BY_KEY = {};
const MHK_TAG_BY_LABEL = {};
for (let i = 0; i < MHK_REGIONS.length; i++) {
  const region = MHK_REGIONS[i];
  MHK_CATEGORY_BY_KEY[region.key] = region.label;
  MHK_REGION_BY_LABEL[region.label] = region;
}
for (let i = 0; i < MHK_TAGS.length; i++) {
  const tag = MHK_TAGS[i];
  const key = "tag:" + tag[0];
  MHK_CATEGORY_BY_KEY[key] = tag[1];
  MHK_TAG_BY_KEY[key] = { tagId: tag[0], label: tag[1] };
  // 同名标签保留第一个（id 43），避免点击“穿越”时误跳到只有 1 部作品的 id 79。
  if (!Object.prototype.hasOwnProperty.call(MHK_TAG_BY_LABEL, tag[1])) {
    MHK_TAG_BY_LABEL[tag[1]] = tag[0];
  }
}

const MHK_TAG_OPTIONS = [{ key: "all", label: "全部" }].concat(
  MHK_TAGS.map(function (tag) {
    return { key: "tag:" + tag[0], label: tag[1] };
  })
);
const MHK_REGION_OPTIONS = [{ key: "all", label: "全部" }].concat(
  MHK_REGIONS.map(function (region) {
    return { key: region.key, label: region.label };
  })
);

const MHK_STATUS_VALUES = {
  all: "",
  serialized: "1",
  completed: "2",
};

const MHK_RANKING_TITLES = ["人气榜", "新作榜", "收藏榜"];

function mhkClean(value) {
  return String(value == null ? "" : value).replace(/\s+/g, " ").trim();
}

function mhkDecodeHtml(value) {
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

function mhkAttr(node, name) {
  if (!node) return "";
  let value = "";
  if (typeof node.getAttribute === "function") {
    value = node.getAttribute(name);
  }
  if ((value == null || value === "") && node.attributes) {
    value = node.attributes[name];
  }
  return value == null ? "" : mhkDecodeHtml(String(value)).trim();
}

function mhkText(node) {
  if (!node) return "";
  let value = node.text;
  if (value == null) value = node.textContent;
  return mhkClean(mhkDecodeHtml(value == null ? "" : value));
}

function mhkEncodeUrlPath(value) {
  const text = String(value == null ? "" : value).trim();
  const match = /^(https?:\/\/[^\/?#]+)([^?#]*)(\?[^#]*)?(#.*)?$/i.exec(text);
  if (!match) return text;
  const path = String(match[2] || "")
    .split("/")
    .map(function (segment) {
      if (!segment) return "";
      let decoded = segment;
      try {
        decoded = decodeURIComponent(segment);
      } catch (error) {
        decoded = segment;
      }
      return encodeURIComponent(decoded);
    })
    .join("/");
  return match[1] + path + (match[3] || "") + (match[4] || "");
}

function mhkAbsoluteUrl(value) {
  const text = mhkClean(value);
  if (!text) return "";
  if (/^data:/i.test(text)) return "";
  if (/^https?:\/\//i.test(text)) return mhkEncodeUrlPath(text);
  if (text.indexOf("//") === 0) return mhkEncodeUrlPath("https:" + text);
  if (text.charAt(0) === "/") return mhkEncodeUrlPath(MHK_BASE + text);
  return mhkEncodeUrlPath(MHK_BASE + "/" + text);
}

function mhkLinePathUrl(value) {
  const text = mhkClean(value);
  if (!text) return "";
  if (/^https?:\/\//i.test(text)) return mhkEncodeUrlPath(text);
  if (text.indexOf("//") === 0) return mhkEncodeUrlPath("https:" + text);
  return mhkEncodeUrlPath(
    MHK_IMAGE_BASES[0] + (text.charAt(0) === "/" ? "" : "/") + text
  );
}

function mhkBackgroundUrl(node) {
  if (!node) return "";
  const style = mhkAttr(node, "style");
  if (!style) return "";
  const match = /background(?:-image)?\s*:\s*url\(\s*(['"]?)(.*?)\1\s*\)/i.exec(
    style
  );
  return match ? mhkAbsoluteUrl(match[2]) : "";
}

function mhkLooksLikePlaceholder(value) {
  const text = String(value == null ? "" : value).trim();
  if (!text) return true;
  if (/^data:image\//i.test(text)) return true;
  if (text.indexOf("/resource/image/") >= 0) return true;
  return /\/(?:loading|loading_s|placeholder|error)[^\/]*\.(?:gif|png|jpe?g|webp)(?:[?#]|$)/i.test(
    text
  );
}

function mhkImageFromTag(image) {
  if (!image) return "";
  const names = [
    "data-src",
    "data-original",
    "data-lazy-src",
    "data-url",
    "src",
  ];
  for (let i = 0; i < names.length; i++) {
    const value = mhkAttr(image, names[i]);
    if (mhkLooksLikePlaceholder(value)) continue;
    const absolute = mhkAbsoluteUrl(value);
    if (absolute) return absolute;
  }
  return "";
}

function mhkPageNumber(page) {
  const value = Number(page);
  return isFinite(value) && value >= 1 ? Math.floor(value) : 1;
}

function mhkSleep(ms) {
  return new Promise(function (resolve) {
    setTimeout(resolve, ms);
  });
}

function mhkNormalizeNumber(value) {
  const text = String(value == null ? "" : value).trim();
  if (!/^\d+$/.test(text)) return "";
  const normalized = text.replace(/^0+/, "");
  return normalized || "";
}

function mhkNormalizeComicId(value) {
  let text = String(value == null ? "" : value).trim();
  if (!text) return "";
  const pathMatch = /\/comic\/(\d+)(?:\.html)?(?:[\/?#]|$)/i.exec(text);
  if (pathMatch) return mhkNormalizeNumber(pathMatch[1]);
  text = text.split("#")[0].split("?")[0];
  return mhkNormalizeNumber(text);
}

function mhkNormalizeEpisodeId(value) {
  const text = String(value == null ? "" : value).trim();
  if (!text) return "";
  const pathMatch = /\/chapter\/\d+-(\d+)\.html/i.exec(text);
  if (pathMatch) return mhkNormalizeNumber(pathMatch[1]);
  if (/^\d+$/.test(text)) return mhkNormalizeNumber(text);
  return "";
}

function mhkPagerInfo(doc, requestedPage) {
  let maxPage = 1;
  const input = doc.querySelector(".pager-input");
  if (input) {
    const value = parseInt(mhkAttr(input, "max"), 10);
    if (isFinite(value) && value >= 1) maxPage = value;
  } else {
    const links = doc.querySelectorAll(".pager a");
    for (let i = 0; i < links.length; i++) {
      const href = mhkAttr(links[i], "href");
      const match = /[?&]page=(\d+)(?:[&#]|$)/.exec(href);
      if (!match) continue;
      const value = parseInt(match[1], 10);
      if (isFinite(value) && value > maxPage) maxPage = value;
    }
  }
  return { maxPage: maxPage, requestedPage: mhkPageNumber(requestedPage) };
}

function mhkFetchHtml(path) {
  const url = /^https?:\/\//i.test(path) ? path : MHK_BASE + path;
  const headers = {
    "User-Agent": MHK_UA,
    Accept:
      "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
    "Accept-Language": "zh-CN,zh;q=0.9",
    Referer: MHK_BASE + "/",
    "cache-time": "no",
  };
  let lastError = null;

  async function request() {
    for (let attempt = 1; attempt <= 3; attempt++) {
      let response = null;
      try {
        response = await Network.get(url, headers);
      } catch (error) {
        lastError = error;
        if (attempt < 3) {
          await mhkSleep(400 * attempt);
          continue;
        }
        break;
      }

      const status = Number(response && response.status);
      const body =
        response && response.body != null ? String(response.body) : "";
      if (status === 200 && body) return body;
      if (status === 404) {
        throw new Error("漫画库：页面不存在或内容已下架（HTTP 404）");
      }
      if (status === 429) {
        lastError = new Error("漫画库：请求过于频繁，请稍后再试（HTTP 429）");
        if (attempt < 3) {
          await mhkSleep(1200 * attempt);
          continue;
        }
        break;
      }
      if (status >= 500 && status <= 599) {
        lastError = new Error("漫画库请求失败（HTTP " + status + "）");
        if (attempt < 3) {
          await mhkSleep(500 * attempt);
          continue;
        }
        break;
      }
      if (status === 200) throw new Error("漫画库：站点返回了空页面");
      throw new Error("漫画库请求失败（HTTP " + status + "）");
    }
    if (lastError) throw lastError;
    throw new Error("漫画库网络请求失败");
  }

  return request();
}

function mhkFetchChapterData(comicId) {
  const id = mhkNormalizeNumber(comicId);
  if (!id) return Promise.reject(new Error("漫画库：无效的漫画 ID"));
  const url = MHK_BASE + "/comic/" + id;
  const headers = {
    "User-Agent": MHK_UA,
    Accept: "application/json,text/plain,*/*",
    "Accept-Language": "zh-CN,zh;q=0.9",
    "Content-Type": "application/json",
    Origin: MHK_BASE,
    Referer: MHK_BASE + "/comic/" + id + ".html",
    "X-Requested-With": "XMLHttpRequest",
    "cache-time": "no",
  };
  let lastError = null;

  async function request() {
    for (let attempt = 1; attempt <= 3; attempt++) {
      let response = null;
      try {
        response = await Network.post(url, headers, "{}");
      } catch (error) {
        lastError = error;
        if (attempt < 3) {
          await mhkSleep(400 * attempt);
          continue;
        }
        break;
      }

      const status = Number(response && response.status);
      const body =
        response && response.body != null ? String(response.body) : "";
      if (status === 200 && body) {
        let data = null;
        try {
          data = JSON.parse(body.replace(/^\uFEFF/, ""));
        } catch (error) {
          throw new Error("漫画库：章节列表接口返回了无效 JSON");
        }
        if (!data || typeof data !== "object") {
          throw new Error("漫画库：章节列表接口数据格式异常");
        }
        if (Number(data.code) !== 0) {
          throw new Error(
            "漫画库：章节列表接口错误（" +
              mhkClean(data.message || data.msg || data.code) +
              "）"
          );
        }
        return data;
      }
      if (status === 404) {
        throw new Error("漫画库：作品不存在或已下架（HTTP 404）");
      }
      if (status === 429) {
        lastError = new Error(
          "漫画库：请求过于频繁，请稍后再试（HTTP 429）"
        );
        if (attempt < 3) {
          await mhkSleep(1200 * attempt);
          continue;
        }
        break;
      }
      if (status >= 500 && status <= 599) {
        lastError = new Error("漫画库章节目录请求失败（HTTP " + status + "）");
        if (attempt < 3) {
          await mhkSleep(500 * attempt);
          continue;
        }
        break;
      }
      if (status === 200) throw new Error("漫画库：章节列表接口返回了空响应");
      throw new Error("漫画库章节目录请求失败（HTTP " + status + "）");
    }
    if (lastError) throw lastError;
    throw new Error("漫画库章节目录网络请求失败");
  }

  return request();
}

function mhkBookComic(node) {
  if (!node) return null;
  const href = mhkAttr(node, "href");
  const id = mhkNormalizeComicId(href);
  if (!id) return null;

  const heading = node.querySelector("h3");
  const thumb = node.querySelector(".thumb");
  const image = node.querySelector("img");
  let title = heading ? mhkText(heading) : "";
  if (!title && thumb) title = mhkAttr(thumb, "aria-label");
  if (!title && image) title = mhkAttr(image, "alt");
  if (!title) title = mhkAttr(node, "title");
  if (!title) title = id;

  let cover = mhkBackgroundUrl(thumb);
  if (!cover) cover = mhkImageFromTag(image);
  if (!cover && thumb) cover = mhkLinePathUrl(mhkAttr(thumb, "data-line-path"));
  const comic = { id: id, title: title, cover: cover };
  const subtitle = mhkClean(thumb ? mhkAttr(thumb, "data-title") : "");
  if (subtitle && subtitle !== title) comic.subtitle = subtitle;
  return comic;
}

function mhkComicsFromNodes(nodes) {
  const result = [];
  const seen = {};
  if (!nodes) return result;
  for (let i = 0; i < nodes.length; i++) {
    const comic = mhkBookComic(nodes[i]);
    if (!comic || seen[comic.id]) continue;
    seen[comic.id] = true;
    result.push(comic);
  }
  return result;
}

function mhkParseComicList(html, page) {
  const current = mhkPageNumber(page);
  const doc = new HtmlDocument(html);
  try {
    const pager = mhkPagerInfo(doc, current);
    if (current > pager.maxPage) {
      return { comics: [], maxPage: pager.maxPage };
    }
    const catalog = doc.querySelector(".catalog");
    if (!catalog) {
      throw new Error("漫画库：未找到漫画列表，页面结构可能已变化");
    }
    return {
      comics: mhkComicsFromNodes(catalog.querySelectorAll("a.book")),
      maxPage: pager.maxPage,
    };
  } finally {
    doc.dispose();
  }
}

function mhkParseUpdates(html, page) {
  const current = mhkPageNumber(page);
  const doc = new HtmlDocument(html);
  try {
    const pager = mhkPagerInfo(doc, current);
    if (current > pager.maxPage) {
      return { comics: [], maxPage: pager.maxPage };
    }
    const timeline = doc.querySelector(".timeline");
    if (!timeline) {
      throw new Error("漫画库：未找到更新列表，页面结构可能已变化");
    }
    const result = [];
    const seen = {};
    const nodes = timeline.querySelectorAll(".timeline-item");
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      const id = mhkNormalizeComicId(mhkAttr(node, "href"));
      if (!id || seen[id]) continue;
      const heading = node.querySelector("h3");
      const mini = node.querySelector(".mini");
      let title = heading ? mhkText(heading) : "";
      if (!title && mini) title = mhkAttr(mini, "aria-label");
      if (!title) title = id;
      const cover = mhkBackgroundUrl(mini);
      seen[id] = true;
      result.push({ id: id, title: title, cover: cover });
    }
    return { comics: result, maxPage: pager.maxPage };
  } finally {
    doc.dispose();
  }
}

function mhkHomeSection(title, comics) {
  return { title: title, comics: comics, viewMore: null };
}

function mhkParseHome(html) {
  const doc = new HtmlDocument(html);
  try {
    const sections = [];

    // 今日主推
    const featured = [];
    const featuredSeen = {};
    const featuredNodes = doc.querySelectorAll(".home-featured-item");
    for (let i = 0; i < featuredNodes.length; i++) {
      const node = featuredNodes[i];
      const link =
        node.querySelector("a.home-featured-cover") ||
        node.querySelector("a[href*='/comic/']");
      const id = mhkNormalizeComicId(mhkAttr(link, "href"));
      if (!id || featuredSeen[id]) continue;
      const heading = node.querySelector("h3");
      const titleLink = heading ? heading.querySelector("a") : null;
      let title = titleLink ? mhkText(titleLink) : mhkText(heading);
      const image = node.querySelector("img");
      if (!title && image) title = mhkAttr(image, "alt");
      if (!title) title = id;
      const subtitleNode = node.querySelector("p");
      const subtitle = subtitleNode ? mhkText(subtitleNode) : "";
      const comic = {
        id: id,
        title: title,
        cover: mhkImageFromTag(image),
      };
      if (subtitle && subtitle !== title) comic.subtitle = subtitle;
      featuredSeen[id] = true;
      featured.push(comic);
    }
    if (featured.length > 0) sections.push(mhkHomeSection("今日主推", featured));

    // 今日热门
    const hot = [];
    const hotSeen = {};
    const hotNodes = doc.querySelectorAll(".home-comic-card");
    for (let i = 0; i < hotNodes.length; i++) {
      const node = hotNodes[i];
      const link = node.querySelector("a.home-comic-cover");
      const id = mhkNormalizeComicId(mhkAttr(link, "href"));
      if (!id || hotSeen[id]) continue;
      const heading = node.querySelector("h3");
      const titleLink = heading ? heading.querySelector("a") : null;
      let title = titleLink ? mhkText(titleLink) : mhkText(heading);
      const image = link ? link.querySelector("img") : null;
      if (!title && image) title = mhkAttr(image, "alt");
      if (!title) title = id;
      const subtitleNode = link ? link.querySelector("span") : null;
      const subtitle = subtitleNode ? mhkText(subtitleNode) : "";
      const comic = {
        id: id,
        title: title,
        cover: mhkImageFromTag(image),
      };
      if (subtitle && subtitle !== title) comic.subtitle = subtitle;
      hotSeen[id] = true;
      hot.push(comic);
    }
    if (hot.length > 0) sections.push(mhkHomeSection("今日热门", hot));

    // 最新更新
    const latest = [];
    const latestSeen = {};
    const latestNodes = doc.querySelectorAll(".home-update-item");
    for (let i = 0; i < latestNodes.length; i++) {
      const node = latestNodes[i];
      const link = node.querySelector("a.home-update-cover");
      const id = mhkNormalizeComicId(mhkAttr(link, "href"));
      if (!id || latestSeen[id]) continue;
      const heading = node.querySelector("h3");
      const titleLink = heading ? heading.querySelector("a") : null;
      let title = titleLink ? mhkText(titleLink) : mhkText(heading);
      const image = link ? link.querySelector("img") : null;
      if (!title && image) title = mhkAttr(image, "alt");
      if (!title) title = id;
      const chapterNode = node.querySelector(".home-update-chapter");
      const subtitle = chapterNode ? mhkText(chapterNode) : "";
      const comic = {
        id: id,
        title: title,
        cover: mhkImageFromTag(image),
      };
      if (subtitle && subtitle !== title) comic.subtitle = subtitle;
      latestSeen[id] = true;
      latest.push(comic);
    }
    if (latest.length > 0) {
      sections.push(mhkHomeSection("最新更新", latest));
    }

    // 精品推荐（三个页签）
    const tabSections = doc.querySelectorAll("section[data-tabs]");
    for (let s = 0; s < tabSections.length; s++) {
      const tabs = tabSections[s];
      const buttons = tabs.querySelectorAll(".tab-nav button[data-tab]");
      const panels = tabs.querySelectorAll(".tab-panel");
      for (let j = 0; j < buttons.length; j++) {
        const label = mhkText(buttons[j]);
        const tabKey = mhkAttr(buttons[j], "data-tab");
        if (!label || !tabKey) continue;
        let panel = null;
        for (let k = 0; k < panels.length; k++) {
          if (mhkAttr(panels[k], "data-panel") === tabKey) {
            panel = panels[k];
            break;
          }
        }
        if (!panel) continue;

        const comics = [];
        const seen = {};
        const cards = panel.querySelectorAll(".home-mini-grid article");
        for (let k = 0; k < cards.length; k++) {
          const card = cards[k];
          const link = card.querySelector("a[href*='/comic/']");
          const id = mhkNormalizeComicId(mhkAttr(link, "href"));
          if (!id || seen[id]) continue;
          const heading = card.querySelector("h3");
          const image = card.querySelector("img");
          let title = heading ? mhkText(heading) : "";
          if (!title && image) title = mhkAttr(image, "alt");
          if (!title) title = id;
          const subtitleNode = card.querySelector(".home-mini-cover span");
          const subtitle = subtitleNode ? mhkText(subtitleNode) : "";
          const comic = {
            id: id,
            title: title,
            cover: mhkImageFromTag(image),
          };
          if (subtitle && subtitle !== title) comic.subtitle = subtitle;
          seen[id] = true;
          comics.push(comic);
        }
        if (comics.length > 0) sections.push(mhkHomeSection(label, comics));
      }
    }

    if (sections.length === 0) {
      throw new Error("漫画库：首页结构已变化，未能读取推荐分区");
    }
    return sections;
  } finally {
    doc.dispose();
  }
}

function mhkParseRanking(html, wantedTitle) {
  const doc = new HtmlDocument(html);
  try {
    // 排行榜页同时输出桌面和移动两套榜单；优先从带封面的移动卡片组读取。
    const root = doc.querySelector(".rank-mobile-tabs");
    if (root) {
      const buttons = root.querySelectorAll(".tab-nav button[data-tab]");
      const panels = root.querySelectorAll(".tab-panel");
      for (let i = 0; i < buttons.length; i++) {
        if (mhkText(buttons[i]) !== wantedTitle) continue;
        const key = mhkAttr(buttons[i], "data-tab");
        for (let j = 0; j < panels.length; j++) {
          if (mhkAttr(panels[j], "data-panel") !== key) continue;
          const comics = mhkComicsFromNodes(
            panels[j].querySelectorAll("a.book")
          );
          if (comics.length > 0) return comics;
        }
      }
    }

    // 回退：桌面榜单的每个 .rank 都有完整的 10 条；封面从移动卡片中按 id 补全。
    const covers = {};
    const coverCards = doc.querySelectorAll(".rank-mobile-tabs a.book");
    for (let i = 0; i < coverCards.length; i++) {
      const comic = mhkBookComic(coverCards[i]);
      if (comic) covers[comic.id] = comic.cover;
    }
    const groups = doc.querySelectorAll(".rank-more .rank");
    for (let i = 0; i < groups.length; i++) {
      const heading = groups[i].querySelector("h2");
      if (!heading || mhkText(heading) !== wantedTitle) continue;
      const result = [];
      const seen = {};
      const links = groups[i].querySelectorAll("li a[href*='/comic/']");
      for (let j = 0; j < links.length; j++) {
        const id = mhkNormalizeComicId(mhkAttr(links[j], "href"));
        if (!id || seen[id]) continue;
        const title = mhkText(links[j]) || id;
        seen[id] = true;
        result.push({ id: id, title: title, cover: covers[id] || "" });
      }
      if (result.length > 0) return result;
    }
    throw new Error("漫画库：未找到排行榜“" + wantedTitle + "”");
  } finally {
    doc.dispose();
  }
}

function mhkParseChapterData(payload, comicId) {
  const data = payload && payload.data ? payload.data : null;
  const rawChapters = data && data.chapters;
  if (!Array.isArray(rawChapters) || rawChapters.length === 0) {
    throw new Error("漫画库：该作品暂无章节或已下架");
  }
  const chapters = [];
  const seen = {};
  for (let i = 0; i < rawChapters.length; i++) {
    const item = rawChapters[i];
    if (!item || item.id == null) continue;
    const epId = mhkNormalizeNumber(item.id);
    if (!epId || seen[epId]) continue;
    if (
      item.contentId != null &&
      mhkNormalizeNumber(item.contentId) &&
      mhkNormalizeNumber(item.contentId) !== comicId
    ) {
      continue;
    }
    const title = mhkClean(item.chapterName) || "第" + (chapters.length + 1) + "话";
    seen[epId] = true;
    chapters.push({ id: epId, title: title });
  }
  if (chapters.length === 0) {
    throw new Error("漫画库：章节目录为空或数据格式异常");
  }
  return chapters;
}

function mhkParseDetail(html, comicId, chapters) {
  const doc = new HtmlDocument(html);
  try {
    const profile = doc.querySelector(".comic-profile");
    const heading =
      doc.querySelector(".comic-profile .profile-title h1") ||
      doc.querySelector(".comic-profile h1");
    if (!profile || !heading) {
      throw new Error("漫画库：漫画不存在或页面结构已变化");
    }
    const title = mhkText(heading);
    if (!title) throw new Error("漫画库：无法读取漫画标题");

    const coverNode = profile.querySelector(".cover");
    let cover = mhkBackgroundUrl(coverNode);
    if (!cover && coverNode) {
      cover = mhkLinePathUrl(mhkAttr(coverNode, "data-line-path"));
    }
    if (!cover && coverNode) cover = mhkImageFromTag(coverNode.querySelector("img"));
    if (!cover) {
      const metaImage = doc.querySelector("meta[property='og:image']");
      cover = mhkAbsoluteUrl(mhkAttr(metaImage, "content"));
    }

    const fields = {};
    const fieldNodes = profile.querySelectorAll(".profile-meta p");
    for (let i = 0; i < fieldNodes.length; i++) {
      const text = mhkText(fieldNodes[i]);
      const match = /^([^:：]+)[:：]\s*([\s\S]*)$/.exec(text);
      if (match) fields[mhkClean(match[1])] = mhkClean(match[2]);
    }

    const tags = {};
    const authorText = fields["作者"] || fields["作者名"] || "";
    if (authorText) {
      const authors = [];
      const parts = authorText.split(/[,，、&＆\/／]+/);
      for (let i = 0; i < parts.length; i++) {
        const name = mhkClean(parts[i]);
        if (name && authors.indexOf(name) < 0) authors.push(name);
      }
      if (authors.length > 0) tags["作者"] = authors;
    }

    const statusNode = profile.querySelector(".profile-title span");
    const status = statusNode ? mhkText(statusNode) : fields["状态"] || "";
    if (status) tags["状态"] = [status];

    const region = fields["类型"] || fields["地区"] || "";
    if (region) tags["类型"] = [region];

    const genres = [];
    const tagNodes = profile.querySelectorAll(".profile-tags a");
    for (let i = 0; i < tagNodes.length; i++) {
      const genre = mhkText(tagNodes[i]);
      if (genre && genres.indexOf(genre) < 0) genres.push(genre);
    }
    if (genres.length > 0) tags["标签"] = genres;

    const descriptionNode = profile.querySelector(".profile-desc");
    const description = descriptionNode ? mhkText(descriptionNode) : "";

    let updateTime = "";
    const timeNode = profile.querySelector("time[datetime]");
    const rawTime = timeNode ? mhkAttr(timeNode, "datetime") : fields["更新"] || "";
    const timeMatch = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(rawTime);
    if (timeMatch) {
      updateTime =
        timeMatch[1] +
        "-" +
        timeMatch[2] +
        "-" +
        timeMatch[3] +
        " " +
        timeMatch[4] +
        ":" +
        timeMatch[5];
    } else if (mhkClean(rawTime)) {
      updateTime = mhkClean(rawTime);
    }

    const result = {
      title: title,
      cover: cover,
      tags: tags,
      chapters: chapters,
      url: MHK_BASE + "/comic/" + comicId + ".html",
    };
    if (description) result.description = description;
    if (updateTime) result.updateTime = updateTime;
    if (chapters.length > 0) result.subtitle = chapters[chapters.length - 1].title;

    const recommendations = mhkComicsFromNodes(doc.querySelectorAll("a.book"));
    const recommend = recommendations.filter(function (item) {
      return item.id !== comicId;
    });
    if (recommend.length > 0) result.recommend = recommend;
    return result;
  } finally {
    doc.dispose();
  }
}

function mhkParseChapterImages(html) {
  const doc = new HtmlDocument(html);
  try {
    let nodes = doc.querySelectorAll("#comicPages img.chapter-image");
    if (!nodes || nodes.length === 0) {
      nodes = doc.querySelectorAll("#comicPages img[data-src]");
    }
    if (!nodes || nodes.length === 0) {
      nodes = doc.querySelectorAll(".comic-pages img");
    }
    const images = [];
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      let url = "";
      const names = ["data-src", "data-original", "data-lazy-src", "data-url"];
      for (let j = 0; j < names.length; j++) {
        const value = mhkAttr(node, names[j]);
        if (mhkLooksLikePlaceholder(value)) continue;
        url = mhkAbsoluteUrl(value);
        if (url) break;
      }
      if (!url) {
        const linePath = mhkAttr(node, "data-line-path");
        if (linePath) url = mhkLinePathUrl(linePath);
      }
      if (!url) url = mhkImageFromTag(node);
      if (url) images.push(url);
    }
    if (images.length === 0) {
      throw new Error("漫画库：本章暂无可用图片或章节已下架");
    }
    return images;
  } finally {
    doc.dispose();
  }
}

function mhkResolveCategory(category, param) {
  let key = mhkClean(param);
  if (key === "all" || key === "全部") return { key: "all" };
  if (Object.prototype.hasOwnProperty.call(MHK_CATEGORY_BY_KEY, key)) {
    if (key.indexOf("category:") === 0) {
      return {
        key: key,
        categoryId: MHK_REGION_BY_LABEL[MHK_CATEGORY_BY_KEY[key]].categoryId,
      };
    }
    return { key: key, tagId: MHK_TAG_BY_KEY[key].tagId };
  }

  const label = mhkClean(category);
  if (label === "全部") return { key: "all" };
  if (MHK_REGION_BY_LABEL[label]) {
    const region = MHK_REGION_BY_LABEL[label];
    return {
      key: region.key,
      categoryId: region.categoryId,
    };
  }
  if (Object.prototype.hasOwnProperty.call(MHK_TAG_BY_LABEL, label)) {
    const tagId = MHK_TAG_BY_LABEL[label];
    return { key: "tag:" + tagId, tagId: tagId };
  }
  return null;
}

function mhkCategoryTarget(label, key) {
  return {
    page: "category",
    attributes: { category: label, param: key },
  };
}

const MHK_CATEGORY_PARTS = [
  {
    name: "地区",
    type: "fixed",
    categories: MHK_REGION_OPTIONS.map(function (item) {
      return { label: item.label, target: mhkCategoryTarget(item.label, item.key) };
    }),
  },
  {
    name: "题材",
    type: "fixed",
    categories: MHK_TAG_OPTIONS.map(function (item) {
      return { label: item.label, target: mhkCategoryTarget(item.label, item.key) };
    }),
  },
];

function mhkCategoryPath(chosen, status, page) {
  const query = [];
  const current = mhkPageNumber(page);
  if (current > 1) query.push("page=" + current);
  if (chosen.categoryId) {
    query.push("category=" + encodeURIComponent(chosen.categoryId));
  }
  if (chosen.tagId) query.push("tag=" + encodeURIComponent(chosen.tagId));
  const statusValue = MHK_STATUS_VALUES[status] || "";
  if (statusValue) query.push("status=" + encodeURIComponent(statusValue));
  return "/categories" + (query.length > 0 ? "?" + query.join("&") : "");
}

function mhkImageHeaders() {
  return {
    "User-Agent": MHK_UA,
    Accept: MHK_IMAGE_ACCEPT,
    "Accept-Language": "zh-CN,zh;q=0.9",
    Referer: MHK_BASE + "/",
  };
}

function mhkImageLoadInfo(rawUrl) {
  const headers = mhkImageHeaders();
  const original = String(rawUrl == null ? "" : rawUrl);
  const match = /^(https?:\/\/)([^\/?#]+)(\/.*)$/i.exec(original);
  if (!match || !match[3]) {
    return { url: original, headers: headers };
  }
  const host = match[2].toLowerCase();
  const pathAndQuery = match[3];
  let currentIndex = -1;
  for (let i = 0; i < MHK_IMAGE_BASES.length; i++) {
    const baseHost = MHK_IMAGE_BASES[i].replace(/^https?:\/\//i, "").toLowerCase();
    if (baseHost === host) {
      currentIndex = i;
      break;
    }
  }

  const fallbackUrls = [];
  if (currentIndex >= 0) {
    for (let step = 1; step < MHK_IMAGE_BASES.length; step++) {
      const base = MHK_IMAGE_BASES[
        (currentIndex + step) % MHK_IMAGE_BASES.length
      ];
      fallbackUrls.push(base + pathAndQuery);
    }
  } else {
    for (let i = 0; i < MHK_IMAGE_BASES.length; i++) {
      fallbackUrls.push(MHK_IMAGE_BASES[i] + pathAndQuery);
    }
  }

  function makeInfo(url, nextIndex) {
    const info = { url: url, headers: headers };
    if (nextIndex < fallbackUrls.length) {
      info.onLoadFailed = function () {
        return makeInfo(fallbackUrls[nextIndex], nextIndex + 1);
      };
    }
    return info;
  }
  return makeInfo(original, 0);
}

class ManhuakuSource extends ComicSource {
  name = "漫画库";
  key = "manhuaku";
  version = "1.0.0";
  minAppVersion = "1.20.0";
  url = "";

  search = {
    optionList: [],
    load: async (keyword, options, page) => {
      const text = mhkClean(keyword);
      const current = mhkPageNumber(page);
      if (!text) return { comics: [], maxPage: 1 };
      let path = "/search?query=" + encodeURIComponent(text);
      if (current > 1) path += "&page=" + current;
      const html = await mhkFetchHtml(path);
      return mhkParseComicList(html, current);
    },
  };

  explore = [
    {
      title: "首页推荐",
      type: "multiPartPage",
      load: async () => mhkParseHome(await mhkFetchHtml("/")),
    },
    {
      title: "最近更新",
      type: "multiPageComicList",
      load: async (page) => {
        const current = mhkPageNumber(page);
        let path = "/updates";
        if (current > 1) path += "?page=" + current;
        return mhkParseUpdates(await mhkFetchHtml(path), current);
      },
    },
  ].concat(
    MHK_RANKING_TITLES.map(function (title) {
      return {
        title: title,
        type: "multiPageComicList",
        load: async (page) => {
          const current = mhkPageNumber(page);
          if (current > 1) return { comics: [], maxPage: 1 };
          const html = await mhkFetchHtml("/rankings");
          return { comics: mhkParseRanking(html, title), maxPage: 1 };
        },
      };
    })
  );

  category = {
    title: "漫画库分类",
    parts: MHK_CATEGORY_PARTS,
    enableRankingPage: false,
  };

  categoryComics = {
    optionList: [
      {
        label: "进度",
        options: ["all-全部状态", "serialized-连载中", "completed-已完结"],
      },
    ],
    load: async (category, param, options, page) => {
      const chosen = mhkResolveCategory(category, param);
      if (!chosen) throw new Error("漫画库：未知的分类");
      const rawStatus =
        Array.isArray(options) && options.length > 0 ? String(options[0]) : "all";
      const status = Object.prototype.hasOwnProperty.call(
        MHK_STATUS_VALUES,
        rawStatus
      )
        ? rawStatus
        : "all";
      const current = mhkPageNumber(page);
      const html = await mhkFetchHtml(mhkCategoryPath(chosen, status, current));
      return mhkParseComicList(html, current);
    },
  };

  comic = {
    link: {
      domains: ["manhuaku.com.cn", "www.manhuaku.com.cn"],
      linkToId: (url) => {
        const text = String(url == null ? "" : url).trim();
        const match = /^https?:\/\/([^\/?#]+)(\/[^?#]*)?(?:[?#]|$)/i.exec(text);
        if (!match) return null;
        const host = match[1].toLowerCase().replace(/:\d+$/, "");
        if (host !== "manhuaku.com.cn" && host !== "www.manhuaku.com.cn") {
          return null;
        }
        const path = match[2] || "";
        const comicMatch = /^\/comic\/(\d+)(?:\.html)?\/?$/i.exec(path);
        if (comicMatch) return mhkNormalizeNumber(comicMatch[1]) || null;
        const chapterMatch = /^\/chapter\/(\d+)-\d+\.html\/?$/i.exec(path);
        if (chapterMatch) return mhkNormalizeNumber(chapterMatch[1]) || null;
        return null;
      },
    },

    onClickTag: (namespace, tag) => {
      const label = mhkClean(tag);
      if (!label) return null;
      const ns = mhkClean(namespace).toLowerCase();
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
        ns === "連載狀態" ||
        ns === "热度" ||
        ns === "熱度"
      ) {
        return null;
      }
      if (
        ns === "类型" ||
        ns === "地区" ||
        ns === "地区分类" ||
        ns === "分類" ||
        ns === "分类" ||
        ns === "标签" ||
        ns === "tag" ||
        ns === "tags" ||
        ns === "题材" ||
        ns === "genre" ||
        ns === "category"
      ) {
        if (MHK_REGION_BY_LABEL[label]) {
          const region = MHK_REGION_BY_LABEL[label];
          return mhkCategoryTarget(label, region.key);
        }
        if (Object.prototype.hasOwnProperty.call(MHK_TAG_BY_LABEL, label)) {
          const tagId = MHK_TAG_BY_LABEL[label];
          return mhkCategoryTarget(label, "tag:" + tagId);
        }
        return {
          page: "search",
          attributes: { text: label, options: [] },
        };
      }
      return null;
    },

    loadInfo: async (id) => {
      const comicId = mhkNormalizeComicId(id);
      if (!comicId) throw new Error("漫画库：无效的漫画 ID");
      const responses = await Promise.all([
        mhkFetchHtml("/comic/" + encodeURIComponent(comicId) + ".html"),
        mhkFetchChapterData(comicId),
      ]);
      const chapters = mhkParseChapterData(responses[1], comicId);
      return mhkParseDetail(responses[0], comicId, chapters);
    },

    loadEp: async (comicId, epId) => {
      const cid = mhkNormalizeComicId(comicId);
      const chapterId = mhkNormalizeEpisodeId(epId);
      if (!cid) throw new Error("漫画库：无效的漫画 ID");
      if (!chapterId) throw new Error("漫画库：无效的章节 ID");
      const html = await mhkFetchHtml(
        "/chapter/" + encodeURIComponent(cid) + "-" + chapterId + ".html"
      );
      return { images: mhkParseChapterImages(html) };
    },

    onImageLoad: (url) => mhkImageLoadInfo(url),
    onThumbnailLoad: (url) => mhkImageLoadInfo(url),
  };
}
