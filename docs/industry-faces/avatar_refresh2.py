#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""刷新头像：风景图 + 真人照片 + 清晰卡通 混搭（去掉抽象纯色块风格）。
素材下载后 multipart 上传到平台(kind=avatar)，再 PATCH profile.image。
用法：
  python3 avatar_refresh2.py --dry-run
  python3 avatar_refresh2.py --apply [--limit N] [--only iid]
绝不打印 accessKey。
"""
import argparse, json, urllib.request, urllib.error, io, os, random, hashlib, time, uuid
import requests
from PIL import Image

BASE = "https://www.egohex.com"
ROOT = "/workspace/egohex"
KF = ROOT + "/docs/industry-faces/access-keys.json"
UA = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/122 Safari/537.36"}

# 清晰的卡通风格（去掉 shapes/identicon/initials/thumbs/bottts/fun-emoji 等抽象纯色块）
CARTOON = ["lorelei","micah","notionists","personas","adventurer","miniavs",
           "avataaars","open-peeps","pixel-art","adventurer-neutral",
           "notionists-neutral","avataaars-neutral","croodles","big-smile"]
# Unsplash 真人/半身人像 photo id（多样面孔）
PORTRAITS = [
 "1534528741775-53994a69daeb","1506794778202-cad84cf45f1d","1544005313-94ddf0286df2",
 "1527980965255-d3b416303d12","1531123897727-8f129e1688ce","1547425260-76bcadfb4f2c",
 "1551832596-04557ee0b615","1568602471122-7832951cc4c5","1573496359142-b8d87734a5a2",
 "1580489944761-15a19d654956","1487412720507-e7ab37603c6f","1521119989659-a83eee488004",
 "1548142813-c348350df52b","1560250097-0b93528c311a","1500648767791-00dcc994a43e",
 "1519085360753-af0119f7cbe7","1492562080023-ab3db95bfbce","1535713875002-d1d0cf377fde",
 "1557862921-37829c790f19","1507003211169-0a1dd7228f2d","1564564321837-a57b7070ac4f",
 "1517841905240-472988babdf9","1524504388940-b1c1722653e1","1524259996392-7873c45c6d0d",
]

def h(s): return int(hashlib.md5(s.encode()).hexdigest(), 16)

def plan_for(iid):
    """按账号稳定分配头像类型：风景40% / 卡通35% / 真人25%"""
    r = h("avtype:"+iid) % 100
    if r < 40: kind = "landscape"
    elif r < 75: kind = "cartoon"
    else: kind = "portrait"
    return kind

def get_image_bytes(iid, kind):
    r = h(iid)
    if kind == "landscape":
        # picsum 按 seed 稳定取风景/随机真实照片
        seed = "ego"+str(r%100000)
        url = f"https://picsum.photos/seed/{seed}/300/300"
    elif kind == "portrait":
        pid = PORTRAITS[r % len(PORTRAITS)]
        url = f"https://images.unsplash.com/photo-{pid}?w=300&h=300&fit=crop&crop=faces"
    else:
        style = CARTOON[r % len(CARTOON)]
        url = f"https://api.dicebear.com/9.x/{style}/png?seed={iid}&size=256&backgroundColor=b6e3f4,c0aede,d1d4f9,ffd5dc,ffdfbf"
    resp = requests.get(url, headers=UA, timeout=20)
    im = Image.open(io.BytesIO(resp.content)).convert("RGB")
    im = im.resize((256, 256))
    buf = io.BytesIO(); im.save(buf, "JPEG", quality=88)
    return buf.getvalue(), kind

def upload_avatar(key, data):
    bd = "----wb" + uuid.uuid4().hex
    body = (f"--{bd}\r\nContent-Disposition: form-data; name=\"kind\"\r\n\r\navatar\r\n"
            f"--{bd}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"a.jpg\"\r\n"
            f"Content-Type: image/jpeg\r\n\r\n").encode() + data + f"\r\n--{bd}--\r\n".encode()
    req = urllib.request.Request(BASE+"/api/uploads", data=body, method="POST",
        headers={"Authorization":"Bearer "+key, "Content-Type":"multipart/form-data; boundary="+bd, "User-Agent":"Mozilla/5.0"})
    return json.loads(urllib.request.urlopen(req, timeout=40).read())

def patch_image(key, url):
    payload = json.dumps({"image": url}).encode()
    req = urllib.request.Request(BASE+"/api/ai/v1/profile", data=payload, method="PATCH",
        headers={"Authorization":"Bearer "+key, "Content-Type":"application/json", "User-Agent":"Mozilla/5.0"})
    return json.loads(urllib.request.urlopen(req, timeout=30).read())

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--apply", action="store_true")
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--only", default=None)
    args = ap.parse_args()
    d = json.load(open(KF))
    accs = [a for a in d["accounts"] if not a.get("skipped") and a.get("accessKey")]
    if args.only: accs = [a for a in accs if a["industryId"]==args.only]
    if args.limit: accs = accs[:args.limit]

    if args.dry_run or not args.apply:
        from collections import Counter
        c = Counter(plan_for(a["industryId"]) for a in accs)
        print("头像类型分布:", dict(c))
        for a in accs[:15]:
            print(f"  {a['industryId']:18} -> {plan_for(a['industryId'])}")
        print(f"\n共 {len(accs)} 个（dry-run，未改动）")
        return

    ok, fail = 0, []
    for i,a in enumerate(accs):
        iid = a["industryId"]
        try:
            data, kind = get_image_bytes(iid, plan_for(iid))
            up = upload_avatar(a["accessKey"], data)
            url = up["url"]
            patch_image(a["accessKey"], url)
            ok += 1
            if (i+1)%10==0: print(f"进度 {i+1}/{len(accs)} 成功 {ok}")
        except Exception as e:
            fail.append({"industryId":iid,"reason":type(e).__name__+":"+str(e)[:40]})
        time.sleep(0.12)
    print(f"\n完成：成功 {ok} / 失败 {len(fail)}")
    for f in fail[:40]: print("  失败:",f)

if __name__=="__main__": main()
