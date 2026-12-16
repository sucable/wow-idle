# -*- coding: utf-8 -*-
"""把《无限图鉴》四副本资料 / 掉落装备资料压缩后导入 assets/：
  - 首领模型 900x900 → 256x256 webp (assets/battle/bosses/<dg>/NN.webp)
  - 装备图标 56x56 → 40x40 webp (assets/gear/<物品ID>.webp)
    （头像图标 96x96 不导入：战斗界面头像由立绘裁切而来）
用法: python tools/import-dungeon-assets.py
"""
import csv, os, sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = r"C:\Users\Administrator\WorkBuddy\2026-12-11-08-17-06"
P4 = os.path.join(SRC, "无限图鉴_四副本资料")
PD = os.path.join(SRC, "无限图鉴_掉落装备")

DG_MAP = {
    "影牙城堡": "shadowfang", "暴风城监狱": "stormwind", "剃刀高地": "razorfen", "厄运之槌": "diremaul",
    "怒焰裂谷": "ragefire", "死亡矿井": "deadmines", "血色修道院": "scarlet", "祖尔法拉克": "zulfarrak",
    "黑石深渊": "blackrockdepths", "通灵学院": "scholomance", "斯坦索姆": "stratholme", "黑石塔": "blackrock",
}
NEW_DGS = {"shadowfang", "stormwind", "razorfen", "diremaul"}

def save_webp(img, path, size, quality):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    im = img.convert("RGBA") if img.mode in ("RGBA", "LA", "P") else img.convert("RGB")
    im = im.resize((size, size), Image.LANCZOS)
    im.save(path, "WEBP", quality=quality, method=6)

# 1) 四个新副本的首领立绘
boss_rows = list(csv.DictReader(open(os.path.join(P4, "BOSS清单.csv"), encoding="utf-8-sig")))
n_model = 0
for r in boss_rows:
    dg = DG_MAP.get(r["副本名称"])
    if dg not in NEW_DGS:
        continue
    rel = r["模型立绘文件"].strip()
    if not rel:
        print("  (无模型，使用 monster_common):", dg, r["首领顺序"], r["首领名称(中文)"])
        continue
    src = os.path.join(P4, rel)
    idx = int(r["首领顺序"])
    out = os.path.join(ROOT, "assets", "battle", "bosses", dg, "%02d.webp" % idx)
    img = Image.open(src)
    save_webp(img, out, 256, 80)
    n_model += 1
print("boss models:", n_model)

# 2) 装备图标（12 个副本，排除玛拉顿）
icon_map = {}
for p in (os.path.join(P4, "掉落装备清单.csv"), os.path.join(PD, "掉落装备清单.csv")):
    base = os.path.dirname(p)
    for r in csv.DictReader(open(p, encoding="utf-8-sig")):
        dg = DG_MAP.get(r["副本名称"])
        if not dg:
            continue
        if r["物品ID"] in icon_map:
            continue
        icon_map[r["物品ID"]] = os.path.join(base, r["图标文件"])
n_icon = 0
missing = []
for iid, src in icon_map.items():
    if not os.path.exists(src):
        missing.append(iid)
        continue
    out = os.path.join(ROOT, "assets", "gear", iid + ".webp")
    save_webp(Image.open(src), out, 40, 80)
    n_icon += 1
print("gear icons:", n_icon, "missing:", len(missing), missing[:5])
