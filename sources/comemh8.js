// 来漫画（comemh8.com）VeneraNext 漫画源
// 站点是服务端渲染的 HTML；章节图片路径在章节页的 Base64 字段中，按章节 ID 选择图床。

const CMH_BASE = "https://www.comemh8.com";
const CMH_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";

// 站点桌面阅读器 gethost() 的图床池。
const CMH_DESKTOP_IMAGE_HOSTS = [
  "mhpic5er.tgmhfc.uk",
  "mhpic789-5.tgmhfc.uk",
  "mhpic7fr.tgmhfc.uk",
  "mhpicwt.tgmhfc.uk",
  "mhpicwx.tgmhfc.uk",
];

// 移动阅读器的图床池，与桌面池共用同一批图片路径，作为失败后的镜像兜底。
const CMH_MOBILE_IMAGE_HOSTS = [
  "xwdf.tgmhfc.uk",
  "mhreswhm.tgmhfc.uk",
  "qwe123.tgmhfc.uk",
  "resmhpic.tgmhfc.uk",
  "reszxc.tgmhfc.uk",
];

const CMH_LEGACY_IMAGE_HOST = "mhpic6.tgmhfc.uk";
const CMH_LEGACY_IMAGE_LIMIT = 542724;
const CMH_IMAGE_SEPARATOR = "$qingtiandy$";

// 首页导航与侧栏中可访问的 12 个题材分类。
const CMH_GENRES = [
  ["热血", "rexue"],
  ["格斗", "gedou"],
  ["科幻", "kehuan"],
  ["竞技", "jingji"],
  ["搞笑", "gaoxiao"],
  ["推理", "tuili"],
  ["恐怖", "kongbu"],
  ["耽美", "danmei"],
  ["少女", "shaonv"],
  ["恋爱", "lianai"],
  ["生活", "shenghuo"],
  ["战争", "zhanzheng"],
];

const CMH_LETTERS = [];
for (let i = 0; i < 26; i++) {
  const letter = String.fromCharCode(65 + i);
  CMH_LETTERS.push([letter, "letter" + letter.toLowerCase()]);
}

const CMH_RESERVED_IDS = {
  all: true,
  wanjie: true,
  lianzai: true,
  tag: true,
  statics: true,
  template: true,
  html: true,
  cdn_cgi: true,
  kanmanhua: true,
};
const CMH_CATEGORY_BY_NAME = {};
const CMH_GENRE_BY_NAME = {};
const CMH_CATEGORY_PARAMS = {};

for (const entry of CMH_GENRES) {
  CMH_CATEGORY_BY_NAME[entry[0]] = entry[1];
  CMH_GENRE_BY_NAME[entry[0]] = entry[1];
  CMH_CATEGORY_PARAMS[entry[1]] = true;
  CMH_RESERVED_IDS[entry[1]] = true;
}
for (const entry of CMH_LETTERS) {
  CMH_CATEGORY_BY_NAME[entry[0]] = entry[1];
  CMH_CATEGORY_PARAMS[entry[1]] = true;
  CMH_RESERVED_IDS[entry[1]] = true;
}

function cmhClean(value) {
  return String(value == null ? "" : value).replace(/\s+/g, " ").trim();
}

function cmhDecodeHtml(value) {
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

function cmhAttr(node, name) {
  if (!node || !node.attributes) return "";
  const value = node.attributes[name];
  return value == null ? "" : cmhDecodeHtml(String(value)).trim();
}

function cmhAbsoluteUrl(value) {
  const text = cmhClean(value);
  if (!text) return "";
  if (/^https?:\/\//i.test(text)) return text;
  if (text.indexOf("//") === 0) return "https:" + text;
  if (text.charAt(0) === "/") return CMH_BASE + text;
  return CMH_BASE + "/" + text;
}

function cmhIsPlaceholderCover(value) {
  const text = String(value == null ? "" : value).trim();
  if (!text) return true;
  if (text.indexOf("/template/") >= 0) return true;
  if (/^data:image\//i.test(text)) return true;
  if (/(?:^|\/)(?:loading|loading_s|pic_loading)\.(?:gif|png|jpe?g|webp)(?:[?#]|$)/i.test(text)) {
    return true;
  }
  return false;
}

function cmhCoverFromImage(image) {
  if (!image) return "";
  const names = ["_src", "data-src", "data-original", "data-url", "src"];
  for (let i = 0; i < names.length; i++) {
    const raw = cmhAttr(image, names[i]);
    if (!raw || cmhIsPlaceholderCover(raw)) continue;
    const absolute = cmhAbsoluteUrl(raw);
    if (absolute) return absolute;
  }
  return "";
}

function cmhPageNumber(page) {
  const value = Number(page);
  return isFinite(value) && value >= 1 ? Math.floor(value) : 1;
}

function cmhSleep(ms) {
  return new Promise(function (resolve) {
    setTimeout(resolve, ms);
  });
}

function cmhNormalizeComicId(value) {
  let text = String(value == null ? "" : value).trim();
  if (!text) return "";
  text = text.replace(/^https?:\/\/[^/?#]+/i, "");
  text = text.split("#")[0].split("?")[0];
  const parts = text.split("/").filter(Boolean);
  if (parts.length === 0) return "";
  let candidate = parts[0];
  if (parts.length > 1 && parts[0].toLowerCase() === "kanmanhua") {
    candidate = parts[1];
  }
  try {
    candidate = decodeURIComponent(candidate);
  } catch (error) {
    return "";
  }
  if (!/^[A-Za-z0-9_-]+$/.test(candidate)) return "";
  if (Object.prototype.hasOwnProperty.call(CMH_RESERVED_IDS, candidate.toLowerCase())) {
    return "";
  }
  return candidate;
}

function cmhNormalizeEpisodeId(value) {
  let text = String(value == null ? "" : value).trim();
  if (!text) return "";
  text = text.replace(/^https?:\/\/[^/?#]+/i, "");
  text = text.split("#")[0].split("?")[0];
  const parts = text.split("/").filter(Boolean);
  if (parts.length === 0) return "";
  let candidate = parts[parts.length - 1];
  candidate = candidate.replace(/\.html?$/i, "");
  try {
    candidate = decodeURIComponent(candidate);
  } catch (error) {
    return "";
  }
  return /^\d+$/.test(candidate) ? candidate : "";
}

async function cmhFetchHtml(path) {
  const url = /^https?:\/\//i.test(path) ? path : CMH_BASE + path;
  let lastError = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    let response = null;
    try {
      response = await Network.get(url, {
        "User-Agent": CMH_UA,
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
        "Accept-Language": "zh-CN,zh;q=0.9",
        Referer: CMH_BASE + "/",
        "cache-time": "no",
      });
    } catch (error) {
      lastError = error;
      if (attempt < 3) {
        await cmhSleep(400 * attempt);
        continue;
      }
      break;
    }

    const status = Number(response && response.status);
    const body = response && response.body != null ? String(response.body) : "";
    if (status === 200 && body) return body;
    if (status === 200) throw new Error("来漫画：站点返回了空页面");
    if (status === 404) {
      throw new Error("来漫画：页面不存在或作品已下架（HTTP 404）");
    }
    if (status === 429) {
      lastError = new Error("来漫画：请求过于频繁，请稍后再试（HTTP 429）");
      if (attempt < 3) {
        // 站点对短时间批量请求限流；等待后再试，避免翻页时直接失败。
        await cmhSleep(4000 * attempt);
        continue;
      }
      break;
    }
    if (status >= 500 && status <= 599) {
      lastError = new Error("来漫画：站点暂时不可用（HTTP " + status + "）");
      if (attempt < 3) {
        await cmhSleep(500 * attempt);
        continue;
      }
      break;
    }
    throw new Error("来漫画：站点请求失败（HTTP " + status + "）");
  }
  if (lastError) {
    const message = lastError && lastError.message ? lastError.message : String(lastError);
    if (message.indexOf("来漫画：") === 0) throw lastError;
    throw new Error("来漫画：网络请求失败（" + message + "）");
  }
  throw new Error("来漫画：网络请求失败");
}

function cmhBuildDetailPath(comicId) {
  return "/kanmanhua/" + encodeURIComponent(comicId) + "/";
}

function cmhBuildChapterPath(comicId, episodeId) {
  return (
    "/kanmanhua/" +
    encodeURIComponent(comicId) +
    "/" +
    encodeURIComponent(episodeId) +
    ".html"
  );
}

function cmhBuildCategoryPath(slug, page) {
  const current = cmhPageNumber(page);
  return (
    "/kanmanhua/" +
    encodeURIComponent(slug) +
    "/" +
    (current > 1 ? String(current) + ".html" : "")
  );
}

function cmhFindTitleLink(node) {
  if (!node) return null;
  const selectors = ["dt a[title]", "dt a", "a.video", "a.vtip[title]", "a.vtip", "a[title]"];
  for (let i = 0; i < selectors.length; i++) {
    const link = node.querySelector(selectors[i]);
    if (link) return link;
  }
  return null;
}

function cmhComicFromLink(link, scope) {
  if (!link) return null;
  const id = cmhNormalizeComicId(cmhAttr(link, "href"));
  if (!id) return null;
  const container = scope || link;
  let image = null;
  if (typeof container.querySelector === "function") {
    image = container.querySelector("img");
  }
  let title = cmhAttr(link, "title") || cmhClean(link.text);
  if (!title && image) title = cmhAttr(image, "alt");
  if (!title) title = id;

  let cover = cmhCoverFromImage(image);
  if (!cover) cover = cmhAbsoluteUrl(cmhAttr(link, "i"));
  if (!cover && typeof container.querySelector === "function") {
    const pic = container.querySelector("a.pic");
    if (pic) cover = cmhAbsoluteUrl(cmhAttr(pic, "i") || cmhAttr(pic, "src"));
    const video = container.querySelector("a.video");
    if (!cover && video) cover = cmhAbsoluteUrl(cmhAttr(video, "i"));
  }

  const result = { id: id, title: title, cover: cover };
  if (typeof container.querySelector === "function") {
    const subtitleLink = container.querySelector("a.yellow") || container.querySelector("a.red");
    if (subtitleLink && subtitleLink !== link) {
      const subtitle = cmhClean(subtitleLink.text);
      if (subtitle && subtitle !== title) result.subtitle = subtitle;
    }
  }
  return result;
}

function cmhComicFromNode(node) {
  if (!node) return null;
  return cmhComicFromLink(cmhFindTitleLink(node), node);
}

function cmhComicsFromNodes(nodes) {
  const result = [];
  const seen = {};
  if (!nodes) return result;
  for (let i = 0; i < nodes.length; i++) {
    const comic = cmhComicFromNode(nodes[i]);
    if (!comic || seen[comic.id]) continue;
    seen[comic.id] = true;
    result.push(comic);
  }
  return result;
}

function cmhParseMaxPage(doc) {
  let maxPage = 1;
  const links = doc.querySelectorAll(".NewPages a");
  for (let i = 0; i < links.length; i++) {
    const href = cmhAttr(links[i], "href");
    let match = /[?&]page=(\d+)/i.exec(href);
    if (!match) match = /(\d+)\.html(?:[?#]|$)/i.exec(href);
    if (!match) continue;
    const value = parseInt(match[1], 10);
    if (isFinite(value) && value > maxPage) maxPage = value;
  }
  return maxPage;
}

function cmhParseComicList(html, page) {
  const current = cmhPageNumber(page);
  const doc = new HtmlDocument(html);
  try {
    const nodes = doc.querySelectorAll("#dmList li");
    const list = [];
    const seen = {};
    for (let i = 0; i < nodes.length; i++) {
      const comic = cmhComicFromNode(nodes[i]);
      if (!comic || seen[comic.id]) continue;
      seen[comic.id] = true;
      list.push(comic);
    }
    return { comics: list, maxPage: cmhParseMaxPage(doc) };
  } finally {
    doc.dispose();
  }
}

function cmhParseHome(html) {
  const doc = new HtmlDocument(html);
  try {
    const sections = [];

    const recentNodes = doc.querySelectorAll(".newUpdate li");
    const recentComics = cmhComicsFromNodes(recentNodes);
    if (recentComics.length > 0) {
      sections.push({ title: "最近更新", comics: recentComics, viewMore: null });
    }

    const hotNodes = doc.querySelectorAll(".hotUpdateList li");
    const hotComics = cmhComicsFromNodes(hotNodes);
    if (hotComics.length > 0) {
      sections.push({ title: "热门更新推荐", comics: hotComics, viewMore: null });
    }

    const tabHeadings = doc.querySelectorAll("#icmd_tab strong");
    const tabLists = doc.querySelectorAll("#icmd_list ul");
    for (let i = 0; i < tabLists.length; i++) {
      const heading = i < tabHeadings.length ? cmhClean(tabHeadings[i].text) : "";
      const title = heading || "推荐漫画";
      const comics = cmhComicsFromNodes(tabLists[i].querySelectorAll("li"));
      if (comics.length > 0) {
        sections.push({ title: title, comics: comics, viewMore: null });
      }
    }

    const rankingBlocks = doc.querySelectorAll(".topList");
    for (let i = 0; i < rankingBlocks.length; i++) {
      const block = rankingBlocks[i];
      const heading = block.querySelector("h4");
      const title = heading ? cmhClean(heading.text) : "漫画排行";
      const comics = cmhComicsFromNodes(block.querySelectorAll("li"));
      if (comics.length > 0) {
        sections.push({ title: title, comics: comics, viewMore: null });
      }
    }

    return sections;
  } finally {
    doc.dispose();
  }
}

function cmhParseRanking(html) {
  const doc = new HtmlDocument(html);
  try {
    const sections = [];
    const blocks = doc.querySelectorAll(".allTop");
    for (let i = 0; i < blocks.length; i++) {
      const block = blocks[i];
      const heading = block.querySelector("h3");
      const title = (heading && cmhClean(heading.text)) || "漫画排行";
      const comics = cmhComicsFromNodes(block.querySelectorAll("li"));
      if (comics.length > 0) {
        sections.push({ title: title, comics: comics, viewMore: null });
      }
    }
    return sections;
  } finally {
    doc.dispose();
  }
}

function cmhParseRecent(html) {
  const doc = new HtmlDocument(html);
  try {
    const anchors = doc.querySelectorAll("a.video");
    const list = [];
    const seen = {};
    for (let i = 0; i < anchors.length; i++) {
      const link = anchors[i];
      let scope = link;
      if (link.parent && typeof link.parent.querySelector === "function") {
        scope = link.parent;
      }
      const comic = cmhComicFromLink(link, scope);
      if (!comic || seen[comic.id]) continue;
      seen[comic.id] = true;
      list.push(comic);
    }
    return list;
  } finally {
    doc.dispose();
  }
}

function cmhValueAfterLabel(paragraph, em) {
  if (!paragraph) return "";
  const raw = cmhClean(paragraph.text);
  const label = cmhClean(em && em.text);
  if (!label) return raw;
  const index = raw.indexOf(label);
  if (index >= 0) {
    return cmhClean(raw.slice(index + label.length)).replace(/^[:：]+/, "").trim();
  }
  return raw.indexOf(label.trim()) === 0
    ? cmhClean(raw.slice(label.trim().length)).replace(/^[:：]+/, "").trim()
    : raw;
}

function cmhFieldKey(label) {
  return cmhClean(label).replace(/[\s:：]+/g, "");
}

function cmhNormalizeUpdateTime(value) {
  const text = cmhClean(value);
  if (!text) return "";
  const pad = function (n) {
    return String(n).padStart(2, "0");
  };
  let match = /(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(text);
  if (match) {
    const year = parseInt(match[1], 10);
    const month = parseInt(match[2], 10);
    const day = parseInt(match[3], 10);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return year + "-" + pad(month) + "-" + pad(day);
    }
    return "";
  }
  match = /(\d{1,2})[-/.](\d{1,2})/.exec(text);
  if (!match) return "";
  const month = parseInt(match[1], 10);
  const day = parseInt(match[2], 10);
  if (month < 1 || month > 12 || day < 1 || day > 31) return "";
  const now = new Date();
  let year = now.getFullYear();
  const date = new Date(year, month - 1, day);
  if (date.getTime() > now.getTime() + 2 * 24 * 60 * 60 * 1000) year -= 1;
  return year + "-" + pad(month) + "-" + pad(day);
}

function cmhParseDetail(html, comicId) {
  const doc = new HtmlDocument(html);
  try {
    const info = doc.querySelector(".intro_l");
    const heading = info && info.querySelector("h1");
    if (!info || !heading) {
      throw new Error("来漫画：漫画不存在或页面结构已变化");
    }
    const title = cmhClean(heading.text);
    if (!title) throw new Error("来漫画：无法读取漫画标题");

    const coverImage = doc.querySelector(".info_cover img");
    const cover = cmhCoverFromImage(coverImage);

    let updateTime = "";
    let author = "";
    let status = "";
    let latestChapter = "";
    const genres = [];
    const fields = info.querySelectorAll(".info p");
    for (let i = 0; i < fields.length; i++) {
      const paragraph = fields[i];
      const em = paragraph.querySelector("em");
      if (!em) continue;
      const key = cmhFieldKey(em.text);
      const value = cmhValueAfterLabel(paragraph, em);
      if (key === "更新时间") {
        updateTime = cmhNormalizeUpdateTime(value);
      } else if (key === "原著作者" || key === "作者") {
        author = value;
      } else if (key === "连载状态" || key === "状态") {
        status = value;
      } else if (key === "剧情类别" || key === "类别" || key === "题材" || key === "类型") {
        const parts = value.split(/[,，、/|]/);
        for (let j = 0; j < parts.length; j++) {
          const genre = cmhClean(parts[j]);
          if (genre && genres.indexOf(genre) < 0) genres.push(genre);
        }
      }
    }

    const latestLink = doc.querySelector(".title span a");
    if (latestLink) {
      latestChapter = cmhAttr(latestLink, "title") || cmhClean(latestLink.text);
    }

    let description = "";
    const introNode = doc.querySelector(".introduction");
    if (introNode) description = cmhClean(introNode.text);
    if (!description) {
      const introShort = info.querySelector(".intro_s");
      if (introShort) {
        const em = introShort.querySelector("em");
        description = cmhValueAfterLabel(introShort, em)
          .replace(/>>\s*更多/g, "")
          .replace(/…{2,}$/g, "")
          .trim();
      }
    }
    description = description.replace(/^介绍\s*[:：]\s*/, "").trim();

    const tags = {};
    if (author && author !== "未知") tags["作者"] = [author];
    if (status) tags["状态"] = [status];
    if (genres.length > 0) tags["剧情类别"] = genres;

    let chapterNodes = doc.querySelectorAll("#play_0 li a");
    if (!chapterNodes || chapterNodes.length === 0) {
      chapterNodes = doc.querySelectorAll(".plist li a");
    }
    const chapters = [];
    const seenChapters = {};
    for (let i = 0; i < chapterNodes.length; i++) {
      const link = chapterNodes[i];
      const episodeId = cmhNormalizeEpisodeId(cmhAttr(link, "href"));
      if (!episodeId || seenChapters[episodeId]) continue;
      seenChapters[episodeId] = true;
      const chapterTitle =
        cmhAttr(link, "title") || cmhClean(link.text) || "第" + (chapters.length + 1) + "话";
      chapters.push({ id: episodeId, title: chapterTitle });
    }
    // 详情页默认按“最新在上”输出，阅读顺序需要从最早一章开始。
    chapters.reverse();

    const recommendations = cmhComicsFromNodes(doc.querySelectorAll(".similarList li")).filter(
      function (item) {
        return item.id !== comicId;
      }
    );

    const result = {
      title: title,
      cover: cover,
      tags: tags,
      chapters: chapters,
      url: CMH_BASE + cmhBuildDetailPath(comicId),
    };
    if (description) result.description = description;
    if (updateTime) result.updateTime = updateTime;
    if (latestChapter) result.subtitle = latestChapter;
    if (recommendations.length > 0) result.recommend = recommendations;
    return result;
  } finally {
    doc.dispose();
  }
}

function cmhExtractChapterData(html) {
  const match = /var\s+qTcms_S_m_murl_e\s*=\s*(["'])([^"']*)\1/i.exec(String(html || ""));
  if (!match) return "";
  let encoded = String(match[2] || "").trim();
  if (!encoded) return "";
  encoded = encoded.replace(/-/g, "+").replace(/_/g, "/");
  const remainder = encoded.length % 4;
  if (remainder) encoded += "=".repeat(4 - remainder);
  let bytes = null;
  try {
    bytes = Convert.decodeBase64(encoded);
  } catch (error) {
    bytes = null;
  }
  if (!bytes) throw new Error("来漫画：章节图片数据解码失败");
  let text = "";
  try {
    text = Convert.decodeUtf8(bytes);
  } catch (error) {
    text = "";
  }
  if (typeof text !== "string" || !text) {
    throw new Error("来漫画：章节图片数据不是有效的 UTF-8 文本");
  }
  return text;
}

function cmhImageHostsForEpisode(episodeId) {
  const numeric = Number(episodeId);
  const all = CMH_DESKTOP_IMAGE_HOSTS.concat(CMH_MOBILE_IMAGE_HOSTS);
  if (isFinite(numeric) && numeric > 0 && numeric <= CMH_LEGACY_IMAGE_LIMIT) {
    return [CMH_LEGACY_IMAGE_HOST].concat(all);
  }
  return all;
}

function cmhPrimaryImageHost(episodeId) {
  const numeric = Number(episodeId);
  if (isFinite(numeric) && numeric > 0 && numeric <= CMH_LEGACY_IMAGE_LIMIT) {
    return CMH_LEGACY_IMAGE_HOST;
  }
  let hash = 0;
  const text = String(episodeId == null ? "" : episodeId);
  for (let i = 0; i < text.length; i++) {
    hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  }
  return CMH_DESKTOP_IMAGE_HOSTS[hash % CMH_DESKTOP_IMAGE_HOSTS.length];
}

function cmhBuildImageUrl(host, path) {
  const raw = String(path == null ? "" : path).trim();
  if (!raw) return "";
  if (/^https?:\/\//i.test(raw)) return encodeURI(raw);
  if (raw.indexOf("//") === 0) return "https:" + encodeURI(raw);
  const pathText = raw.charAt(0) === "/" ? raw : "/" + raw;
  const encodedPath = encodeURI(pathText).replace(/#/g, "%23").replace(/\?/g, "%3F");
  return "https://" + host + encodedPath;
}

function cmhParseChapterImages(html, episodeId) {
  const text = cmhExtractChapterData(html);
  const marker = text.indexOf("+http");
  if (marker >= 0) throw new Error("来漫画：该章节已下架");
  if (/--https?:\/\//i.test(text)) {
    throw new Error("来漫画：该章节为外链观看页，暂不支持直接阅读");
  }
  const paths = text
    .split(CMH_IMAGE_SEPARATOR)
    .map(function (item) {
      return cmhClean(item);
    })
    .filter(function (item) {
      return !!item;
    });
  if (paths.length === 0) {
    throw new Error("来漫画：本章暂无可用图片或章节已下架");
  }
  const host = cmhPrimaryImageHost(episodeId);
  const images = [];
  for (let i = 0; i < paths.length; i++) {
    const image = cmhBuildImageUrl(host, paths[i]);
    if (!image) throw new Error("来漫画：第 " + (i + 1) + " 页图片地址为空");
    images.push(image);
  }
  return images;
}

function cmhUrlHost(value) {
  const match = /^https?:\/\/([^/?#:]+)/i.exec(String(value == null ? "" : value));
  return match ? match[1].toLowerCase() : "";
}

function cmhImageHeaders(comicId, episodeId) {
  const cid = cmhNormalizeComicId(comicId);
  const eid = cmhNormalizeEpisodeId(episodeId);
  const referer =
    cid && eid
      ? CMH_BASE + cmhBuildChapterPath(cid, eid)
      : CMH_BASE + "/";
  return {
    "User-Agent": CMH_UA,
    Referer: referer,
    Accept: "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8",
    "Accept-Language": "zh-CN,zh;q=0.9",
  };
}

function cmhBuildImageConfig(url, comicId, episodeId, triedHosts) {
  const imageUrl = String(url == null ? "" : url);
  const config = { url: imageUrl, headers: cmhImageHeaders(comicId, episodeId) };
  const host = cmhUrlHost(imageUrl);
  const candidates = cmhImageHostsForEpisode(episodeId);
  const index = host ? candidates.indexOf(host) : -1;
  if (index < 0) return config;

  const tried = Array.isArray(triedHosts) ? triedHosts : [];
  let nextHost = "";
  for (let step = 1; step < candidates.length; step++) {
    const candidate = candidates[(index + step) % candidates.length];
    if (tried.indexOf(candidate) >= 0) continue;
    nextHost = candidate;
    break;
  }
  if (!nextHost) return config;

  const nextUrl = imageUrl.replace(/^https?:\/\/[^/]+/i, "https://" + nextHost);
  config.onLoadFailed = function () {
    return cmhBuildImageConfig(
      nextUrl,
      comicId,
      episodeId,
      tried.concat([host])
    );
  };
  return config;
}

function cmhResolveCategoryParam(category, param) {
  const rawParam = String(param == null ? "" : param).trim();
  if (rawParam && Object.prototype.hasOwnProperty.call(CMH_CATEGORY_PARAMS, rawParam)) {
    return rawParam;
  }
  const label = cmhClean(category);
  if (label && Object.prototype.hasOwnProperty.call(CMH_CATEGORY_BY_NAME, label)) {
    return CMH_CATEGORY_BY_NAME[label];
  }
  if (rawParam && Object.prototype.hasOwnProperty.call(CMH_CATEGORY_BY_NAME, rawParam)) {
    return CMH_CATEGORY_BY_NAME[rawParam];
  }
  return "";
}

function cmhCategoryTarget(label, slug) {
  return {
    page: "category",
    attributes: { category: label, param: slug },
  };
}

const CMH_CATEGORY_PARTS = [
  {
    name: "题材",
    type: "fixed",
    categories: CMH_GENRES.map(function (entry) {
      return { label: entry[0], target: cmhCategoryTarget(entry[0], entry[1]) };
    }),
  },
  {
    name: "字母索引",
    type: "fixed",
    categories: CMH_LETTERS.map(function (entry) {
      return { label: entry[0], target: cmhCategoryTarget(entry[0], entry[1]) };
    }),
  },
];

class Comemh8Source extends ComicSource {
  name = "来漫画";
  key = "comemh8";
  version = "1.0.0";
  minAppVersion = "1.20.0";
  url = "";

  search = {
    optionList: [],
    load: async (keyword, options, page) => {
      const text = cmhClean(keyword);
      const current = cmhPageNumber(page);
      if (!text) return { comics: [], maxPage: 1 };
      let path = "/statics/search.aspx?key=" + encodeURIComponent(text);
      if (current > 1) path += "&page=" + current;
      const html = await cmhFetchHtml(path);
      return cmhParseComicList(html, current);
    },
  };

  explore = [
    {
      title: "首页推荐",
      type: "multiPartPage",
      load: async () => cmhParseHome(await cmhFetchHtml("/")),
    },
    {
      title: "最新更新",
      type: "multiPageComicList",
      load: async (page) => {
        const current = cmhPageNumber(page);
        if (current > 1) return { comics: [], maxPage: 1 };
        const html = await cmhFetchHtml("/kanmanhua/zaixian_recent.html");
        return { comics: cmhParseRecent(html), maxPage: 1 };
      },
    },
    {
      title: "排行榜",
      type: "multiPartPage",
      load: async () => cmhParseRanking(await cmhFetchHtml("/kanmanhua/zaixian_hit.html")),
    },
  ];

  category = {
    title: "来漫画分类",
    parts: CMH_CATEGORY_PARTS,
    enableRankingPage: false,
  };

  categoryComics = {
    optionList: [],
    load: async (category, param, options, page) => {
      const slug = cmhResolveCategoryParam(category, param);
      if (!slug) throw new Error("来漫画：未知的分类");
      const current = cmhPageNumber(page);
      const html = await cmhFetchHtml(cmhBuildCategoryPath(slug, current));
      return cmhParseComicList(html, current);
    },
  };

  comic = {
    link: {
      domains: ["comemh8.com", "www.comemh8.com", "m.comemh8.com"],
      linkToId: (url) => {
        const text = String(url == null ? "" : url).trim();
        if (!/^https?:\/\/(?:www\.|m\.)?comemh8\.com(?:[/?#]|$)/i.test(text)) {
          return null;
        }
        const bare = text.split("#")[0].split("?")[0];
        const match = /\/kanmanhua\/([^/]+)(?:\/|$)/i.exec(bare);
        if (!match) return null;
        let slug = match[1];
        try {
          slug = decodeURIComponent(slug);
        } catch (error) {
          return null;
        }
        return cmhNormalizeComicId(slug) || null;
      },
    },

    onClickTag: (namespace, tag) => {
      const label = cmhClean(tag);
      if (!label) return null;
      const ns = cmhClean(namespace).toLowerCase();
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
        ns === "剧情类别" ||
        ns === "类别" ||
        ns === "题材" ||
        ns === "类型" ||
        ns === "标签" ||
        ns === "genre" ||
        ns === "category"
      ) {
        const slug = CMH_GENRE_BY_NAME[label];
        if (slug) return cmhCategoryTarget(label, slug);
        return {
          page: "search",
          attributes: { text: label, options: [] },
        };
      }
      return null;
    },

    loadInfo: async (id) => {
      const comicId = cmhNormalizeComicId(id);
      if (!comicId) throw new Error("来漫画：无效的漫画 ID");
      const html = await cmhFetchHtml(cmhBuildDetailPath(comicId));
      return cmhParseDetail(html, comicId);
    },

    loadEp: async (comicId, epId) => {
      const cid = cmhNormalizeComicId(comicId);
      const eid = cmhNormalizeEpisodeId(epId);
      if (!cid) throw new Error("来漫画：无效的漫画 ID");
      if (!eid) throw new Error("来漫画：无效的章节 ID");
      const html = await cmhFetchHtml(cmhBuildChapterPath(cid, eid));
      return { images: cmhParseChapterImages(html, eid) };
    },

    onImageLoad: (url, comicId, epId) =>
      cmhBuildImageConfig(url, comicId, epId, []),

    onThumbnailLoad: (url) => ({
      url: url,
      headers: {
        "User-Agent": CMH_UA,
        Referer: CMH_BASE + "/",
        Accept: "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8",
        "Accept-Language": "zh-CN,zh;q=0.9",
      },
    }),
  };
}
