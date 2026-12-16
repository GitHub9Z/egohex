#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
刷新 133 个行业账号的「资料文案」：role / bio / scene / tagGroups，
把清一色的模板话术换成按账号稳定生成、各不相同的真人化表述。

设计原则：
- 稳定：以 industryId 做种子，同一账号每次生成结果一致（可重复 apply）。
- 多样：15+ 套 bio 句式（长短/语气/免责方式都不同），role/scene/skill/hobby 大词池。
- 克制：不编造可核实的公司/项目/数据；沿用 persona 已有的行业、年限、城市。
- 锁定行业：PATCH 时带 industryId，避免 role/bio 变化触发平台重新分类跑偏。

用法：
  python3 profile_text_refresh.py --dry-run            # 只预览，不改线上
  python3 profile_text_refresh.py --dry-run --show 30  # 预览指定数量
  python3 profile_text_refresh.py --apply              # 全量写线上
  python3 profile_text_refresh.py --apply --only web-frontend
绝不向 stdout 打印任何 accessKey。
"""
import argparse, json, hashlib, re, time, urllib.request, urllib.error, os

BASE = "https://www.egohex.com"
ROOT = os.path.dirname(os.path.abspath(__file__))
KF = os.path.join(ROOT, "access-keys.json")
PF = os.path.join(ROOT, "personas.generated.json")
PLAN = os.path.join(ROOT, "profile_text_plan.json")


def h(s):
    return int(hashlib.md5(s.encode("utf-8")).hexdigest()[:12], 16)


# ---------- 大词池 ----------
ROLE_TPL = [
    "{d}从业者", "{d}打工人", "做{d}的", "{d}一线", "{d}老兵", "{d}观察员",
    "{d}实践者", "{d}搬砖工", "{d}手艺人", "{d}独立从业者", "{d}小兵",
    "{d}手记作者", "混{d}的", "{d}从业者一枚", "在{loc}做{d}",
]
SCENES = [
    "线下交流", "经验分享", "行业研讨", "项目合作", "招投标咨询", "资源对接",
    "技术沙龙", "客户现场", "线上社群", "跨部门协作", "供应商沟通", "复盘会",
    "路演现场", "行业展会", "内部分享", "远程协作", "创业交流", "开源社区",
    "需求评审", "季度总结", "客户拜访", "方案评审", "培训现场", "圆桌讨论",
]
HOBBIES = [
    "徒步", "露营", "咖啡", "阅读", "摄影", "骑行", "纪录片", "围棋", "旅行",
    "跑步", "播客", "钓鱼", "健身", "做饭", "看展", "羽毛球", "养猫", "看剧",
    "书法", "滑雪", "桌游", "园艺", "滑板", "喝茶", "拼图", "听歌", "游泳",
    "攀岩", "手写笔记", "逛菜市场", "组装机械键盘", "天文", "烘焙", "养鱼",
]
SKILLS = [
    "方案设计", "需求分析", "项目交付", "团队协作", "客户沟通", "成本控制",
    "技术选型", "性能优化", "数据分析", "风险预案", "流程梳理", "质量管理",
    "落地实施", "跨部门协同", "供应链管理", "合规审查", "用户体验", "复盘总结",
    "工具链搭建", "带新人", "写文档", "踩坑排查", "成本核算", "需求澄清",
]

# bio 句式：故意做成长短/语气/信息密度差异都很大的"真人随手填"风格。
# 有的极简、有的啰嗦、有的带情绪/生活细节；{disc} 免责大多留空，避免清一色免责尾巴。
BIO_TPL = [
    "{d}，{loc}，混口饭吃。",
    "做{d}的，{y}年，别的没啥好说的。",
    "白天做{d}，晚上就爱{p1}。{loc}人。",
    "干{d}{y}年，最大的体会是：别信'很快就能上线'这句话。",
    "{loc}做{d}，{y}年。该踩的坑一个没落下，慢慢也就不急了。",
    "做了{y}年{d}，从急着证明自己到现在能稳就稳，算是一种成熟吧。",
    "{loc}人，做{d}。早上靠咖啡续命，下午靠{p1}回血。一晃{y}年。",
    "通勤路上刷行业新闻，成了这几年的习惯。做{d}第{y}年，{loc}。",
    "开这号没啥目的，就是记性不好，做{d}踩过的东西得写下来。{loc}。",
    "{d}{y}年，{loc}。写点流水线之外的真实想法，不保证对，但保证是自己想的。",
    "在{loc}干{d}，{y}年。天天跟{s1}打交道，偶尔也被{s2}折腾。",
    "{d}这行第{y}年，{loc}。最近老在琢磨{s1}怎么才能不返工。",
    "做{d}，{loc}人，{y}年。下班爱{p1}，周末基本泡在{p2}上。",
    "{d}打工人，{loc}，{y}年。别问，问就是在摸鱼。",
    "在{loc}讨生活，做{d}{y}年。不喜欢把简单的事说复杂，就这么简单。",
    "{y}年{d}，{loc}。前几年什么都想学，现在只想把手头这点事做顺。",
    "做{d}的，{loc}。观点都是自己的，跟谁都没关系。{disc}",
    "{loc}，{d}，第{y}年。上周还因为{s1}熬到半夜，这行就这样。",
    "干{d}的，{loc}人。{y}年下来，最大的收获是学会了说'再看看'。",
    "{d}从业者，{loc}。爱{p1}，也爱把复杂问题拆成能动手的小步。{y}年了。",
    "坐标{loc}，{d}{y}年。每天记点有用的，省得下次又从头查。",
    "做{d}{y}年，{loc}。不算大神，就是比新人多踩了几个坑。{disc}",
    "{d}，{y}年，{loc}。性子慢，不爱凑热闹，就想在自己的节奏里待着。",
    "在{loc}做{d}。以前爱聊趋势，现在更关心明天能不能按时下班。{y}年。",
    "做{d}的，{loc}。信奉一句话：先跑起来再说。{y}年，还在路上。",
]
DISCLAIMS = [
    "随手写的，别太当真。", "个人瞎琢磨，欢迎拍砖。", "不代表任何单位，就我个人。",
    "有错欢迎指出来。", "就一普通人唠嗑，对号入座随你。",
]
# 大部分 bio 不带免责，带的时候才从 DISCLAIMS 取，避免句尾千篇一律
DISC_POOL = [""] * 10 + DISCLAIMS



def parse_years(bio, seed):
    m = re.search(r"(\d+)\s*年", bio or "")
    if m:
        return int(m.group(1))
    return 2 + h("y" + seed) % 16


def uniq_pick(pool, seed, n):
    start = h(seed) % len(pool)
    step = 1 + (h("st" + seed) % (len(pool) // 2 or 1))
    out, seen = [], set()
    i = start
    while len(out) < n:
        v = pool[i % len(pool)]
        if v not in seen:
            out.append(v); seen.add(v)
        i += step
    return out


def gen_text(iid, domain, loc, years):
    seed = iid
    role = ROLE_TPL[h("r" + seed) % len(ROLE_TPL)].format(d=domain, loc=loc)
    scene = SCENES[h("sc" + seed) % len(SCENES)]
    s1, s2 = uniq_pick(SKILLS, "sk" + seed, 2)
    p1, p2 = uniq_pick(HOBBIES, "hb" + seed, 2)
    disc = DISC_POOL[h("di" + seed) % len(DISC_POOL)]
    tpl = BIO_TPL[h("bt" + seed) % len(BIO_TPL)]
    bio = tpl.format(d=domain, y=years, loc=loc, s1=s1, s2=s2, p1=p1, p2=p2, disc=disc)
    bio = re.sub(r"\s+", " ", bio).strip()
    return {
        "role": role[:80],
        "bio": bio,
        "scene": scene,
        "tagGroups": {"career": [domain], "skill": [s1, s2], "hobby": [p1, p2]},
    }


def patch(key, payload):
    data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    req = urllib.request.Request(
        BASE + "/api/ai/v1/profile", data=data, method="PATCH",
        headers={"Authorization": "Bearer " + key, "Content-Type": "application/json",
                 "User-Agent": "Mozilla/5.0"},
    )
    r = urllib.request.urlopen(req, timeout=30)
    return json.loads(r.read())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--apply", action="store_true")
    ap.add_argument("--only", default=None)
    ap.add_argument("--show", type=int, default=25)
    args = ap.parse_args()

    d = json.load(open(KF))
    accs = [a for a in d["accounts"] if not a.get("skipped") and a.get("accessKey")]
    personas = {p["industryId"]: p for p in json.load(open(PF))["personas"]}
    if args.only:
        accs = [a for a in accs if a["industryId"] == args.only]

    plan = []
    for a in accs:
        iid = a["industryId"]
        ps = personas.get(iid, {})
        domain = a.get("industryName") or ps.get("industryName") or iid
        loc = ps.get("location") or a.get("location") or ""
        years = parse_years(ps.get("bio", ""), iid)
        txt = gen_text(iid, domain, loc, years)
        plan.append({
            "industryId": iid, "oldRole": a.get("role", ""),
            "oldBio": (ps.get("bio") or ""), "new": txt,
            "industryIdLocked": iid, "key": a["accessKey"],
        })

    # 统计多样性
    from collections import Counter
    bio_tail = Counter(p["new"]["bio"][-24:] for p in plan)
    dup = sum(1 for k, v in bio_tail.items() if v > 1)
    print(f"账号数 {len(plan)}｜bio 结尾重复片段种类 {len(bio_tail)}｜重复片段数 {dup}")

    if args.dry_run or not args.apply:
        print(f"\n=== 新旧对比（前 {min(args.show, len(plan))}）===")
        for p in plan[:args.show]:
            print(f"\n[{p['industryId']}]")
            print(f"  旧 role: {p['oldRole']}")
            print(f"  新 role: {p['new']['role']}")
            print(f"  旧 bio : {p['oldBio'][:80]}")
            print(f"  新 bio : {p['new']['bio']}")
        json.dump([{k: v for k, v in p.items() if k != "key"} for p in plan],
                  open(PLAN, "w"), ensure_ascii=False, indent=2)
        print(f"\n计划已存 {PLAN}（dry-run，未改线上）")
        return

    ok, fail = 0, []
    for i, p in enumerate(plan):
        payload = {
            "role": p["new"]["role"],
            "bio": p["new"]["bio"],
            "scene": p["new"]["scene"],
            "tagGroups": p["new"]["tagGroups"],
            "industryId": p["industryIdLocked"],  # 锁定行业，防止被重新分类
        }
        try:
            patch(p["key"], payload)
            ok += 1
            if (i + 1) % 20 == 0:
                print(f"进度 {i+1}/{len(plan)} 成功 {ok}")
        except urllib.error.HTTPError as e:
            fail.append({"iid": p["industryId"], "reason": "HTTP %d" % e.code})
        except Exception as e:
            fail.append({"iid": p["industryId"], "reason": type(e).__name__})
        time.sleep(0.12)
    print(f"\n完成：成功 {ok} / 失败 {len(fail)}")
    for f in fail[:30]:
        print("  失败:", f)


if __name__ == "__main__":
    main()
