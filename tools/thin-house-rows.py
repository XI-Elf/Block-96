#!/usr/bin/env python3
"""Remove the middle private house of every run of three or more side-by-side houses in world15.json.
A house B is removed when it has a live house neighbour on each side along its own long axis (same angle +-8 deg,
roughly collinear, gap <= 6 m) and neither neighbour was removed already (so a row of 5 keeps 1, 3, 5).
Usage: python3 tools/thin-house-rows.py [--write]   (prints the removed building indices and old->new id map to tools/thin-house-rows.out.json)"""
import json, math, sys
GAP = 6.0
path = 'world15.json'
w = json.load(open(path)); B = w['buildings']
angd = lambda a, b: min(abs(a - b) % 180, 180 - abs(a - b) % 180)
houses = [i for i, b in enumerate(B) if b[5] == 'house']
cell = {}
for i in houses: cell.setdefault((int(B[i][0] // 40), int(B[i][1] // 40)), []).append(i)
def near(i):
    cx, cy = int(B[i][0] // 40), int(B[i][1] // 40)
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for j in cell.get((cx + dx, cy + dy), []):
                if j != i: yield j
def sides(i):
    b = B[i]; a = math.radians(b[6]); ux, uy = math.cos(a), math.sin(a); vx, vy = -uy, ux; L = R = None
    for j in near(i):
        o = B[j]
        if angd(o[6], b[6]) > 8: continue
        dx, dy = o[0] - b[0], o[1] - b[1]; u = dx * ux + dy * uy; v = dx * vx + dy * vy
        gap = abs(u) - (b[2] + o[2]) / 2
        if abs(v) > max(b[3], o[3]) * 0.45 or gap > GAP or gap < -1: continue
        if u > 0:
            if R is None or abs(u) < abs(R[1]): R = (j, u)
        elif L is None or abs(u) < abs(L[1]): L = (j, u)
    return L, R
removed = set()
for i in houses:
    L, R = sides(i)
    if L and R and L[0] not in removed and R[0] not in removed: removed.add(i)
newid = {}; k = 0
for i in range(len(B)):
    if i not in removed: newid[i] = k; k += 1
print(len(removed), 'houses removed of', len(houses))
out = [{'id': i, 'x': round(B[i][0], 1), 'y': round(B[i][1], 1)} for i in sorted(removed)]
json.dump({'removed': out, 'newId': newid}, open('tools/thin-house-rows.out.json', 'w'))
if '--write' in sys.argv:
    w['buildings'] = [b for i, b in enumerate(B) if i not in removed]
    open(path, 'w').write(json.dumps(w, separators=(',', ':'), ensure_ascii=False))
