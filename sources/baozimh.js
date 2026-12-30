// 包子漫画（baozimh.com）VeneraNext 漫画源
// www.baozimh.com 当前会跳转到 cn.bzmgcn.com；不同网络的可用入口不同，
// 所以网页请求按可用线路依次尝试。正文由独立的 cn.dzmanga.com 等阅读站提供，
// 两个站点都启用了 gatekeeper 验证，脚本会自动完成验证。

const BZ_BASES = [
    "https://cn.baozimhcn.com",
    "https://www.baozimh.com",
    "https://cn.dzmanga.com",
    "https://cn.cnbzmg.com"
];
const BZ_READ_BASES = [
    "https://cn.dzmanga.com",
    "https://cn.cnbzmg.com"
];
let bzBaseIndex = 0;
let bzReadBaseIndex = 0;
const BZ_COVER_SITE = "https://static-tw.baozimh.com";

function bzCurrentBase() {
    return BZ_BASES[bzBaseIndex] || BZ_BASES[0];
}

function bzCurrentReadBase() {
    return BZ_READ_BASES[bzReadBaseIndex] || BZ_READ_BASES[0];
}

// Network.get 会自动跟随 302，但响应里没有最终地址。主站别名跳转后若出现验证，
// 需要直接对跳转目标完成验证，Clearance Cookie 才会在重试时发给正确的域名。
const BZ_REDIRECT_TARGETS = {
    "https://www.baozimh.com": ["https://cn.bzmgcn.com", "https://www.baozimh.com"],
    "https://www.baozimhcn.com": ["https://cn.baozimhcn.com", "https://www.baozimhcn.com"],
    "https://www.dzmanga.com": ["https://cn.dzmanga.com", "https://www.dzmanga.com"]
};

function bzGatekeeperOrigins(url) {
    const origin = bzOrigin(url).toLowerCase();
    return BZ_REDIRECT_TARGETS[origin] || [origin];
}

// 站点验证 Cookie 与浏览器特征绑定，所有网页请求使用同一个 UA。
const BZ_UA =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";

const BZ_PAGE_HEADERS = {
    "User-Agent": BZ_UA,
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
    "Accept-Language": "zh-CN,zh;q=0.9",
    "cache-time": "no"
};

const BZ_TYPES = [
    ["全部", "all"],
    ["恋爱", "lianai"],
    ["纯爱", "chunai"],
    ["古风", "gufeng"],
    ["异能", "yineng"],
    ["悬疑", "xuanyi"],
    ["剧情", "juqing"],
    ["科幻", "kehuan"],
    ["奇幻", "qihuan"],
    ["玄幻", "xuanhuan"],
    ["穿越", "chuanyue"],
    ["冒险", "mouxian"],
    ["推理", "tuili"],
    ["武侠", "wuxia"],
    ["格斗", "gedou"],
    ["战争", "zhanzheng"],
    ["热血", "rexie"],
    ["搞笑", "gaoxiao"],
    ["大女主", "danuzhu"],
    ["都市", "dushi"],
    ["总裁", "zongcai"],
    ["后宫", "hougong"],
    ["日常", "richang"],
    ["韩漫", "hanman"],
    ["少年", "shaonian"],
    ["其它", "qita"]
];

const BZ_TYPE_BY_NAME = {};
const BZ_TYPE_NAMES = [];
for (const item of BZ_TYPES) {
    BZ_TYPE_BY_NAME[item[0]] = item[1];
    BZ_TYPE_NAMES.push(item[1]);
}

const BZ_REGION_BY_NAME = {
    "国漫": "cn",
    "日本": "jp",
    "韩国": "kr",
    "欧美": "en"
};

const BZ_STATE_BY_NAME = {
    "连载中": "serial",
    "已完结": "pub"
};

function bzClean(value) {
    return String(value == null ? "" : value).replace(/\s+/g, " ").trim();
}

function bzCover(id) {
    return BZ_COVER_SITE + "/cover/" + encodeURIComponent(id) + ".jpg?w=285&h=375&q=100";
}

function bzOrigin(url) {
    const match = /^(https?:\/\/[^\/?#]+)/i.exec(url);
    return match ? match[1] : bzCurrentBase();
}

function bzAbsoluteUrl(base, value) {
    if (!value) return "";
    if (/^https?:\/\//i.test(value)) return value;
    if (value.indexOf("//") === 0) return bzOrigin(base).split(":")[0] + ":" + value;
    if (value.charAt(0) === "/") return bzOrigin(base) + value;
    return base.slice(0, base.lastIndexOf("/") + 1) + value;
}

// ---------- gatekeeper 浏览器验证 ----------

// 返回 SHA-256("gatekeeper-pow-v1:" + challengeId + ":" + nonce) 的前导零位数。
// 此函数会被序列化后交给 compute() 在后台 JS 引擎里执行，所以必须完全自包含。
function bzSolvePow(challengeId, difficultyBits) {
    const K = new Uint32Array([
        0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
        0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
        0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
        0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
        0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
        0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
        0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
        0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ]);

    function rotr(x, n) {
        return (x >>> n) | (x << (32 - n));
    }

    const prefix = "gatekeeper-pow-v1:" + challengeId + ":";
    const maxTotal = ((prefix.length + 24 + 9 + 63) >> 6) << 6;
    const m = new Uint8Array(maxTotal);
    const w = new Uint32Array(64);
    const hs = new Uint32Array(8);

    // 直接计算文本对应 SHA-256 摘要开头的连续零比特数；复用缓冲区减少零散分配。
    function leadingZeroBits(text) {
        const length = text.length;
        const total = ((length + 9 + 63) >> 6) << 6;
        m.fill(0, 0, total);
        for (let i = 0; i < length; i++) m[i] = text.charCodeAt(i) & 0xff;
        m[length] = 0x80;
        const bits = length * 8;
        m[total - 4] = (bits >>> 24) & 255;
        m[total - 3] = (bits >>> 16) & 255;
        m[total - 2] = (bits >>> 8) & 255;
        m[total - 1] = bits & 255;

        let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
        let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
        for (let off = 0; off < total; off += 64) {
            for (let i = 0; i < 16; i++) {
                const j = off + i * 4;
                w[i] = (m[j] << 24) | (m[j + 1] << 16) | (m[j + 2] << 8) | m[j + 3];
            }
            for (let i = 16; i < 64; i++) {
                const x = w[i - 15], y = w[i - 2];
                const s0 = rotr(x, 7) ^ rotr(x, 18) ^ (x >>> 3);
                const s1 = rotr(y, 17) ^ rotr(y, 19) ^ (y >>> 10);
                w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
            }
            let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
            for (let i = 0; i < 64; i++) {
                const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
                const ch = (e & f) ^ ((~e) & g);
                const t1 = (h + S1 + ch + K[i] + w[i]) | 0;
                const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
                const maj = (a & b) ^ (a & c) ^ (b & c);
                const t2 = (S0 + maj) | 0;
                h = g; g = f; f = e; e = (d + t1) | 0;
                d = c; c = b; b = a; a = (t1 + t2) | 0;
            }
            h0 = (h0 + a) | 0; h1 = (h1 + b) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0;
            h4 = (h4 + e) | 0; h5 = (h5 + f) | 0; h6 = (h6 + g) | 0; h7 = (h7 + h) | 0;
        }

        hs[0] = h0; hs[1] = h1; hs[2] = h2; hs[3] = h3;
        hs[4] = h4; hs[5] = h5; hs[6] = h6; hs[7] = h7;
        let zeros = 0;
        for (let i = 0; i < 8; i++) {
            const word = hs[i];
            for (let bit = 31; bit >= 0; bit--) {
                if (((word >>> bit) & 1) === 0) zeros++;
                else return zeros;
            }
        }
        return zeros;
    }

    const bits = difficultyBits | 0;
    let nonce = 0;
    while (true) {
        if (leadingZeroBits(prefix + nonce) >= bits) return String(nonce);
        nonce++;
    }
}

function bzParseChallengePage(html) {
    if (!html || html.indexOf("gatekeeperChallenge") < 0) return null;
    const idMatch = /challengeId\s*:\s*["']([^"']+)["']/.exec(html);
    const ticketMatch = /ticket\s*:\s*["']([^"']+)["']/.exec(html);
    if (!idMatch || !ticketMatch) return null;
    const verifyMatch = /verifyUrl\s*:\s*["']([^"']+)["']/.exec(html);
    const bitsMatch = /difficultyBits\s*:\s*(\d+)/.exec(html);
    return {
        challengeId: idMatch[1],
        ticket: ticketMatch[1],
        verifyUrl: verifyMatch ? verifyMatch[1] : "/__gatekeeper_challenge/verify",
        difficultyBits: bitsMatch ? parseInt(bitsMatch[1], 10) : 16
    };
}

function bzParseChallengeJson(body) {
    if (!body || body.charAt(0) !== "{") return null;
    try {
        const data = JSON.parse(body);
        return data && typeof data.challenge_url === "string" ? data.challenge_url : null;
    } catch (e) {
        return null;
    }
}

async function bzPassGatekeeper(challenge, pageUrl) {
    let nonce = null;
    try {
        if (typeof compute === "function") {
            nonce = await compute("(" + bzSolvePow.toString() + ")", challenge.challengeId, challenge.difficultyBits);
        }
    } catch (e) {
        nonce = null;
    }
    if (nonce === null || nonce === undefined || String(nonce).length === 0) {
        // 兼容 compute 不可用或后台计算失败的情况。
        nonce = bzSolvePow(challenge.challengeId, challenge.difficultyBits);
    }

    const verifyUrl = bzAbsoluteUrl(pageUrl, challenge.verifyUrl);
    const result = await Network.post(verifyUrl, {
        "User-Agent": BZ_UA,
        "Accept": "application/json, text/plain, */*",
        "Accept-Language": "zh-CN,zh;q=0.9",
        "Content-Type": "application/json",
        "Origin": bzOrigin(pageUrl),
        "Referer": pageUrl
    }, JSON.stringify({
        challenge_id: challenge.challengeId,
        ticket: challenge.ticket,
        nonce: String(nonce)
    }));

    let data = null;
    try { data = JSON.parse(result.body); } catch (e) { data = null; }
    if (result.status !== 200 || !data || data.status !== "passed") {
        const code = data && data.error ? data.error : "HTTP " + result.status;
        throw new Error("包子漫画访问验证未通过：" + code);
    }
}

// 从单个完整 URL 获取网页 HTML。遇到 gatekeeper 验证页时自动求解并重试。
async function bzFetchFromUrl(url) {
    let lastStatus = 0;
    let lastError = null;
    for (let attempt = 0; attempt < 4; attempt++) {
        const response = await Network.get(url, BZ_PAGE_HEADERS);
        const body = typeof response.body === "string" ? response.body : "";
        lastStatus = response.status;

        const challenge = bzParseChallengePage(body);
        if (challenge) {
            let passed = false;
            for (const origin of bzGatekeeperOrigins(url)) {
                try {
                    await bzPassGatekeeper(challenge, origin + "/");
                    passed = true;
                    break;
                } catch (e) {
                    lastError = e;
                }
            }
            if (!passed) throw lastError || new Error("包子漫画访问验证未通过");
            continue;
        }

        if (response.status === 200) return body;

        const challengePath = bzParseChallengeJson(body);
        if (response.status === 403 && challengePath) {
            let passed = false;
            for (const origin of bzGatekeeperOrigins(url)) {
                try {
                    const challengeUrl = bzAbsoluteUrl(origin + "/", challengePath);
                    const challengeResponse = await Network.get(challengeUrl, BZ_PAGE_HEADERS);
                    const config = bzParseChallengePage(challengeResponse.body);
                    if (!config) throw new Error("包子漫画访问验证页解析失败（HTTP " + challengeResponse.status + "）");
                    await bzPassGatekeeper(config, challengeUrl);
                    passed = true;
                    break;
                } catch (e) {
                    lastError = e;
                }
            }
            if (!passed) throw lastError || new Error("包子漫画访问验证未通过");
            continue;
        }

        if (response.status === 403 || response.status === 429) {
            throw new Error("包子漫画拒绝了请求，请稍后重试（HTTP " + response.status + "）");
        }
        throw new Error("包子漫画请求失败（HTTP " + response.status + "）");
    }
    throw new Error("包子漫画访问验证多次未通过（HTTP " + lastStatus + "）");
}

// 获取网页 HTML。连接失败时自动切换镜像站。
async function bzFetchHtml(path) {
    let lastError = null;
    const startIndex = bzBaseIndex;
    for (let offset = 0; offset < BZ_BASES.length; offset++) {
        const index = (startIndex + offset) % BZ_BASES.length;
        const base = BZ_BASES[index];
        const url = /^https?:\/\//i.test(path) ? path : base + path;
        try {
            const html = await bzFetchFromUrl(url);
            bzBaseIndex = index;
            return html;
        } catch (e) {
            lastError = e;
        }
    }
    throw lastError || new Error("包子漫画：所有镜像站都无法连接");
}

// ---------- HTML 解析 ----------

function bzComicFromCard(card) {
    const poster = card.querySelector("a.comics-card__poster");
    const info = card.querySelector("a.comics-card__info");
    let href = "";
    if (poster) href = poster.attributes["href"] || "";
    if (!href && info) href = info.attributes["href"] || "";
    if (!href || href.indexOf("{{") >= 0 || href.indexOf("/comic/") < 0) return null;

    const path = href.split("?")[0].replace(/\/+$/, "");
    const id = path.slice(path.lastIndexOf("/") + 1);
    if (!id) return null;

    const titleEl = card.querySelector(".comics-card__title h3") || card.querySelector("h3");
    let title = titleEl ? bzClean(titleEl.text) : "";
    if (!title && poster) title = bzClean(poster.attributes["title"] || poster.attributes["aria-label"] || "");
    if (!title) return null;

    const authorEl = card.querySelector("small.tags");
    const author = authorEl ? bzClean(authorEl.text) : "";
    const tagEls = card.querySelectorAll(".tab");
    const tags = [];
    for (const tagEl of tagEls) {
        const tag = bzClean(tagEl.text);
        if (tag && tags.indexOf(tag) < 0) tags.push(tag);
    }

    const comic = { id: id, title: title, cover: bzCover(id) };
    if (author) comic.subtitle = author;
    if (tags.length > 0) comic.tags = tags;
    return comic;
}

function bzComicsFromNodes(cards) {
    const result = [];
    const seen = {};
    for (const card of cards) {
        const comic = bzComicFromCard(card);
        if (!comic || seen[comic.id]) continue;
        seen[comic.id] = true;
        result.push(comic);
    }
    return result;
}

function bzParseComicCards(html) {
    const doc = new HtmlDocument(html);
    try {
        return bzComicsFromNodes(doc.querySelectorAll(".comics-card"));
    } finally {
        doc.dispose();
    }
}

function bzParseDetailPage(html, id) {
    const doc = new HtmlDocument(html);
    try {
        const titleEl = doc.querySelector(".comics-detail__title");
        if (!titleEl) throw new Error("包子漫画：漫画不存在或页面结构已变化");
        const title = bzClean(titleEl.text);
        if (!title) throw new Error("包子漫画：无法读取漫画标题");

        const authorEl = doc.querySelector(".comics-detail__author");
        const author = authorEl ? bzClean(authorEl.text) : "";
        const descEl = doc.querySelector(".comics-detail__desc");
        const description = descEl ? bzClean(descEl.text) : "";

        const statusTags = [];
        const regionTags = [];
        const genreTags = [];
        const tagEls = doc.querySelectorAll(".tag-list .tag");
        for (const tagEl of tagEls) {
            const tag = bzClean(tagEl.text);
            if (!tag) continue;
            if (BZ_STATE_BY_NAME[tag]) statusTags.push(tag);
            else if (BZ_REGION_BY_NAME[tag]) regionTags.push(tag);
            else if (genreTags.indexOf(tag) < 0) genreTags.push(tag);
        }

        const tags = {};
        if (author) tags.author = [author];
        if (statusTags.length) tags["状态"] = statusTags;
        if (regionTags.length) tags["地区"] = regionTags;
        if (genreTags.length) tags["类型"] = genreTags;

        const infoEl = doc.querySelector(".comics-detail__info");
        let updateTime = "";
        if (infoEl) {
            const dateMatch = /(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日/.exec(infoEl.text);
            if (dateMatch) {
                updateTime = dateMatch[1] + "-" + ("0" + dateMatch[2]).slice(-2) + "-" + ("0" + dateMatch[3]).slice(-2);
            }
        }

        // 完整目录按章节顺序排列：chapter-items 是前若干章，chapters_other_list 是其余章节。
        let chapterAnchors = doc.querySelectorAll("#chapter-items a.comics-chapters__item");
        chapterAnchors = chapterAnchors.concat(doc.querySelectorAll("#chapters_other_list a.comics-chapters__item"));
        const chapters = [];
        const seen = {};
        for (const anchor of chapterAnchors) {
            const href = anchor.attributes["href"] || "";
            const sectionMatch = /[?&]section_slot=(\d+)/.exec(href);
            const chapterMatch = /[?&]chapter_slot=(\d+)/.exec(href);
            if (!sectionMatch || !chapterMatch) continue;
            const epId = sectionMatch[1] + "_" + chapterMatch[1];
            if (seen[epId]) continue;
            seen[epId] = true;
            const epTitle = bzClean(anchor.text) || ("第 " + (chapters.length + 1) + " 话");
            chapters.push({ id: epId, title: epTitle });
        }

        const detail = {
            title: title,
            cover: bzCover(id),
            tags: tags,
            chapters: chapters,
            url: bzCurrentBase() + "/comic/" + id
        };
        if (description) detail.description = description;
        if (updateTime) detail.updateTime = updateTime;
        return detail;
    } finally {
        doc.dispose();
    }
}

// 解析单页正文。当前网页用 amp-img；保留普通 img 以兼容后续改版。
function bzParseChapterPage(html) {
    const doc = new HtmlDocument(html);
    try {
        const nodes = doc.querySelectorAll(".comic-contain .comic-contain__item");
        const images = [];
        for (const node of nodes) {
            let src = node.attributes["data-src"] || node.attributes["src"] || "";
            src = String(src).trim();
            if (src.indexOf("//") === 0) src = "https:" + src;
            if (!src || images.indexOf(src) >= 0) continue;
            images.push(src);
        }

        // 长章节每页最多 50 张，底部和正文下方都可能有“下一页”入口。
        // 下一话的文案是“下一话”，不能把它当作同章分页。
        const nextLinks = [];
        for (const link of doc.querySelectorAll("a")) {
            const text = bzClean(link.text);
            if (!/^(?:点击进入|點擊進入)?(?:下一页|下一頁|下页|下頁)$/.test(text)) continue;
            const href = link.attributes["href"] || "";
            if (href && nextLinks.indexOf(href) < 0) nextLinks.push(href);
        }

        const titleEl = doc.querySelector("title");
        return {
            images: images,
            nextLinks: nextLinks,
            title: titleEl ? bzClean(titleEl.text) : ""
        };
    } finally {
        doc.dispose();
    }
}

// 从正文页地址中读取作品、章节和分页号。
// 0_12.html 是第 1 页，0_12_2.html 是第 2 页。
function bzChapterRef(url) {
    const plain = String(url || "").split("#")[0].split("?")[0];
    const match = /\/comic\/chapter\/([^\/]+)\/(\d+)_(\d+)(?:_(\d+))?\.html$/i.exec(plain);
    if (!match) return null;
    return {
        comic: match[1],
        section: parseInt(match[2], 10),
        chapter: parseInt(match[3], 10),
        page: match[4] ? parseInt(match[4], 10) : 1
    };
}

// 从阅读站入口读取完整章节。按页面提供的“下一页”继续，合并并去重所有正文图片；
// 分页缺失、跨章或中途出现空页时明确报错，不把半章当作完整章节返回。
async function bzReadChapter(comicId, section, chapter, base) {
    const startUrl = base + "/comic/chapter/" + encodeURIComponent(comicId) + "/" + section + "_" + chapter + ".html";
    const visited = {};
    const seenImages = {};
    const images = [];
    let current = startUrl;
    let page = 1;
    let totalPages = null;
    let identity = null;

    while (true) {
        if (page > 200 || visited[current]) {
            throw new Error("包子漫画：章节分页出现循环或超过安全上限");
        }
        visited[current] = true;

        const html = await bzFetchFromUrl(current);
        const parsed = bzParseChapterPage(html);
        const ref = bzChapterRef(current);
        if (ref) {
            if (ref.section !== section || ref.chapter !== chapter || ref.page !== page) {
                throw new Error("包子漫画：返回的阅读页与所选章节或页码不一致");
            }
            // 服务端可能把旧作品 ID 跳到带后缀的规范 ID；从第 2 页开始固定校验。
            if (page > 1) {
                if (identity === null) identity = ref.comic;
                else if (identity !== ref.comic) throw new Error("包子漫画：章节分页跨作品");
            }
        }

        const counter = /[（(]\s*(\d+)\s*\/\s*(\d+)\s*[)）]/.exec(parsed.title);
        if (counter) {
            const shownPage = parseInt(counter[1], 10);
            const count = parseInt(counter[2], 10);
            if (shownPage !== page || count < page || count > 200 || (totalPages !== null && totalPages !== count)) {
                throw new Error("包子漫画：章节分页总数异常或正在变化，请重新打开章节");
            }
            totalPages = count;
        }

        let added = 0;
        for (const image of parsed.images) {
            if (seenImages[image]) continue;
            seenImages[image] = true;
            images.push(image);
            added++;
        }
        if (added === 0) {
            if (images.length === 0) {
                throw new Error("包子漫画：没有找到章节图片，可能需要重新验证或章节已下架");
            }
            throw new Error("包子漫画：章节分页没有返回新图片，请重新打开章节");
        }

        let next = null;
        for (const rawHref of parsed.nextLinks) {
            const candidate = bzAbsoluteUrl(current, rawHref);
            const nextRef = bzChapterRef(candidate);
            if (!nextRef) {
                throw new Error("包子漫画：章节的下一页地址格式异常");
            }
            if (nextRef.section !== section || nextRef.chapter !== chapter) {
                // 页面个别位置会把下一话也标成“下一页”，不能跟随它串到下一话。
                continue;
            }
            if (nextRef.page !== page + 1 ||
                (totalPages !== null && nextRef.page > totalPages) ||
                (identity && nextRef.comic !== identity)) {
                throw new Error("包子漫画：章节的下一页跨章节、跨作品或页码不连续");
            }
            if (next && next !== candidate) {
                throw new Error("包子漫画：页面出现了冲突的下一页地址");
            }
            next = candidate;
        }

        if (totalPages !== null && (page < totalPages) !== !!next) {
            throw new Error("包子漫画：章节分页不完整，请稍后重新打开");
        }
        if (!next) break;
        current = next;
        page++;
    }

    if (images.length === 1 && images[0].indexOf("/scomic/" + comicId + "/") < 0) {
        // 网页端对 APP 专享章节只返回一张其他作品的“请在 APP 内阅读”占位图。
        throw new Error("该章节仅限包子漫画 APP 内阅读，网页端暂不提供正文");
    }
    if (images.length === 0) throw new Error("包子漫画：没有找到章节图片，可能需要重新验证或章节已下架");
    return images;
}

function bzParseHomeSections(html) {
    const doc = new HtmlDocument(html);
    try {
        const sections = [];
        const headings = doc.querySelectorAll("h2.catalog-title");
        for (const heading of headings) {
            const title = bzClean(heading.text);
            let holder = heading.parent;
            while (holder && holder.querySelectorAll(".comics-card").length === 0) holder = holder.parent;
            if (!holder) continue;
            const comics = bzComicsFromNodes(holder.querySelectorAll(".comics-card"));
            if (comics.length > 0) {
                const typeParam = BZ_TYPE_BY_NAME[title.replace(/漫画$/, "")] || "all";
                sections.push({
                    title: title,
                    comics: comics,
                    viewMore: {
                        page: "category",
                        attributes: { category: typeParam === "all" ? "全部" : title.replace(/漫画$/, ""), param: typeParam }
                    }
                });
            }
        }
        return sections;
    } finally {
        doc.dispose();
    }
}

function bzPagerMaxPage(html, current) {
    let maxPage = current > 0 ? current : 1;
    const doc = new HtmlDocument(html);
    try {
        const links = doc.querySelectorAll("a.pager-link");
        for (const link of links) {
            const href = link.attributes["href"] || "";
            const match = /[?&]page=(\d+)/.exec(href);
            if (match) {
                const value = parseInt(match[1], 10);
                if (value > maxPage) maxPage = value;
            }
        }
    } finally {
        doc.dispose();
    }
    return maxPage;
}

class BaoziMhSource extends ComicSource {
    name = "包子漫画";
    key = "baozimh";
    version = "1.0.2";
    minAppVersion = "1.16.0";
    url = "";

    search = {
        optionList: [],
        load: async (keyword, options, page) => {
            const text = bzClean(keyword);
            if (!text) return { comics: [], maxPage: 1 };
            page = page > 0 ? page : 1;
            if (page > 1) return { comics: [], maxPage: 1 };
            const html = await bzFetchHtml("/search?q=" + encodeURIComponent(text));
            return { comics: bzParseComicCards(html), maxPage: 1 };
        }
    };

    explore = [
        {
            title: "首页推荐",
            type: "multiPartPage",
            load: async () => {
                const html = await bzFetchHtml("/");
                return bzParseHomeSections(html);
            }
        },
        {
            title: "最新上架",
            type: "multiPageComicList",
            load: async page => {
                page = page > 0 ? page : 1;
                if (page > 1) return { comics: [], maxPage: 1 };
                const html = await bzFetchHtml("/list/new");
                return { comics: bzParseComicCards(html), maxPage: 1 };
            }
        }
    ];

    category = {
        title: "包子漫画分类",
        parts: [{
            name: "类型",
            type: "fixed",
            categories: BZ_TYPES.map(item => ({
                label: item[0],
                target: {
                    page: "category",
                    attributes: { category: item[0], param: item[1] }
                }
            }))
        }],
        enableRankingPage: false
    };

    categoryComics = {
        optionList: [
            {
                label: "地区",
                options: ["all-全部", "cn-国漫", "jp-日本", "kr-韩国", "en-欧美"]
            },
            {
                label: "状态",
                options: ["all-全部", "serial-连载中", "pub-已完结"]
            },
            {
                label: "首字母",
                options: ["*-全部", "ABCD-ABCD", "EFGH-EFGH", "IJKL-IJKL", "MNOP-MNOP", "QRST-QRST", "UVW-UVW", "XYZ-XYZ", "num-0-9"]
            }
        ],
        load: async (category, param, options, page) => {
            const region = options && options[0] ? options[0] : "all";
            const state = options && options[1] ? options[1] : "all";
            let filter = options && options[2] ? options[2] : "*";
            if (filter === "num") filter = "0-9";
            let type = param || BZ_TYPE_BY_NAME[category] || "all";
            if (BZ_TYPE_NAMES.indexOf(type) < 0) type = "all";
            page = page > 0 ? page : 1;

            const query = [];
            if (region !== "all") query.push("region=" + encodeURIComponent(region));
            if (state !== "all") query.push("state=" + encodeURIComponent(state));
            if (type !== "all") query.push("type=" + encodeURIComponent(type));
            if (filter !== "*") query.push("filter=" + encodeURIComponent(filter));
            if (page > 1) query.push("page=" + page);
            const path = "/classify" + (query.length ? "?" + query.join("&") : "");

            const html = await bzFetchHtml(path);
            const comics = bzParseComicCards(html);
            return { comics: comics, maxPage: bzPagerMaxPage(html, page) };
        }
    };

    comic = {
        loadInfo: async id => {
            const html = await bzFetchHtml("/comic/" + encodeURIComponent(id));
            return bzParseDetailPage(html, id);
        },

        loadEp: async (comicId, epId) => {
            let sectionSlot = "0";
            let chapterSlot = "0";
            if (epId != null) {
                const match = /^(\d+)_(\d+)$/.exec(String(epId));
                if (!match) throw new Error("无效的章节 ID");
                sectionSlot = match[1];
                chapterSlot = match[2];
            }
            let lastError = null;
            const startIndex = bzReadBaseIndex;
            for (let offset = 0; offset < BZ_READ_BASES.length; offset++) {
                const index = (startIndex + offset) % BZ_READ_BASES.length;
                try {
                    const images = await bzReadChapter(
                        comicId,
                        parseInt(sectionSlot, 10),
                        parseInt(chapterSlot, 10),
                        BZ_READ_BASES[index]
                    );
                    bzReadBaseIndex = index;
                    return { images: images };
                } catch (e) {
                    lastError = e;
                }
            }
            throw lastError || new Error("包子漫画：所有阅读线路都无法连接");
        },

        onThumbnailLoad: url => {
            const headers = {
                "User-Agent": BZ_UA,
                "Referer": bzCurrentBase() + "/"
            };
            const alternate = url.indexOf("static-tw.baozimh.com") >= 0
                ? url.replace("static-tw.baozimh.com", "static-tw.baozimhcn.com")
                : url.replace("static-tw.baozimhcn.com", "static-tw.baozimh.com")
                    .replace("static-tw.bzmgcn.com", "static-tw.baozimh.com");
            return {
                url: url,
                headers: headers,
                onLoadFailed: () => ({
                    url: alternate,
                    headers: headers
                })
            };
        },

        onImageLoad: (imageKey, comicId, epId) => {
            let referer = bzCurrentReadBase() + "/";
            if (epId != null) {
                const match = /^(\d+)_(\d+)$/.exec(String(epId));
                if (match) {
                    referer = bzCurrentReadBase() + "/comic/chapter/" + encodeURIComponent(comicId) + "/" + match[1] + "_" + match[2] + ".html";
                }
            }
            return {
                url: imageKey,
                headers: {
                    "User-Agent": BZ_UA,
                    "Referer": referer
                }
            };
        },

        onClickTag: (namespace, tag) => {
            const name = bzClean(tag);
            if (!name) return null;
            if (namespace === "author" || namespace === "authors" || namespace === "artist" || namespace === "artists" || namespace === "作者" || namespace === "画师") {
                return { page: "search", attributes: { text: name, options: [] } };
            }
            if (BZ_TYPE_BY_NAME[name] && BZ_TYPE_BY_NAME[name] !== "all") {
                return { page: "category", attributes: { category: name, param: BZ_TYPE_BY_NAME[name] } };
            }
            if (namespace === "状态" || namespace === "地区") {
                return { page: "search", attributes: { text: name, options: [] } };
            }
            return { page: "search", attributes: { text: name, options: [] } };
        }
    };

    link = {
        domains: ["baozimh.com", "www.baozimh.com", "bzmgcn.com", "www.bzmgcn.com", "cn.bzmgcn.com", "cn.cnbzmg.com", "webmota.com", "cn.webmota.com", "kukuc.co", "cn.kukuc.co", "twmanga.com", "cn.twmanga.com", "dinnerku.com", "cn.dinnerku.com", "baozimhcn.com", "cn.baozimhcn.com"],
        linkToId: url => {
            if (!url) return null;
            const match = /\/comic\/(?:chapter\/)?([^\/?#]+)/.exec(url);
            if (!match) return null;
            const id = match[1].replace(/\.html?$/i, "");
            if (!id || id === "sitemap") return null;
            return id;
        }
    };
}
