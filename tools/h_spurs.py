# 스토리 길에서 갔다가 그대로 되돌아오는 곁가지를 잘라 내고 확인 지점을 다시 놓는다 (f_paths.py 다음에 실행)
import json, math, sys
F = sys.argv[1] if len(sys.argv) > 1 else 'data/world.json'
w = json.load(open(F)); D = lambda a, b: math.dist(a[:2], b[:2])
KEEP = [(s['c'], 60) for s in w['stations'] if s['n'] == '신논현']  # 3장은 신논현역까지 올라갔다 오는 길
def cum(p):
    L = [0]
    for a, b in zip(p, p[1:]): L.append(L[-1] + D(a, b))
    return L
for c, s in enumerate(w['stages']):
    p = s['path']; L = cum(p); out = []; i = 0; cut = 0
    while i < len(p):
        out.append(p[i]); J = [j for j in range(i + 6, min(len(p), i + 170)) if D(p[i], p[j]) < 3.5 and L[j] - L[i] > 40]
        if J:
            j = J[-1]; m = max(p[i:j], key=lambda q: D(q, p[i]))
            if D(m, p[i]) > 20 and not any(D(m, k) < r for k, r in KEEP):
                print(c, 'cut', round(L[j] - L[i]), p[i], m); cut += 1; i = j; continue
        i += 1
    if not cut: continue
    L = cum(out); n = max(1, round(L[-1] / 105)); cp = []
    for k in range(1, n + 1):
        t = L[-1] * k / n; cp.append(out[min(range(len(L)), key=lambda q: abs(L[q] - t))])
    s.update(path=out, cp=cp, len=round(L[-1], 1)); print(c, 'len', s['len'], 'cp', len(cp))
json.dump(w, open(F, 'w'), ensure_ascii=False, separators=(',', ':'))
