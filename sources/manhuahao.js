// 漫画号（manhuahao.com）VeneraNext 漫画源
// 站点为服务端渲染网页；章节图片参数由网页脚本解密后从 images_hosts 加载。

const MHUA_BASE = "https://www.manhuahao.com";
const MHUA_HOST = "www.manhuahao.com";
const MHUA_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";
const MHUA_CHAPTER_KEY = "5V&RoR%Jf@pJPydF";

const MHUA_RESERVED_IDS = {
  category: true,
  search: true,
  update: true,
  ranking: true,
  dmca: true,
  privacy: true,
  static: true,
  pv: true,
  "cdn-cgi": true,
  sitemap: true,
  robots: true,
  favicon: true,
};

const MHUA_THEME_ALLOWED = {
  all: true,
};
const MHUA_AREA_ALLOWED = {
  all: true,
  guonei: true,
};
const MHUA_STATE_ALLOWED = {
  all: true,
  lianzai: true,
  wanjie: true,
};
const MHUA_ORDER_ALLOWED = {
  views: true,
  update: true,
};

// 站点分类页的题材顺序与 slug。
const MHUA_THEMES = [
  ["武侠", "wuxia"], ["穿越", "chuanyue"], ["扮猪吃虎", "banzhuchihu"],
  ["战斗", "zhandou"], ["冒险", "maoxian"], ["求生", "qiusheng"],
  ["网游", "wangyou"], ["搞笑", "gaoxiao"], ["热血", "rexue"],
  ["古装", "guzhuang"], ["同人", "tongren"], ["奇幻", "qihuan"],
  ["傲娇", "aojiao"], ["病娇", "bingjiao"], ["偏执", "pianzhi"],
  ["腹黑", "fuhei"], ["穿书", "chuanshu"], ["相爱相杀", "xiangaixiangsha"],
  ["甜宠", "tianchong"], ["逗比", "doubi"], ["阳光", "yangguang"],
  ["温柔", "wenrou"], ["喜剧", "xiju"], ["推理", "tuili"],
  ["剧情", "juqing"], ["纯爱", "chunai"], ["非人类", "feirenlei"],
  ["古风", "gufeng"], ["灵异", "lingyi"], ["玄幻", "xuanhuan"],
  ["神话", "shenhua"], ["恋爱", "lianai"], ["都市脑洞", "dushinaodong"],
  ["校园", "xiaoyuan"], ["轻橘", "qingju"], ["无敌", "wudi"],
  ["大女主", "danvzhu"], ["惊悚", "jingsong"], ["青春", "qingchun"],
  ["日常", "richang"], ["投稿", "tougao"], ["东方", "dongfang"],
  ["道士", "daoshi"], ["恐怖", "kongbu"], ["猎奇", "lieqi"],
  ["修真", "xiuzhen"], ["爱情", "aiqing"], ["彩虹", "caihong"],
  ["长条", "changtiao"], ["都市", "dushi"], ["科幻", "kehuan"],
  ["神鬼", "shengui"], ["少年", "shaonian"], ["动作", "dongzuo"],
  ["后宫", "hougong"], ["悬疑", "xuanyi"], ["生存", "shengcun"],
  ["少女", "shaonv"], ["浪漫", "langman"], ["古代", "gudai"],
  ["生活", "shenghuo"], ["其它", "qita"], ["治愈", "zhiyu"],
  ["复仇", "fuchou"], ["历史", "lishi"], ["短篇", "duanpian"],
  ["校园，百合，搞笑，青春", "xiaoyuanbaihegaoxiaoqingchun"], ["学校", "xuexiao"], ["逆袭", "nixi"],
  ["丧尸", "sangshi"], ["友情", "youqing"], ["总裁", "zongcai"],
  ["美食", "meishi"], ["热门漫画", "remenmanhua"], ["欧式宫廷", "oushigongting"],
  ["重生", "zhongsheng"], ["脑洞", "naodong"], ["架空", "jiakong"],
  ["异能", "yineng"], ["欢乐向", "huanlexiang"], ["白切黑", "baiqiehei"],
  ["失忆", "shiyi"], ["弟控妹控兄控", "dikongmeikongxiongkong"], ["戏精", "xijing"],
  ["心机", "xinji"], ["小说", "xiaoshuo"], ["粘人", "zhanren"],
  ["虐恋", "nuelian"], ["ABO", "ABO"], ["系统", "xitong"],
  ["励志", "lizhi"], ["江湖", "jianghu"], ["杀伐果断", "shafaguoduan"],
  ["智商在线", "zhishangzaixian"], ["中二", "zhonger"], ["并肩作战", "bingjianzuozhan"],
  ["乱世", "luanshi"], ["射击", "sheji"], ["宅男", "zhainan"],
  ["平民", "pingmin"], ["反套路", "fantaolu"], ["战争", "zhanzheng"],
  ["忠犬", "zhongquan"], ["感人", "ganren"], ["日漫", "riman"],
  ["古代宫廷", "gudaigongting"], ["魔幻", "mohuan"], ["虐心", "nuexin"],
  ["神仙", "shenxian"], ["修仙", "xiuxian"], ["言情", "yanqing"],
  ["西方", "xifang"], ["奇遇", "qiyu"], ["双女主", "shuangnvzhu"],
  ["钓系", "diaoxi"], ["古灵精怪", "gulingjingguai"], ["高冷", "gaoleng"],
  ["妖怪", "yaoguai"], ["年上", "nianshang"], ["冰山", "bingshan"],
  ["萌系", "mengxi"], ["耽美", "danmei"], ["女神", "nvshen"],
  ["权谋", "quanmou"], ["金手指", "jinshouzhi"], ["无限流", "wuxianliu"],
  ["台湾作品", "taiwanzuopin"], ["玄幻言情", "xuanhuanyanqing"], ["古代言情", "gudaiyanqing"],
  ["现代言情", "xiandaiyanqing"], ["娱乐圈", "yulequan"], ["美强惨", "meiqiangcan"],
  ["占有欲", "zhanyouyu"], ["霸道", "badao"], ["救赎", "jiushu"],
  ["日久生情", "rijiushengqing"], ["大佬", "dalao"], ["明星", "mingxing"],
  ["强制爱", "qiangzhiai"], ["百合", "baihe"], ["唯美", "weimei"],
  ["校园，百合", "xiaoyuanbaihe"], ["魔女", "monv"], ["骑士", "qishi"],
  ["职场", "zhichang"], ["正能量", "zhengnengliang"], ["社会", "shehui"],
  ["偶像", "ouxiang"], ["自由", "ziyou"], ["星际", "xingji"],
  ["现代", "xiandai"], ["直播", "zhibo"], ["竹马", "zhuma"],
  ["白毛", "baimao"], ["宫廷", "gongting"], ["软萌", "ruanmeng"],
  ["胆小", "danxiao"], ["轻小说", "qingxiaoshuo"], ["性转换", "xingzhuanhuan"],
  ["亲情", "qinqing"], ["欢喜冤家", "huanxiyuanjia"], ["游戏", "youxi"],
  ["动作冒险", "dongzuomaoxian"], ["校园，恋爱，浪漫", "xiaoyuanlianailangman"], ["欧风", "oufeng"],
  ["无节操", "wujiecao"], ["恶魔", "emo"], ["天使", "tianshi"],
  ["爽", "shuang"], ["佛系", "fuxi"], ["反差", "fancha"],
  ["马甲", "majia"], ["养娃", "yangwa"], ["年下养成", "nianxiayangcheng"],
  ["种田", "zhongtian"], ["养成", "yangcheng"], ["反差萌", "fanchameng"],
  ["萌", "meng"], ["轻松", "qingsong"], ["霸总", "bazong"],
  ["魔王", "mowang"], ["TS", "TS"], ["机器人", "jiqiren"],
  ["武力值max", "wulizhimax"], ["魔法", "mofa"], ["竞技", "jingji"],
  ["ゆり", "286"], ["格斗", "gedou"], ["原创", "yuanchuang"],
  ["暗黑", "anhei"], ["神豪", "shenhao"], ["韩国", "291"],
  ["机甲", "jijia"], ["社畜", "shechu"], ["久别重逢", "jiubiechongfeng"],
  ["年下", "nianxia"], ["暗恋", "anlian"], ["冒险奇幻", "maoxianqihuan"],
  ["侦探", "zhentan"], ["福瑞", "furui"], ["西方魔幻", "xifangmohuan"],
  ["异世界", "yishijie"], ["人外", "renwai"], ["爆笑", "baoxiao"],
  ["百合，欢乐向", "baihehuanlexiang"], ["宫斗", "gongdou"], ["双男主", "shuangnanzhu"],
  ["疯批", "fengpi"], ["节操", "jiecao"], ["音乐舞蹈", "yinyuewudao"],
  ["综合", "zonghe"], ["阴郁/忧郁", "yinyuyouyu"], ["百合，轻小说，生活", "baiheqingxiaoshuoshenghuo"],
  ["冒险，百合，魔法", "maoxianbaihemofa"], ["冒险，百合", "maoxianbaihe"], ["宅系", "zhaixi"],
  ["舰娘", "jianniang"], ["百合，生活", "baiheshenghuo"], ["百合，治愈", "baihezhiyu"],
  ["秀吉", "xiuji"], ["百合，魔法", "baihemofa"], ["竞技，百合", "jingjibaihe"],
  ["四格", "sige"], ["泛爱", "fanai"], ["无敌流", "wudiliu"],
  ["百合，轻小说，魔法", "baiheqingxiaoshuomofa"], ["机战", "jizhan"], ["颜艺", "yanyi"],
  ["惊奇", "jingqi"], ["奇幻，百合", "qihuanbaihe"], ["音乐舞蹈，校园，百合", "yinyuewudaoxiaoyuanbaihe"],
  ["奇幻，校园，百合，轻小说", "qihuanxiaoyuanbaiheqingxiaoshuo"], ["宠兽", "chongshou"], ["运动", "yundong"],
  ["真人漫", "zhenrenman"], ["脱线/粗神经", "tuoxiancushenjing"], ["呆萌", "daimeng"],
  ["宠物", "chongwu"], ["百合，职场", "baihezhichang"], ["国漫", "guoman"],
  ["高清单行", "gaoqingdanxing"], ["音乐舞蹈，百合", "yinyuewudaobaihe"], ["AA", "AA"],
  ["校园，百合，欢乐向", "xiaoyuanbaihehuanlexiang"], ["其他", "344"], ["复活", "fuhuo"],
  ["怪物", "guaiwu"], ["群像", "qunxiang"], ["仙侠", "xianxia"],
  ["打脸", "dalian"], ["灵气复苏", "lingqifusu"], ["百合，四格", "baihesige"],
  ["转生", "zhuansheng"], ["台湾原创作品", "taiwanyuanchuangzuopin"], ["玄幻，古风", "xuanhuangufeng"],
  ["破镜重圆", "pojingchongyuan"], ["CV", "CV"], ["大小姐", "daxiaojie"],
  ["清冷", "qingleng"], ["单女主", "dannvzhu"], ["标", "biao"],
  ["签：", "qian"], ["升级流", "shengjiliu"], ["强强", "qiangqiang"],
  ["游戏体育", "youxitiyu"], ["小说改编", "xiaoshuogaibian"], ["连载中", "lianzaizhong"],
  ["末日求生", "moriqiusheng"], ["嚣张", "xiaozhang"], ["迪化", "dihua"],
  ["装逼", "zhuangbi"], ["蔷薇", "qiangwei"], ["高甜", "gaotian"],
  ["撒糖", "satang"], ["先婚后爱", "xianhunhouai"], ["升级", "shengji"],
  ["可盐可甜", "keyanketian"], ["聪颖/智商在线", "congyingzhishangzaixian"], ["女强", "nvqiang"],
  ["豪门", "haomen"], ["黑化", "heihua"], ["乙女", "yinv"],
  ["江湖恩怨", "jianghuenyuan"], ["反派", "fanpai"], ["暧昧", "aimei"],
  ["兄弟情", "xiongdiqing"], ["末日", "mori"], ["黑皮", "heipi"],
  ["勇敢", "yonggan"], ["学生", "xuesheng"], ["惊险", "jingxian"],
  ["独宠", "duchong"], ["现实向", "xianshixiang"], ["善良", "shanliang"],
  ["率真", "shuaizhen"], ["义气", "yiqi"], ["狗血", "gouxie"],
  ["中二病", "zhongerbing"], ["神魔", "shenmo"], ["小天使", "xiaotianshi"],
  ["宅", "zhai"], ["恶搞", "egao"], ["黑道", "heidao"],
  ["修罗场", "xiuluochang"], ["智斗", "zhidou"], ["御姐", "yujie"],
  ["诡异", "guiyi"], ["冷酷", "lengku"], ["女帝", "nvdi"],
  ["悬疑灵异", "xuanyilingyi"], ["奇幻爱情", "qihuanaiqing"], ["同居", "tongju"],
  ["百合，科幻，神鬼", "baihekehuanshengui"], ["百合，萌系，爆笑", "baihemengxibaoxiao"], ["解密", "jiemi"],
  ["异国", "yiguo"], ["百合，东方", "baihedongfang"]
];

const MHUA_THEME_LIST = [["全部", "all"]].concat(MHUA_THEMES);
const MHUA_THEME_BY_NAME = {};
const MHUA_THEME_BY_SLUG = {};
for (const entry of MHUA_THEMES) {
  MHUA_THEME_BY_NAME[entry[0]] = entry[1];
  MHUA_THEME_BY_SLUG[entry[1]] = entry[0];
  MHUA_THEME_ALLOWED[entry[1]] = true;
}

const MHUA_EXPLORE_LISTS = [
  ["最近更新", "/update"],
  ["人气总榜", "/ranking"],
  ["本月排行", "/ranking/type/month"],
  ["本周排行", "/ranking/type/week"],
  ["今日排行", "/ranking/type/today"],
  ["收藏排行", "/ranking/type/collects"],
];

function mhuaClean(value) {
  return String(value == null ? "" : value).replace(/\s+/g, " ").trim();
}

function mhuaDecodeHtml(value) {
  return String(value == null ? "" : value).replace(
    /&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi,
    function (all, token) {
      const lower = token.toLowerCase();
      if (lower === "amp") return "&";
      if (lower === "lt") return "<";
      if (lower === "gt") return ">";
      if (lower === "quot") return '"';
      if (lower === "apos") return "'";
      if (lower === "nbsp") return " ";
      let code = 0;
      if (lower.indexOf("#x") === 0) {
        code = parseInt(lower.slice(2), 16);
      } else if (lower.charAt(0) === "#") {
        code = parseInt(lower.slice(1), 10);
      }
      if (code > 0 && code <= 0x10ffff) return String.fromCodePoint(code);
      return all;
    }
  );
}

function mhuaAttr(node, name) {
  if (!node || !node.attributes) return "";
  const value = node.attributes[name];
  return value == null ? "" : mhuaDecodeHtml(String(value)).trim();
}

function mhuaAbsoluteUrl(value) {
  const text = mhuaClean(value);
  if (!text) return "";
  if (/^https?:\/\//i.test(text)) return text;
  if (text.indexOf("//") === 0) return "https:" + text;
  if (text.charAt(0) === "/") return MHUA_BASE + text;
  return MHUA_BASE + "/" + text;
}

function mhuaPageNumber(page) {
  const value = Number(page);
  return isFinite(value) && value >= 1 ? Math.floor(value) : 1;
}

function mhuaSleep(ms) {
  return new Promise(function (resolve) {
    setTimeout(resolve, ms);
  });
}

function mhuaNormalizeComicId(value) {
  let text = String(value == null ? "" : value).trim();
  if (!text) return "";
  text = text.replace(/^https?:\/\/[^/?#]+/i, "");
  text = text.split("#")[0].split("?")[0];
  const parts = text.split("/").filter(Boolean);
  if (parts.length === 0) return "";
  let id = parts[0];
  try {
    id = decodeURIComponent(id);
  } catch (error) {
    return "";
  }
  if (!/^[A-Za-z0-9_-]+$/.test(id)) return "";
  if (MHUA_RESERVED_IDS[id.toLowerCase()]) return "";
  return id;
}

function mhuaNormalizeEpisodeId(value) {
  let text = String(value == null ? "" : value).trim();
  if (!text) return "";
  text = text.replace(/^https?:\/\/[^/?#]+/i, "");
  text = text.split("#")[0].split("?")[0];
  const parts = text.split("/").filter(Boolean);
  if (parts.length === 0) return "";
  let name = parts[parts.length - 1];
  try {
    name = decodeURIComponent(name);
  } catch (error) {
    return "";
  }
  if (!/^[A-Za-z0-9_-]+\.html?$/i.test(name)) return "";
  return name;
}

async function mhuaFetchHtml(path) {
  const url = /^https?:\/\//i.test(path) ? path : MHUA_BASE + path;
  let lastError = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    let response = null;
    try {
      response = await Network.get(
        url,
        Object.assign({}, {
          "User-Agent": MHUA_UA,
          "Accept":
            "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
          "Accept-Language": "zh-CN,zh;q=0.9",
          "Referer": MHUA_BASE + "/",
          "cache-time": "no",
        })
      );
    } catch (error) {
      lastError = error;
      if (attempt < 3) {
        await mhuaSleep(400 * attempt);
        continue;
      }
      break;
    }

    const status = Number(response && response.status);
    const body =
      response && response.body != null ? String(response.body) : "";
    if (status === 200 && body) return body;
    if (status === 429) {
      lastError = new Error("漫画号：请求过于频繁，请稍后再试（HTTP 429）");
      if (attempt < 3) {
        await mhuaSleep(1200 * attempt);
        continue;
      }
      break;
    }
    if (status === 404) {
      throw new Error("漫画号：页面不存在或作品已下架（HTTP 404）");
    }
    if (status >= 500 && status <= 599) {
      lastError = new Error("漫画号请求失败（HTTP " + status + "）");
      if (attempt < 3) {
        await mhuaSleep(500 * attempt);
        continue;
      }
      break;
    }
    if (status === 200) {
      throw new Error("漫画号：站点返回了空页面");
    }
    throw new Error("漫画号请求失败（HTTP " + status + "）");
  }
  if (lastError) throw lastError;
  throw new Error("漫画号网络请求失败");
}

function mhuaComicFromNode(node) {
  if (!node) return null;
  const titleLink = node.querySelector("h3 a");
  const coverLink =
    node.querySelector("a.comic-cover") || node.querySelector("a.row-cover");
  let href = mhuaAttr(titleLink, "href");
  if (!href) href = mhuaAttr(coverLink, "href");
  if (!href) href = mhuaAttr(node.querySelector("a"), "href");
  const id = mhuaNormalizeComicId(href);
  if (!id) return null;

  const image = node.querySelector("img");
  let title = titleLink ? mhuaClean(titleLink.text) : "";
  if (!title && coverLink) title = mhuaClean(mhuaAttr(coverLink, "title"));
  if (!title && image) title = mhuaClean(mhuaAttr(image, "alt"));
  if (!title) title = id;

  const cover =
    mhuaAttr(image, "src") ||
    mhuaAttr(image, "data-src") ||
    mhuaAttr(image, "data-original");
  const paragraph = node.querySelector("p");
  const subtitle = paragraph ? mhuaClean(paragraph.text) : "";
  const comic = {
    id: id,
    title: title,
    cover: mhuaAbsoluteUrl(cover),
  };
  if (subtitle) comic.subtitle = subtitle;
  return comic;
}

function mhuaComicsFromNodes(nodes) {
  const result = [];
  const seen = {};
  if (!nodes) return result;
  for (let i = 0; i < nodes.length; i++) {
    const comic = mhuaComicFromNode(nodes[i]);
    if (!comic || seen[comic.id]) continue;
    seen[comic.id] = true;
    result.push(comic);
  }
  return result;
}

function mhuaParseMaxPage(doc, page) {
  let maxPage = page;
  const links = doc.querySelectorAll(".pager a");
  for (let i = 0; i < links.length; i++) {
    const href = mhuaAttr(links[i], "href");
    const match = /\/page\/(\d+)(?:[?#]|$)/.exec(href);
    if (!match) continue;
    const value = parseInt(match[1], 10);
    if (isFinite(value) && value > maxPage) maxPage = value;
  }
  return maxPage;
}

function mhuaParseComicList(html, page) {
  const current = mhuaPageNumber(page);
  const doc = new HtmlDocument(html);
  try {
    let nodes = doc.querySelectorAll(".comic-card");
    if (!nodes || nodes.length === 0) nodes = doc.querySelectorAll(".comic-row");
    return {
      comics: mhuaComicsFromNodes(nodes),
      maxPage: mhuaParseMaxPage(doc, current),
    };
  } finally {
    doc.dispose();
  }
}

function mhuaParseHome(html) {
  const doc = new HtmlDocument(html);
  try {
    const result = [];
    const heroNodes = doc.querySelectorAll(".home-hero .hero-slide");
    const heroes = [];
    const seen = {};
    for (let i = 0; i < heroNodes.length; i++) {
      const node = heroNodes[i];
      const href = mhuaAttr(node, "href");
      const id = mhuaNormalizeComicId(href);
      if (!id || seen[id]) continue;
      const image = node.querySelector("img");
      const strong = node.querySelector(".hero-copy strong");
      const em = node.querySelector(".hero-copy em");
      const title =
        (strong && mhuaClean(strong.text)) ||
        (image && mhuaClean(mhuaAttr(image, "alt"))) ||
        id;
      const subtitle = em ? mhuaClean(em.text) : "";
      const comic = {
        id: id,
        title: title,
        cover: mhuaAbsoluteUrl(mhuaAttr(image, "src")),
      };
      if (subtitle) comic.subtitle = subtitle;
      seen[id] = true;
      heroes.push(comic);
    }
    if (heroes.length > 0) {
      result.push({ title: "轮播推荐", comics: heroes, viewMore: null });
    }

    const blocks = doc.querySelectorAll(".section-block");
    for (let i = 0; i < blocks.length; i++) {
      const grid = blocks[i].querySelector(".comic-grid");
      if (!grid) continue;
      const heading = blocks[i].querySelector(".section-head h2");
      const title = (heading && mhuaClean(heading.text)) || "推荐";
      const comics = mhuaComicsFromNodes(grid.querySelectorAll(".comic-card"));
      if (comics.length > 0) {
        result.push({ title: title, comics: comics, viewMore: null });
      }
    }
    return result;
  } finally {
    doc.dispose();
  }
}

function mhuaParseDetail(html, comicId) {
  const doc = new HtmlDocument(html);
  try {
    const panel = doc.querySelector(".detail-panel");
    const heading = doc.querySelector(".detail-info h1");
    if (!panel || !heading) {
      throw new Error("漫画号：漫画不存在或页面结构已变化");
    }
    const title = mhuaClean(heading.text);
    if (!title) throw new Error("漫画号：无法读取漫画标题");

    const info = doc.querySelector(".detail-info") || panel;
    const coverImage =
      panel.querySelector(".detail-cover img") ||
      doc.querySelector(".detail-cover img");
    const cover = mhuaAbsoluteUrl(mhuaAttr(coverImage, "src"));

    const fields = {};
    const rows = info.querySelectorAll("dl div");
    for (let i = 0; i < rows.length; i++) {
      const dt = rows[i].querySelector("dt");
      const dd = rows[i].querySelector("dd");
      if (!dt || !dd) continue;
      const label = mhuaClean(dt.text).replace(/[:：]+$/, "");
      if (label) fields[label] = dd;
    }
    const fieldText = function (label) {
      const node = fields[label];
      return node ? mhuaClean(node.text) : "";
    };

    const tags = {};
    const author = fieldText("作者");
    if (author) tags["作者"] = [author];
    const status = fieldText("状态");
    if (status) tags["状态"] = [status];
    const region = fieldText("地区");
    if (region) tags["地区"] = [region];

    const themes = [];
    if (fields["题材"]) {
      const themeLinks = fields["题材"].querySelectorAll("a");
      for (let i = 0; i < themeLinks.length; i++) {
        const theme = mhuaClean(themeLinks[i].text);
        if (theme && themes.indexOf(theme) < 0) themes.push(theme);
      }
    }
    if (themes.length === 0 && fieldText("题材")) {
      const parts = fieldText("题材").split(/[,，、]/);
      for (let i = 0; i < parts.length; i++) {
        const theme = mhuaClean(parts[i]);
        if (theme && themes.indexOf(theme) < 0) themes.push(theme);
      }
    }
    if (themes.length > 0) tags["题材"] = themes;

    const descriptionNode = doc.querySelector(".comic-content");
    const description = descriptionNode ? mhuaClean(descriptionNode.text) : "";

    let updateTime = "";
    const dateMatch = /(\d{4})-(\d{2})-(\d{2})(?:\s+(\d{2}:\d{2}))?/.exec(
      fieldText("更新时间")
    );
    if (dateMatch) {
      updateTime =
        dateMatch[1] +
        "-" +
        dateMatch[2] +
        "-" +
        dateMatch[3] +
        (dateMatch[4] ? " " + dateMatch[4] : "");
    }

    const chapterContainer = doc.querySelector("[data-chapter-list]");
    if (!chapterContainer) {
      throw new Error("漫画号：未找到章节目录，页面结构可能已变化");
    }
    const chapters = [];
    const seenChapters = {};
    const chapterLinks = chapterContainer.querySelectorAll("a");
    for (let i = 0; i < chapterLinks.length; i++) {
      const epId = mhuaNormalizeEpisodeId(mhuaAttr(chapterLinks[i], "href"));
      if (!epId || seenChapters[epId]) continue;
      seenChapters[epId] = true;
      const epTitle =
        mhuaClean(chapterLinks[i].text) || "第" + (chapters.length + 1) + "话";
      chapters.push({ id: epId, title: epTitle });
    }

    const result = {
      title: title,
      cover: cover,
      tags: tags,
      chapters: chapters,
      url: MHUA_BASE + "/" + encodeURIComponent(comicId),
    };
    if (description) result.description = description;
    if (updateTime) result.updateTime = updateTime;
    return result;
  } finally {
    doc.dispose();
  }
}

function mhuaExtractChapterParams(html) {
  const match = /\bparams\s*=\s*(['"])([^'"]+)\1/.exec(String(html || ""));
  if (!match) {
    throw new Error("漫画号：章节页缺少加密参数，页面结构可能已变化");
  }
  return match[2];
}

function mhuaUnescapeJsString(raw) {
  const text = String(raw == null ? "" : raw);
  try {
    return JSON.parse('"' + text.replace(/\\'/g, "'") + '"');
  } catch (error) {
    return text
      .replace(/\\u([0-9a-fA-F]{4})/g, function (_, hex) {
        return String.fromCharCode(parseInt(hex, 16));
      })
      .replace(/\\x([0-9a-fA-F]{2})/g, function (_, hex) {
        return String.fromCharCode(parseInt(hex, 16));
      })
      .replace(/\\\//g, "/")
      .replace(/\\\\/g, "\\");
  }
}

function mhuaDecryptChapterData(raw) {
  if (
    typeof Convert === "undefined" ||
    !Convert ||
    typeof Convert.decryptAesCbc !== "function"
  ) {
    throw new Error("漫画号：章节解密需要 VeneraNext 1.20.0 或更高版本");
  }
  const text = mhuaUnescapeJsString(raw);
  let blob = null;
  try {
    blob = Convert.decodeBase64(text);
  } catch (error) {
    blob = null;
  }
  if (!blob) throw new Error("漫画号：章节参数不是有效的 Base64 数据");
  const bytes = new Uint8Array(blob);
  if (bytes.length < 32 || (bytes.length - 16) % 16 !== 0) {
    throw new Error("漫画号：章节参数长度异常");
  }

  let plainBuffer = null;
  try {
    plainBuffer = Convert.decryptAesCbc(
      blob.slice(16),
      Convert.encodeUtf8(MHUA_CHAPTER_KEY),
      blob.slice(0, 16)
    );
  } catch (error) {
    plainBuffer = null;
  }
  if (!plainBuffer) {
    throw new Error("漫画号：章节参数解密失败，站点可能已更换算法");
  }

  const plain = new Uint8Array(plainBuffer);
  const pad = plain.length > 0 ? plain[plain.length - 1] : 0;
  let paddingValid = pad >= 1 && pad <= 16 && pad <= plain.length;
  if (paddingValid) {
    for (let i = plain.length - pad; i < plain.length; i++) {
      if (plain[i] !== pad) {
        paddingValid = false;
        break;
      }
    }
  }
  if (!paddingValid) throw new Error("漫画号：章节参数填充异常");

  let jsonText = "";
  try {
    jsonText = Convert.decodeUtf8(plain.slice(0, plain.length - pad).buffer);
  } catch (error) {
    jsonText = "";
  }
  if (typeof jsonText !== "string" || !jsonText) {
    throw new Error("漫画号：章节参数不是有效的 UTF-8 文本");
  }
  let data = null;
  try {
    data = JSON.parse(jsonText);
  } catch (error) {
    data = null;
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("漫画号：章节数据格式异常");
  }
  return data;
}

function mhuaJoinImageUrl(base, path) {
  const raw = String(path == null ? "" : path).trim();
  if (!raw) return "";
  if (/^https?:\/\//i.test(raw)) return raw;
  if (raw.indexOf("//") === 0) return "https:" + raw;
  if (!base) return "";
  return String(base).replace(/\/+$/, "") + "/" + raw.replace(/^\/+/, "");
}

function mhuaSignedExpiry(url) {
  const match = /[?&](?:x-expires|e)=(\d+)/.exec(String(url || ""));
  if (!match) return 0;
  const value = parseInt(match[1], 10);
  return isFinite(value) ? value : 0;
}

function mhuaSignedUrlUsable(url, now) {
  const expiry = mhuaSignedExpiry(url);
  return expiry === 0 || expiry > now + 30;
}

function mhuaBuildChapterImages(data) {
  if (String(data.comic_status || "") === "down") {
    throw new Error("漫画号：该作品已下架");
  }
  const remote = Array.isArray(data.chapter_images)
    ? data.chapter_images
    : [];
  const local = Array.isArray(data.chapter_local_images)
    ? data.chapter_local_images
    : [];
  if (remote.length === 0) {
    throw new Error("漫画号：本章暂无可用图片");
  }

  const hosts = Array.isArray(data.images_hosts) ? data.images_hosts : [];
  let host = String(
    data.images_domain || hosts[0] || data.cdnurl || ""
  ).trim();
  if (host.indexOf("//") === 0) host = "https:" + host;
  const now = Math.floor(Date.now() / 1000);
  const images = [];
  const unavailable = [];
  for (let i = 0; i < remote.length; i++) {
    let chosen = "";
    const localRaw = typeof local[i] === "string" ? local[i].trim() : "";
    if (localRaw) {
      const candidate = mhuaJoinImageUrl(host, localRaw);
      if (candidate && mhuaSignedUrlUsable(candidate, now)) {
        chosen = candidate;
      }
    }
    if (!chosen) {
      const remoteRaw = typeof remote[i] === "string" ? remote[i].trim() : "";
      if (remoteRaw && mhuaSignedUrlUsable(remoteRaw, now)) {
        chosen = remoteRaw;
      }
    }
    if (chosen) images.push(chosen);
    else unavailable.push(i + 1);
  }

  if (unavailable.length > 0) {
    const shown =
      unavailable.slice(0, 5).join("、") +
      (unavailable.length > 5 ? " 等" : "");
    throw new Error(
      "漫画号：本章第 " + shown + " 页图片暂不可用（站点图片链接已失效）"
    );
  }
  if (images.length === 0) {
    throw new Error("漫画号：本章暂无可用图片");
  }
  return images;
}

function mhuaOptionValue(options, index, allowed, fallback) {
  const raw =
    Array.isArray(options) &&
    options.length > index &&
    options[index] != null
      ? String(options[index]).trim()
      : "";
  return raw && Object.prototype.hasOwnProperty.call(allowed, raw)
    ? raw
    : fallback;
}

function mhuaResolveTheme(category, param) {
  let slug = String(param == null ? "" : param).trim();
  if (slug === "all") return "";
  if (!Object.prototype.hasOwnProperty.call(MHUA_THEME_BY_SLUG, slug)) {
    slug = MHUA_THEME_BY_NAME[mhuaClean(category)] || "";
  }
  return Object.prototype.hasOwnProperty.call(MHUA_THEME_ALLOWED, slug) &&
    slug !== "all"
    ? slug
    : "";
}

function mhuaCategoryPath(category, param, options, page) {
  const current = mhuaPageNumber(page);
  const area = mhuaOptionValue(options, 0, MHUA_AREA_ALLOWED, "all");
  const state = mhuaOptionValue(options, 1, MHUA_STATE_ALLOWED, "all");
  const order = mhuaOptionValue(options, 2, MHUA_ORDER_ALLOWED, "views");
  const theme = mhuaResolveTheme(category, param);
  let path = "/category";
  if (area !== "all") path += "/area/" + encodeURIComponent(area);
  if (theme) path += "/theme/" + encodeURIComponent(theme);
  if (state !== "all") path += "/state/" + encodeURIComponent(state);
  if (order !== "views") path += "/order/" + encodeURIComponent(order);
  if (current > 1) path += "/page/" + current;
  return path;
}

class ManhuahaoSource extends ComicSource {
  name = "漫画号";
  key = "manhuahao";
  version = "1.0.0";
  minAppVersion = "1.20.0";
  url = "";

  search = {
    optionList: [],
    load: async (keyword, options, page) => {
      const text = mhuaClean(keyword);
      const current = mhuaPageNumber(page);
      if (!text || current > 1) return { comics: [], maxPage: 1 };
      const html = await mhuaFetchHtml(
        "/search?q=" + encodeURIComponent(text)
      );
      return mhuaParseComicList(html, 1);
    },
  };

  explore = [
    {
      title: "首页推荐",
      type: "multiPartPage",
      load: async () => mhuaParseHome(await mhuaFetchHtml("/")),
    },
  ].concat(
    MHUA_EXPLORE_LISTS.map((entry) => ({
      title: entry[0],
      type: "multiPageComicList",
      load: async (page) => {
        const current = mhuaPageNumber(page);
        if (current > 1) return { comics: [], maxPage: 1 };
        const html = await mhuaFetchHtml(entry[1]);
        return mhuaParseComicList(html, 1);
      },
    }))
  );

  category = {
    title: "漫画号分类",
    parts: [
      {
        name: "题材",
        type: "fixed",
        categories: MHUA_THEME_LIST.map((entry) => entry[0]),
        categoryParams: MHUA_THEME_LIST.map((entry) => entry[1]),
        itemType: "category",
      },
    ],
    enableRankingPage: false,
  };

  categoryComics = {
    optionList: [
      {
        label: "地区",
        options: ["all-全部地区", "guonei-国内"],
      },
      {
        label: "进度",
        options: ["all-全部状态", "lianzai-连载中", "wanjie-已完结"],
      },
      {
        label: "排序",
        options: ["views-热门人气", "update-更新时间"],
      },
    ],
    load: async (category, param, options, page) => {
      const current = mhuaPageNumber(page);
      const html = await mhuaFetchHtml(
        mhuaCategoryPath(category, param, options, current)
      );
      return mhuaParseComicList(html, current);
    },
  };

  comic = {
    link: {
      domains: [
        "manhuahao.com",
        "www.manhuahao.com",
        "m.manhuahao.com",
      ],
      linkToId: (url) => {
        const text = String(url == null ? "" : url).trim();
        if (
          !/^https?:\/\/(?:www\.|m\.)?manhuahao\.com(?:[/?#]|$)/i.test(text)
        ) {
          return null;
        }
        return mhuaNormalizeComicId(text) || null;
      },
    },

    onClickTag: (namespace, tag) => {
      const label = mhuaClean(tag);
      if (!label) return null;
      const ns = mhuaClean(namespace).toLowerCase();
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
      if (ns === "题材" || ns === "标签" || ns === "类型") {
        const slug = MHUA_THEME_BY_NAME[label];
        if (slug) {
          return {
            page: "category",
            attributes: { category: label, param: slug },
          };
        }
        return {
          page: "search",
          attributes: { text: label, options: [] },
        };
      }
      return null;
    },

    loadInfo: async (id) => {
      const comicId = mhuaNormalizeComicId(id);
      if (!comicId) throw new Error("漫画号：无效的漫画 ID");
      const html = await mhuaFetchHtml("/" + encodeURIComponent(comicId));
      return mhuaParseDetail(html, comicId);
    },

    loadEp: async (comicId, epId) => {
      const id = mhuaNormalizeComicId(comicId);
      const chapter = mhuaNormalizeEpisodeId(epId);
      if (!id) throw new Error("漫画号：无效的漫画 ID");
      if (!chapter) throw new Error("漫画号：无效的章节 ID");
      const html = await mhuaFetchHtml(
        "/" + encodeURIComponent(id) + "/" + encodeURIComponent(chapter)
      );
      const data = mhuaDecryptChapterData(mhuaExtractChapterParams(html));
      if (String(data.host || "") !== MHUA_HOST) {
        throw new Error("漫画号：章节数据校验失败（主机不匹配）");
      }
      return { images: mhuaBuildChapterImages(data) };
    },

    onImageLoad: (url) => ({
      url: url,
      headers: {
        "User-Agent": MHUA_UA,
      },
    }),

    onThumbnailLoad: (url) => ({
      url: url,
      headers: {
        "User-Agent": MHUA_UA,
      },
    }),
  };
}
