class JM extends ComicSource {
    name = "禁漫天堂";
    key = "jm";
    version = "1.0.0";
    // 有序章节目录数组需要 VeneraNext 1.20.0+
    minAppVersion = "1.20.0";
    url = "";

    static jmVersion = "2.0.16"
    static jmPkgName = "com.example.app"
    static apiTokenSecret = "18comicAPPContent"
    static dataTokenSecret = "185Hcomic3PAPP7R"
    static domainSecret = "diosfjckwpqpdfjkvnqQjsik"
    static domainServerUrl = "https://rup4a04-c02.tos-cn-hongkong.bytepluses.com/newsvr-2025.txt"

    // 2026-12-24 实测可用：前四条来自官方域名列表，后两条是仍能返回正常接口的旧线路。
    static fallbackServers = [
        "www.cdnbtd.net",
        "www.cdnutc.cc",
        "www.cdngwc.net",
        "www.cdngwc.club",
        "www.cdnhjk.net",
        "www.cdngwc.cc",
    ]

    static apiDomains = [
        "www.cdnbtd.net",
        "www.cdnutc.cc",
        "www.cdngwc.net",
        "www.cdngwc.club",
        "www.cdnhjk.net",
        "www.cdngwc.cc",
    ]

    static domainCacheTtl = 12 * 3600 * 1000
    static imageCacheTtl = 6 * 3600 * 1000
    static domainRetryCooldown = 5 * 60 * 1000
    static favoriteFolderCacheTtl = 5 * 60 * 1000
    static favoriteMembershipCacheTtl = 2 * 60 * 1000

    // init() 会优先从 /setting 拉取当前图片分流；这里是离线启动时的兜底。
    static imageUrl = "https://cdn-msp.jmapiproxy1.cc"
    static fallbackImageUrls = [
        "https://cdn-msp3.jmdanjonproxy.vip",
        "https://cdn-msp.jmapiproxy1.cc",
        "https://cdn-msp12.jmdanjonproxy.xyz",
        "https://cdn-msp3.jmapiproxy1.cc",
        "https://cdn-msp.jmapinodeudzn.net",
        "https://cdn-msp.jmapiproxy3.cc",
        "https://cdn-msp.jmdanjonproxy.xyz",
        "https://cdn-msp3.jmapiproxy3.cc",
        "https://tencent.jmdanjonproxy.xyz",
    ]

    static ua = "Mozilla/5.0 (Linux; Android 10; K; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.0.0 Mobile Safari/537.36"

    _activeDomainIndex = null
    _configuredDomainIndex = null
    _failedDomains = {}
    _authDomain = null
    _checkInRunning = false
    _checkInAttemptDate = ""
    _replyCache = {}
    _folderListCache = null
    _favoriteMembershipCache = {}

    get ua() {
        return JM.ua
    }

    get baseUrl() {
        return `https://${JM.apiDomains[this._preferredDomainIndex()]}`
    }

    get imageUrl() {
        return JM.imageUrl
    }

    _sanitizeDomains(domains) {
        if (!Array.isArray(domains)) return []
        let result = []
        let seen = {}
        for (let value of domains) {
            let host = String(value ?? "").trim().toLowerCase()
            host = host.replace(/^https?:\/\//, "").split("/")[0]
            if (!host || seen[host]) continue
            if (!/^[a-z0-9.-]+\.[a-z0-9.-]+(?::\d+)?$/.test(host)) continue
            seen[host] = true
            result.push(host)
        }
        return result
    }

    _mergeDomainPool(primary) {
        return this._sanitizeDomains([
            ...(Array.isArray(primary) ? primary : []),
            ...JM.fallbackServers,
        ])
    }

    overwriteApiDomains(domains) {
        let normalized = this._sanitizeDomains(domains)
        if (normalized.length === 0) return
        JM.apiDomains = normalized
        this._activeDomainIndex = null
        this._configuredDomainIndex = null
        this._failedDomains = {}
    }

    overwriteImgUrl(url) {
        let value = String(url ?? "").trim().replace(/\/+$/, "")
        if (/^https?:\/\/[^/]+/i.test(value)) JM.imageUrl = value
    }

    _isDomainFailed(index) {
        let failedAt = this._failedDomains[index]
        return !!failedAt && Date.now() - failedAt < JM.domainRetryCooldown
    }

    _markDomainSuccess(index) {
        this._activeDomainIndex = index
        delete this._failedDomains[index]
    }

    _markDomainFailure(index) {
        this._failedDomains[index] = Date.now()
    }

    _moveAuthCookies(fromDomain, toDomain) {
        if (!fromDomain || !toDomain || fromDomain === toDomain) return true
        try {
            if (typeof Network.getCookies !== "function" || typeof Network.setCookies !== "function") return false
            let cookies = Network.getCookies(`https://${fromDomain}`)
            if (!Array.isArray(cookies) || cookies.length === 0) return false
            let moved = cookies.map((item) => new Cookie({ name: item.name, value: item.value }))
            Network.setCookies(`https://${toDomain}`, moved)
            return true
        } catch (error) {
            return false
        }
    }

    // 用户选择的线路优先；该线路短暂失败时切到上次成功/下一条，恢复后再回切。
    _preferredDomainIndex() {
        let domains = JM.apiDomains
        if (!domains || domains.length === 0) return 0

        let configured = parseInt(this.loadSetting("apiDomain")) - 1
        if (isNaN(configured) || configured < 0 || configured >= domains.length) configured = 0
        let changedByUser = this._configuredDomainIndex !== null && this._configuredDomainIndex !== configured
        if (this._configuredDomainIndex !== configured) {
            this._configuredDomainIndex = configured
            this._activeDomainIndex = null
            this._failedDomains = {}
        }
        if (changedByUser && this._authDomain && this._authDomain !== domains[configured]) {
            let target = domains[configured]
            if (this._moveAuthCookies(this._authDomain, target)) {
                this._authDomain = target
                this.saveData("authDomain", target)
            } else {
                // 没有可迁移的登录 Cookie 时尊重用户选择，后续鉴权失败会由 App 触发重新登录。
                this._authDomain = null
                this.deleteData("authDomain")
            }
        }

        let authIndex = this._authDomain ? domains.indexOf(this._authDomain) : -1
        if (authIndex >= 0 && !this._isDomainFailed(authIndex)) return authIndex

        let active = this._activeDomainIndex
        if (typeof active === "number" && active >= 0 && active < domains.length && !this._isDomainFailed(active)) {
            return active
        }
        if (!this._isDomainFailed(configured)) return configured
        for (let i = 0; i < domains.length; i++) {
            if (!this._isDomainFailed(i)) return i
        }
        return configured
    }

    _candidateDomainIndices(start) {
        let domains = JM.apiDomains
        let fresh = []
        let cooling = []
        let n = domains.length
        for (let i = 1; i < n; i++) {
            let index = (start + i) % n
            if (this._isDomainFailed(index)) cooling.push(index)
            else fresh.push(index)
        }
        return [start, ...fresh, ...cooling]
    }

    _restoreAuthDomain() {
        if (!this.isLogged) {
            this._authDomain = null
            return
        }
        let saved = this.loadData("authDomain")
        let candidates = []
        if (typeof saved === "string" && JM.apiDomains.indexOf(saved) >= 0) candidates.push(saved)
        for (let domain of JM.apiDomains) {
            if (candidates.indexOf(domain) < 0) candidates.push(domain)
        }
        for (let domain of candidates) {
            try {
                if (typeof Network.getCookies === "function") {
                    let cookies = Network.getCookies(`https://${domain}`)
                    if (Array.isArray(cookies) && cookies.length > 0) {
                        this._authDomain = domain
                        return
                    }
                }
            } catch (error) {
                // 某些旧版运行时没有 Cookie 检查接口，继续尝试记下的域名。
            }
        }
        this._authDomain = candidates.indexOf(saved) >= 0 ? saved : null
    }

    get baseHeaders() {
        return {
            "Accept": "*/*",
            "Accept-Encoding": "gzip, deflate, br, zstd",
            "Accept-Language": "zh-CN,zh;q=0.9,en-US;q=0.8,en;q=0.7",
            "Connection": "keep-alive",
            "Origin": "https://localhost",
            "Referer": "https://localhost/",
            "Sec-Fetch-Dest": "empty",
            "Sec-Fetch-Mode": "cors",
            "Sec-Fetch-Site": "cross-site",
            "X-Requested-With": JM.jmPkgName,
        }
    }

    getApiHeaders(time) {
        this._tryAutoCheckIn()
        let token = Convert.md5(Convert.encodeUtf8(`${time}${JM.apiTokenSecret}`))
        return {
            ...this.baseHeaders,
            "Authorization": "Bearer",
            "Sec-Fetch-Storage-Access": "active",
            "token": Convert.hexEncode(token),
            "tokenparam": `${time},${JM.jmVersion}`,
            "User-Agent": this.ua,
        }
    }

    getImgHeaders() {
        return {
            "Accept": "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8",
            "Accept-Encoding": "gzip, deflate, br, zstd",
            "Accept-Language": "zh-CN,zh;q=0.9,en-US;q=0.8,en;q=0.7",
            "Connection": "keep-alive",
            "Referer": "https://localhost/",
            "Sec-Fetch-Dest": "image",
            "Sec-Fetch-Mode": "no-cors",
            "Sec-Fetch-Site": "cross-site",
            "Sec-Fetch-Storage-Access": "active",
            "User-Agent": this.ua,
            "X-Requested-With": JM.jmPkgName,
        }
    }

    _originOf(url) {
        let match = String(url ?? "").match(/^(https?:\/\/[^/]+)/i)
        return match ? match[1].replace(/\/+$/, "") : ""
    }

    _nextImageUrl(url, triedOrigins) {
        let current = this._originOf(url)
        let tried = Array.isArray(triedOrigins) ? triedOrigins : []
        let candidates = [JM.imageUrl, ...JM.fallbackImageUrls]
        let seen = {}
        for (let candidate of candidates) {
            let origin = this._originOf(candidate)
            if (!origin || seen[origin]) continue
            seen[origin] = true
            if (origin === current || tried.indexOf(origin) >= 0) continue
            return String(url).replace(/^https?:\/\/[^/]+/i, origin)
        }
        return null
    }

    _buildImageConfig(url, photoId, triedOrigins = []) {
        let config = { url: url, headers: this.getImgHeaders() }
        let count = this._scrambleCount(photoId, url)
        let isGif = /\.gif(?:$|[?#])/i.test(url)
        if (count > 1 && !isGif) {
            config.modifyImage = this._modifyImageScript(count)
        }
        if (triedOrigins.length < 2) {
            let nextUrl = this._nextImageUrl(url, triedOrigins)
            if (nextUrl) {
                let nextTried = triedOrigins.concat([this._originOf(url)])
                config.onLoadFailed = () => this._buildImageConfig(nextUrl, photoId, nextTried)
            }
        }
        return config
    }

    _buildThumbnailConfig(url, triedOrigins = []) {
        let config = { url: url, headers: this.getImgHeaders() }
        if (triedOrigins.length < 2) {
            let nextUrl = this._nextImageUrl(url, triedOrigins)
            if (nextUrl) {
                let nextTried = triedOrigins.concat([this._originOf(url)])
                config.onLoadFailed = () => this._buildThumbnailConfig(nextUrl, nextTried)
            }
        }
        return config
    }

    _modifyImageScript(count) {
        return `
            let modifyImage = (image) => {
                const num = ${count}
                let blockSize = Math.floor(image.height / num)
                let remainder = image.height % num
                let blocks = []
                for(let i = 0; i < num; i++) {
                    let start = i * blockSize
                    let end = start + blockSize + (i !== num - 1 ? 0 : remainder)
                    blocks.push({ start: start, end: end })
                }
                let res = Image.empty(image.width, image.height)
                let y = 0
                for(let i = blocks.length - 1; i >= 0; i--) {
                    let block = blocks[i]
                    let currentHeight = block.end - block.start
                    res.fillImageRangeAt(0, y, image, 0, block.start, image.width, currentHeight)
                    y += currentHeight
                }
                return res
            }
        `
    }

    _normalizeId(value) {
        let text = String(value ?? "").trim()
        if (/^jm/i.test(text)) text = text.substring(2)
        if (/^ep_/i.test(text)) text = text.substring(3)
        return /^\d+$/.test(text) ? text : ""
    }

    _imageName(url) {
        let clean = String(url ?? "").split("#")[0].split("?")[0]
        let base = clean.substring(clean.lastIndexOf("/") + 1)
        let dot = base.lastIndexOf(".")
        return dot > 0 ? base.substring(0, dot) : base
    }

    _scrambleCount(photoId, url) {
        let id = Number(photoId)
        if (!isFinite(id) || id <= 0 || id < 220980) return 0
        if (id < 268850) return 10
        let input = `${id}${this._imageName(url)}`
        let hash = Convert.hexEncode(Convert.md5(Convert.encodeUtf8(input)))
        let mod = id < 421926 ? 10 : 8
        return (hash.charCodeAt(hash.length - 1) % mod) * 2 + 2
    }

    getCoverUrl(id) {
        return `${this.imageUrl}/media/albums/${id}_3x4.jpg`
    }

    getImageUrl(id, imageName) {
        return `${this.imageUrl}/media/photos/${id}/${imageName}`
    }

    getAvatarUrl(imageName) {
        return `${this.imageUrl}/media/users/${imageName}`
    }

    async init() {
        this._checkInRunning = false
        this._checkInAttemptDate = ""
        this._activeDomainIndex = null
        this._failedDomains = {}
        try {
            let cache = this.loadData("domainCache")
            let cached = cache && Array.isArray(cache.domains) ? this._mergeDomainPool(cache.domains) : []
            if (cached.length > 0) this.overwriteApiDomains(cached)
            let stale = !cache || !cache.ts || Date.now() - cache.ts > JM.domainCacheTtl
            if (this.loadSetting("refreshDomainsOnStart") && stale) {
                await this.refreshApiDomains(false)
            }
        } catch (error) {
            console.warn(`JM: 初始化域名失败: ${error && error.message ? error.message : error}`)
        }
        this._restoreAuthDomain()
        try {
            await this.refreshImgUrl(false)
        } catch (error) {
            console.warn(`JM: 初始化图片线路失败: ${error && error.message ? error.message : error}`)
        }
    }

    _fetchRemoteDomains() {
        return (async () => {
            try {
                let res = await fetch(JM.domainServerUrl, {
                    headers: { "Accept": "*/*", "User-Agent": this.ua }
                })
                if (!res || res.status !== 200) return []
                let text = await res.text()
                let index = 0
                while (index < text.length && text.charCodeAt(index) > 127) index++
                text = text.substring(index).trim()
                let json = JSON.parse(this.convertData(text, JM.domainSecret))
                return this._sanitizeDomains(json.Server || json.Setting || [])
            } catch (error) {
                return []
            }
        })()
    }

    async refreshApiDomains(showConfirmDialog) {
        let remote = await this._fetchRemoteDomains()
        let success = remote.length > 0
        let servers
        if (success) {
            this.saveData("domainCache", { domains: remote, ts: Date.now() })
            servers = this._mergeDomainPool(remote)
        } else {
            servers = this._sanitizeDomains(JM.apiDomains)
            if (servers.length === 0) servers = JM.fallbackServers.slice()
            servers = this._mergeDomainPool(servers)
        }

        let title = this.translate(success ? "Update Success" : "Update Failed")
        let message = `${this.translate(success ? "Fetched Domains" : "Using Cached Domains")}\n\n`
        for (let i = 0; i < servers.length; i++) {
            message += `线路${i + 1}:  ${servers[i]}\n\n`
        }

        if (showConfirmDialog) {
            UI.showDialog(title, message, [
                { text: this.translate("Cancel"), callback: () => {} },
                {
                    text: this.translate("Apply"),
                    callback: async () => {
                        this.overwriteApiDomains(servers)
                        try {
                            await this.refreshImgUrl(true)
                        } catch (error) {
                            UI.showMessage(`${this.translate("Image Host Update Failed")}: ${error && error.message ? error.message : error}`)
                        }
                    }
                }
            ])
        } else {
            this.overwriteApiDomains(servers)
        }
    }

    async refreshImgUrl(showMessage) {
        let stream = String(this.loadSetting("imageStream") ?? "1")
        let cached = this.loadData("imageHostCache")
        if (!showMessage && cached && cached.url && String(cached.stream) === stream &&
            cached.ts && Date.now() - cached.ts < JM.imageCacheTtl) {
            this.overwriteImgUrl(cached.url)
            return
        }
        let res = await this.get(`${this.baseUrl}/setting?app_img_shunt=${encodeURIComponent(stream)}&express=`)
        let setting = JSON.parse(res)
        let host = setting && typeof setting.img_host === "string" ? setting.img_host.trim() : ""
        if (!/^https?:\/\//i.test(host)) throw new Error("Invalid image host")
        this.overwriteImgUrl(host)
        this.saveData("imageHostCache", { stream: stream, url: JM.imageUrl, ts: Date.now() })
        if (showMessage) UI.showMessage(`${this.translate("Image Stream")} ${stream}: ${JM.imageUrl}`)
    }

    parseComic(comic) {
        let id = String(comic && comic.id != null ? comic.id : "")
        let author = comic && comic.author != null ? String(comic.author) : ""
        let title = comic && comic.name != null ? String(comic.name) : ""
        let description = comic && comic.description != null ? String(comic.description) : ""
        let cover = this.getCoverUrl(id)
        let tags = []
        if (comic && comic.category && comic.category.title) {
            tags.push(String(comic.category.title))
        }
        if (comic && comic.category_sub && comic.category_sub.title) {
            tags.push(String(comic.category_sub.title))
        }
        return new Comic({
            id: id,
            title: title,
            subtitle: author,
            cover: cover,
            tags: tags,
            description: description,
        })
    }

    convertData(input, secret) {
        let key = Convert.encodeUtf8(Convert.hexEncode(Convert.md5(Convert.encodeUtf8(secret))))
        let data = Convert.decodeBase64(String(input ?? "").trim())
        if (data == null) throw new Error("Invalid base64 data")
        let decrypted = Convert.decryptAesEcb(data, key)
        if (decrypted == null) throw new Error("Invalid encrypted data")
        let res = Convert.decodeUtf8(decrypted)
        if (typeof res !== "string") throw new Error("Invalid decrypted data")
        let start = 0
        while (start < res.length && res[start] !== "{" && res[start] !== "[") start++
        let end = res.length - 1
        while (end > start && res[end] !== "}" && res[end] !== "]") end--
        if (start >= res.length || end <= start) throw new Error("Invalid decrypted data")
        return res.substring(start, end + 1)
    }

    _apiPath(url) {
        let match = String(url ?? "").match(/^https?:\/\/[^/]+(\/.*)?$/i)
        if (match) return match[1] || "/"
        return String(url ?? "")
    }

    _loginExpiredError(message) {
        let error = new Error(this.isLogged ? "Login expired" : (message || "請先登入會員"))
        error.noFailover = true
        return error
    }

    _parseApiResponse(res, time, allowNonString = false) {
        if (res.status === 401) {
            let message = null
            try {
                let json = JSON.parse(res.body)
                message = json.errorMsg || json.msg || json.message || null
            } catch (error) {
                message = null
            }
            throw this._loginExpiredError(message)
        }
        if (res.status !== 200) {
            let error = new Error(`Invalid Status Code: ${res.status}`)
            error.retryable = res.status >= 500 || res.status === 403 || res.status === 408 || res.status === 429
            error.noFailover = !error.retryable
            throw error
        }

        let json
        try {
            json = JSON.parse(res.body)
        } catch (error) {
            let invalid = new Error("Invalid JSON response")
            invalid.retryable = true
            throw invalid
        }
        if (!json || typeof json !== "object") {
            let invalid = new Error("Invalid response")
            invalid.retryable = true
            throw invalid
        }

        let code = json.code
        if (code !== undefined && Number(code) === 401) {
            throw this._loginExpiredError(json.errorMsg || json.msg || json.message)
        }
        if (code !== undefined && Number(code) !== 200) {
            let message = json.errorMsg || json.msg || json.message || `接口错误 (${code})`
            let error = new Error(String(message))
            error.noFailover = true
            throw error
        }

        let data = json.data
        if (typeof data !== "string") {
            if (allowNonString && (Array.isArray(data) || (data && typeof data === "object"))) {
                return JSON.stringify(data)
            }
            let invalid = new Error("Invalid Data")
            invalid.retryable = true
            throw invalid
        }

        try {
            return this.convertData(data, `${time}${JM.dataTokenSecret}`)
        } catch (error) {
            let invalid = new Error(`Invalid Data: ${error && error.message ? error.message : error}`)
            invalid.retryable = true
            throw invalid
        }
    }

    async requestGet(url) {
        let time = Math.floor(Date.now() / 1000)
        let res = await Network.get(url, this.getApiHeaders(time))
        // 不存在的 ID 在部分线路会以 HTTP 200 + 空数组返回，统一转成 JSON 文本交由调用方校验。
        return this._parseApiResponse(res, time, true)
    }

    async get(url) {
        let path = this._apiPath(url)
        let start = this._preferredDomainIndex()
        let candidates = this._candidateDomainIndices(start)
        let lastError = null
        for (let index of candidates) {
            let host = JM.apiDomains[index]
            try {
                let data = await this.requestGet(`https://${host}${path}`)
                this._markDomainSuccess(index)
                return data
            } catch (error) {
                if (error && error.noFailover) throw error
                this._markDomainFailure(index)
                lastError = error
            }
        }
        throw lastError || new Error("All API domains failed")
    }

    async requestPost(url, body, allowNonString = false) {
        let time = Math.floor(Date.now() / 1000)
        let res = await Network.post(url, {
            ...this.getApiHeaders(time),
            "Content-Type": "application/x-www-form-urlencoded"
        }, body)
        return this._parseApiResponse(res, time, allowNonString)
    }

    // 默认写操作不自动换线路，避免评论/收藏在“请求已生效但响应超时”时被重复提交。
    // 登录和手动刷新这类可安全重试的调用传 retrySafe: true。
    async post(url, body, options = {}) {
        let path = this._apiPath(url)
        let start = this._preferredDomainIndex()
        let candidates = options.retrySafe ? this._candidateDomainIndices(start) : [start]
        let lastError = null
        for (let index of candidates) {
            let host = JM.apiDomains[index]
            try {
                let data = await this.requestPost(`https://${host}${path}`, body, !!options.allowNonString)
                this._markDomainSuccess(index)
                return data
            } catch (error) {
                if (error && error.noFailover) throw error
                this._markDomainFailure(index)
                lastError = error
                if (!options.retrySafe) throw error
            }
        }
        throw lastError || new Error("All API domains failed")
    }

    _todayString() {
        let date = new Date()
        let pad = (value) => String(value).padStart(2, "0")
        return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
    }

    _tryAutoCheckIn() {
        if (!this.loadSetting("dailyCheckInTask")) return
        if (!this.isLogged || this._checkInRunning) return
        let today = this._todayString()
        if (this.loadData("lastCheckInDate") === today || this._checkInAttemptDate === today) return
        // 每次启动/每个本地日只自动尝试一次，失败不会在后续每个 API 请求上反复重试。
        this._checkInAttemptDate = today
        this.dailyCheckIn(true).catch((error) => {
            console.warn(`JM: 每日签到失败: ${error && error.message ? error.message : error}`)
        })
    }

    async _fetchSignInfo() {
        let uid = this.loadData("uid")
        if (!uid) throw new Error("Invalid uid, please login again")
        let response = await this.get(`${this.baseUrl}/daily?user_id=${encodeURIComponent(String(uid))}`)
        let json
        try {
            json = JSON.parse(response)
        } catch (error) {
            throw new Error("Invalid daily check-in response")
        }
        if (!json || json.daily_id == null) throw new Error("Invalid daily_id, check-in failed")

        // /daily 的 record 是按周分组的数组；最后一个 signed 不为 null 的日期是站点“今天”。
        let checkedToday = false
        let record = Array.isArray(json.record) ? json.record : []
        for (let week of record) {
            let days = Array.isArray(week) ? week : [week]
            for (let day of days) {
                if (!day || typeof day !== "object") continue
                if (day.signed !== null && day.signed !== undefined) checkedToday = day.signed === true
            }
        }
        return { dailyId: json.daily_id, checkedToday: checkedToday }
    }

    async dailyCheckIn(isTask = false) {
        if (this._checkInRunning) return
        this._checkInRunning = true
        let show = (message) => {
            if (isTask) console.log(message)
            else UI.showMessage(message)
        }
        try {
            let today = this._todayString()
            if (this.loadData("lastCheckInDate") === today) {
                if (!isTask) show(this.translate("Already checked in today"))
                return
            }
            if (!this.isLogged) {
                if (!isTask) show(this.translate("Please login to check-in"))
                return
            }
            let uid = this.loadData("uid")
            if (!uid) {
                show(this.translate("Invalid uid, please login again"))
                return
            }

            let before = await this._fetchSignInfo()
            if (before.checkedToday) {
                this.saveData("lastCheckInDate", today)
                if (!isTask) show(this.translate("Already checked in today"))
                return
            }

            // 新版 /daily_chk 成功时返回空数组而不是 msg，应重新读取 /daily 判断是否真正签到成功。
            await this.post(
                `${this.baseUrl}/daily_chk`,
                `user_id=${encodeURIComponent(String(uid))}&daily_id=${encodeURIComponent(String(before.dailyId))}`,
                { allowNonString: true }
            )
            let after = await this._fetchSignInfo()
            if (!after.checkedToday) throw new Error("Check-in did not complete")
            this.saveData("lastCheckInDate", today)
            show(this.translate("Check-in successful"))
        } catch (error) {
            let message = error && error.message ? error.message : String(error)
            if (isTask) console.warn(`JM: 每日签到失败: ${message}`)
            else UI.showMessage(`${this.translate("Check-in failed")}: ${message}`)
        } finally {
            this._checkInRunning = false
        }
    }

    account = {
        login: async (account, pwd) => {
            let res = await this.post(
                `${this.baseUrl}/login`,
                `username=${encodeURIComponent(String(account ?? ""))}&password=${encodeURIComponent(String(pwd ?? ""))}`,
                { retrySafe: true }
            )
            let json
            try {
                json = JSON.parse(res)
            } catch (error) {
                throw new Error("登录失败：响应格式异常")
            }
            if (!json || json.uid == null || String(json.uid) === "") {
                throw new Error((json && (json.message || json.msg || json.errorMsg)) || "登录失败，请检查账号密码")
            }

            this.saveData("uid", String(json.uid))
            this.deleteData("lastCheckInDate")
            this._checkInAttemptDate = ""
            this._favoriteMembershipCache = {}
            this._folderListCache = null
            this._replyCache = {}

            let active = this._activeDomainIndex
            let host = null
            if (typeof active === "number" && active >= 0 && active < JM.apiDomains.length) {
                host = JM.apiDomains[active]
            } else {
                host = JM.apiDomains[this._preferredDomainIndex()]
            }
            if (host) {
                this._authDomain = host
                this.saveData("authDomain", host)
                // 部分版本不会把登录响应里的 AVS 自动落到 Cookie Jar，显式补一份。
                if (json.s) {
                    try {
                        if (typeof Network.setCookies === "function" && typeof Cookie === "function") {
                            Network.setCookies(`https://${host}`, [new Cookie({ name: "AVS", value: String(json.s) })])
                        }
                    } catch (error) {
                        console.warn(`JM: 写入登录 Cookie 失败: ${error && error.message ? error.message : error}`)
                    }
                }
            }
            return "ok"
        },

        logout: () => {
            let domains = this._mergeDomainPool([...JM.apiDomains, ...JM.fallbackServers])
            for (let domain of domains) {
                try {
                    Network.deleteCookies(`https://${domain}`)
                } catch (error) {
                    // 单个旧域名的 Cookie 清理失败不影响退出登录。
                }
            }
            this.deleteData("uid")
            this.deleteData("lastCheckInDate")
            this.deleteData("authDomain")
            this.deleteData("lastApiDomain")
            this._authDomain = null
            this._checkInAttemptDate = ""
            this._checkInRunning = false
            this._favoriteMembershipCache = {}
            this._folderListCache = null
            this._replyCache = {}
        },

        registerWebsite: null,
    }

    explore = [
        {
            title: "禁漫天堂",
            type: "multiPartPage",
            load: async (page) => {
                let res = await this.get(`${this.baseUrl}/promote?page=0`)
                let sections = JSON.parse(res)
                if (!Array.isArray(sections)) return []
                let result = []
                for (let section of sections) {
                    let type = section.type
                    if (type === "library" || type === "novels") continue
                    let title = String(section.title ?? "")
                    let comics = (Array.isArray(section.content) ? section.content : []).map((item) => this.parseComic(item))
                    let viewMore = null
                    if (type === "category_id" || type === "not_in_category_id") {
                        let slug = String(section.slug ?? "").trim()
                        if (slug) {
                            viewMore = {
                                page: "category",
                                attributes: { category: title, param: slug }
                            }
                        }
                    }
                    result.push({ title: title, comics: comics, viewMore: viewMore })
                }
                return result
            },
        }
    ]

    category = {
        title: "禁漫天堂",
        parts: [
            {
                name: "每週必看",
                type: "fixed",
                categories: ["每週必看"],
                itemType: "category",
            },
            {
                name: "成人A漫",
                type: "fixed",
                categories: ["最新A漫", "同人", "單本", "短篇", "其他類", "韓漫", "美漫", "Cosplay", "3D", "禁漫漢化組"],
                itemType: "category",
                categoryParams: [
                    "0",
                    "doujin",
                    "single",
                    "short",
                    "another",
                    "hanman",
                    "meiman",
                    "another_cosplay",
                    "3D",
                    "禁漫漢化組"
                ],
            },
            {
                name: "主題A漫",
                type: "fixed",
                categories: [
                    "無修正",
                    "劇情向",
                    "青年漫",
                    "校服",
                    "純愛",
                    "人妻",
                    "教師",
                    "百合",
                    "Yaoi",
                    "性轉",
                    "NTR",
                    "女裝",
                    "癡女",
                    "全彩",
                    "女性向",
                    "完結",
                    "禁漫漢化組"
                ],
                itemType: "search",
            },
            {
                name: "角色扮演",
                type: "fixed",
                categories: [
                    "御姐",
                    "熟女",
                    "巨乳",
                    "貧乳",
                    "女性支配",
                    "教師",
                    "女僕",
                    "護士",
                    "泳裝",
                    "眼鏡",
                    "連褲襪",
                    "其他制服",
                    "兔女郎"
                ],
                itemType: "search",
            },
            {
                name: "特殊PLAY",
                type: "fixed",
                categories: [
                    "群交",
                    "足交",
                    "束縛",
                    "肛交",
                    "阿黑顏",
                    "藥物",
                    "扶他",
                    "調教",
                    "野外露出",
                    "催眠",
                    "自慰",
                    "觸手",
                    "獸交",
                    "亞人",
                    "怪物女孩",
                    "皮物",
                    "ryona",
                    "騎大車"
                ],
                itemType: "search",
            },
            {
                name: "其他PLAY",
                type: "fixed",
                categories: ["CG", "重口", "獵奇", "非H", "血腥暴力", "站長推薦"],
                itemType: "search",
            },
        ],
        enableRankingPage: true,
    }

    categoryComics = {
        load: async (category, param, options, page) => {
            let opts = Array.isArray(options) ? options : []
            if (category === "每週必看") {
                let weekId = opts[0]
                let weekType = opts[1] || "manga"
                if (!weekId) {
                    let week = JSON.parse(await this.get(`${this.baseUrl}/week`))
                    let categories = week && Array.isArray(week.categories) ? week.categories : []
                    weekId = categories.length > 0 ? categories[0].id : "271"
                }
                let res = await this.get(
                    `${this.baseUrl}/week/filter?id=${encodeURIComponent(String(weekId))}&type=${encodeURIComponent(String(weekType))}&page=0`
                )
                let data = JSON.parse(res)
                return {
                    comics: (data && Array.isArray(data.list) ? data.list : []).map((item) => this.parseComic(item)),
                    maxPage: 1
                }
            }

            let key = param ?? category
            let sort = opts[0] || "mr"
            let res = await this.get(
                `${this.baseUrl}/categories/filter?o=${encodeURIComponent(String(sort))}&c=${encodeURIComponent(String(key))}&page=${page}`
            )
            let data = JSON.parse(res)
            let total = Number(data && data.total) || 0
            let comics = (data && Array.isArray(data.content) ? data.content : []).map((item) => this.parseComic(item))
            return {
                comics: comics,
                maxPage: Math.max(1, Math.ceil(total / 80))
            }
        },

        optionLoader: async (category, param) => {
            if (category !== "每週必看") {
                return [
                    {
                        label: "排序",
                        options: [
                            "mr-最新",
                            "mv-總排行",
                            "mv_m-月排行",
                            "mv_w-周排行",
                            "mv_t-日排行",
                            "mp-最多圖片",
                            "tf-最多喜歡",
                        ],
                    }
                ]
            }

            let res = await this.get(`${this.baseUrl}/week`)
            let data = JSON.parse(res)
            let options = []
            for (let entry of (data && Array.isArray(data.categories) ? data.categories : [])) {
                options.push(`${entry.id}-${entry.time}`)
            }
            return [
                { label: "時間", options: options },
                { label: "類型", options: ["manga-日漫", "hanman-韓漫", "another-其他"] }
            ]
        },

        ranking: {
            options: ["mv-總排行", "mv_m-月排行", "mv_w-周排行", "mv_t-日排行"],
            load: async (option, page) => {
                return this.categoryComics.load("總排行", "0", [option || "mv"], page)
            }
        }
    }

    search = {
        load: async (keyword, options, page) => {
            let opts = Array.isArray(options) ? options : []
            let query = encodeURIComponent(String(keyword ?? "").trim()).replace(/%20/g, "+")
            let sort = opts[0] || "mr"
            let url = `${this.baseUrl}/search?search_query=${query}&o=${encodeURIComponent(String(sort))}`
            if (page > 1) url += `&page=${page}`
            let res = await this.get(url)
            let data = JSON.parse(res)

            if (data && data.redirect_aid != null) {
                let id = String(data.redirect_aid)
                let comic = new Comic({ id: id, title: `JM ${id}`, cover: this.getCoverUrl(id) })
                try {
                    let info = await this.comic.loadInfo(id)
                    comic = new Comic({
                        id: id,
                        title: info.title,
                        subtitle: info.subtitle,
                        cover: info.cover,
                        description: info.description,
                    })
                } catch (error) {
                    // 搜索重定向已拿到 ID，详情解析失败时仍返回可打开的条目。
                }
                return { comics: [comic], maxPage: 1 }
            }

            let total = Number(data && data.total) || 0
            let comics = (data && Array.isArray(data.content) ? data.content : []).map((item) => this.parseComic(item))
            return {
                comics: comics,
                maxPage: Math.max(1, Math.ceil(total / 80))
            }
        },

        optionList: [
            {
                type: "select",
                options: [
                    "mr-最新",
                    "mv-總排行",
                    "mv_m-月排行",
                    "mv_w-周排行",
                    "mv_t-日排行",
                    "mp-最多圖片",
                    "tf-最多喜歡",
                ],
                label: "排序",
            }
        ],
    }

    _loadFavoriteFolders() {
        return (async () => {
            if (this._folderListCache && Date.now() - this._folderListCache.ts < JM.favoriteFolderCacheTtl) {
                return this._folderListCache.folders
            }
            let res = await this.get(`${this.baseUrl}/favorite`)
            let data = JSON.parse(res)
            let folders = { "0": this.translate("All") }
            for (let entry of (data && Array.isArray(data.folder_list) ? data.folder_list : [])) {
                if (!entry || entry.FID == null) continue
                folders[String(entry.FID)] = String(entry.name ?? "")
            }
            this._folderListCache = { ts: Date.now(), folders: folders }
            return folders
        })()
    }

    async _getAlbumData(comicId) {
        let cid = this._normalizeId(comicId)
        if (!cid) throw new Error("无效的漫画 ID")
        let res = await this.get(`${this.baseUrl}/album?id=${cid}`)
        let data
        try {
            data = JSON.parse(res)
        } catch (error) {
            throw new Error("漫画详情解析失败")
        }
        if (!data || Array.isArray(data) || data.id == null || !data.name) {
            throw new Error("漫画不存在或已下架")
        }
        return data
    }

    async _favoriteFolderContains(folderId, comicId) {
        let order = this.loadSetting("favoriteOrder") || "mr"
        let page = 1
        while (true) {
            let res = await this.get(
                `${this.baseUrl}/favorite?folder_id=${encodeURIComponent(String(folderId))}&page=${page}&o=${encodeURIComponent(String(order))}`
            )
            let data = JSON.parse(res)
            let list = data && Array.isArray(data.list) ? data.list : []
            if (list.some((entry) => String(entry.id) === comicId)) return true
            let total = Number(data && data.total) || 0
            let maxPage = Math.max(1, Math.ceil(total / 20))
            if (page >= maxPage || list.length === 0) return false
            page++
        }
    }

    _cachedFavorite(comicId) {
        return this._favoriteMembershipCache[comicId] || null
    }

    favorites = {
        multiFolder: true,
        singleFolderForSingleComic: true,

        addOrDelFavorite: async (comicId, folderId, isAdding) => {
            let cid = this._normalizeId(comicId)
            if (!cid) throw new Error("无效的漫画 ID")
            let album = await this._getAlbumData(cid)
            let currentlyFavorite = album.is_favorite === true
            let folder = folderId == null ? "" : String(folderId)

            if (isAdding) {
                // /favorite 是切换接口：先看服务端当前状态，避免重复点击把已收藏作品取消。
                if (!currentlyFavorite) {
                    await this.post(`${this.baseUrl}/favorite`, `aid=${encodeURIComponent(cid)}`)
                }
                if (folder && folder !== "0") {
                    await this.post(
                        `${this.baseUrl}/favorite_folder`,
                        `type=move&folder_id=${encodeURIComponent(folder)}&aid=${encodeURIComponent(cid)}`
                    )
                    this._favoriteMembershipCache[cid] = { ids: [folder], ts: Date.now() }
                } else {
                    delete this._favoriteMembershipCache[cid]
                }
            } else {
                if (currentlyFavorite) {
                    await this.post(`${this.baseUrl}/favorite`, `aid=${encodeURIComponent(cid)}`)
                }
                this._favoriteMembershipCache[cid] = { ids: [], ts: Date.now() }
            }
        },

        loadFolders: async (comicId) => {
            let folders = await this._loadFavoriteFolders()
            if (comicId == null) return { folders: folders, favorited: [] }

            let cid = this._normalizeId(comicId)
            if (!cid) return { folders: folders, favorited: [] }
            let cached = this._cachedFavorite(cid)
            if (cached && Date.now() - cached.ts < JM.favoriteMembershipCacheTtl) {
                return { folders: folders, favorited: cached.ids.slice() }
            }

            let album = await this._getAlbumData(cid)
            let ids = []
            if (album.is_favorite === true) {
                for (let folderId of Object.keys(folders)) {
                    if (folderId === "0") continue
                    if (await this._favoriteFolderContains(folderId, cid)) {
                        ids.push(folderId)
                        break // singleFolderForSingleComic: 找到唯一实际收藏夹即可
                    }
                }
                // 服务端标记已收藏但未能定位实际文件夹时，至少保留“全部”以防误切换成取消收藏。
                if (ids.length === 0) ids.push("0")
            }
            this._favoriteMembershipCache[cid] = { ids: ids, ts: Date.now() }
            return { folders: folders, favorited: ids }
        },

        addFolder: async (name) => {
            let folderName = String(name ?? "")
            if (folderName.length === 0) throw new Error("收藏夹名称不能为空")
            await this.post(`${this.baseUrl}/favorite_folder`, `type=add&folder_name=${encodeURIComponent(folderName)}`)
            this._folderListCache = null
        },

        deleteFolder: async (folderId) => {
            await this.post(`${this.baseUrl}/favorite_folder`, `type=del&folder_id=${encodeURIComponent(String(folderId))}`)
            this._folderListCache = null
            this._favoriteMembershipCache = {}
        },

        loadComics: async (page, folder) => {
            let order = this.loadSetting("favoriteOrder") || "mr"
            let folderId = folder || "0"
            let res = await this.get(
                `${this.baseUrl}/favorite?folder_id=${encodeURIComponent(String(folderId))}&page=${page}&o=${encodeURIComponent(String(order))}`
            )
            let data = JSON.parse(res)
            let total = Number(data && data.total) || 0
            return {
                comics: (data && Array.isArray(data.list) ? data.list : []).map((item) => this.parseComic(item)),
                maxPage: Math.max(1, Math.ceil(total / 20))
            }
        },
    }

    _toTagList(value) {
        if (value == null || value === "") return []
        let list = Array.isArray(value) ? value : [value]
        return list.filter((item) => item != null && String(item).length > 0).map((item) => String(item))
    }

    _authorText(value) {
        if (Array.isArray(value)) return value.filter((item) => item != null).map((item) => String(item)).join(" / ")
        return value == null ? "" : String(value)
    }

    _formatDate(timestamp) {
        let seconds = Number(timestamp)
        if (!isFinite(seconds) || seconds <= 0) return ""
        let date = new Date(seconds * 1000)
        let pad = (value) => String(value).padStart(2, "0")
        return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
    }

    _cleanCommentHtml(html) {
        if (typeof html !== "string" || html.length === 0) return ""
        let text = html
            .replace(/<br\s*\/?>/gi, "\n")
            .replace(/<\/(?:div|p|li)>/gi, "\n")
            .replace(/<[^>]*>/g, "")
            .replace(/&nbsp;/gi, " ")
            .replace(/&lt;/gi, "<")
            .replace(/&gt;/gi, ">")
            .replace(/&quot;/gi, "\"")
            .replace(/&#39;|&apos;/gi, "'")
            .replace(/&amp;/gi, "&")
            .replace(/&#(\d+);/g, (match, code) => String.fromCharCode(parseInt(code, 10)))
            .replace(/&#x([0-9a-f]+);/gi, (match, code) => String.fromCharCode(parseInt(code, 16)))
        return text.replace(/^\s+|\s+$/g, "")
    }

    _buildComment(entry, replyCount) {
        return new Comment({
            id: entry && entry.CID != null ? String(entry.CID) : undefined,
            avatar: entry && entry.photo ? this.getAvatarUrl(entry.photo) : "",
            userName: entry && (entry.username || entry.nickname) ? String(entry.username || entry.nickname) : "",
            time: entry && entry.addtime != null ? String(entry.addtime) : undefined,
            content: this._cleanCommentHtml(entry && entry.content),
            replyCount: replyCount || 0,
        })
    }

    async _loadCommentsFor(aid, page, replyTo) {
        if (replyTo) {
            let replies = this._replyCache[String(replyTo)] || []
            return { comments: replies.map((entry) => this._buildComment(entry, 0)), maxPage: 1 }
        }
        let res = await this.get(`${this.baseUrl}/forum?mode=manhua&aid=${encodeURIComponent(String(aid))}&page=${page}`)
        let data = JSON.parse(res)
        let list = data && Array.isArray(data.list) ? data.list : []
        for (let entry of list) {
            if (entry && entry.CID != null && Array.isArray(entry.replys) && entry.replys.length > 0) {
                this._replyCache[String(entry.CID)] = entry.replys
            }
        }
        let total = Number(data && data.total) || 0
        return {
            comments: list.map((entry) => this._buildComment(entry, entry && Array.isArray(entry.replys) ? entry.replys.length : 0)),
            maxPage: Math.max(1, Math.ceil(total / 10))
        }
    }

    async _sendCommentTo(aid, content, replyTo) {
        let body = `video_id=${encodeURIComponent(String(aid))}&comment=${encodeURIComponent(String(content ?? ""))}&status=true`
        if (replyTo) {
            body += `&comment_id=${encodeURIComponent(String(replyTo))}&is_reply=1&forum_subject=1`
        }
        let res = await this.post(`${this.baseUrl}/comment`, body)
        let json = null
        try {
            json = JSON.parse(res)
        } catch (error) {
            json = null
        }
        if (json && (json.status === "fail" || (json.code !== undefined && Number(json.code) !== 200))) {
            throw new Error(json.msg || json.errorMsg || "Failed to send comment")
        }
        return "ok"
    }

    comic = {
        loadInfo: async (id) => {
            let comicId = this._normalizeId(id)
            let data = await this._getAlbumData(comicId)

            let chapters = []
            let seen = {}
            let series = (Array.isArray(data.series) ? data.series.slice() : [])
                .sort((a, b) => (Number(a && a.sort) || 0) - (Number(b && b.sort) || 0))
            for (let i = 0; i < series.length; i++) {
                let entry = series[i]
                let chapterId = this._normalizeId(entry && entry.id)
                if (!chapterId || seen[chapterId]) continue
                let title = String(entry.name ?? "").trim()
                if (!title) title = `第${entry.sort != null ? entry.sort : i + 1}話`
                seen[chapterId] = true
                chapters.push({ id: chapterId, title: title })
            }

            let related = []
            for (let entry of (Array.isArray(data.related_list) ? data.related_list : [])) {
                let relatedId = this._normalizeId(entry && entry.id)
                if (!relatedId) continue
                related.push(new Comic({
                    id: relatedId,
                    title: String(entry.name ?? ""),
                    subtitle: this._authorText(entry.author),
                    cover: this.getCoverUrl(relatedId),
                    description: String(entry.description ?? ""),
                }))
            }

            let likes = Number(data.likes)
            let authors = this._toTagList(data.author)
            let works = this._toTagList(data.works)
            let actors = this._toTagList(data.actors)
            let tags = this._toTagList(data.tags)
            let view = data.total_views != null && String(data.total_views).length > 0 ? [String(data.total_views)] : []

            return new ComicDetails({
                title: String(data.name ?? ""),
                subtitle: authors.join(" / "),
                cover: this.getCoverUrl(comicId),
                description: String(data.description ?? ""),
                likesCount: isFinite(likes) ? likes : 0,
                chapters: chapters.length > 0 ? chapters : null,
                tags: {
                    "Author": authors,
                    "Tag": tags,
                    "Work": works,
                    "Actor": actors,
                    "View": view,
                },
                recommend: related,
                isFavorite: data.is_favorite === true,
                isLiked: data.liked === true,
                updateTime: this._formatDate(data.update_at ?? data.addtime),
            })
        },

        loadEp: async (comicId, epId) => {
            let photoId = this._normalizeId(epId)
            if (!photoId) photoId = this._normalizeId(comicId)
            if (!photoId) throw new Error("无效的章节 ID")
            let res = await this.get(`${this.baseUrl}/chapter?id=${photoId}`)
            let data = JSON.parse(res)
            let names = data && Array.isArray(data.images) ? data.images : []
            if (names.length === 0) throw new Error("章节图片为空，可能已下架或无权限")
            return {
                images: names.map((name) => this.getImageUrl(photoId, String(name)))
            }
        },

        onImageLoad: (url, comicId, epId) => {
            let photoId = this._normalizeId(epId)
            if (!photoId) photoId = this._normalizeId(comicId)
            return this._buildImageConfig(url, photoId)
        },

        onThumbnailLoad: (url) => {
            return this._buildThumbnailConfig(url)
        },

        likeComic: async (id, isLike) => {
            let comicId = this._normalizeId(id)
            if (!comicId) throw new Error("无效的漫画 ID")
            let album = await this._getAlbumData(comicId)
            if ((album.liked === true) === !!isLike) return "ok"
            let res = await this.post(`${this.baseUrl}/like`, `id=${encodeURIComponent(comicId)}`)
            let json = JSON.parse(res)
            if (json && (json.status === "error" || (json.code !== undefined && Number(json.code) !== 200))) {
                throw new Error(json.msg || json.errorMsg || "Failed to like/unlike comic")
            }
            return "ok"
        },

        loadComments: async (comicId, subId, page, replyTo) => {
            let id = this._normalizeId(comicId)
            if (!id) throw new Error("无效的漫画 ID")
            return this._loadCommentsFor(id, page || 1, replyTo)
        },

        sendComment: async (comicId, subId, content, replyTo) => {
            let id = this._normalizeId(comicId)
            if (!id) throw new Error("无效的漫画 ID")
            return this._sendCommentTo(id, content, replyTo)
        },

        loadChapterComments: async (comicId, epId, page, replyTo) => {
            let id = this._normalizeId(epId)
            if (!id) id = this._normalizeId(comicId)
            if (!id) throw new Error("无效的章节 ID")
            return this._loadCommentsFor(id, page || 1, replyTo)
        },

        sendChapterComment: async (comicId, epId, content, replyTo) => {
            let id = this._normalizeId(epId)
            if (!id) id = this._normalizeId(comicId)
            if (!id) throw new Error("无效的章节 ID")
            return this._sendCommentTo(id, content, replyTo)
        },

        idMatch: "^(?:[Jj][Mm])?\\d+$",

        onClickTag: (namespace, tag) => {
            return { page: "search", attributes: { text: tag } }
        },

        enableTagsTranslate: true,
    }

    settings = {
        refreshDomains: {
            title: "Refresh Domain List",
            type: "callback",
            buttonText: "Refresh",
            callback: () => this.refreshApiDomains(true)
        },
        refreshDomainsOnStart: {
            title: "Refresh Domain List on Startup",
            type: "switch",
            default: true,
        },
        apiDomain: {
            title: "Api Domain",
            type: "select",
            options: [
                { value: "1", text: "线路 1" },
                { value: "2", text: "线路 2" },
                { value: "3", text: "线路 3" },
                { value: "4", text: "线路 4" },
                { value: "5", text: "线路 5" },
                { value: "6", text: "线路 6" },
            ],
            default: "1",
        },
        imageStream: {
            title: "Image Stream",
            type: "select",
            options: [
                { value: "1", text: "图源 1" },
                { value: "2", text: "图源 2" },
                { value: "3", text: "图源 3" },
                { value: "4", text: "图源 4" },
            ],
            default: "1",
        },
        refreshImageHost: {
            title: "Refresh Image Host",
            type: "callback",
            buttonText: "Refresh",
            callback: async () => {
                try {
                    await this.refreshImgUrl(true)
                } catch (error) {
                    UI.showMessage(`${this.translate("Image Host Update Failed")}: ${error && error.message ? error.message : error}`)
                }
            }
        },
        favoriteOrder: {
            title: "Favorite Order",
            type: "select",
            options: [
                { value: "mr", text: "Add Time" },
                { value: "mp", text: "Update Time" },
            ],
            default: "mr",
        },
        dailyCheckInTask: {
            title: "Daily Check-in Task",
            type: "switch",
            default: false,
        },
        dailyCheckIn: {
            title: "Manual Check-In",
            type: "callback",
            buttonText: "Check-In",
            callback: () => this.dailyCheckIn(),
        },
    }

    translation = {
        zh_CN: {
            "Refresh Domain List": "刷新域名列表",
            "Refresh": "刷新",
            "Refresh Domain List on Startup": "启动时刷新域名列表",
            "Api Domain": "API 线路",
            "Image Stream": "图片分流",
            "Refresh Image Host": "刷新图片线路",
            "Image Host Update Failed": "图片线路刷新失败",
            "Update Success": "域名更新成功",
            "Update Failed": "域名更新失败",
            "Fetched Domains": "已获取官方最新域名（自动合并内置备用线路）：",
            "Using Cached Domains": "未能刷新，继续使用当前/内置线路：",
            "Cancel": "取消",
            "Apply": "应用",
            "Favorite Order": "收藏夹排序",
            "Daily Check-in Task": "每日自动签到",
            "Manual Check-In": "手动签到",
            "Check-In": "签到",
            "Add Time": "添加时间",
            "Update Time": "更新时间",
            "All": "全部",
            "Author": "作者",
            "Tag": "标签",
            "Work": "作品",
            "Actor": "角色",
            "View": "浏览量",
            "Already checked in today": "今天已经签到过了",
            "Please login to check-in": "请先登录禁漫账号",
            "Invalid uid, please login again": "登录状态异常，请重新登录",
            "Check-in successful": "签到成功",
            "Check-in failed": "签到失败",
        },
        zh_TW: {
            "Refresh Domain List": "刷新網域列表",
            "Refresh": "刷新",
            "Refresh Domain List on Startup": "啟動時刷新網域列表",
            "Api Domain": "API 線路",
            "Image Stream": "圖片分流",
            "Refresh Image Host": "刷新圖片線路",
            "Image Host Update Failed": "圖片線路刷新失敗",
            "Update Success": "網域更新成功",
            "Update Failed": "網域更新失敗",
            "Fetched Domains": "已取得官方最新網域（自動合併內建備用線路）：",
            "Using Cached Domains": "未能刷新，繼續使用目前／內建線路：",
            "Cancel": "取消",
            "Apply": "套用",
            "Favorite Order": "收藏夾排序",
            "Daily Check-in Task": "每日自動簽到",
            "Manual Check-In": "手動簽到",
            "Check-In": "簽到",
            "Add Time": "加入時間",
            "Update Time": "更新時間",
            "All": "全部",
            "Author": "作者",
            "Tag": "標籤",
            "Work": "作品",
            "Actor": "角色",
            "View": "瀏覽量",
            "Already checked in today": "今天已經簽到過了",
            "Please login to check-in": "請先登入禁漫帳號",
            "Invalid uid, please login again": "登入狀態異常，請重新登入",
            "Check-in successful": "簽到成功",
            "Check-in failed": "簽到失敗",
        },
    }
}
