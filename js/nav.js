// 길 안내: 방위 띠, 다음에 꺾을 곳, 작은 지도와 큰 지도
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

// 지도. big이면 북쪽이 위인 큰 지도, 아니면 진행 방향이 위인 작은 지도
export function drawMap(cv, { P, S, st, info, image, cars, W, big }) {
  const small = innerWidth < 700, s = big ? small ? 680 : 1100 : 400; if (cv.width !== s) cv.width = cv.height = s;
  const g = cv.getContext('2d'), R = big ? small ? 480 : 650 : 150, k = s / 2 / R, cy = big ? s / 2 : s * .66, rot = big ? 0 : P.yaw + Math.PI, c = Math.cos(rot), n = Math.sin(rot), f = image.width / W, r = R * 1.9;
  const xy = (x, z) => { const a = (x - P.x) * k, b = (z - P.z) * k; return [s / 2 + a * c - b * n, cy + a * n + b * c]; };
  const seen = ([x, y], m = 0) => big ? x > m && y > m && x < s - m && y < s - m : Math.hypot(x - s / 2, y - s / 2) < s / 2 - m;
  const dot = (x, z, rad, fill) => { const q = xy(x, z); g.fillStyle = fill; g.strokeStyle = '#14181c'; g.lineWidth = 3; g.beginPath(); g.arc(q[0], q[1], rad, 0, 7); g.fill(); g.stroke(); return q; };
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#2a2f33'; g.fillRect(0, 0, s, s);
  g.save(); g.translate(s / 2, cy); g.rotate(rot); g.scale(k, k); g.drawImage(image, (P.x - r + W / 2) * f, (P.z - r + W / 2) * f, 2 * r * f, 2 * r * f, -r, -r, 2 * r, 2 * r); g.restore();
  if (st) {
    const line = (a, b, col, w) => { g.strokeStyle = col; g.lineWidth = w; g.lineJoin = g.lineCap = 'round'; g.beginPath(); for (let i = a; i < b; i++) g.lineTo(...xy(...st.path[i])); g.stroke(); }, e = st.path.length;
    if (big) line(0, S.pi + 1, '#9a9484', 6);
    const to = big ? e : Math.min(e, S.pi + 110); line(S.pi, to, '#14181c', big ? 13 : 16); line(S.pi, to, '#ffd23f', big ? 8 : 10);
    const q = st.cp[S.cp]; if (q) dot(q[0], q[1], 12, '#ffd23f');
    if (big) dot(...st.path[e - 1], 13, '#ff5b45');
  }
  if (!big) { g.fillStyle = '#ff5b45'; for (const v of cars) { const q = xy(v.x, v.z); g.fillRect(q[0] - 4, q[1] - 4, 8, 8); } }
  // 이름: 겹치지 않는 것만 쓴다
  const used = [], label = (t, x, y, px, col) => { g.font = `800 ${px}px sans-serif`; const w = g.measureText(t).width / 2 + 5, h = px * .75; if (!seen([x - w, y], 6) || !seen([x + w, y], 6) || used.some(u => Math.abs(u[0] - x) < u[2] + w && Math.abs(u[1] - y) < u[3] + h)) return; used.push([x, y, w, h]); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 6; g.strokeStyle = '#14181cd9'; g.strokeText(t, x, y); g.fillStyle = col; g.fillText(t, x, y); };
  used.push([s / 2, cy, 20, 24]);
  for (const a of info.stations) { for (const e of a.ex) if (seen(xy(e[0], e[1]), 8)) dot(e[0], e[1], big ? 5 : 8, '#00a84d'); const q = xy(...a.c); label(a.n + '역', q[0], q[1], big ? 25 : 27, '#8dffb8'); }
  for (const m of info.marks) { if (m[0].endsWith('역')) continue; const q = xy(m[1], m[2]); if (!seen(q, 14)) continue; if (!st) dot(m[1], m[2], 9, S.seen.has(m[0]) ? '#fff' : '#ffd23f'); label(m[0], q[0], q[1] - 24, big ? 21 : 22, '#ffe58a'); }
  for (const t in info.roads) { const l = info.roads[t].map(p => [Math.hypot(p[0] - P.x, p[1] - P.z), p]).sort((a, b) => a[0] - b[0]); for (const [d, p] of l.slice(0, big ? 3 : 2)) if (d < R * 1.5) { const q = xy(...p), b = used.length; label(t, q[0], q[1], big ? 21 : 24, '#fff'); if (used.length > b) break; } }
  // 북쪽 표시
  const a = -Math.PI / 2 + rot, m = s / 2 - 22, q = big ? [s - 40, 44] : [s / 2 + Math.cos(a) * m, s / 2 + Math.sin(a) * m]; g.fillStyle = '#d8402f'; g.beginPath(); g.arc(q[0], q[1], 19, 0, 7); g.fill(); g.fillStyle = '#fff'; g.font = '800 23px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('북', q[0], q[1] + 1);
  // 내 위치
  g.save(); g.translate(s / 2, cy); g.rotate(big ? Math.PI - P.yaw : 0); g.scale(big ? 1.4 : 1.5, big ? 1.4 : 1.5); g.fillStyle = '#2f8bff'; g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -15); g.lineTo(10, 11); g.lineTo(0, 5); g.lineTo(-10, 11); g.closePath(); g.fill(); g.stroke(); g.restore();
}
