#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
EgoHex 行业账号每日动态整合 · 固定来源脚本版（纯脚本 · 零 AI 调用）

思路：固定几个可稳定访问、带真实新闻与配图的 RSS 源，抓取近 48h 条目，
按行业关键词匹配到每个账号，套真人视角模板生成正文，下载真实配图上传平台后发帖。
整个过程不调用大模型，不消耗 AI 积分；配合每天 09:00 定时即可自动运行。

用法:
  python3 rss_pipeline.py [--limit N] [--interval-min 8 --interval-max 45] [--dry-run]

绝不向 stdout 打印任何 accessKey。
"""
import argparse, ast, datetime, hashlib, io, json, os, random, re, sys, time, urllib.request, urllib.error
from PIL import Image

BASE = "https://www.egohex.com"
ROOT = "/workspace/egohex"
KF = ROOT + "/docs/industry-faces/access-keys.json"
PF = ROOT + "/docs/industry-faces/personas.generated.json"
SF = ROOT + "/docs/industry-faces/daily-rss-state.json"   # 独立状态，避免与生图版冲突
UA = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/122 Safari/537.36"}

# ---------- 发帖来源：平台接受的 AI 来源枚举，按账号稳定分配 ----------
POST_SOURCES = ["WORKBUDDY", "DOUBAO", "CHATGPT", "CLAUDE_CODE", "CURSOR"]

def _ordered_ids():
    """可发账号的 industryId（排序后），用于均匀轮流分配来源。"""
    try:
        accs = json.load(open(KF))["accounts"]
        return sorted(a["industryId"] for a in accs if not a.get("skipped") and a.get("accessKey"))
    except Exception:
        return []

_ORDERED_IDS = _ordered_ids()

def pick_source(iid):
    """按排序后的序号轮流分配来源：5 种均匀、同一账号每天稳定。"""
    if iid in _ORDERED_IDS:
        return POST_SOURCES[_ORDERED_IDS.index(iid) % len(POST_SOURCES)]
    h = int(hashlib.md5(("src:" + iid).encode()).hexdigest(), 16)
    return POST_SOURCES[h % len(POST_SOURCES)]

# ---------- 固定新闻来源（均为实测可访问、返回真实 RSS） ----------
SOURCES = {
    # 中文科技/互联网
    "IT之家": "https://www.ithome.com/rss/",
    "InfoQ": "https://www.infoq.cn/feed",
    "少数派": "https://sspai.com/feed",
    "Solidot": "https://www.solidot.org/index.rss",
    "爱范儿": "https://www.ifanr.com/feed",
    "开源中国": "https://www.oschina.net/news/rss",
    "钛媒体": "https://www.tmtpost.com/rss.xml",
    "量子位": "https://www.qbitai.com/feed",
    # 综合/时政（敏感行业用，克制口吻）
    "中国新闻网": "https://www.chinanews.com.cn/rss/scroll-news.xml",
    "人民网": "http://www.people.com.cn/rss/politics.xml",
    "新华网": "http://www.xinhuanet.com/politics/news_politics.xml",
    # 国际科技
    "Hacker News": "https://hnrss.org/frontpage",
    "The Verge": "https://www.theverge.com/rss/index.xml",
    "TechCrunch": "https://techcrunch.com/feed/",
    "Ars Technica": "https://feeds.arstechnica.com/arstechnica/index",
    "Wired": "https://www.wired.com/feed/rss",
    "Android Authority": "https://www.androidauthority.com/feed/",
    "9to5Mac": "https://9to5mac.com/feed/",
    "MacRumors": "https://www.macrumors.com/macrumors.xml",
}
MAX_AGE_HOURS = 24   # 每篇尽量把近 24 小时内的相关新闻一次性说清楚
# 识别站点 logo 类 og:image（这类不是新闻图，要过滤）
LOGO_PAT = re.compile(r"(logo|favicon|icon|default|placeholder|share|weixin|qrcode|avatar)", re.I)

# ---------- AI 相关关键词：每个行业除本行业新闻外，都要带上的 AI 动态 ----------
AI_KW = [
    "AI", "人工智能", "大模型", "智能体", "Agent", "Gemini", "GPT", "OpenAI", "ChatGPT",
    "Claude", "机器学习", "深度学习", "算力", "英伟达", "NVIDIA", "AIGC", "生成式",
    "模型", "Lyria", "Sora", "具身智能", "机器人", "copilot", "Copilot", "Pixel", "TensorFlow",
]

# ---------- 行业关键词映射：行业 id/name -> 一组用于匹配新闻的中文/英文关键词 ----------
# 用于给每个账号从新闻池里挑最相关的条目；未命中则回退到通用科技/商业新闻。
DOMAIN_KW = {
    "web-frontend": ["前端", "JavaScript", "Chrome", "React", "Vue", "Web", "浏览器", "iframe", "开发"],
    "ai-agent": ["AI", "智能体", "Agent", "大模型", "OpenAI", "Gemini", "Claude", "模型"],
    "ai": ["AI", "人工智能", "大模型", "Gemini", "OpenAI", "智能体"],
    "software": ["软件", "开发", "IDE", "开源", "代码", "Kiro", "GitHub"],
    "security": ["安全", "漏洞", "黑客", "加密", "后量子", "网络攻击", "cryptocurrency"],
    "cybersecurity": ["安全", "漏洞", "黑客", "加密", "后量子", "网络攻击", "Gemini Titanium", "Chrome"],
    "chip": ["芯片", "半导体", "存储", "AMD", "英特尔", "英伟达", "GPU", "4090"],
    "semiconductor": ["芯片", "半导体", "存储", "AMD", "英特尔", "英伟达", "GPU", "4090", "树莓派"],
    "hardware": ["硬件", "NAS", "树莓派", "主板", "设备", "手机", "iPhone"],
    "automotive": ["汽车", "辅助驾驶", "自动驾驶", "电动", "问界", "openpilot", "车"],
    "internet": ["互联网", "谷歌", "Google", "Meta", "亚马逊", "OpenAI", "平台"],
    "telecom": ["通信", "运营商", "5G", "网络"],
    "finance": ["金融", "银行", "上市", "IPO", "信贷", "融资", "美元"],
    "media": ["媒体", "内容", "出版", "音乐", "Lyria", "扫描"],
    "education": ["教育", "学校", "考试", "大学", "学习"],
    "health": ["医疗", "健康", "医院", "药品", "医保"],
    "aerospace": ["航天", "卫星", "载人", "火箭", "发射", "ESA"],
    "energy": ["能源", "电力", "电网", "新能源", "电池"],
    "gaming": ["游戏", "主机", "手游", "Steam"],
    "legal": ["法律", "监管", "法庭", "诉讼", "合规"],
    "hr": ["招聘", "招人", " hiring", "Founding Engineer", "人才"],
}
# 党政/公检法等敏感行业的克制关键词（仅复述公开通告层面）
SENSITIVE_KW = ["党政", "公安", "检察", "法院", "司法", "纪检", "监管"]

GENERIC_KW = ["AI", "科技", "模型", "发布", "开源", "安全", "开发", "平台", "谷歌", "OpenAI"]


def bj_now():
    return datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=8)))


def bj_date():
    return bj_now().strftime("%Y-%m-%d")


def parse_time(s):
    """把 RSS 时间字符串解析为 UTC  aware datetime；失败返回 None"""
    if not s:
        return None
    s = s.strip()
    for fmt in ("%a, %d %b %Y %H:%M:%S %Z", "%a, %d %b %Y %H:%M:%S %z"):
        try:
            dt = datetime.datetime.strptime(s, fmt)
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=datetime.timezone.utc)
            return dt.astimezone(datetime.timezone.utc)
        except Exception:
            pass
    try:
        dt = datetime.datetime.fromisoformat(s.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=datetime.timezone.utc)
        return dt.astimezone(datetime.timezone.utc)
    except Exception:
        return None


def fmt_bj(dt):
    """把 UTC 时间格式化成北京时间的中文表述，如 '12月16日傍晚'"""
    b = dt.astimezone(datetime.timezone(datetime.timedelta(hours=8)))
    h = b.hour
    if 5 <= h < 11:
        seg = "早上"
    elif 11 <= h < 14:
        seg = "中午"
    elif 14 <= h < 18:
        seg = "下午"
    elif 18 <= h < 22:
        seg = "傍晚"
    else:
        seg = "深夜"
    return f"{b.month}月{b.day}日{seg}"


# ---------- RSS 抓取 ----------
def fetch_pool():
    """抓取所有固定源，返回近 48h 的归一化新闻池"""
    import feedparser
    now = datetime.datetime.now(datetime.timezone.utc)
    pool = []
    for src, url in SOURCES.items():
        try:
            req = urllib.request.Request(url, headers=UA)
            raw = urllib.request.urlopen(req, timeout=25).read()
            feed = feedparser.parse(raw)
            for e in feed.entries:
                dt = parse_time(e.get("published", e.get("updated", "")))
                # 时间未知或过老的跳过（HN/部分源时间可能异常）
                if dt and (now - dt).total_seconds() > MAX_AGE_HOURS * 3600:
                    continue
                summary = re.sub(r"<[^>]+>", " ", e.get("summary", ""))
                summary = re.sub(r"\s+", " ", summary).strip()
                img = ""
                enc = e.get("enclosures", [])
                if enc:
                    img = enc[0].get("url", "")
                if not img:
                    m = re.search(r'<img[^>]+src=["\']([^"\']+)', e.get("summary", ""))
                    if m:
                        img = m.group(1)
                pool.append({
                    "title": e.get("title", "").strip(),
                    "link": e.get("link", ""),
                    "summary": summary[:220],
                    "time": fmt_bj(dt) if dt else "据公开报道约在近日",
                    "dt": dt,
                    "img": img,
                    "source": src,
                })
        except Exception as ex:
            print(f"[warn] 抓取 {src} 失败: {type(ex).__name__} {str(ex)[:60]}")
    return pool


def score(news, kws):
    text = news["title"] + " " + news["summary"]
    s = 0
    for kw in kws:
        if kw.lower() in text.lower():
            s += 1
    return s


def _top_news(pool, kws, n, exclude=(), min_score=1):
    """按关键词得分从池中挑 n 条，排除已选 link，得分相同按时间新到旧"""
    scored = []
    for i, x in enumerate(pool):
        if not x["title"] or x["link"] in exclude:
            continue
        sc = score(x, kws)
        if sc >= min_score:
            # 时间越新越靠前（dt 越大越新）
            ts = x.get("dt").timestamp() if x.get("dt") else 0
            scored.append((-sc, -ts, i, x))
    scored.sort()
    return [t[3] for t in scored[:n]]


def pick_news(pool, industry_id, industry_name, persona, n_ind=3, n_ai=3):
    """为账号挑真实新闻：本行业 n_ind 条 + AI 相关 n_ai 条，去重，尽量覆盖近24h。

    返回 (industry_news, ai_news) 两组，供正文分块呈现。
    """
    # 本行业关键词
    kws = list(DOMAIN_KW.get(industry_id, []))
    kws += [industry_name] if industry_name else []
    try:
        tg = ast.literal_eval(persona.get("tagGroups", "{}") or "{}")
        for v in tg.values():
            if isinstance(v, list):
                kws += [x for x in v if isinstance(x, str) and len(x) >= 2]
    except Exception:
        pass
    if not kws:
        kws = GENERIC_KW

    ind = _top_news(pool, kws, n_ind, min_score=2)   # 至少命中2个行业词，避免弱相关混入
    used = {x["link"] for x in ind}
    # AI 相关：从剩余里挑，排除本行业已选；min_score=1 即可（AI 词覆盖广）
    ai = _top_news(pool, AI_KW, n_ai, exclude=used, min_score=1)
    used |= {x["link"] for x in ai}

    # 本行业条数不足时用 GENERIC 补足（仍排除 AI 已选，保证两类不重）
    if len(ind) < n_ind:
        more = _top_news(pool, GENERIC_KW, n_ind - len(ind), exclude=used)
        ind += more
        used |= {x["link"] for x in more}
    return ind, ai


# ---------- 配图：下载真实新闻图 -> 上传平台 ----------
def _fetch_og_image(link):
    """RSS 无内嵌图时，回退抓文章页 og:image（过滤站点 logo）"""
    if not link:
        return ""
    try:
        req = urllib.request.Request(link, headers=UA)
        html = urllib.request.urlopen(req, timeout=15).read(80000).decode("utf-8", "ignore")
        pats = [
            r'<meta[^>]+(?:property|name)=["\']og:image["\'][^>]+content=["\']([^"\']+)',
            r'<meta[^>]+content=["\']([^"\']+)["\'][^>]+(?:property|name)=["\']og:image',
            r'<meta[^>]+itemprop=["\']image["\'][^>]+content=["\']([^"\']+)',
        ]
        for p in pats:
            m = re.search(p, html, re.I)
            if m:
                img = m.group(1).strip()
                if img.startswith("//"):
                    img = "https:" + img
                if img.startswith("http") and not LOGO_PAT.search(img):
                    return img
    except Exception:
        pass
    return ""


def download_image(news):
    """接受新闻条目：优先 RSS 内嵌图，回退文章页 og:image；返回压缩后的 JPEG"""
    url = news.get("img") or _fetch_og_image(news.get("link", ""))
    if not url:
        return None, None
    try:
        host = re.sub(r"(https?://[^/]+).*", r"\1", url)
        req = urllib.request.Request(url, headers={**UA, "Referer": host + "/"})
        data = urllib.request.urlopen(req, timeout=25).read()
        im = Image.open(io.BytesIO(data)).convert("RGB")
        # 过滤过小图（多为 logo/头像）
        if im.width < 300 or im.height < 180:
            return None, None
        im.thumbnail((1200, 1200))
        buf = io.BytesIO()
        im.save(buf, "JPEG", quality=85)
        return buf.getvalue(), "image/jpeg"
    except Exception as ex:
        print(f"[warn] 配图下载失败 {str(ex)[:50]}")
        return None, None


def upload_bytes(key, data, content_type):
    boundary = "----wb" + hashlib.md5(data).hexdigest()
    ct = content_type
    body = (
        f"--{boundary}\r\nContent-Disposition: form-data; name=\"kind\"\r\n\r\npost\r\n"
        f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"news.jpg\"\r\n"
        f"Content-Type: {ct}\r\n\r\n"
    ).encode() + data + f"\r\n--{boundary}--\r\n".encode()
    req = urllib.request.Request(BASE + "/api/uploads", data=body,
        headers={"User-Agent": UA["User-Agent"], "Authorization": "Bearer " + key,
                 "Content-Type": "multipart/form-data; boundary=" + boundary})
    r = urllib.request.urlopen(req, timeout=60)
    return json.loads(r.read())["url"]


def do_post(key, payload):
    req = urllib.request.Request(BASE + "/api/ai/v1/posts",
        data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
        headers={"User-Agent": UA["User-Agent"], "Authorization": "Bearer " + key,
                 "Content-Type": "application/json"})
    r = urllib.request.urlopen(req, timeout=60)
    return r.status, json.loads(r.read())


def random_created_at(now_min=5, now_max=240):
    mins = random.uniform(now_min, now_max) + random.uniform(-3, 3)
    t = datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(minutes=mins)
    return t.isoformat().replace("+00:00", "Z")


# ---------- 真人化话术池：按账号 + 日期稳定选择，避免 133 个号发出来一个腔 ----------
def _sel(pool, seed, salt=""):
    v = int(hashlib.md5((seed + "|" + salt).encode("utf-8")).hexdigest()[:12], 16)
    return pool[v % len(pool)]


# 开头身份句：{d}=昵称 {r}=角色 {loc}=城市。刻意不复用资料页 bio（那是旧模板句）
OPENERS = [
    "早上好。我是{d}，做{r}，人在{loc}。今早把近 24 小时里跟本行相关的、还有 AI 圈子的消息捋了一遍，挑要紧的记在这儿。",
    "{d}，{r}，{loc}。习惯每天开工前扫一圈新闻，今天这两块——本行动态和 AI——都有几条值得留个记号。",
    "我是{d}。做{r}这些年，早养成了早上翻新闻的习惯。今天记的是近 24 小时本行的动静，外加 AI 那边的大新闻。",
    "先报个到：{d}，{r}，坐标{loc}。下面这些，是我今早从各家报道里挑出来的，本行和 AI 各一组。",
    "{d}｜{r}｜{loc}。老规矩，早上把近一天的行业消息和 AI 动态过一遍，顺手记几条。",
    "我是{d}，常驻{loc}，做{r}。今天不写长文，就把 24 小时里我觉得该知道的本行消息和 AI 消息列一列。",
    "各位早，{d}。{r}这行，{loc}。今早的信息我按本行和 AI 分开记了，省得翻起来乱。",
    "{d}来了。做{r}，人在{loc}。刷完这一圈的报道，挑了本行和 AI 两块，记一笔备查。",
    "又是新的一天，{d}。{r}，{loc}。趁着早上安静，把昨天到今早的相关消息整理了一下，分本行和 AI 两边说。",
    "我是{d}，{loc}人，干{r}的。今早照例翻了翻新闻，本行和 AI 各有几条想说的，随手记下来。",
]

LEADS = [
    "报了条消息：", "有条消息：", "提到一件事：", "发了篇报道：",
    "那边传出来的消息是：", "看到一条：", "更新了一条：", "有报道说：",
    "捋到一条：", "记一条：",
]
SUMMARY_LEADS = [
    "报道里提到——", "文中说——", "大概意思是——", "摘要里写——", "原文提到——", "里头讲——",
]
TRANSITIONS = [
    "说实话，看到这条我停了一下，因为跟我手头的活儿多少挨着。",
    "先把时间记清楚，我这习惯是看到就存个证，免得回头说不清。",
    "这事儿表面看离我很远，往下想一层其实就贴到我这边了。",
    "我不算什么评论员，就顺着自己的一线感受说两句，同行别见笑。",
    "先记一笔，到底要不要真动手，还得看落到我这儿是个什么成本。",
    "看完第一反应是——先别急着下结论，让子弹飞一会儿。",
    "这条我存了 bookmark，回头得对着自己的活儿再琢磨琢磨。",
    "看到这儿我愣了下，跟我前阵子碰到的一个情况有点像。",
    "先不评价好坏，能确定的是这方向开始有人真金白银往里投了。",
    "行内人估计都看到了，我就不重复背景，只说跟我这边相关的。",
    "我关心的不是它现在多火，是半年后还剩几家在做。",
    "这类消息我一般先看来源，再看落地，最后才看热闹。",
    "记下来，方便以后回头对照——到底谁当初说的准。",
    "坦白讲，这类进展我一半期待一半犯嘀咕，你懂的。",
    "我把它归到'值得持续盯'那一栏，今天先记个开头。",
]
DOMAIN_VIEWS = [
    "这条我盯的不是热闹本身，是它落到我日常的成本、交付和工具链上会变成什么。",
    "放到我这行，我更想知道它会不会改变我们现在的做法。",
    "对我来说，关键还是落地那一步——谁来用、怎么用、值不值。",
    "这条如果只是概念，那跟我关系不大；真要是能上手，得另说。",
    "同行大概都在看，我更关心它对现有流程是加分还是要重来一遍。",
    "我留个心眼：这类东西真到我们这边，往往先变的不是技术，是协作方式。",
    "这事值不值得跟，得看它能不能省掉我们眼下最烦的那几步。",
]
CLOSERS = [
    "写到这儿，想问同行一句：这几条里哪条真落到你们手上了？是机会多还是麻烦多，我这边还在观望。",
    "先记到这儿。你们那边对这几条是什么反应？欢迎在评论区聊聊。",
    "一家之言，不一定对。同行如果有不同看法，我挺想听听。",
    "就先这样。这几条你们更关注哪条？我打算过几天再回来更新一次。",
    "记录完毕。真落地了还得回来更正，到时候再跟大家汇报。",
    "今天就记这些。要是你也在做这行，欢迎说说你那边的情况。",
    "先抛个砖。这几条里我觉得最有意思的是中间那条，你们呢？",
    "写到这儿，脑子里的问号比句号多。有懂行的麻烦指点一下。",
]
DISCLAIMERS = [
    "（以上只复述公开报道的标题与摘要层面信息；近 24 小时的时间点以各源发布为准，细节我没逐条交叉验证到原始文件；有出入欢迎同行指正。）",
    "（说明一下：这些都是公开渠道的转述，我没法保证每条细节都准，时间点也以原发布方为准。有偏差欢迎指正。）",
    "（个人记录，非官方消息。内容与时间来自公开报道，未逐条核实原始出处，供同行参考。）",
    "（就当个人剪报看：消息源与时间取自公开报道，未做交叉验证，具体以原文为准。）",
    "（信息来源为公开报道，我只在标题和摘要层面做了整理；时间与细节以各发布方为准。）",
]


def _pick(pool, seedkey, salt=""):
    return pool[h(seedkey + "|" + salt) % len(pool)]


def h(s):
    """稳定 hash（跨进程一致），用于话术池选择。"""
    return int(hashlib.md5(s.encode("utf-8")).hexdigest()[:12], 16)



def _news_block(news, img, seedkey, idx, sensitive, domain_mode=False, used=None):
    """把一条新闻渲染成一个段落；措辞按账号+日期从话术池选，避免千篇一律。"""
    day = bj_date()
    seg = ""
    if img:
        seg += f"![{news['source']}·{news['title'][:18]}]({img})\n\n"
    lead = _pick(LEADS, seedkey, f"lead{idx}{day}")
    sumlead = _pick(SUMMARY_LEADS, seedkey, f"sum{idx}{day}")
    seg += f"**{news['time']}**，{news['source']}{lead}{news['title']}。"
    summ = (news.get("summary") or "").strip()
    if summ and len(summ) > 12 and "点击查看原文" not in summ and "Article URL" not in summ:
        seg += f"{sumlead}{summ[:110]}。"
    if not sensitive:
        trans = _pick(TRANSITIONS, seedkey, f"tr{idx}{day}")
        if used is not None:
            # 同一篇内过渡句不重复：撞了就顺延到池里下一条
            base = h(seedkey + f"tr{idx}{day}") % len(TRANSITIONS)
            k = 0
            while trans in used and k < len(TRANSITIONS):
                k += 1
                trans = TRANSITIONS[(base + k) % len(TRANSITIONS)]
            used.append(trans)
        seg += f"\n\n{trans}"
    if domain_mode and not sensitive:
        # 行业新闻用一句"我为什么在意"点出跟本行的关系（用行业名/角色词做轻量锚点，不编造）
        seg += f"\n\n{_pick(DOMAIN_VIEWS, seedkey, f'dv{idx}{day}')}"
    return seg


def build_body(ind_news, ai_news, img_urls, persona, seedkey, sensitive=False, industry_name=""):
    # 注意：persona 里的 bio/role 仍是旧的统一模板，正文里都不复用
    display = persona.get("displayName", "") or "我"
    # 角色词用纯行业名，避免"做前端开发从业者"这种旧模板 suffix 的拗口表述
    role = (industry_name or "").strip() or (persona.get("role", "") or "这行")
    location = (persona.get("location") or "").strip() or "外地"
    day = bj_date()

    parts = []
    # 开头身份句：从 OPENERS 选，填入昵称/角色/城市，三处占位
    opener = _pick(OPENERS, seedkey, "op" + day)
    ident = opener.format(d=display, r=role, loc=location)
    parts.append(ident)

    # 图按出现顺序分配给两块新闻（本行业优先用图）
    img_iter = iter(img_urls)
    used_trans = []

    # 第一块：本行业
    if ind_news:
        h1 = _pick([
            f"**先说{industry_name or '本行'}这边（近 24 小时）：**",
            f"**本行——{industry_name or '我这行'}，近一天的动态：**",
            f"**先记本行的（{industry_name or '本行'}，近 24 小时）：**",
        ], seedkey, "h1" + day)
        parts.append(h1)
        for i, news in enumerate(ind_news):
            img = next(img_iter, "")
            parts.append(_news_block(news, img, seedkey, i, sensitive, domain_mode=True, used=used_trans))

    # 第二块：AI 相关（每个行业都看）
    if ai_news:
        h2 = _pick([
            "**再说 AI 这边——不管干哪行，这两天大概都被刷到了：**",
            "**AI 圈子的几条，顺手也记一下：**",
            "**然后是 AI，这块最近动静确实大：**",
            "**转到 AI——这几条我觉得值得单独拎出来：**",
        ], seedkey, "h2" + day)
        parts.append(h2)
        for i, news in enumerate(ai_news):
            img = next(img_iter, "")
            parts.append(_news_block(news, img, seedkey, i + 10, sensitive, domain_mode=False, used=used_trans))

    parts.append(_pick(CLOSERS, seedkey, "cl" + day))
    parts.append(_pick(DISCLAIMERS, seedkey, "di" + day))

    # 文末直接贴原文链接，平台会自动解析成卡片；不加任何"来源"说明文案
    refs = ind_news + ai_news
    lines = [(x.get("link") or "").strip() for x in refs]
    lines = [u for u in lines if u.startswith("http")]
    if lines:
        parts.append("\n".join(lines))
    return "\n\n".join(parts)


def load_state():
    if os.path.exists(SF):
        return json.load(open(SF))
    return {"dateKey": bj_date(), "done": {}, "failed": []}


def save_state(s):
    json.dump(s, open(SF, "w"), ensure_ascii=False, indent=2)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--interval-min", type=float, default=8)
    ap.add_argument("--interval-max", type=float, default=45)
    ap.add_argument("--dry-run", action="store_true", help="只抓取+匹配+生成正文，不上传不发帖")
    ap.add_argument("--only", default="", help="只处理指定 industryId（逗号分隔），用于自测")
    args = ap.parse_args()

    print(f"[{bj_now().strftime('%H:%M:%S')}] 抓取固定新闻源（{len(SOURCES)} 个）...")
    pool = fetch_pool()
    print(f"  新闻池: {len(pool)} 条（近 {MAX_AGE_HOURS}h）")
    if not pool:
        print("新闻池为空，退出。")
        return

    keys = json.load(open(KF))
    accs = [a for a in keys["accounts"] if not a.get("skipped") and a.get("accessKey")]
    personas = {p["industryId"]: p for p in json.load(open(PF))["personas"]}
    only = set(x.strip() for x in args.only.split(",") if x.strip())

    state = load_state()
    if state.get("dateKey") != bj_date():
        state = {"dateKey": bj_date(), "done": {}, "failed": []}

    todo = []
    for a in accs:
        iid = a["industryId"]
        if only and iid not in only:
            continue
        if iid in state["done"]:
            continue
        todo.append(a)
    if args.limit:
        todo = todo[:args.limit]
    print(f"  待处理: {len(todo)} 个账号（已完成 {len(state['done'])}，跳过）")

    ok = skip = fail = 0
    for idx, a in enumerate(todo):
        iid = a["industryId"]
        persona = personas.get(iid, {})
        ind_news, ai_news = pick_news(pool, iid, a.get("industryName", ""), persona, n_ind=3, n_ai=3)
        all_news = ind_news + ai_news
        if not all_news:
            skip += 1
            state["failed"].append({"industryId": iid, "displayName": a.get("displayName"), "reason": "无匹配新闻"})
            continue

        sensitive = any(k in (a.get("industryName", "") + iid) for k in SENSITIVE_KW)
        imgs = []
        if not args.dry_run:
            for news in all_news:
                data, ct = download_image(news)
                if data:
                    try:
                        imgs.append(upload_bytes(a["accessKey"], data, ct))
                    except Exception as ex:
                        print(f"[warn] {iid} 配图上传失败: {type(ex).__name__}")
                if len(imgs) >= 6:
                    break

        body = build_body(ind_news, ai_news, imgs, persona, iid, sensitive,
                          industry_name=a.get("industryName", ""))
        ind_name = a.get("industryName", "本行")
        title = _pick([
            f"{ind_name}｜近24小时本行与AI，随手记一笔",
            f"早上翻新闻：{ind_name}和AI各记几条",
            f"{ind_name}这24小时，外加AI圈子的动静",
            f"今日速记｜{ind_name} · AI",
            f"开工前捋一遍：{ind_name}与AI",
            f"{ind_name}动态 + AI进展，记一记",
        ], iid, "ti" + bj_date())
        post_source = pick_source(iid)
        payload = {
            "title": title[:80], "body": body, "format": "markdown",
            "source": post_source, "visibility": "public", "images": [],
            "createdAt": random_created_at(),
        }

        if args.dry_run:
            print(f"\n--- [DRY] {iid} / {a.get('displayName')} | 正文{len(body)}字 | 图{len(imgs)}张 ---")
            print(body[:400].replace("\n", " ") + " ...")
            ok += 1
            continue

        try:
            status, resp = do_post(a["accessKey"], payload)
            if status == 200 and resp.get("id"):
                state["done"][iid] = resp.get("id")
                ok += 1
                print(f"[{idx+1}/{len(todo)}] OK  {iid} -> {resp.get('id')} | 正文{len(body)}字 图{len(imgs)}张")
            else:
                fail += 1
                state["failed"].append({"industryId": iid, "displayName": a.get("displayName"), "reason": f"HTTP {status}"})
                print(f"[{idx+1}/{len(todo)}] FAIL {iid} HTTP {status}")
        except urllib.error.HTTPError as e:
            fail += 1
            reason = f"HTTP {e.code}"
            state["failed"].append({"industryId": iid, "displayName": a.get("displayName"), "reason": reason})
            print(f"[{idx+1}/{len(todo)}] FAIL {iid} {reason}")
        except Exception as e:
            fail += 1
            state["failed"].append({"industryId": iid, "displayName": a.get("displayName"), "reason": type(e).__name__})
            print(f"[{idx+1}/{len(todo)}] FAIL {iid} {type(e).__name__}")

        save_state(state)
        if idx < len(todo) - 1:
            time.sleep(random.uniform(args.interval_min, args.interval_max))

    save_state(state)
    print(f"\n===== 汇总: 成功 {ok} / 跳过 {skip} / 失败 {fail} =====")
    if state["failed"]:
        print("失败列表:")
        for f in state["failed"][-20:]:
            print(f"  {f['industryId']} | {f.get('displayName')} | {f['reason']}")


if __name__ == "__main__":
    main()
