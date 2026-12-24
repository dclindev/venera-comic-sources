class Zaimanhua extends ComicSource {
  // 基础信息
  name = "再漫画";
  key = "zaimanhua";
  version = "1.0.0";
  minAppVersion = "1.0.0";
  url = "";

  init() {
    this.headers = {
      "User-Agent": "Mozilla/5.0 (Linux; Android) Mobile",
    };
    this.authToken = this.loadData("token") || "";
    this.setAuthToken(this.authToken);
    this._signingPromise = null;
    this._signAttemptDate = "";
  }

  setAuthToken(token) {
    this.authToken = token || "";
    if (this.authToken) {
      this.headers.Authorization = `Bearer ${this.authToken}`;
    } else {
      delete this.headers.Authorization;
    }
  }

  // 本地日期，避免 UTC 导致的跨日判断错误
  formatLocalDate(date) {
    const pad = (n) => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
      date.getDate()
    )}`;
  }

  buildUrl(path) {
    this.trySignTask();
    return `https://v4api.zaimanhua.com/app/v1/${path}`;
  }

  // 自动签到已在本次运行中尝试过就不再重复；
  // 不阻塞漫画加载，也不会产生未处理的 Promise 拒绝。
  trySignTask() {
    if (!this.authToken || !this.loadSetting("signTask")) {
      return;
    }
    if (this._signingPromise) {
      return;
    }
    const today = this.formatLocalDate(new Date());
    if (this.loadData("lastSign") === today || this._signAttemptDate === today) {
      return;
    }
    this._signAttemptDate = today;
    this._signingPromise = this.signTask(today).then(
      () => {
        this._signingPromise = null;
      },
      (e) => {
        this._signingPromise = null;
        console.warn("每日签到失败:", e && e.message ? e.message : e);
      }
    );
  }

  // 每日签到
  async signTask(today) {
    if (!this.authToken) {
      return;
    }
    today = today || this.formatLocalDate(new Date());
    const res = await Network.post(
      "https://i.zaimanhua.com/lpi/v1/task/sign_in",
      this.headers
    );
    let data = null;
    try {
      data = JSON.parse(res.body);
    } catch (e) {
      data = null;
    }
    if (res.status === 401) {
      throw new Error("Login expired");
    }
    if (res.status !== 200) {
      throw new Error(`签到请求失败: ${res.status}`);
    }
    if (data && Number(data.errno) === 0) {
      this.saveData("lastSign", today);
      UI.showMessage("签到成功");
      return;
    }
    const message = String((data && (data.errmsg || data.msg)) || "");
    if (/已签|签到过/.test(message)) {
      this.saveData("lastSign", today);
      return;
    }
    throw new Error(`签到失败: ${message || "未知错误"}`);
  }

  //账户管理
  account = {
    login: async (username, password) => {
      try {
        const encryptedPwd = Convert.hexEncode(
          Convert.md5(Convert.encodeUtf8(password))
        );
        const res = await Network.post(
          "https://account-api.zaimanhua.com/v1/login/passwd",
          {
            "User-Agent": "Mozilla/5.0 (Linux; Android) Mobile",
            "Content-Type": "application/x-www-form-urlencoded;charset=utf-8",
          },
          `username=${encodeURIComponent(
            username
          )}&passwd=${encryptedPwd}`
        );
        this.checkResponseStatus(res);
        const data = JSON.parse(res.body);
        if (Number(data.errno) !== 0) {
          throw new Error(data.errmsg || "登录失败");
        }
        const token = data.data && data.data.user && data.data.user.token;
        if (!token) {
          throw new Error("登录响应中缺少 token");
        }

        this.saveData("token", token);
        this.setAuthToken(token);
        this.deleteData("lastSign");
        this._signAttemptDate = "";
        return true;
      } catch (e) {
        UI.showMessage(`登录失败: ${e.message}`);
        throw e;
      }
    },
    logout: () => {
      this.deleteData("token");
      this.deleteData("lastSign");
      this.setAuthToken("");
      this._signingPromise = null;
      this._signAttemptDate = "";
    },
  };

  // 状态检查
  checkResponseStatus(res) {
    if (res.status === 401) {
      throw new Error("Login expired");
    }
    if (res.status !== 200) {
      throw new Error(`请求失败: ${res.status}`);
    }
  }

  parseResponse(res) {
    this.checkResponseStatus(res);
    let data;
    try {
      data = JSON.parse(res.body);
    } catch (e) {
      throw new Error("接口返回的不是有效 JSON");
    }
    if (
      data &&
      data.errno !== undefined &&
      data.errno !== null &&
      Number(data.errno) !== 0
    ) {
      const message = String(data.errmsg || data.msg || "请求失败");
      if (Number(data.errno) === 401 || /登录|登陆|token|授权/i.test(message)) {
        throw new Error("Login expired");
      }
      throw new Error(message);
    }
    return data;
  }

  async getJson(path) {
    const res = await Network.get(this.buildUrl(path), this.headers);
    return this.parseResponse(res);
  }

  async postForm(path, body) {
    const res = await Network.post(
      this.buildUrl(path),
      {
        ...this.headers,
        "Content-Type": "application/x-www-form-urlencoded;charset=utf-8",
      },
      body
    );
    return this.parseResponse(res);
  }

  // 漫画解析
  parseComic(comic) {
    const safeString = (value) => (value != null ? value.toString() : "");
    const resolveId = () => {
      const id = [comic.comic_id, comic.id].find(
        (value) =>
          value != null && String(value) !== "" && String(value) !== "0"
      );
      return id == null ? "" : String(id);
    };
    // 接口返回的 types 可能用 "/" 或 "," 分隔，需要一起兼容
    const resolveTags = () =>
      [safeString(comic.status), ...safeString(comic.types).split(/[/,，]/)]
        .map((value) => value.trim())
        .filter(Boolean);

    return {
      id: resolveId(),
      title: safeString(comic.title || comic.name),
      subTitle: safeString(comic.authors),
      cover: safeString(comic.cover),
      tags: resolveTags(),
      description: safeString(comic.description),
    };
  }

  //探索页面
  explore = [
    {
      title: "再漫画 更新",
      type: "multiPageComicList",
      load: async (page) => {
        const response = await this.getJson(`comic/update/list/0/${page}`);
        const data = Array.isArray(response.data) ? response.data : [];
        return {
          comics: data.map((item) => this.parseComic(item)),
          // 该接口不提供总页数，有数据就允许继续取下一页
          maxPage: data.length ? page + 1 : page,
        };
      },
    },
  ];

  static categoryParamMap = {
    "全部": "0",
    "冒险": "4",
    "欢乐向": "5",
    "格斗": "6",
    "科幻": "7",
    "爱情": "8",
    "侦探": "9",
    "竞技": "10",
    "魔法": "11",
    "神鬼": "12",
    "校园": "13",
    "惊悚": "14",
    "其他": "16",
    "四格": "17",
    "亲情": "3242",
    "百合": "3243",
    "秀吉": "3244",
    "悬疑": "3245",
    "纯爱": "3246",
    "热血": "3248",
    "历史": "3250",
    "战争": "3251",
    "萌系": "3252",
    "宅系": "3253",
    "治愈": "3254",
    "励志": "3255",
    "武侠": "3324",
    "机战": "3325",
    "音乐舞蹈": "3326",
    "美食": "3327",
    "职场": "3328",
    "TS": "4518",
    "东方": "5077",
    "魔幻": "5806",
    "奇幻": "5848",
    "轻小说": "6316",
    "颜艺": "6437",
    "搞笑": "7568",
    "仙侠": "7900",
    "舰娘": "13627",
    "AA": "18522",
    "福瑞": "23323",
    "日常": "30788",
    "画集": "31137",
  };

  //分类页面
  category = {
    title: "再漫画",
    parts: [
      {
        name: "排行榜",
        type: "fixed",
        categories: ["日排行", "周排行", "月排行", "总排行"],
        itemType: "category",
        categoryParams: ["0", "1", "2", "3"],
      },
      {
        name: "分类",
        type: "fixed",
        categories: Object.keys(Zaimanhua.categoryParamMap),
        categoryParams: Object.values(Zaimanhua.categoryParamMap),
        itemType: "category",
      },
    ],
  };

  //分类漫画加载
  categoryComics = {
    load: async (category, param, options, page) => {
      options = Array.isArray(options) ? options : [];
      if (category.includes("排行")) {
        const rankType = options[0] || "0";
        const byTime = param || "0";
        const response = await this.getJson(
          `comic/rank/list?page=${page}&rank_type=${encodeURIComponent(
            rankType
          )}&by_time=${encodeURIComponent(byTime)}`
        );
        const data = Array.isArray(response.data) ? response.data : [];
        return {
          comics: data.map((item) => this.parseComic(item)),
          // 排行接口同样不返回总页数，按当前页是否有数据续页
          maxPage: data.length ? page + 1 : page,
        };
      } else {
        const theme =
          param || Zaimanhua.categoryParamMap[category] || "0";
        const sortType = options[0] || "1";
        const cate = options[1] || "0";
        const status = options[2] || "0";
        const zone = options[3] || "0";
        const response = await this.getJson(
          `comic/filter/list?status=${encodeURIComponent(
            status
          )}&theme=${encodeURIComponent(theme)}&zone=${encodeURIComponent(
            zone
          )}&cate=${encodeURIComponent(cate)}&sortType=${encodeURIComponent(
            sortType
          )}&page=${page}&size=20`
        );
        const data = response.data || {};
        const list = Array.isArray(data.comicList) ? data.comicList : [];
        return {
          comics: list.map((item) => this.parseComic(item)),
          maxPage: Math.ceil((Number(data.totalNum) || 0) / 20),
        };
      }
    },
    optionList: [
      {
        label: "排序",
        options: ["1-更新", "2-人气"],
        notShowWhen: null,
        showWhen: Object.keys(Zaimanhua.categoryParamMap),
      },
      {
        label: "受众",
        options: [
          "0-全部",
          "3262-少年漫画",
          "3263-少女漫画",
          "3264-青年漫画",
          "13626-女青漫画",
        ],
        notShowWhen: null,
        showWhen: Object.keys(Zaimanhua.categoryParamMap),
      },
      {
        label: "状态",
        options: ["0-全部", "2309-连载中", "2310-已完结", "29205-短篇"],
        notShowWhen: null,
        showWhen: Object.keys(Zaimanhua.categoryParamMap),
      },
      {
        label: "地区",
        options: [
          "0-全部",
          "2304-日本",
          "2305-韩国",
          "2306-欧美",
          "2307-港台",
          "2308-内地",
          "8435-其他",
        ],
        notShowWhen: null,
        showWhen: Object.keys(Zaimanhua.categoryParamMap),
      },
      {
        label: "排行类型",
        options: ["0-人气", "1-吐槽", "2-订阅"],
        notShowWhen: null,
        showWhen: ["日排行", "周排行", "月排行", "总排行"],
      },
    ],
  };

  //搜索
  search = {
    load: async (keyword, options, page) => {
      const response = await this.getJson(
        `search/index?keyword=${encodeURIComponent(
          keyword
        )}&page=${page}&sort=0&size=20`
      );
      const data = response.data || {};
      const list = Array.isArray(data.list) ? data.list : [];
      return {
        comics: list.map((item) => this.parseComic(item)),
        maxPage: Math.ceil((Number(data.total) || 0) / (Number(data.size) || 20)),
      };
    },
    optionList: [],
  };

  //收藏
  favorites = {
    multiFolder: false,
    addOrDelFavorite: async (comicId, folderId, isAdding) => {
      const path = isAdding ? "add" : "del";
      await this.getJson(
        `comic/sub/${path}?comic_id=${encodeURIComponent(comicId)}`
      );
      return "ok";
    },
    loadComics: async (page) => {
      // 不吞异常：登录失效要交给 App 自动重登，其他错误也要让用户看到
      const response = await this.getJson(
        `comic/sub/list?status=0&page=${page}&size=20`
      );
      const data = response.data || {};
      const list = Array.isArray(data.subList) ? data.subList : [];
      return {
        comics: list.map((item) => this.parseComic(item)),
        maxPage: Math.ceil((Number(data.total) || 0) / 20),
      };
    },
  };

  // 时间戳转换
  formatTimestamp(ts) {
    const value = Number(ts);
    if (!isFinite(value) || value <= 0) {
      return "";
    }
    return this.formatLocalDate(new Date(value * 1000));
  }

  //漫画详情
  comic = {
    loadInfo: async (id) => {
      const getFavoriteStatus = async () => {
        try {
          const response = await this.getJson(
            `comic/sub/checkIsSub?objId=${encodeURIComponent(id)}&source=1`
          );
          return Boolean(response.data && response.data.isSub);
        } catch (e) {
          // 未登录或收藏接口失败时，不应连带让漫画详情打不开
          console.warn("读取收藏状态失败:", e && e.message ? e.message : e);
          return false;
        }
      };
      const results = await Promise.all([
        Network.get(
          this.buildUrl(
            `comic/detail/${encodeURIComponent(id)}?channel=android`
          ),
          this.headers
        ),
        getFavoriteStatus(),
      ]);
      const response = this.parseResponse(results[0]);
      const data = response.data && response.data.data;
      if (!data) {
        throw new Error("漫画详情数据异常");
      }

      function processChapters(groups) {
        return (groups || []).reduce((result, group) => {
          const groupTitle = group.title || "默认";
          const chapters = (group.data || [])
            .slice()
            .reverse()
            .map((ch) => {
              const rawTitle =
                ch.chapter_title != null ? String(ch.chapter_title) : "";
              return [
                String(ch.chapter_id),
                rawTitle.replace(
                  /^(?:连载版?)?(\d+\.?\d*)([话卷])?$/,
                  (_, n, t) => `第${n}${t || "话"}`
                ),
              ];
            });
          result.set(groupTitle, new Map(chapters));
          return result;
        }, new Map());
      }
      // 分类标签
      const tagMapper = (arr) =>
        (Array.isArray(arr) ? arr : [])
          .map((t) => t && t.tag_name)
          .filter(Boolean);
      const statusTags = tagMapper(data.status);
      if (data.last_update_chapter_name) {
        statusTags.push(data.last_update_chapter_name);
      }
      return {
        title: data.title || "",
        cover: data.cover || "",
        description: data.description || "",
        tags: {
          "作者": tagMapper(data.authors),
          "状态": statusTags,
          "标签": tagMapper(data.types),
        },
        updateTime: this.formatTimestamp(data.last_updatetime),
        chapters: processChapters(data.chapters),
        isFavorite: results[1],
        subId: String(id),
      };
    },
    loadEp: async (comicId, epId) => {
      const response = await this.getJson(
        `comic/chapter/${encodeURIComponent(comicId)}/${encodeURIComponent(
          epId
        )}`
      );
      const data = response.data && response.data.data;
      if (!data) {
        throw new Error("章节数据异常");
      }
      if (data.canRead === false) {
        throw new Error("该章节暂不可阅读");
      }
      const hd = Array.isArray(data.page_url_hd) ? data.page_url_hd : [];
      const normal = Array.isArray(data.page_url) ? data.page_url : [];
      const images = (hd.length ? hd : normal).filter(
        (url) => typeof url === "string" && url
      );
      if (images.length === 0) {
        throw new Error("本章暂无可用图片");
      }
      return { images };
    },

    loadComments: async (comicId, subId, page, replyTo) => {
      const response = await this.getJson(
        `comment/list?page=${page}&size=30&type=4&objId=${encodeURIComponent(
          subId || comicId
        )}&sortBy=1`
      );
      const data = response.data;
      if (!data || !data.commentIdList || !data.commentList) {
        return { comments: [], maxPage: 0 };
      }

      const rawIds = Array.isArray(data.commentIdList)
        ? data.commentIdList
        : [];
      const ids = [];
      const seen = {};
      rawIds.forEach((value) => {
        String(value == null ? "" : value)
          .split(",")
          .forEach((part) => {
            const id = part.trim();
            if (!id || seen[id]) {
              return;
            }
            seen[id] = true;
            ids.push(id);
          });
      });

      const comments = [];
      ids.forEach((id) => {
        if (!Object.prototype.hasOwnProperty.call(data.commentList, id)) {
          return;
        }
        const comment = data.commentList[id] || {};
        if (
          replyTo &&
          String(comment.to_comment_id || 0) !== String(replyTo)
        ) {
          return;
        }
        comments.push(
          new Comment({
            userName: comment.nickname || "匿名用户",
            avatar: comment.photo || "",
            content: comment.content || "[内容已删除]",
            time: this.formatTimestamp(comment.create_time),
            replyCount: Number(comment.reply_amount) || 0,
            score: Number(comment.like_amount) || 0,
            id: String(id),
            parentId: comment.to_comment_id
              ? String(comment.to_comment_id)
              : null,
          })
        );
      });

      return {
        comments: comments,
        maxPage: Math.ceil((Number(data.total) || 0) / 30),
      };
    },

    // 发送评论, 返回任意值表示成功.
    sendComment: async (comicId, subId, content, replyTo) => {
      await this.postForm(
        "comment/add",
        `obj_id=${encodeURIComponent(
          subId || comicId
        )}&content=${encodeURIComponent(content)}&to_comment_id=${
          replyTo ? encodeURIComponent(replyTo) : 0
        }&type=4`
      );
      return "ok";
    },
    // 点赞/取消点赞：接口本身按当前状态切换
    likeComment: async (comicId, subId, commentId, isLike) => {
      await this.postForm(
        "comment/addLike",
        `commentId=${encodeURIComponent(commentId)}&type=4`
      );
      return "ok";
    },
  };

  settings = {
    signTask: {
      title: "每日签到",
      type: "switch",
      default: false,
    },
  };
}
