#!/usr/bin/env python3
"""批量刷新 EgoHex 行业账号的头像与昵称，让账号看起来像各不相同的真实用户。
- 头像：dicebear 多风格随机混搭（平台原生白名单，零积分、无需上传）
- 昵称：多种格式随机生成（中文名｜英文名 / 英文名+姓 / 昵称 / 纯英文名 / 行业名 等）
用法：
  python3 profile_refresh.py --dry-run            # 只生成样本，不改动线上
  python3 profile_refresh.py --apply              # 实际 PATCH 到线上
  python3 profile_refresh.py --apply --only web-frontend  # 只改一个
"""
import argparse, json, urllib.request, urllib.error, random, hashlib, time, os

BASE = "https://www.egohex.com"
ROOT = os.path.dirname(os.path.abspath(__file__))
KEYS = os.path.join(ROOT, "access-keys.json")

# dicebear 风格池：偏真实插画 + 卡通趣味混搭
STYLES = [
    "lorelei", "micah", "notionists", "personas", "adventurer",
    "miniavs", "avataaars", "open-peeps", "pixel-art", "thumbs",
    "bottts", "adventurer-neutral", "notionists-neutral", "avataaars-neutral",
    "big-smile", "croodles", "fun-emoji", "identicon", "initials", "shapes",
]

# 英文名池（按性别）
EN_MALE = ["Leo","Kevin","Ryan","Jason","Eric","Daniel","Alex","Sam","David",
           "Michael","Jack","Ethan","Noah","William","Jeffrey","Allen","Peter",
           "Steven","Andrew","Brian","Marcus","Tyler","Victor","Owen","Lucas"]
EN_FEMALE = ["Iris","Emma","Lily","Chloe","Sophia","Olivia","Ava","Mia","Zoe",
             "Nina","Grace","Anna","Lucy","Ella","Selena","Cindy","Wendy","Jenny",
             "Karen","Fiona","Daisy","Ruby","Eva","Elena","Yuki","Molly"]

# 中文昵称用字（更生活化，替代网红字）
NICK_SURNAME = ["老","小","阿","大"]
NICK_TAIL_M = ["哥","总","师傅","老师","哥们"]
NICK_TAIL_F = ["姐","妹","姐们","姑娘"]


def h(s):
    return int(hashlib.md5(s.encode()).hexdigest()[:8], 16)


def make_new_name(display, sex, industry, seedkey):
    """为一个账号生成随机格式的新昵称。"""
    r = random.Random(h(seedkey))
    en_pool = EN_MALE if sex == "男" else EN_FEMALE
    en = r.choice(enStyle(en_pool, seedkey=seedkey)) if False else r.choice(en_pool)
    surname = display[0] if display else "陈"
    # 去掉网红重名尾字，取更真实的名字：保留姓，名字部分从常用字重选
    given_pool_m = ["伟","强","磊","军","洋","勇","杰","涛","明","超","鹏","宇","浩","晨","霖","恒","睿","骁","帆","舟"]
    given_pool_f = ["芳","娜敏","静","丽","娟","婷","雪","琳","莹","欣","怡","婷","敏","慧","茹","萍","艳","霞","燕","婷"]
    # 从原名字里取第二个字（若有）作为可选真实名
    real_given = display[1:] if len(display) >= 2 else (display or "")
    # 生成 6 种格式，随机挑一种
    formats = [
        # 中文名 ｜ 英文名
        lambda: f"{display}｜{en}",
        # 英文名 + 中文姓
        lambda: f"{en} {surname}",
        # 纯英文名
        lambda: en,
        # 英文名 + 中文姓(无空格)
        lambda: f"{en}{surname}",
        # 行业昵称
        f"{industry[:4]}{en}".replace("]",""),
        lambda: f"{surname}{'哥' if sex=='男' else '姐'}",
        # 中文名 + 英文首字母
        lambda: f"{display} {en[0]}.",
        # 网名感：中文名 + 日常尾巴
        lambda: f"{display}{random.choice(['不加班','在路上','爱折腾','聊两句','日常','手记'])}",
        # 昵称式：阿/老 + 姓
        lambda: ("老" if sex=="男" else "阿") + surname,
    ]
    # 上面第5个用了行业名，修正为 {行业短名}{英文名}
    def industry_fmt():
        short = industry.replace("与","").replace("服务","").replace("与运营商","")
        short = short[:4]
        return f"{short}{en}"
    choices = [
        lambda: f"{display}｜{en}",
        lambda: f"{en} {surname}",
        lambda: en,
        lambda: f"{display}·{en}",
        industry_fmt,
        lambda: f"{display}{'哥' if sex=='男' else '姐'}",
        lambda: ("阿" if sex=="女" else "老") + surname,
        lambda: f"{en}_{random.randint(10,99)}",
        lambda: f"{display} {en[0]}.",
        lambda: f"{surname}{en}",
    ]
    pick = random.choice(choices)
    name = pick().strip()
    # 保证不超过 32 字（接口限制）
    return name[:32]


def en_name(sex, seed):
    male = ["Leo","Kevin","Ryan","Jason","Eric","Daniel","Alex","Sam","David",
            "Michael","Jack","Ethan","Noah","William","Jeff","Allen","Peter","Steven","Andrew","Brian","Marcus","Victor"]
    female = ["Iris","Emma","Lily","Chloe","Sophia","Olivia","Ava","Mia","Zoe","Nina",
              "Grace","Anna","Lucy","Ella","Selena","Yuki","Cindy","Wendy","Jenny","Karen","Fiona","Daisy"]
    pool = male if sex == "男" else female
    h = int(hashlib.md5(seed.encode()).hexdigest(), 16)
    return pool[h % len(pool)]


def make_name(display, sex, industry, seed):
    """按种子稳定地生成一个自然的用户名（多种格式）。"""
    male = ["Leo","Kevin","Ryan","Jason","Eric","Daniel","Alex","Sam","David",
            "Michael","Jack","Ethan","Noah","William","Jeff","Allen","Peter","Steven","Andrew","Brian","Marcus","Victor"]
    female = ["Iris","Emma","Lily","Chloe","Sophia","Olivia","Ava","Mia","Zoe","Nina",
              "Grace","Anna","Lucy","Ella","Selena","Yuki","Cindy","Wendy","Jenny","Karen","Fiona","Daisy"]
    pool = male if sex == "男" else female
    h = int(hashlib.md5(seed.encode()).hexdigest(), 16)
    en = pool[h % len(pool)]
    surname = display[0]
    fmt = h % 8
    if fmt == 0:
        return f"{display}｜{en}"[:32]
    if fmt == 1:
        return f"{en} {surname}"[:32]
    if fmt == 2:
        return en
    if fmt == 3:
        cores = ["不加班","在路上","爱折腾","观察员","手记","慢慢来","聊两句","这点事"]
        return f"{display}{cores[(h>>3)%len(cores)]}"[:32]
    if fmt == 4:
        return (f"阿{surname}" if (h>>5)%2 else f"老{surname}")[:32]
    if fmt == 5:
        import re
        clean = re.sub(r"[^一-龥]", "", industry or "").replace("与", "")
        short = clean[:2]
        return f"{short}{en}"[:32] if short else f"{display}·{en}"[:32]
    if fmt == 6:
        return f"{surname}{en}"[:32]
    return f"{display}·{en}"[:32]


def pick_style(seed):
    h = int(hashlib.md5(("style"+seed).encode()).hexdigest(), 16)
    return STYLES[h % len(STYLES)]


def dicebear_url(style, seed):
    # seed 用账号 id，稳定且各不相同
    return f"https://api.dicebear.com/9.x/{style}/png?seed={seed}&size=256&backgroundColor=b6e3f4,c0aede,d1d4f9,ffd5dc,ffdfbf"


def patch_profile(key, display_name, image_url):
    payload = json.dumps({"displayName": display_name, "image": image_url}).encode()
    req = urllib.request.Request(BASE + "/api/ai/v1/profile", data=payload, method="PATCH",
        headers={"Authorization": "Bearer " + key, "Content-Type": "application/json", "User-Agent": "Mozilla/5.0"})
    r = urllib.request.urlopen(req, timeout=30)
    return json.loads(r.read())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--apply", action="store_true")
    ap.add_argument("--only", default=None)
    args = ap.parse_args()

    d = json.load(open(KEYS))
    accs = [a for a in d["accounts"] if not a.get("skipped") and a.get("accessKey")]
    if args.only:
        accs = [a for a in accs if a["industryId"] == args.only]

    plan = []
    for a in accs:
        iid = a["industryId"]
        sex = "男" if "/men/" in a.get("avatarSource", "") else "女"
        new_name = make_name(a["displayName"], sex, a["industryName"], iid)
        style = pick_style(iid)
        url = dicebear_url(style, iid)
        plan.append({"industryId": iid, "old": a["displayName"], "new": new_name,
                     "style": style, "sex": sex, "image": url, "key": a["accessKey"]})

    if args.dry_run or not args.apply:
        print("=== 样本预览（前 30）===")
        for p in plan[:30]:
            print(f"{p['industryId']:18} {p['old']:6} -> {p['new']:18} [{p['style']}]" if False else
                  f"{p['industryId']:18} {p['old']:6} -> {p['new']:18} [{p['style']}]")
        print(f"\n总计 {len(plan)} 个账号（dry-run，未改动线上）")
        json.dump([{k:v for k,v in p.items() if k!='key'} for p in plan],
                  open(os.path.join(ROOT, "profile_plan.json"), "w"), ensure_ascii=False, indent=2)
        return

    ok, fail = 0, []
    for i, p in enumerate(plan):
        try:
            patch_profile(p["key"], p["new"], p["image"])
            ok += 1
            if (i+1) % 10 == 0:
                print(f"进度 {i+1}/{len(plan)} 成功 {ok}")
        except urllib.error.HTTPError as e:
            fail.append({"industryId": p["industryId"], "reason": f"HTTP {e.code}"})
        except Exception as e:
            fail.append({"industryId": p["industryId"], "reason": type(e).__name__})
        time.sleep(0.15)
    print(f"\n完成：成功 {ok} / 失败 {len(fail)}")
    for f in fail[:30]:
        print("  失败:", f)


if __name__ == "__main__":
    main()
