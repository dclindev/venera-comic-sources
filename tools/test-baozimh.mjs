import assert from "node:assert/strict";
import crypto from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

const source = readFileSync(new URL("../sources/baozimh.js", import.meta.url), "utf8");

// 测试只替换宿主 API；验证、去重和分页判断都执行源脚本里的真实实现。
function loadSource(network) {
  class FixtureHtmlDocument {
    constructor(html) {
      this.fixture = JSON.parse(html);
    }
    querySelectorAll(selector) {
      if (selector === ".comic-contain .comic-contain__item") {
        return (this.fixture.images || []).map(src => ({ attributes: { "data-src": src } }));
      }
      if (selector === "a") {
        return (this.fixture.links || []).map(link => ({
          attributes: { href: link.href || "" },
          text: link.text || ""
        }));
      }
      return [];
    }
    querySelector(selector) {
      if (selector === "title") return { text: this.fixture.title || "" };
      return null;
    }
    dispose() {}
  }

  const context = vm.createContext({
    ComicSource: class {},
    HtmlDocument: FixtureHtmlDocument,
    Network: network
  });
  vm.runInContext(source + "\nglobalThis.__bz = { bzFetchFromUrl, bzReadChapter, bzSolvePow, BZ_BASES, BZ_READ_BASES };", context);
  return context.__bz;
}

function leadingZeroBits(text) {
  const hash = crypto.createHash("sha256").update(text).digest();
  let zeros = 0;
  for (const byte of hash) {
    for (let bit = 7; bit >= 0; bit--) {
      if (((byte >> bit) & 1) === 0) zeros++;
      else return zeros;
    }
  }
  return zeros;
}

test("别名入口出现验证时，直接向跳转目标完成 PoW 并重试原地址", async () => {
  const pageUrl = "https://www.baozimh.com/classify?type=all&region=cn&state=all&filter=%2a";
  const targetUrl = "https://cn.bzmgcn.com/classify?type=all&region=cn&state=all&filter=%2a";
  const challengePath = "/__gatekeeper_challenge/start?return=%2Fclassify";
  const challengeUrl = "https://cn.bzmgcn.com" + challengePath;
  const challengeHtml = [
    "<html><script>window.gatekeeperChallenge = { start: function (cfg) {} };</script>",
    "<script>g.start({challengeId:\"fixture-challenge\",ticket:\"fixture-ticket\",",
    "verifyUrl:\"/__gatekeeper_challenge/verify\",difficultyBits:4});</script></html>"
  ].join("");
  const calls = [];
  let verified = false;
  let submitted = null;
  const network = {
    get: async url => {
      calls.push("GET " + url);
      if (url === pageUrl) {
        return verified
          ? { status: 200, body: "<html>verified</html>" }
          : { status: 403, body: JSON.stringify({ error: "challenge_required", challenge_url: challengePath }) };
      }
      if (url === challengeUrl) return { status: 200, body: challengeHtml };
      return { status: 500, body: "unexpected URL" };
    },
    post: async (url, headers, body) => {
      calls.push("POST " + url);
      assert.equal(headers.Origin, "https://cn.bzmgcn.com");
      assert.equal(headers.Referer, challengeUrl);
      submitted = JSON.parse(body);
      assert.equal(submitted.challenge_id, "fixture-challenge");
      assert.equal(submitted.ticket, "fixture-ticket");
      assert.ok(leadingZeroBits("gatekeeper-pow-v1:fixture-challenge:" + submitted.nonce) >= 4);
      verified = true;
      return { status: 200, body: JSON.stringify({ status: "passed", mode: "navigate" }) };
    }
  };

  const { bzFetchFromUrl, bzSolvePow } = loadSource(network);
  const html = await bzFetchFromUrl(pageUrl);
  assert.equal(html, "<html>verified</html>");
  assert.ok(submitted);
  assert.equal(submitted.nonce, bzSolvePow("fixture-challenge", 4));
  assert.deepEqual(calls, [
    "GET " + pageUrl,
    "GET " + challengeUrl,
    "POST https://cn.bzmgcn.com/__gatekeeper_challenge/verify",
    "GET " + pageUrl
  ]);
});

function page({ title, images, links = [] }) {
  return { status: 200, body: JSON.stringify({ title, images, links }) };
}

function chapterNetwork(routes, calls) {
  return {
    get: async url => {
      calls.push(url);
      const route = routes[url];
      if (!route) return { status: 404, body: "not found" };
      return typeof route === "function" ? route() : route;
    }
  };
}

const BASE = "https://cn.dzmanga.com";
const FIRST = BASE + "/comic/chapter/demo/0_0.html";

test("长章节跟随下一页、合并跨页顺序并去掉相邻页重复图片", async () => {
  const calls = [];
  const routes = {
    [FIRST]: page({
      title: "第一话 (1/3) - 包子漫画",
      images: ["https://img/1.jpg", "https://img/2.jpg", "https://img/3.jpg", "https://img/3.jpg"],
      links: [{ href: "0_0_2.html", text: "下一页" }, { href: "0_0_2.html", text: "点击进入下一页" }]
    }),
    [FIRST.replace(".html", "_2.html")]: page({
      title: "第一话 (2/3) - 包子漫画",
      images: ["https://img/3.jpg", "https://img/4.jpg", "https://img/4.jpg", "https://img/5.jpg"],
      links: [{ href: FIRST.replace(".html", "_3.html"), text: "下一页" }]
    }),
    [FIRST.replace(".html", "_3.html")]: page({
      title: "第一话 (3/3) - 包子漫画",
      images: ["https://img/5.jpg", "https://img/6.jpg"],
      // 个别模板会把下一话也标成“下一页”，不能串到下一章。
      links: [{ href: "0_1.html", text: "下一页" }]
    })
  };
  const { bzReadChapter } = loadSource(chapterNetwork(routes, calls));
  const images = await bzReadChapter("demo", 0, 0, BASE);
  assert.deepEqual(Array.from(images), [1, 2, 3, 4, 5, 6].map(n => "https://img/" + n + ".jpg"));
  assert.deepEqual(calls, [FIRST, FIRST.replace(".html", "_2.html"), FIRST.replace(".html", "_3.html")]);
});

test("服务端把旧作品 ID 规范为带后缀 ID 后，后续分页仍能连续读取", async () => {
  const calls = [];
  const canonical = BASE + "/comic/chapter/demo_rjogsq/0_0";
  const routes = {
    [FIRST]: page({
      title: "第一话 (1/2)",
      images: ["https://img/1.jpg"],
      links: [{ href: canonical + "_2.html", text: "下一页" }]
    }),
    [canonical + "_2.html"]: page({ title: "第一话 (2/2)", images: ["https://img/2.jpg"] })
  };
  const { bzReadChapter } = loadSource(chapterNetwork(routes, calls));
  const images = await bzReadChapter("demo", 0, 0, BASE);
  assert.deepEqual(Array.from(images), ["https://img/1.jpg", "https://img/2.jpg"]);
  assert.deepEqual(calls, [FIRST, canonical + "_2.html"]);
});

test("总页数写明还有后页但缺少下一页入口时，不返回半章", async () => {
  const calls = [];
  const routes = {
    [FIRST]: page({
      title: "第一话 (1/3)",
      images: ["https://img/1.jpg"],
      links: [{ href: "0_0_2.html", text: "下一页" }]
    }),
    [FIRST.replace(".html", "_2.html")]: page({ title: "第一话 (2/3)", images: ["https://img/2.jpg"] })
  };
  const { bzReadChapter } = loadSource(chapterNetwork(routes, calls));
  await assert.rejects(bzReadChapter("demo", 0, 0, BASE), /章节分页不完整/);
  assert.equal(calls.length, 2);
});

test("下一页跳号、整页重复和 APP 专享占位图都有明确报错", async () => {
  let calls = [];
  const skipRoute = {
    [FIRST]: page({ title: "第一话", images: ["https://img/1.jpg"], links: [{ href: "0_0_3.html", text: "下一页" }] })
  };
  let api = loadSource(chapterNetwork(skipRoute, calls));
  await assert.rejects(api.bzReadChapter("demo", 0, 0, BASE), /下一页跨章节、跨作品或页码不连续/);

  calls = [];
  const duplicateRoute = {
    [FIRST]: page({ title: "第一话 (1/2)", images: ["https://img/1.jpg"], links: [{ href: "0_0_2.html", text: "下一页" }] }),
    [FIRST.replace(".html", "_2.html")]: page({ title: "第一话 (2/2)", images: ["https://img/1.jpg"] })
  };
  api = loadSource(chapterNetwork(duplicateRoute, calls));
  await assert.rejects(api.bzReadChapter("demo", 0, 0, BASE), /章节分页没有返回新图片/);

  calls = [];
  const appOnlyRoute = {
    [FIRST]: page({ title: "最新话", images: ["https://s1.bzcdn.net/scomic/another-comic/0/0/1.jpg"] })
  };
  api = loadSource(chapterNetwork(appOnlyRoute, calls));
  await assert.rejects(api.bzReadChapter("demo", 0, 0, BASE), /仅限包子漫画 APP 内阅读/);
});

test("入口线路不再把已经失效的旧镜像排在可用直连站之前", () => {
  const { BZ_BASES, BZ_READ_BASES } = loadSource({});
  assert.equal(BZ_BASES[0], "https://cn.baozimhcn.com");
  assert.ok(BZ_BASES.includes("https://www.baozimh.com"));
  assert.ok(BZ_BASES.includes("https://cn.dzmanga.com"));
  assert.equal(BZ_READ_BASES[0], "https://cn.dzmanga.com");
  for (const dead of ["cn.webmota.com", "cn.kukuc.co", "cn.twmanga.com", "cn.dinnerku.com"]) {
    assert.ok(!BZ_BASES.includes("https://" + dead));
  }
});
