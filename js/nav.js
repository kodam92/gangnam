// 길 안내: 방위 띠, 다음에 꺾을 곳, 작은 지도와 큰 지도
import { closest, TINT } from './names.js';
const TAU = Math.PI * 2, wrap = a => ((a + Math.PI) % TAU + TAU) % TAU - Math.PI;
const DIR = ['남', '남동', '동', '북동', '북', '북서', '서', '남서']; // yaw 0 = 남쪽(+z), π/2 = 동쪽(+x)
export const heading = yaw => DIR[Math.round(((yaw % TAU) + TAU) % TAU / (Math.PI / 4)) % 8];

// 경로 위 거리 s의 좌표
function at(path, len, s) {
  s = Math.max(0, Math.min(len[len.length - 1], s));
  let lo = 0, hi = len.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (len[m] <= s) lo = m; else hi = m; }
  const t = (s - len[lo]) / (len[hi] - len[lo] || 1), a = path[lo], b = path[hi];
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}
const bearing = (a, b) => Math.atan2(b[0] - a[0], b[1] - a[1]);

// 앞으로 처음 크게 꺾이는 곳. a > 0 이면 왼쪽
export function nextTurn(path, len, s0) {
  const end = len[len.length - 1], bend = s => wrap(bearing(at(path, len, s), at(path, len, s + 12)) - bearing(at(path, len, s - 12), at(path, len, s)));
  for (let s = s0 + 3; s < end - 12; s += 3) {
    if (Math.abs(bend(s)) < .7) continue;
    let best = s, a = bend(s);
    for (let q = s + 3; q <= s + 15 && q < end - 12; q += 3) if (Math.abs(bend(q)) > Math.abs(a)) { a = bend(q); best = q; }
    return { d: best - s0, a, p: at(path, len, best + 25) };
  }
  return { d: end - s0, a: 0, end: true };
}

const metres = d => d >= 1000 ? `${(d / 1000).toFixed(1)} km` : `${Math.max(10, Math.round(d / 10) * 10)} m`;

// 안내판에 쓸 내용: { r: 화살표 각도(오른쪽 +), t: 큰 글자, s: 작은 글자, warn }
export function advise({ P, st, S, marks, road }) {
  const go = `${heading(P.yaw)}쪽으로 가는 중`;
  if (P.under) return { r: 0, t: '지하철역 안', s: '계단으로 올라가면 안내가 이어집니다' };
  if (!st) {
    let m = null, b = 1e9;
    for (const k of marks) { const d = Math.hypot(k[1] - P.x, k[2] - P.z); if (!S.seen.has(k[0]) && d < b) { b = d; m = k; } }
    return m ? { r: -wrap(bearing([P.x, P.z], [m[1], m[2]]) - P.yaw), t: `${m[0]} ${metres(b)}`, s: `가까운 명소 · ${go}` } : { r: 0, t: '명소를 모두 찾았습니다', s: go };
  }
  const path = st.path, len = S.path, near = path[S.pi], off = Math.hypot(near[0] - P.x, near[1] - P.z), s0 = len[S.pi], ahead = at(path, len, s0 + 10);
  const to = wrap(bearing([P.x, P.z], ahead) - P.yaw);
  if (off > 18) return { r: -to, t: '길에서 벗어났습니다', s: `화살표 쪽 ${metres(off)}에 노란 길이 있습니다`, warn: true, big: true };
  if (Math.abs(to) > 1.9) return { r: -to, t: '반대 방향입니다', s: '뒤로 돌아 노란 화살표를 따라가세요', warn: true, big: true };
  const n = nextTurn(path, len, s0);
  if (n.end) return { r: -to, t: `도착까지 ${metres(n.d)}`, s: go };
  const side = n.a > 0 ? '왼쪽' : '오른쪽', nm = road(n.p[0], n.p[1]);
  if (n.d < 14) return { big: true, r: -n.a, t: `${side}으로 도세요`, s: nm ? `${nm} 방면` : go };
  return { big: n.d < 40, r: n.d < 60 ? -n.a : 0, t: n.d < 60 ? `${metres(n.d)} 앞 ${side}` : `${metres(n.d)} 직진`, s: `${n.d < 60 ? '' : `그다음 ${side} · `}${nm && n.d < 60 ? `${nm} 방면 · ` : ''}${go}` };
}

// 길을 따라가려면 어느 쪽으로 얼마나 돌고(t, 왼쪽 +) 얼마나 빨리 가야 하나(f). 길에서 멀면 null
export function follow(P, path, len, i, clear) {
  const n = path[i], v = Math.max(0, P.v); if (Math.hypot(n[0] - P.x, n[1] - P.z) > 14) return null;
  const s = len[i], e = wrap(bearing([P.x, P.z], at(path, len, s + 4 + v * .5)) - P.yaw), far = Math.abs(wrap(bearing(at(path, len, s + 4 + v * .9), at(path, len, s + 9 + v * 1.5)) - P.yaw));
  // 바로 앞이 막혔으면 가장 덜 꺾어도 되는 빈 쪽으로
  const reach = Math.min(3 + v * .5, 9); let go = e, room = 0;
  for (const o of [0, .15, -.15, .3, -.3, .5, -.5, .75, -.75, 1.05, -1.05, 1.4, -1.4]) { const c = clear(P.yaw + e + o, reach) - Math.abs(o) * .4; if (c > room + .3) { room = c; go = e + o; } if (c >= reach - Math.abs(o) * .4) break; }
  const ahead = clear(P.yaw, reach) / reach;
  return { t: Math.max(-1, Math.min(1, go * 2.6)), f: Math.max(.28, Math.min(1, 1.2 - Math.max(Math.abs(go), far * .8) * .75, .25 + ahead)) };
}

// 화면 위쪽 방위 띠. goal은 목표의 yaw
export function compass(cv, yaw, goal) {
  const g = cv.getContext('2d'), w = cv.width, h = cv.height, k = w / 2.6; g.clearRect(0, 0, w, h); g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let i = 0; i < 24; i++) {
    const x = w / 2 - wrap(i * TAU / 24 - yaw) * k; if (x < 14 || x > w - 14) continue;
    g.globalAlpha = Math.min(1, Math.min(x, w - x) / 90);
    if (i % 3) { g.fillStyle = '#f6f3eaaa'; g.fillRect(x - 1, h * .36, 2, h * .28); } else { const n = DIR[i / 3]; g.fillStyle = n === '북' ? '#ff8d7e' : '#f6f3ea'; g.font = `${n.length < 2 ? 800 : 600} ${n.length < 2 ? 30 : 22}px sans-serif`; g.fillText(n, x, h * .5); }
  }
  g.globalAlpha = 1; g.fillStyle = '#f6f3ea'; g.beginPath(); g.moveTo(w / 2 - 8, 0); g.lineTo(w / 2 + 8, 0); g.lineTo(w / 2, 10); g.fill();
  if (goal !== null) { const x = Math.max(12, Math.min(w - 12, w / 2 - wrap(goal - yaw) * k)); g.fillStyle = '#ffd23f'; g.beginPath(); g.moveTo(x - 11, h); g.lineTo(x + 11, h); g.lineTo(x, h - 13); g.fill(); }
}

// 이름을 한두 줄로: 긴 이름은 가운데 가까운 띄어쓰기나 단지 번호 앞에서 나눈다
const split = (t, n) => { if (t.length <= n) return [t]; const m = t.length / 2; let b = 0, d = 99; for (const r of t.matchAll(/ |(?<=[가-힣])(?=\d|아파트$|초등학교$|중학교$|고등학교$)/g)) if (r.index > 1 && Math.abs(r.index - m) < d) { d = Math.abs(r.index - m); b = r.index; } if (!b) b = Math.ceil(m); return [t.slice(0, b).trim(), t.slice(b).trim()]; };

// 지도. big이면 북쪽이 위인 큰 지도(at이 가운데, 반지름 R m), 아니면 진행 방향이 위인 작은 지도
export function drawMap(cv, { P, S, st, info, image, cars, doors = [], W, big, at }) {
  const cw = cv.clientWidth || 200, ch = cv.clientHeight || 200, u = Math.min(devicePixelRatio || 1, 2), w = Math.round(cw * u), h = Math.round(ch * u); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  const g = cv.getContext('2d'), R = big ? at.R : 135, k = (big ? Math.max(w, h) : h) / 2 / R, ox = big ? at.x : P.x, oz = big ? at.z : P.z, cx = w / 2, cy = big ? h / 2 : h * .64, rot = big ? 0 : P.yaw + Math.PI, c = Math.cos(rot), n = Math.sin(rot), f = image.width / W, r = Math.hypot(w, h) / k * .75;
  const xy = (x, z) => { const a = (x - ox) * k, b = (z - oz) * k; return [cx + a * c - b * n, cy + a * n + b * c]; }, seen = ([x, y], m = 0) => x > m && y > m && x < w - m && y < h - m;
  const dot = (x, z, rad, fill) => { const q = xy(x, z); g.fillStyle = fill; g.strokeStyle = '#14181c'; g.lineWidth = 1.5 * u; g.beginPath(); g.arc(q[0], q[1], rad * u, 0, 7); g.fill(); g.stroke(); return q; };
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#2a2f33'; g.fillRect(0, 0, w, h);
  g.save(); g.translate(cx, cy); g.rotate(rot); g.scale(k, k); g.drawImage(image, (ox - r + W / 2) * f, (oz - r + W / 2) * f, 2 * r * f, 2 * r * f, -r, -r, 2 * r, 2 * r); g.restore();
  const near = info.names.filter(o => o.box[0] < ox + r && o.box[2] > ox - r && o.box[1] < oz + r && o.box[3] > oz - r);
  g.lineWidth = 1.2 * u; g.lineJoin = 'round'; for (const o of near) if (o.k === 'a') { g.fillStyle = '#ffa55c38'; g.strokeStyle = '#ffb87db3'; for (const p of o.ps) { g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(...xy(p[i], p[i + 1])); g.closePath(); g.fill(); g.stroke(); } }
  if (st) {
    const line = (a, b, col, t) => { g.strokeStyle = col; g.lineWidth = t * u; g.lineJoin = g.lineCap = 'round'; g.beginPath(); for (let i = a; i < b; i++) g.lineTo(...xy(...st.path[i])); g.stroke(); }, e = st.path.length;
    if (big) line(0, S.pi + 1, '#9a9484', 3);
    const to = big ? e : Math.min(e, S.pi + 110); line(S.pi, to, '#14181c', 7); line(S.pi, to, '#ffd23f', 4.5);
    const q = st.cp[S.cp]; if (q) dot(q[0], q[1], 5.5, '#ffd23f');
    if (big) dot(...st.path[e - 1], 7, '#ff5b45');
  }
  if (!big) for (const d of doors) dot(d.x, d.z, 3, '#35e08a');
  if (!big) { g.fillStyle = '#ff5b45'; for (const v of cars) { const q = xy(v.x, v.z); g.fillRect(q[0] - 2 * u, q[1] - 2 * u, 4 * u, 4 * u); } }
  // 이름: 겹치지 않는 것만, 중요한 것부터
  const used = [], label = (t, x, y, css, col, one) => {
    const px = css * u, L = one ? [t] : split(t, 9); g.font = `800 ${px}px sans-serif`; const a = Math.max(...L.map(t => g.measureText(t).width)) / 2 + 3 * u, b = L.length * px * .58 + 2 * u; if (x - a < -a * .5 || x + a > w + a * .5 || y - b < 0 || y + b > h) return false; x = Math.max(a + 2 * u, Math.min(w - a - 2 * u, x));
    if (used.some(q => Math.abs(q[0] - x) < q[2] + a && Math.abs(q[1] - y) < q[3] + b)) return false;
    used.push([x, y, a, b]); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 3.4 * u; g.strokeStyle = '#14181ce6'; L.forEach((t, i) => { const yy = y + (i - (L.length - 1) / 2) * px * 1.12; g.strokeText(t, x, yy); g.fillStyle = col; g.fillText(t, x, yy); }); return true; };
  const me = xy(P.x, P.z), T = big ? 14 : 13; used.push([me[0], me[1], 13 * u, 15 * u]);
  const a = -Math.PI / 2 + rot, m = Math.min(w, h) / 2 - 13 * u, nq = big ? [w - 24 * u, 26 * u] : [cx + Math.cos(a) * m, h / 2 + Math.sin(a) * m]; used.push([...nq, 12 * u, 12 * u]);
  for (const s of info.stations) { for (const e of s.ex) if (seen(xy(e[0], e[1]))) dot(e[0], e[1], big ? 3 : 4, '#00a84d'); const q = xy(...s.c); label(s.n + '역', q[0], q[1], T + 1, '#8dffb8', 1); }
  for (const o of info.marks) { if (o[0].endsWith('역') || o[0].endsWith('아파트')) continue; const q = xy(o[1], o[2]); if (!seen(q)) continue; if (!st) dot(o[1], o[2], 4.5, S.seen.has(o[0]) ? '#fff' : '#ffd23f'); label(o[0], q[0], q[1] - 14 * u, T, '#ffe58a'); }
  const roads = lim => { for (const t in info.roads) { const l = info.roads[t].map(p => [Math.hypot(p[0] - ox, p[1] - oz), p]).sort((a, b) => a[0] - b[0]); for (const [d, p] of l.slice(0, lim)) if (d < r && label(t, ...xy(...p), T - 1, '#fff', 1)) break; } }; if (!big) roads(2);
  const same = o => o.k === 'b' && info.marks.some(m => m[0].includes(o.n) || o.n.includes(m[0])), pri = { a: 0, s: 1, p: 1, b: 2 }; near.sort((p, q) => pri[p.k] - pri[q.k] || (big ? q.size - p.size : Math.hypot(p.x - P.x, p.z - P.z) - p.size * .4 - Math.hypot(q.x - P.x, q.z - P.z) + q.size * .4));
  let once = !big; for (const o of near) { if (same(o)) continue; if (o.k !== 'a' && !once) { roads(3); once = true; } if (o.size * k < (big ? 16 : 10) * u) continue; for (const t of big ? [0] : [0, .45, .75]) { const e = t ? closest(o, P.x, P.z) : o; if (label(o.n, ...xy(o.x + (e.x - o.x) * t, o.z + (e.z - o.z) * t), o.k === 'a' ? T : T - 1, TINT[o.k])) break; } } if (!once) roads(3);
  g.fillStyle = '#d8402f'; g.beginPath(); g.arc(nq[0], nq[1], 10 * u, 0, 7); g.fill(); g.fillStyle = '#fff'; g.font = `800 ${12 * u}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('북', nq[0], nq[1] + u * .5);
  // 내 위치
  g.save(); g.translate(...me); g.rotate(big ? Math.PI - P.yaw : 0); g.scale(u * .9, u * .9); g.fillStyle = '#2f8bff'; g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -15); g.lineTo(10, 11); g.lineTo(0, 5); g.lineTo(-10, 11); g.closePath(); g.stroke(); g.fill(); g.restore();
}
