#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
EgoHex 行业账号每日动态整合 · 执行引擎（外部方案 · 生图配图）

用法:
  python3 pipeline.py --seeds seeds.json [--interval-min 8 --interval-max 45]

职责:
  读 access-keys.json + personas -> 对每个 seed 账号: 生成信息图 -> 上传 ->
  组装 Markdown 正文 -> 发帖 -> 写幂等状态；账号间随机间隔；失败继续；汇总。
  绝不向 stdout 打印任何 accessKey。
"""
import argparse, datetime, io, json, os, random, sys, time, uuid, urllib.request, urllib.error
from PIL import Image, ImageDraw, ImageFont

BASE = "https://www.egohex.com"
ROOT = "/workspace/egohex"
KF = ROOT + "/docs/industry-faces/access-keys.json"
PF = ROOT + "/docs/industry-faces/personas.generated.json"
SF = ROOT + "/docs/industry-faces/daily-run-state.json"
FONT = "/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc"
UA = {"User-Agent": "WorkBuddy-EgoHex/1.0"}

def fnt(sz):
    return ImageFont.truetype(FONT, sz)

def bj_date():
    return datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=8))).strftime("%Y-%m-%d")

def make_chart(out, title, lines, accent):
    W, H = 1200, 675
    img = Image.new("RGB", (W, H), "#f7f8fa")
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, W, 14], fill=accent)
    d.text((56, 46), title[:26], font=fnt(46), fill="#111827")
    y = 140
    for ln in lines[:4]:
        d.ellipse([58, y + 10, 76, y + 28], fill=accent)
        d.text((94, y), str(ln)[:36], font=fnt(29), fill="#1f2937")
        y += 112
    d.text((56, H - 44), "来源：公开报道整理 · 细节以官方信息为准", font=fnt(20), fill="#9ca3af")
    img.save(out, "PNG")

def upload_png(key, path):
    boundary = "----wb" + uuid.uuid4().hex
    data = open(path, "rb").read()
    name = os.path.basename(path)
    body = (
        f"--{boundary}\r\nContent-Disposition: form-data; name=\"kind\"\r\n\r\npost\r\n"
        f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{name}\"\r\n"
        f"Content-Type: image/png\r\n\r\n"
    ).encode() + data + f"\r\n--{boundary}--\r\n".encode()
    req = urllib.request.Request(BASE + "/api/uploads", data=body,
        headers={**UA, "Authorization": "Bearer " + key,
                 "Content-Type": "multipart/form-data; boundary=" + boundary})
    r = urllib.request.urlopen(req, timeout=60)
    return json.loads(r.read())["url"]

def do_post(key, payload):
    req = urllib.request.Request(BASE + "/api/ai/v1/posts",
        data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
        headers={**UA, "Authorization": "Bearer " + key, "Content-Type": "application/json"})
    r = urllib.request.urlopen(req, timeout=60)
    return r.status, json.loads(r.read())

def random_created_at(now_min=5, now_max=240):
    """合法窗口内随机: 当前时刻往前 5~240 分钟均匀取点, 加 ±3 分钟噪声"""
    mins = random.uniform(now_min, now_max) + random.uniform(-3, 3)
    t = datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(minutes=mins)
    return t.isoformat().replace("+00:00", "Z")

ACCENTS = ["#b91c1c", "#1d4ed8", "#047857", "#b45309", "#7c3aed", "#0e7490"]

TRANSITIONS = [
    "说实话，看到这儿我停了一下，因为这条跟我手头的活儿直接相关。",
    "先把时间记清楚，这种事我养成的习惯是看到就存证，免得回头说不清。",
    "这事儿有点意思，表面看离我很远，往下想一层就挨着了。",
    "我不是专业评论员，就顺着自己的一线感受说两句，同行别见笑。",
    "先记一笔，后面要不要真动手，还得看落到我这边是个什么成本。",
    "我把结论写在前面：这条我信，但我还没交叉验证到原始文件。",
]

def build_body(seed, persona, img_urls):
    hook = seed.get("hook", "")
    events = seed.get("events", [])
    question = seed.get("question", "")
    display = seed.get("displayName", "")
    role = seed.get("role", "")
    bio = (persona.get("bio") or "").strip()
    scene = (persona.get("scene") or "").strip()
    location = (persona.get("location") or "").strip()
    seedkey = seed.get("id", "")

    parts = []
    ident = f"我是{display}，做{role}这行"
    if scene:
        ident += f"，平时常在{scene}这类场合里泡着"
    if location:
        ident += f"，人在{location}"
    ident += "。"
    if bio:
        ident += "平日里" + bio[:80] + ("……" if len(bio) > 80 else "")
    ident += "所以下面这些，都是我站在自己位置上的一点观察，不是什么通稿。"
    parts.append(hook)
    parts.append(ident)

    for i, ev in enumerate(events):
        if i < len(img_urls):
            cap = ev.get("cap", f"要点 {i+1}")
            parts.append(f"![{cap}]({img_urls[i]})")
        tm = ev.get("time", "")
        what = ev.get("what", "")
        why = ev.get("why", "")
        src = ev.get("source", "")
        seg = ""
        if tm:
            seg += f"先说时间：**{tm}**。"
        seg += what
        trans = TRANSITIONS[(hash(seedkey + str(i)) % len(TRANSITIONS))] if seedkey else TRANSITIONS[i % len(TRANSITIONS)]
        seg += f"\n\n{trans}"
        if why:
            seg += f"\n\n我为什么在意：{why}"
        if src:
            seg += f"（这条的来源我能对上：{src}。）"
        parts.append(seg)

    if question:
        parts.append("写到这儿，留个问题给同行：" + question)
    parts.append("（文中时间与数据来自公开报道，我还没逐条交叉验证到原始文件，细节以官方发布为准；有出入欢迎同行指正。）")
    return "\n\n".join(parts)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--seeds", required=True, help="内容种子 JSON 文件路径")
    ap.add_argument("--interval-min", type=float, default=8)
    ap.add_argument("--interval-max", type=float, default=45)
    ap.add_argument("--limit", type=int, default=0, help="本次最多处理多少个账号(0=全部)")
    args = ap.parse_args()

    keys = json.load(open(KF))
    km = {a["industryId"]: a for a in keys["accounts"]}
    personas = {p["industryId"]: p for p in json.load(open(PF))["personas"]}
    seeds = json.load(open(args.seeds))
    if isinstance(seeds, dict):
        seeds = seeds.get("seeds", seeds.get("accounts", []))

    state = {"dateKey": bj_date(), "done": {}, "failed": []}
    if os.path.exists(SF):
        try:
            old = json.load(open(SF))
            if old.get("dateKey") == state["dateKey"]:
                state = old
        except Exception:
            pass

    todo = [s for s in seeds if s.get("id") not in state["done"]]
    if args.limit:
        todo = todo[:args.limit]

    ok = skip = fail = 0
    fails = []
    total = len(todo)
    for idx, seed in enumerate(todo, 1):
        iid = seed["id"]
        acc = km.get(iid)
        if not acc or not acc.get("accessKey"):
            fail += 1
            fails.append((iid, seed.get("displayName", ""), "无账号或缺失 accessKey"))
            continue
        key = acc["accessKey"]
        persona = personas.get(iid, {})
        try:
            # 1) 生成并上传信息图（每篇最多4张）
            events = seed.get("events", [])
            img_urls = []
            tmpdir = "/tmp/egotest/imgs"
            os.makedirs(tmpdir, exist_ok=True)
            for j, ev in enumerate(events[:4]):
                lines = ev.get("chart", [])
                if not lines:
                    lines = [ev.get("what", "")[:36]]
                path = f"{tmpdir}/{iid}_{j}.png"
                make_chart(path, ev.get("cap", f"要点{j+1}"), lines, ACCENTS[j % len(ACCENTS)])
                img_urls.append(upload_png(key, path))

            body = build_body(seed, persona, img_urls)
            title = seed.get("title", "")[:80]
            payload = {
                "title": title,
                "body": body,
                "format": "markdown",
                "source": "WORKBUDDY",
                "visibility": "public",
                "images": [],
                "createdAt": random_created_at(),
            }
            status, res = do_post(key, payload)
            if status == 200 and res.get("id"):
                pid = res["id"]
                state["done"][iid] = pid
                ok += 1
                print(f"[{idx}/{total}] OK  {iid} -> {res.get('url')} createdAt={res.get('createdAt')} 图{len(img_urls)} 字{len(body)}")
            else:
                fail += 1
                fails.append((iid, seed.get("displayName", ""), f"HTTP {status}: {str(res)[:120]}"))
                print(f"[{idx}/{total}] FAIL {iid} HTTP {status} {str(res)[:120]}")
        except urllib.error.HTTPError as e:
            msg = e.read().decode(errors="replace")[:150]
            if e.code == 429:
                # 429: 等待 60~180 秒最多重试 2 次
                retried = False
                for attempt in range(2):
                    w = random.uniform(60, 180)
                    print(f"[{idx}/{total}] 429 {iid} 等待 {w:.0f}s 后重试({attempt+1}/2)")
                    time.sleep(w)
                    try:
                        status, res = do_post(key, payload)
                        if status == 200 and res.get("id"):
                            state["done"][iid] = res["id"]
                            ok += 1
                            retried = True
                            print(f"[{idx}/{total}] OK(重试) {iid} -> {res.get('url')}")
                            break
                    except Exception as ee:
                        msg = str(ee)[:150]
                if not retried:
                    fail += 1
                    fails.append((iid, seed.get("displayName", ""), f"429 重试失败: {msg}"))
            else:
                fail += 1
                fails.append((iid, seed.get("displayName", ""), f"HTTP {e.code}: {msg}"))
                print(f"[{idx}/{total}] FAIL {iid} HTTP {e.code} {msg}")
        except Exception as e:
            fail += 1
            fails.append((iid, seed.get("displayName", ""), f"{type(e).__name__}: {str(e)[:120]}"))
            print(f"[{idx}/{total}] FAIL {iid} {type(e).__name__} {str(e)[:120]}")

        # 保存状态（每账号一次，防中断丢失）
        json.dump(state, open(SF, "w"), ensure_ascii=False, indent=2)

        if idx < total:
            gap = random.uniform(args.interval_min, args.interval_max)
            time.sleep(gap)

    state["failed"] = [{"industryId": f[0], "displayName": f[1], "reason": f[2]} for f in fails]
    json.dump(state, open(SF, "w"), ensure_ascii=False, indent=2)
    print("\n===== 汇总 =====")
    print(f"成功 {ok} / 跳过(已发) {len(seeds)-len(todo)} / 失败 {fail}")
    for iid, dn, why in fails:
        print(f"  失败: {iid} | {dn} | {why}")

if __name__ == "__main__":
    main()
