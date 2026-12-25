// 바닥·벽 재질 그림을 계산으로 만든다. 층마다 색(RGB)+높이(A), 법선(RG)+거칠기(B)
export const LAYERS = ['asphalt', 'walk', 'alley', 'lot', 'plaza', 'grass', 'soil', 'rubber', 'dirt', 'sand', 'brick', 'granite', 'tile', 'stucco', 'tactile', 'wood', 'floor', 'marble'];
const h2 = (x, y, s) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
// 반복되는 잡음
const noise = (N, cells, seed) => { const o = new Float32Array(N * N), L = new Float32Array(cells * cells); for (let i = 0; i < L.length; i++) L[i] = h2(i % cells, i / cells | 0, seed); const k = cells / N;
  for (let y = 0; y < N; y++) { const v = y * k, j = v | 0, b0 = v - j, b = b0 * b0 * (3 - 2 * b0), j1 = (j + 1) % cells; for (let x = 0; x < N; x++) { const u = x * k, i = u | 0, a0 = u - i, a = a0 * a0 * (3 - 2 * a0), i1 = (i + 1) % cells, p = L[j * cells + i], q = L[j * cells + i1], r = L[j1 * cells + i], s = L[j1 * cells + i1]; o[y * N + x] = (p + (q - p) * a) * (1 - b) + (r + (s - r) * a) * b; } } return o; };
const cl = v => v < 0 ? 0 : v > 1 ? 1 : v, sm = (a, b, x) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); };
export function build(N) {
  const A = new Uint8Array(N * N * 4 * LAYERS.length), B = new Uint8Array(A.length), hgt = new Float32Array(N * N), rough = new Float32Array(N * N), col = new Float32Array(N * N * 3);
  const n4 = noise(N, 4, 1), n8 = noise(N, 8, 2), n16 = noise(N, 16, 3), n64 = noise(N, 64, 5), nf = noise(N, N / 2, 7), nff = noise(N, N, 8), n32 = noise(N, 32, 9);
  const brk = (u, v, w, h, m, off) => { const r = Math.floor(v / h), uu = u + (off ? (r % 2) * w * .5 : 0), c = Math.floor(uu / w), a = uu - c * w, b = v - r * h; return [c, r, Math.min(a, w - a, b, h - b) / m]; }; // 칸 번호, 줄눈까지 거리
  const F = {
    asphalt: (x, y, i) => { const g = nff[i], a = .305 + (nf[i] - .5) * .10 + (g > .86 ? .12 : 0) + (n8[i] - .5) * .04 + (n4[i] - .5) * .04, cr = 1; return [a * cr, a * cr, a * 1.03 * cr, .5 + (nf[i] - .5) * .6 + g * .3, .92]; },
    alley: (x, y, i) => { const p = n4[i] > .62 ? .045 : 0, a = .36 - p + (nf[i] - .5) * .09 + (n16[i] - .5) * .05, cr = 1, e = 1; return [a * cr * e, a * cr * e * .995, a * cr * e * .98, .5 + (nf[i] - .5) * .5 + nff[i] * .2 - (cr < 1 ? .4 : 0), .93]; },
    walk: (x, y, i) => { const [c, r, d] = brk(x * 2, y * 2, .2, .1, .005, 1), k = h2(c % 10, r % 20, 11), m = sm(0, 1, d), t = k < .16 ? 0 : k < .55 ? 1 : 2, b = [[.55, .52, .49], [.60, .585, .56], [.635, .62, .595]][t], j = .9 + h2(c % 10, r % 20, 12) * .14 + (nf[i] - .5) * .10 + (n8[i] - .5) * .08; return [b[0] * j * (.55 + .45 * m), b[1] * j * (.55 + .45 * m), b[2] * j * (.55 + .45 * m), m * .75 + nf[i] * .12 + h2(c % 10, r % 20, 13) * .12, .84]; },
    lot: (x, y, i) => { const [, , d] = brk(x * 3, y * 3, 1.5, 1.5, .012, 0), m = sm(.2, 1, d), a = .56 + (nf[i] - .5) * .07 + (n8[i] - .5) * .10 + (n32[i] - .5) * .05, st = n4[i] > .66 ? .93 : 1; return [a * st * (.7 + .3 * m), a * .985 * st * (.7 + .3 * m), a * .95 * st * (.7 + .3 * m), m * .6 + nf[i] * .25, .9]; },
    plaza: (x, y, i) => { const [c, r, d] = brk(x * 3, y * 3, .6, .3, .004, 1), m = sm(0, 1, d), k = h2(c % 5, r % 10, 31), a = .55 + k * .16 + (nff[i] - .5) * .16 + (nf[i] - .5) * .06; return [a * (.6 + .4 * m), a * .98 * (.6 + .4 * m), a * .96 * (.6 + .4 * m), m * .8, .62]; },
    grass: (x, y, i) => { const b = nff[i] * .5 + nf[i] * .5, a = .5 + (n8[i] - .5) * .5 + (n32[i] - .5) * .5; return [.20 + .14 * a + .10 * b, .25 + .13 * a + .13 * b, .11 + .06 * b, b, .95]; },
    soil: (x, y, i) => { const b = nf[i], l = n64[i] > .62 ? 1 : 0, k = nff[i]; return l ? [.34 + k * .16, .24 + k * .09, .11, .5 + b * .5, .95] : [.17 + b * .10, .14 + b * .09, .08 + b * .05, b * .5, .97]; },
    rubber: (x, y, i) => { const k = nff[i]; return k > .8 ? [.62, .42, .3, .6, .95] : [.52 + k * .1, .24 + k * .07, .17 + k * .05, .5, .95]; },
    dirt: (x, y, i) => { const a = .44 + (nf[i] - .5) * .14 + (n16[i] - .5) * .12 + (nff[i] > .9 ? .12 : 0); return [a * 1.08, a * .92, a * .72, nf[i] * .6 + n16[i] * .3, .96]; },
    sand: (x, y, i) => { const a = .66 + (nff[i] - .5) * .12 + (n16[i] - .5) * .10; return [a, a * .9, a * .7, nf[i], .97]; },
    brick: (x, y, i) => { const [c, r, d] = brk(x * 1.6, y * 1.6, .2, .0667, .0055, 1), m = sm(.35, 1, d), k = .78 + h2(c % 8, r % 24, 41) * .36 + (nf[i] - .5) * .16; return m > .5 ? [k * .9, k * .9, k * .9, .75 + nf[i] * .15, .9] : [.86, .84, .80, .2, .95]; },
    granite: (x, y, i) => { const [c, r, d] = brk(x * 2.4, y * 2.4, 1.2, .6, .006, 0), m = sm(0, 1, d), k = .86 + h2(c % 2, r % 4, 51) * .10 + (nff[i] - .5) * .20 + (nf[i] - .5) * .06; return [k * (.5 + .5 * m), k * (.5 + .5 * m), k * (.5 + .5 * m), m * .9, .55]; },
    tile: (x, y, i) => { const [c, r, d] = brk(x * 1.2, y * 1.2, .2, .1, .004, 0), m = sm(.2, 1, d), k = .88 + h2(c % 6, r % 12, 61) * .14; return [k * (.72 + .28 * m), k * (.72 + .28 * m), k * (.72 + .28 * m), m, .4]; },
    stucco: (x, y, i) => { const a = .92 + (nf[i] - .5) * .08 + (n16[i] - .5) * .06 + (n8[i] - .5) * .04; return [a, a, a * .99, nf[i] * .7 + n64[i] * .3, .93]; },
    tactile: (x, y, i) => { const u = (x * 6) % 1 - .5, v = (y * 6) % 1 - .5, d = Math.hypot(u, v), e = Math.min(x, 1 - x, y, 1 - y), m = sm(.32, .22, d), j = sm(.004, .012, e), a = (.86 + m * .08 + (nf[i] - .5) * .12) * (.6 + .4 * j); return [a * .94, a * .68, a * .12, j * .4 + m * .6, .8]; },
    wood: (x, y, i) => { const r = Math.floor(y * 8), o = h2(r, 0, 71), u = (x + o) % 1, e = Math.min(y * 8 % 1, 1 - y * 8 % 1), g = Math.sin((n8[i] * 5 + y * 60 + n32[(((y * N) | 0) * N + ((x * N / 6) | 0))] * 6)) * .5 + .5, a = .8 + o * .25 + g * .10, m = sm(0, .05, e) * sm(0, .004, Math.min(u, 1 - u)); return [.58 * a * (.5 + .5 * m), .40 * a * (.5 + .5 * m), .25 * a * (.5 + .5 * m), m, .5]; },
    floor: (x, y, i) => { const [c, r, d] = brk(x * 1.2, y * 1.2, .6, .6, .004, 0), m = sm(.2, 1, d), k = .90 + h2(c % 2, r % 2, 81) * .06 + (n16[i] - .5) * .04 + (nff[i] - .5) * .04; return [k * (.75 + .25 * m), k * (.75 + .25 * m), k * (.74 + .24 * m), m, .28]; },
    marble: (x, y, i) => { const v = Math.abs(n8[i] - .5 + (n32[i] - .5) * .25), w = sm(.03, 0, v), k = .92 - w * .22 + (n16[i] - .5) * .04; return [k, k * .99, k * .97, .5, .16]; }
  };
  LAYERS.forEach((name, L) => { const f = F[name], k = { asphalt: 1.3, alley: .9, walk: 2.6, lot: 1.4, plaza: 1.6, grass: 3, soil: 3, brick: 2.4, granite: 1.6, tile: 1.2, stucco: 1.1, tactile: 5, wood: 1, floor: .5, marble: 0 }[name] ?? 2, o = L * N * N * 4;
    for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) { const c = f((x + .5) / N, (y + .5) / N, i); col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2]; hgt[i] = c[3]; rough[i] = c[4]; }
    for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) { const xm = y * N + (x + N - 1) % N, xp = y * N + (x + 1) % N, ym = ((y + N - 1) % N) * N + x, yp = ((y + 1) % N) * N + x, dx = (hgt[xm] - hgt[xp]) * k, dy = (hgt[ym] - hgt[yp]) * k, l = 1 / Math.hypot(dx, dy, 1), q = o + i * 4;
      for (let c = 0; c < 3; c++) A[q + c] = cl(col[i * 3 + c]) * 255; A[q + 3] = cl(hgt[i]) * 255; B[q] = (dx * l * .5 + .5) * 255; B[q + 1] = (dy * l * .5 + .5) * 255; B[q + 2] = rough[i] * 255; B[q + 3] = 255; } });
  return { A, B, N, n: LAYERS.length };
}
