// 漁港の猫。全身を1枚の皮で作り、中の骨で曲げる(部品のつなぎ目が出ない)。頭が +z、足元が y=0
'use strict';
Animals.cat = (() => {
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z), { min, max, abs, sin, cos, hypot, sqrt, PI, exp, floor } = Math;
  const sat = v => v < 0 ? 0 : v > 1 ? 1 : v, mix = (a, b, k) => a + (b - a) * k;
  const step = (a, b, v) => { const k = sat((v - a) / (b - a)); return k * k * (3 - 2 * k); };
  const hash = (x, y, z) => { const q = sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return q - floor(q); };
  const noise = (x, y, z) => {                                              // なめらかなむら(0〜1)
    const i = floor(x), j = floor(y), k = floor(z), s = v => v * v * (3 - 2 * v), u = s(x - i), v = s(y - j), w = s(z - k);
    const row = (b, c) => mix(hash(i, b, c), hash(i + 1, b, c), u);
    return mix(mix(row(j, k), row(j + 1, k), v), mix(row(j, k + 1), row(j + 1, k + 1), v), w);
  };
  const glance = (t, seed, period) => {                                     // ときどき、すばやく向きを変える(-1〜1)
    const k = floor(t / period), e = step(0, .28, (t / period - k) * period), a = hash(k - 1, seed, 7) * 2 - 1, b = hash(k, seed, 7) * 2 - 1; return mix(a, b, e);
  };
  const during = (t, period, from, len) => { const u = ((t % period) + period) % period; return u > from && u < from + len; };

  // ---------------- 体の形 ----------------
  // 立った姿勢の関節の位置 [y, z] と、左右の足の開き(x)
  const HIP = [.235, -.15], CHEST = [.235, -.01], NECK = [.265, .15], HEAD = [.338, .243], TAIL = [.262, -.213], TN = 9, TL = .038;
  const FORE = { x: .038, j: [[.21, .115], [.135, .083], [.045, .1], [.012, .115]] }, HIND = { x: .043, j: [[.222, -.16], [.148, -.112], [.068, -.2], [.012, -.17]] };
  const HC = [.35, .268];                                                    // 頭の形の中心
  const EYE = [.0225, .3592, .3072], EYE_R = .0116;

  // 形は「表面までの距離」で表し、部品どうしをなめらかに溶け合わせる
  const cap = (x, y, z, a, b, ra, rb, sx) => {                               // 太さの変わる棒。sx: 横幅の倍率
    const ax = a[0], px = x - ax, py = y - a[1], pz = z - a[2], bx = b[0] - ax, by = b[1] - a[1], bz = b[2] - a[2];
    const h = sat((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz || 1)), dx = (px - bx * h) / (sx || 1), dy = py - by * h, dz = pz - bz * h;
    return sqrt(dx * dx + dy * dy + dz * dz) - (ra + (rb - ra) * h);
  };
  const egg = (x, y, z, c, r) => { const a = (x - c[0]) / r[0], b = (y - c[1]) / r[1], d = (z - c[2]) / r[2], k = sqrt(a * a + b * b + d * d), q = hypot(a / r[0], b / r[1], d / r[2]); return q ? k * (k - 1) / q : -min(r[0], r[1], r[2]); };
  const melt = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * .25; };
  const carve = (a, b, k) => -melt(-a, b, k);
  const h3 = (x, y, z) => [x, HC[0] + y, HC[1] + z];
  function torso(x, y, z) {
    let d = cap(x, y, z, [0, .218, .1], [0, .226, -.03], .065, .064, .85);
    d = melt(d, cap(x, y, z, [0, .226, -.03], [0, .236, -.165], .064, .057, .86), .008);
    d = melt(d, egg(x, y, z, [.027, .24, .095], [.032, .058, .06]), .045);      // 肩甲骨
    return melt(d, egg(x, y, z, [0, .222, .155], [.042, .05, .04]), .035);   // 胸元
  }
  const neckD = (x, y, z) => cap(x, y, z, [0, .25, .135], [0, .334, .24], .053, .036);
  function headD(x, y, z) {
    let d = egg(x, y, z, h3(0, .012, -.004), [.045, .036, .05]);             // 頭の鉢
    d = melt(d, egg(x, y, z, h3(.032, -.002, .008), [.0225, .019, .028]), .018);   // ほお骨: いちばん幅が広い所
    d = melt(d, cap(x, y, z, h3(.041, -.007, .002), h3(.026, -.024, .012), .0125, .009), .014);   // ほおの毛: 横へ張り出し、あごへ向かって細くなる
    d = melt(d, cap(x, y, z, h3(0, .016, .036), h3(0, -.005, .077), .019, .0092), .02);   // 額から鼻先への鼻筋
    d = melt(d, cap(x, y, z, h3(.006, -.018, .034), h3(.0072, -.0185, .07), .017, .0108), .014);   // 前へ出た口元
    d = melt(d, cap(x, y, z, h3(0, -.024, .02), h3(0, -.0315, .062), .0135, .0072), .012);   // 細いあご
    return carve(d, hypot(x - EYE[0], y - EYE[1], z - EYE[2]) - EYE_R * 1.02, .007);        // 目のくぼみ
  }
  const at3 = (L, i) => [L.x, L.j[i][0], L.j[i][1]];
  function toes(x, y, z, c, w) {                                            // 指4本
    let d = 1; for (const k of [-1.5, -.5, .5, 1.5]) d = min(d, egg(x, y, z, [c[0] + k * w, .0105, c[2] + .026 - abs(k) * .0045], [w * .62, .0105, .0135]));
    return d;
  }
  const paw = (x, y, z, L, r) => { const t = at3(L, 3); return melt(egg(x, y, z, [t[0], .0145, t[2] + .003], [r, .0145, .025]), toes(x, y, z, t, r * .5), .007); };
  const foreParts = [
    (x, y, z) => cap(x, y, z, at3(FORE, 0), at3(FORE, 1), .037, .0235, .8),
    (x, y, z) => cap(x, y, z, at3(FORE, 1), at3(FORE, 2), .0235, .0145),
    (x, y, z) => cap(x, y, z, at3(FORE, 2), [FORE.x, .018, .113], .0148, .0145), (x, y, z) => paw(x, y, z, FORE, .0205)];
  const hindParts = [
    (x, y, z) => cap(x, y, z, at3(HIND, 0), at3(HIND, 1), .053, .031, .68),
    (x, y, z) => cap(x, y, z, at3(HIND, 1), at3(HIND, 2), .031, .0135, .85),
    (x, y, z) => cap(x, y, z, at3(HIND, 2), [HIND.x, .018, -.172], .0135, .0135), (x, y, z) => paw(x, y, z, HIND, .0195)];
  const joinAll = (list, k) => (x, y, z) => { let d = list[0](x, y, z); for (let i = 1; i < list.length; i++) d = melt(d, list[i](x, y, z), k); return d; };
  const foreD = joinAll(foreParts, .016), hindD = joinAll(hindParts, .02);
  const tailR = u => .0205 - .0065 * u, tailD = (x, y, z) => cap(x, y, z, [0, TAIL[0], TAIL[1] + .02], [0, TAIL[0], TAIL[1] - TL * TN + .012], tailR(0), tailR(1));
  function skinD(X, y, z) {                                                 // 猫全体の表面までの距離
    const x = abs(X); let d = torso(x, y, z);
    if (z > -.04) d = melt(d, neckD(x, y, z), .04);
    if (z > .1 && y > .23) d = melt(d, headD(x, y, z), .022);
    if (z > -.02) d = melt(d, foreD(x, y, z), .045);
    if (z < .03) d = melt(d, hindD(x, y, z), .036);
    if (z < -.09) d = melt(d, tailD(x, y, z), .024);
    return d;
  }
  const slope = (f, x, y, z, e) => { const n = V3(f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)), l = n.length() || 1; n.steep = l / (2 * e); return n.divideScalar(l); };

  // 距離から皮の網目を作る。顔と足先は細かく、胴は粗く
  function buildSkin(rough) {                                             // rough: 網目の粗さ
    const axis = parts => { const a = [parts[0][0]]; for (const [from, to, s] of parts) { const n = Math.round((to - from) / (s * rough)); for (let i = 1; i <= n; i++) a.push(from + (to - from) * i / n); } return a; };
    const half = axis([[0, .058, .0032], [.058, .1, .006]]), X = half.slice(1).reverse().map(v => -v).concat(half), mid = half.length - 1;
    const Y = axis([[-.02, .036, .0034], [.036, .29, .007], [.29, .42, .0032]]), Z = axis([[-.595, -.235, .008], [-.235, -.13, .0055], [-.13, .08, .007], [.08, .16, .0045], [.16, .22, .005], [.22, .375, .0032]]);
    const nx = X.length, ny = Y.length, nz = Z.length, D = new Float32Array(nx * ny * nz).fill(1), id = (i, j, k) => i + nx * (j + ny * k), B = 4;
    for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = mid; i < nx; i += B) {   // まず粗く見て、表面の近くだけ計算する
      const i2 = min(nx - 1, i + B), j2 = min(ny - 1, j + B), k2 = min(nz - 1, k + B);
      const c = skinD((X[i] + X[i2]) / 2, (Y[j] + Y[j2]) / 2, (Z[k] + Z[k2]) / 2), far = hypot(X[i2] - X[i], Y[j2] - Y[j], Z[k2] - Z[k]) * .5;
      const skip = abs(c) > far * 1.5 + .012;
      for (let c3 = k; c3 < min(nz, k + B); c3++) for (let b = j; b < min(ny, j + B); b++) for (let a = i; a < min(nx, i + B); a++) D[id(a, b, c3)] = D[id(2 * mid - a, b, c3)] = skip ? c : skinD(X[a], Y[b], Z[c3]);
    }
    const cell = new Int32Array(D.length).fill(-1), pos = [], nor = [], idx = [], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], v = new Array(8);
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const o = id(i, j, k); let inside = 0;
      for (let q = 0; q < 8; q++) { v[q] = D[o + (q & 1) + (q >> 1 & 1) * nx + (q >> 2) * nx * ny]; if (v[q] < 0) inside++; }
      if (!inside || inside === 8) continue;
      let x = 0, y = 0, z = 0, n = 0;
      for (const [a, b] of E) if (v[a] < 0 !== v[b] < 0) { const t = v[a] / (v[a] - v[b]), f = q => [q & 1, q >> 1 & 1, q >> 2], p = f(a), r = f(b); x += mix(p[0], r[0], t); y += mix(p[1], r[1], t); z += mix(p[2], r[2], t); n++; }
      x = mix(X[i], X[i + 1], x / n); y = mix(Y[j], Y[j + 1], y / n); z = mix(Z[k], Z[k + 1], z / n);
      let g; for (let r = 0; r < 2; r++) { g = slope(skinD, x, y, z, .0012); const s = max(-.004, min(.004, skinD(x, y, z) / max(.5, g.steep))); x -= g.x * s; y -= g.y * s; z -= g.z * s; }
      cell[o] = pos.length / 3; pos.push(x, y, z); nor.push(g.x, g.y, g.z);
    }
    const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? idx.push(a, c, b, b, c, d) : idx.push(a, b, c, b, d, c); };
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const o = id(i, j, k), s = D[o] < 0;
      if (s !== D[o + 1] < 0) quad(cell[o - nx - nx * ny], cell[o - nx * ny], cell[o - nx], cell[o], !s);
      if (s !== D[o + nx] < 0) quad(cell[o - 1 - nx * ny], cell[o - nx * ny], cell[o - 1], cell[o], s);
      if (s !== D[o + nx * ny] < 0) quad(cell[o - 1 - nx], cell[o - nx], cell[o - 1], cell[o], !s);
    }
    return { pos, nor, idx };
  }

  // 骨の番号: 0 腰 1 胸 2 首 3 頭 4〜12 しっぽ、13〜 足(左前・右前・左後・右後 × 4本)
  const LEG0 = 4 + TN;
  function weights(X, y, z) {                                               // 近い骨ほど強くついていく。境目はなめらかに混ざる
    const x = abs(X), w = [], K = 105, put = (b, d) => { const e = exp(-K * max(d, -.03)); if (e > .002) w.push([b, e]); };
    const back = step(-.03, -.12, z), t = torso(x, y, z);
    put(0, t - Math.log(max(1e-6, back)) / K); put(1, t - Math.log(max(1e-6, 1 - back)) / K);
    const up = sat(((y - .25) * .073 + (z - .135) * .11) / (.073 * .073 + .11 * .11));
    if (z > .06) put(2, neckD(x, y, z) + .012 - step(.1, .5, up) * .025);
    if (z > .17 && y > .27) put(3, headD(x, y, z) - step(.215, .262, z + (y - .33) * .3) * .06);
    if (z < -.15) for (let i = 0; i < TN; i++) { const c = TAIL[1] - TL * (i + .5), d = max(0, abs(z - c) - TL * .5); put(4 + i, max(0, hypot(x, y - TAIL[0]) - .02) + d * .55 - .004); }
    const s = X >= 0 ? 0 : 1;
    if (z > .02 && y < .3) foreParts.forEach((f, i) => put(LEG0 + s * 4 + i, f(x, y, z) + (i ? 0 : .006)));
    if (z < .02 && y < .32) hindParts.forEach((f, i) => put(LEG0 + 8 + s * 4 + i, f(x, y, z) + (i ? 0 : .004)));
    w.sort((a, b) => b[1] - a[1]); w.length = min(4, w.length); const sum = w.reduce((a, b) => a + b[1], 0);
    while (w.length < 4) w.push([0, 0]); return w.map(a => [a[0], a[1] / sum]);
  }
  const shapes = {};
  function skin(rough) {                                                         // 形は全部の猫で共用する(毛色だけ別)
    if (shapes[rough]) return shapes[rough];
    const { pos, nor, idx } = buildSkin(rough), n = pos.length / 3, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), uv = new Float32Array(n * 2), zone = [];
    for (let i = 0; i < n; i++) {
      const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], ax = abs(x);
      weights(x, y, z).forEach(([b, w], k) => { si[i * 4 + k] = b; sw[i * 4 + k] = w; });
      const body = min(torso(ax, y, z), neckD(ax, y, z)), f = z > .02 ? foreD(ax, y, z) : 1, h = z < .02 ? hindD(ax, y, z) : 1, leg = min(f, h);
      const q = { leg: step(-.008, .014, body - leg) * step(.235, .19, y), head: z > .17 && y > .27 ? step(.2, .262, z + (y - .33) * .4) : 0, tail: step(-.215, -.245, z) * step(.2, .23, y) };
      zone.push(q); const yc = mix(.232, .345, step(.13, .24, z)) + .03 * step(-.2, -.24, z), around = Math.atan2(y - yc, ax) * .062;
      uv[i * 2] = mix(around, z + ax * .6, q.leg) * 11; uv[i * 2 + 1] = mix(z, y, q.leg) * 9;   // 毛は胴では前後、足では上下に流れる
    }
    const B = (a, s) => new THREE.Float32BufferAttribute(a, s);
    return shapes[rough] = { n, pos, zone, index: new THREE.BufferAttribute(new Uint16Array(idx), 1), position: B(pos, 3), normal: B(nor, 3), uv: B(uv, 2), si: new THREE.BufferAttribute(si, 4), sw: B(sw, 4) };
  }

  // ---------------- 毛色 ----------------
  const rgb = h => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255], blend = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
  // しま模様の濃さ(0〜1)
  function stripes(x, y, z, q, classic) {
    const ax = abs(x), n = noise(x * 22 + 5, y * 22, z * 22), n2 = noise(x * 9 + 40, y * 9, z * 9);
    let d = classic ? step(.1, .5, sin(z * 74 + 3.2 * sin(y * 34 + z * 24) + ax * 10 + n * 3)) * step(.12, .34, noise(x * 24 + 9, y * 28, z * 22)) : step(.3, .85, sin(z * 172 + (y - .23) * 26 + n * 3 + n2 * 5)) * step(.22, .46, noise(x * 30 + 9, y * 34, z * 26));   // 細く、ところどころ切れる
    d *= step(.165, .215, y); d = max(d, step(.013, .006, ax) * step(.265, .28, y));    // 背すじの線
    if (q.leg) d = mix(d, step(.35, .9, sin(y * 215 + z * 40 + n * 3.5)) * step(.03, .055, y) * step(.2, .4, noise(x * 40, y * 40 + 7, z * 40)) * .85, q.leg);
    if (q.tail) d = mix(d, max(step(-.1, .4, sin(z * 112 + n)), step(-.5, -.525, z)), q.tail);
    if (q.head) {
      const hy = y - HC[0], hz = z - HC[1];
      let f = step(.35, .8, sin(ax * 430 + .9 + hz * 14)) * step(.017, .026, hy) * step(.034, .026, ax);                     // 額の M
      f = max(f, step(.4, .85, sin(hy * 330 - ax * 60 + hz * 90 + 1.2)) * step(.031, .038, ax) * step(.05, .035, hz) * step(.03, .02, hy));  // 目尻からほおへの線
      d = mix(d, f, q.head);
    }
    return d;
  }
  // 顔の共通の色: 目のふちの黒、そのまわりの明るい輪、口元の白
  function face(c, x, y, z, q, o) {
    if (!q.head) return c;
    const ax = abs(x), hy = y - HC[0], hz = z - HC[1], e = hypot(ax - EYE[0], (y - EYE[1]) * 1.12, z - EYE[2]);
    if (o.ring) c = blend(c, o.ring, .75 * step(EYE_R * 1.95, EYE_R * 1.35, e));
    if (o.mouth) c = blend(c, o.mouth, step(.034, .047, hz) * step(-.0045, -.012, hy - max(0, .012 - ax) * .15));
    return blend(c, rgb(0x15110f), .92 * step(EYE_R * 1.3, EYE_R * 1.12, e));
  }
  const tabby = o => (x, y, z, q) => {
    const n = noise(x * 60, y * 60, z * 60);
    let c = blend(o.base, o.warm || o.base, step(.3, .7, noise(x * 12, y * 12 + 9, z * 12))); c = blend(c, o.light, step(.205, .165, y) * (1 - q.leg * .55) * (1 - q.tail) * (1 - q.head));
    c = blend(c, o.dark, stripes(x, y, z, q, o.classic) * (.84 + .16 * n));
    if (o.socks) c = blend(c, o.light, step(.05, .035, y + n * .012));
    return face(c, x, y, z, q, { ring: o.light, mouth: o.light });
  };
  const COATS = {
    ame: { name: 'アメショー', round: true, eye: [0xe0a63a, 0x9a6a18], nose: 0xb9685f, pad: 0x4a3a38, whisker: 0xffffff, paint: tabby({ base: rgb(0xb4b1a9), warm: rgb(0xc6c3bb), dark: rgb(0x2c2a28), light: rgb(0xe6e3dc), classic: true }) },
    kiji: { name: 'キジトラ', eye: [0xb9bf4e, 0x6f7a2a], nose: 0xa65f50, pad: 0x3a2b28, whisker: 0xf5f3ee, paint: tabby({ base: rgb(0x8f7857), warm: rgb(0xa48559), dark: rgb(0x2b2119), light: rgb(0xcdbb9b) }) },
    kuro: { name: '黒', eye: [0xd0c04a, 0x86822a], nose: 0x2a2224, pad: 0x2b2224, inner: 0x4a3a3c, whisker: 0xb0b0b0, paint: (x, y, z, q) => face(blend(rgb(0x19181b), rgb(0x2a2524), noise(x * 25, y * 25, z * 25) * .7), x, y, z, q, {}) },
    cha: { name: '茶トラ', eye: [0xd9a93a, 0x8f6a1c], nose: 0xdc8f86, pad: 0xe39a94, whisker: 0xffffff, paint: tabby({ base: rgb(0xdd9a52), warm: rgb(0xe6aa66), dark: rgb(0xb2672a), light: rgb(0xf6e8d2), socks: true }) },
    hachi: { name: 'ハチワレ', eye: [0xa9c65a, 0x5f8434], nose: 0xe29b98, pad: 0xe8a3a0, whisker: 0xffffff, paint: (x, y, z, q) => {
      const ax = abs(x), n = noise(x * 45, y * 45, z * 45) * .012, hy = y - HC[0], hz = z - HC[1], W = rgb(0xf4f1eb), K = blend(rgb(0x1b1b1f), rgb(0x2a2728), noise(x * 25, y * 25, z * 25) * .6);
      let w = max(step(.178, .168, y + n) * (1 - q.leg), q.leg * step(.105, .095, y + n), step(.118, .13, z + n) * step(.262, .25, y + n) * step(.042, .036, ax + n * .6)) * (1 - q.tail);
      if (q.head) w = mix(w, max(step(.002, -.002, ax - (.0035 + max(0, .034 - hy) * .52) + n * .25) * step(.0, .012, hz), step(-.012, -.017, hy + n * .3)), q.head);   // 額から八の字に割れる白
      return face(blend(K, W, w), x, y, z, q, {});
    } },
    mike: { name: '三毛', eye: [0xd3a63c, 0x86671c], nose: 0xe59d98, pad: 0xe8a3a0, whisker: 0xffffff, paint: (x, y, z, q) => {
      const W = rgb(0xf6f2ea), O = blend(rgb(0xd88a44), rgb(0xb8662a), stripes(x, y, z, q) * .6), B = blend(rgb(0x5d4a38), rgb(0x211b18), stripes(x, y, z, q)), n = noise(x * 40, y * 40, z * 40) * .016;
      const a = noise(x * 13 + 3, y * 13, z * 13 + 2), b = noise(x * 13 + 60, y * 13, z * 13 + 31), high = step(.2, .225, y + n) * (1 - q.leg);
      let o = step(.52, .56, a + n) * high, k = step(.56, .6, b + n) * high;
      if (q.tail) { o = mix(o, step(.3, .5, sin(z * 38 + 1) + n * 6), q.tail); k = mix(k, step(-.2, -.4, sin(z * 38 + 1) + n * 6), q.tail); }
      if (q.head) { const hy = y - HC[0], hz = z - HC[1], cap_ = step(-.002, .003, hy - .004 - max(0, .02 - abs(x)) * 1.1 - max(0, hz - .02) * .25 + n * .4); o = mix(o, cap_ * step(-.002, .002, x), q.head); k = mix(k, cap_ * step(.002, -.002, x), q.head); }
      return face(blend(blend(W, O, o), B, k), x, y, z, q, {});
    } }
  };

  // ---------------- 材料 ----------------
  const furMap = (() => {                                                   // 細い毛の濃淡
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#e2e2e2'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 9000; i++) { const l = i % 2; g.strokeStyle = l ? 'rgba(255,255,255,.26)' : 'rgba(120,116,112,.2)'; g.lineWidth = .7; const x = Math.random() * 256, y = Math.random() * 256, L = 5 + Math.random() * 8, b = Math.random() * 5 - 2.5;
      for (const [ox, oy] of [[0, 0], [0, -256], [-256, 0]]) { g.beginPath(); g.moveTo(x + ox, y + oy); g.quadraticCurveTo(x + b + ox, y + L / 2 + oy, x + b * .4 + ox, y + L + oy); g.stroke(); } }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
  })();
  const fuzz = m => { m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <dithering_fragment>', 'float rim = 1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))); gl_FragColor.rgb *= 1.0 + 0.55 * rim * rim * rim;\n#include <dithering_fragment>'); }; return m; };   // ふちの毛が光を含む
  const furMat = fuzz(new THREE.MeshPhongMaterial({ vertexColors: true, map: furMap, bumpMap: furMap, bumpScale: .0007, shininess: 10, specular: 0x1c1c1c, skinning: true }));
  const partMat = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 10, specular: 0x1c1c1c, side: THREE.DoubleSide });
  const solid = (color, shininess) => new THREE.MeshPhongMaterial({ color, shininess: shininess || 10, specular: shininess > 60 ? 0xaaaaaa : 0x222222 });
  const dark = solid(0x1d1413), glint = new THREE.MeshBasicMaterial({ color: 0xffffff }), ball = new THREE.SphereGeometry(1, 14, 10);
  function add(p, g, m, x, y, z) { const o = new THREE.Mesh(g, m); o.position.set(x || 0, y || 0, z || 0); p.add(o); return o; }
  function colored(pos, col, idx) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; }
  function iris(C) {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), hex = h => '#' + h.toString(16).padStart(6, '0');
    const r = g.createRadialGradient(64, 64, 8, 64, 64, 64); r.addColorStop(0, hex(C.eye[1])); r.addColorStop(.35, hex(C.eye[0])); r.addColorStop(.74, hex(C.eye[0])); r.addColorStop(.9, hex(C.eye[1])); r.addColorStop(1, '#14100c'); g.fillStyle = r; g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 90; i++) { const a = i / 90 * 6.283 + Math.random() * .05, k = 26 + Math.random() * 26; g.strokeStyle = i % 2 ? 'rgba(255,255,210,.16)' : 'rgba(50,35,5,.2)'; g.beginPath(); g.moveTo(64 + cos(a) * 12, 64 + sin(a) * 12); g.lineTo(64 + cos(a) * k, 64 + sin(a) * k); g.stroke(); }
    g.fillStyle = '#050404'; g.beginPath(); C.round ? g.ellipse(64, 64, 24, 29, 0, 0, 7) : g.ellipse(64, 64, 11, 36, 0, 0, 7); g.fill();
    return new THREE.CanvasTexture(c);
  }
  const eyeGeo = (() => { const g = new THREE.SphereGeometry(EYE_R, 20, 16), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, .5 + p.getX(i) / EYE_R * .5, .5 + p.getY(i) / EYE_R * .5); return g; })();

  // 耳: 前がくぼんだ三角。裏は毛、内側は薄桃色
  function earGeo(s, furAt, inner) {
    const pos = [], col = [], idx = [], N = 10, M = 10, H = .049, W = .0235;
    for (const back of [1, 0]) {
      const o = pos.length / 3;
      for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) {
        const u = -.35 + 1.35 * i / N, v = j / M * 2 - 1, w = W * (u < 0 ? 1.05 - u * .3 : Math.pow(1 - u, .72) * (1 + u * .32)) + .0004, bowl = (1 - v * v) * (.0135 - .009 * max(0, u)) * min(1, 1.25 - u);
        const x = v * w - s * .003 * max(0, u), y = u * H, z = -bowl - (back ? .0022 * (1 - v * v) * (1 - max(0, u) * .6) + .0003 : 0);
        pos.push(x, y, z); const f = furAt(u, back), c = back ? f : blend(f, inner, step(1, .72, abs(v)) * step(1, .82, u)); col.push(...c);
      }
      for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = o + i * (M + 1) + j, b = a + M + 1; back ? idx.push(a, b, a + 1, a + 1, b, b + 1) : idx.push(a, a + 1, b, a + 1, b + 1, b); }
    }
    return colored(pos, col, idx);
  }
  // 顔の表面の点: 正面(+z)から当たる所
  const onFace = (x, y) => { let z = HC[1] + .1; for (let i = 0; i < 40; i++) { const d = headD(abs(x), HC[0] + y, z); if (d < .0002) break; z -= max(.0002, d * .7); } return z; };

  function makeFace(head, C) {
    const g = new THREE.Group(); g.position.set(0, -HEAD[0], -HEAD[1]); head.add(g);   // 中は体の座標のまま
    const at = (x, y, z) => C.paint(x, y, z, { leg: 0, head: 1, tail: 0 }), eyes = [], ears = [], eyeMat = new THREE.MeshPhongMaterial({ map: iris(C), shininess: 180, specular: 0x777777 });
    for (const s of [-1, 1]) {
      const e = new THREE.Group(); e.position.set(s * EYE[0], EYE[1], EYE[2]); e.rotation.set(-.04, s * .16, s * .24, 'YXZ'); g.add(e);
      add(e, eyeGeo, eyeMat); const gl = add(e, ball, glint, .0032, .0042, EYE_R * .93); gl.scale.set(.0014, .0014, .0006);
      const lid = up => {                                                   // まぶた。目尻と目頭で閉じるので、開いた目はアーモンド形になる
        const q = new THREE.SphereGeometry(EYE_R * 1.07, 20, 9, 0, PI * 2, 0, PI / 2), p = q.attributes.position, col = [], fur = at(s * EYE[0], EYE[1] + (up ? 1.75 : -1.15) * EYE_R, EYE[2]);
        for (let i = 0; i < p.count; i++) col.push(...blend(fur, rgb(0x120e0d), step(.34, .2, p.getY(i) / EYE_R)));
        q.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); const m = add(e, q, partMat); m.userData.own = true; if (!up) m.scale.y = -1; return m;
      };
      eyes.push([lid(true), lid(false)]);
      const ear = new THREE.Group(); ear.position.set(s * .0335, HC[0] + .032, HC[1] - .004); g.add(ear); ears.push(ear);
      add(ear, earGeo(s, (u, b) => { const c = at(s * .034, HC[0] + .036, HC[1] - .02); return b && u > .8 ? blend(c, rgb(0x1c1714), .3) : c; }, rgb(C.inner || 0xd9a79c)), partMat);
      const tuft = []; for (let i = 0; i < 9; i++) { const v = -.8 + i * .1; tuft.push(V3(-s * .017 * (1 - i * .05), .002 + i * .002, -.001), V3(-s * (.006 - i * .0012), .013 + i * .0028, .0015 - abs(v) * .001)); }
      ear.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(tuft), new THREE.LineBasicMaterial({ color: C.inner ? 0x5a5254 : 0xf6efe4, transparent: true, opacity: .65 })));
    }
    // 鼻: 上が広い逆三角と、2つの鼻の穴
    const nq = new THREE.SphereGeometry(1, 18, 12), np = nq.attributes.position; for (let i = 0; i < np.count; i++) { const y = np.getY(i); np.setX(i, np.getX(i) * (.62 + .38 * step(-1, .5, y))); } nq.computeVertexNormals();
    const nz = onFace(0, -.006); add(g, nq, solid(C.nose, 45), 0, HC[0] - .0055, nz - .0008).scale.set(.0072, .0048, .0036);
    for (const s of [-1, 1]) { const h = add(g, ball, dark, s * .0036, HC[0] - .0068, nz + .0016); h.scale.set(.0015, .001, .0009); h.rotation.z = s * .5; }
    const line = pts => add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(([x, y]) => V3(x, HC[0] + y, onFace(x, y) + .0001))), 14, .00065, 5), dark);
    line([[0, -.0098], [0, -.0135], [0, -.018]]); for (const s of [-1, 1]) line([[0, -.018], [s * .004, -.0222], [s * .0095, -.0232], [s * .0145, -.0205]]);
    const wp = [], dots = [], bez = (a, b, c) => { let p = a; for (let i = 1; i <= 6; i++) { const u = i / 6, q = V3(0, 0, 0).addScaledVector(a, (1 - u) * (1 - u)).addScaledVector(b, 2 * u * (1 - u)).addScaledVector(c, u * u); wp.push(p, q); p = q; } };   // ひげは少し垂れる
    for (const s of [-1, 1]) {
      for (let i = 0; i < 6; i++) { const x = s * (.0115 + (i % 3) * .003), y = -.013 - floor(i / 3) * .004 - (i % 3) * .0008, a = V3(x, HC[0] + y, onFace(x, y)), up = (i % 3 - 1) * .012 - floor(i / 3) * .014; bez(a, V3(s * .042, a.y + .004 + up * .5, a.z - .002), V3(s * (.064 + (i * 7 % 4) * .003), a.y - .009 + up * .8, a.z - .022)); dots.push(a); }
      for (let i = 0; i < 2; i++) { const a = V3(s * (.017 + i * .006), HC[0] + .027, onFace(s * (.017 + i * .006), .027)); bez(a, V3(a.x + s * .004, a.y + .011, a.z + .005), V3(a.x + s * .011, a.y + .018, a.z + .003)); }   // 目の上の毛
    }
    for (const d of dots) add(g, ball, dark, d.x, d.y, d.z).scale.setScalar(.0005);
    const hair = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(wp), new THREE.LineBasicMaterial({ color: C.whisker, transparent: true })); g.add(hair);
    return { eyes, ears, hair };
  }
  // 肉球: 手のひらの大きい三つ葉と、指4本
  function makePads(foot, L, C, s) {
    const g = new THREE.Group(), m = solid(C.pad, 25), r = L === FORE ? .0205 : .0195, t = L.j[3]; g.position.set(-s * L.x, -t[0], -t[1]); foot.add(g);
    const pad = (x, z, a, b) => { add(g, ball, m, s * L.x + x, .0022, t[1] + z).scale.set(a, .0034, b); };
    pad(0, .0055, .0075, .0062); pad(-.0062, -.0005, .0052, .005); pad(.0062, -.0005, .0052, .005);
    for (const k of [-1.5, -.5, .5, 1.5]) pad(k * r * .5, .0262 - abs(k) * .0045, .0038, .0054);
  }

  // ---------------- 動き ----------------
  // 姿勢は数の並びで表す。胴の角度は地面から測った傾き(+ で前が下がる)
  const AX = V3(1, 0, 0), AY = V3(0, 1, 0), Q = new THREE.Quaternion();
  const KEYS = ['hy', 'hz', 'hip', 'chest', 'neck', 'head', 'yaw', 'roll', 'sway', 'splay', 'slide', 't0', 't1', 't2', 't3', 'y0', 'y1', 'lift', 'curl', 'squint'];
  for (let i = 0; i < 4; i++) KEYS.push('z' + i, 'y_' + i, 'p' + i, 'q' + i);   // 足先の位置と、甲の傾き、指の傾き
  const ang = (dy, dz) => Math.atan2(dz, -dy), len = (a, b) => hypot(b[0] - a[0], b[1] - a[1]);   // 真下から前へ測った角度
  const turn = (y, z, a) => [y * cos(a) - z * sin(a), y * sin(a) + z * cos(a)];
  const LEGS = [[FORE, 1], [FORE, -1], [HIND, 1], [HIND, -1]].map(([L, s]) => ({ L, s, fore: L === FORE, l1: len(L.j[0], L.j[1]), l2: len(L.j[1], L.j[2]), a1: ang(L.j[1][0] - L.j[0][0], L.j[1][1] - L.j[0][1]), a2: ang(L.j[2][0] - L.j[1][0], L.j[2][1] - L.j[1][1]), up: [L.j[2][0] - L.j[3][0], L.j[2][1] - L.j[3][1]] }));
  const STAND = { hy: .235, hz: -.15, hip: 0, chest: 0, neck: 0, head: 0, yaw: 0, roll: 0, sway: 0, splay: 0, slide: 0, t0: .5, t1: .12, t2: .1, t3: -.12, y0: 0, y1: 0, lift: 0, curl: 0, squint: 0 };
  LEGS.forEach((g, i) => { STAND['z' + i] = g.L.j[3][1]; STAND['y_' + i] = .012; STAND['p' + i] = STAND['q' + i] = 0; });

  function target(mode, t, phase, kind, low) {                               // low: 食べる時に、口をどれだけ地面へ近づけるか
    const o = Object.assign({}, STAND), look = glance(t, phase, 2.7), tilt = glance(t, phase + 3, 4.1), sway = sin(t * 1.6 + phase), tip = glance(t * 1.6, phase + 9, 1.2);
    o.y0 = sway * .1; o.y1 = sin(t * 1.6 + phase - 1) * .07 + tip * .05;
    if (mode === 'walk') {
      const A = .082, D = .6;                                               // 足は地面をとらえている間、体の進みと同じ速さで後ろへ(すべらない)
      Object.assign(o, { hy: .226 + cos(phase * 2) * .0025, hip: .015 * sin(phase * 2), chest: -.02 * sin(phase * 2 + .6), neck: .3, head: .06 + sin(phase * 2) * .025, yaw: look * .15, sway: sin(phase) * .05, t0: kind === 'mike' ? -.5 : .95, t1: kind === 'mike' ? 0 : .13, y0: sin(phase) * .08, y1: sin(phase - 1) * .06 });
      LEGS.forEach((g, i) => {
        const c = (((phase / (PI * 2) + [-.25, .25, 0, .5][i]) % 1) + 1) % 1, z0 = STAND['z' + i] - (g.fore ? .004 : -.008);
        if (c < D) { o['z' + i] = z0 + A - 2 * A * c / D; o['p' + i] = .55 * step(.6, 1, c / D); }
        else { const q = (c - D) / (1 - D); o['z' + i] = z0 - A * cos(q * PI); o['y_' + i] = .012 + (g.fore ? .034 : .028) * sin(q * PI) * (1 - q * .25); o['p' + i] = .55 * (1 - q) + .75 * sin(q * PI); o['q' + i] = 1.1 * sin(q * PI) * (1 - q * .6); }
      });
    } else if (mode === 'eat') {
      const nib = sin(t * 9);
      Object.assign(o, { hy: .225, hip: .16, chest: .27 + low, neck: 1.2, head: .66 + nib * .05, yaw: sin(t * 4) * .12, slide: -.012, t0: .15, t1: -.08, t2: .05 });
      o.z0 = .145; o.z1 = .125;
    } else if (mode === 'sit') {
      const g = during(t + phase * 3, 13, 0, 3.4), lick = sin(t * 8), su = ((t + phase * 7) % 23 + 23) % 23;
      if (!g && su > 5 && su < 8.2) {                                       // 伸び: 胸を地面へ近づけ、腰は高く
        Object.assign(o, { hy: .235, hz: -.17, hip: .5, chest: .62, neck: -.1, head: -.25, slide: .01, t0: .9, squint: 1 });
        o.z0 = .2; o.z1 = .19; o.p0 = o.p1 = 0;
      } else {
        Object.assign(o, { hy: .078, hz: -.125, hip: -.92, chest: -.6, neck: -.38, head: .02 + tilt * .1, yaw: look * .75, roll: tilt * .1, splay: .26, slide: -.038, t0: -.6, lift: .6, t1: 0, t2: 0, t3: 0, y0: 1.25, y1: tip * .05, curl: .27 });
        o.z0 = .078; o.z1 = .066; o.z2 = o.z3 = -.035; o.y_2 = o.y_3 = .026; o.p2 = o.p3 = -1;
        if (g) { Object.assign(o, { neck: .1, head: .75 + lick * .1, yaw: .2, roll: .12, squint: lick > 0 ? 1 : .4 }); o.z0 = .19; o.y_0 = .238 + lick * .008; o.p0 = o.q0 = -2.2; }   // 前足をなめる
      }
    } else { o.head = tilt * .1; o.yaw = look * .7; o.roll = tilt * .1; }
    return o;
  }

  return function cat(kind) {
    const C = COATS[kind], root = new THREE.Group(), bones = [], bone = (parent, y, z, x) => { const b = new THREE.Bone(); b.position.set(x || 0, y, z); parent.add(b); bones.push(b); return b; };
    const hip = bone(root, ...HIP), sub = (p, a, b, x) => bone(p, b[0] - a[0], b[1] - a[1], x);
    const chest = sub(hip, HIP, CHEST), neck = sub(chest, CHEST, NECK), head = sub(neck, NECK, HEAD), tail = [];
    for (let i = 0; i < TN; i++) tail.push(i ? bone(tail[i - 1], 0, -TL) : sub(hip, HIP, TAIL));
    const legs = LEGS.map(g => { const J = g.L.j, a = sub(g.fore ? chest : hip, g.fore ? CHEST : HIP, J[0], g.s * g.L.x), b = sub(a, J[0], J[1]), c = sub(b, J[1], J[2]), d = sub(c, J[2], J[3]); makePads(d, g.L, C, g.s); return { a, b, c, d, g, home: a.position.clone() }; });

    const makeGeo = S => {
      const col = new Float32Array(S.n * 3), geo = new THREE.BufferGeometry(); geo.setIndex(S.index);
      for (let i = 0; i < S.n; i++) { const x = S.pos[i * 3], y = S.pos[i * 3 + 1], z = S.pos[i * 3 + 2], c = C.paint(x, y, z, S.zone[i]), k = 1.02 + .1 * hash(x * 90, y * 90, z * 90); col[i * 3] = c[0] * k; col[i * 3 + 1] = c[1] * k; col[i * 3 + 2] = c[2] * k; }
      for (const [k, a] of [['position', S.position], ['normal', S.normal], ['uv', S.uv], ['skinIndex', S.si], ['skinWeight', S.sw]]) geo.setAttribute(k, a);
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.boundingSphere = new THREE.Sphere(V3(0, .22, -.05), .6); return geo;
    };
    const far = makeGeo(skin(2.1)); let near = null;                        // 離れている時は粗い形で軽く。細かい形は、近づいた時に初めて作る
    const geo = far;
    const mesh = new THREE.SkinnedMesh(geo, furMat); root.add(mesh); root.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(bones));
    const { eyes, ears, hair } = makeFace(head, C); head.scale.setScalar(1.1);

    const me = { g: root, pose, name: C.name, low: 0 };
    let last = null, lastMode = null, lastT = -1e9, off = null, offT = 1;
    function pose(mode, t, phase) {                                         // mode: walk / stand / sit / eat
      const o = target(mode, t, phase, kind, me.low), dt = t - lastT, su = mode === 'sit' ? (during(t + phase * 3, 13, 0, 3.4) ? 1 : (((t + phase * 7) % 23 + 23) % 23 > 5 && ((t + phase * 7) % 23 + 23) % 23 < 8.2) ? 2 : 0) : 0, now = mode + su;
      if (!last || dt < 0 || dt > .5) off = null;                           // 姿勢が変わる時は、前の姿勢との差を少しずつ消して、なめらかに移る
      else if (now !== lastMode) { off = {}; for (const k of KEYS) off[k] = last[k] - o[k]; offT = 0; }
      if (off) { offT += dt / .55; if (offT >= 1) off = null; else { const k = 1 - step(0, 1, offT); for (const q of KEYS) o[q] += off[q] * k; } }
      last = o; lastMode = now; lastT = t;
      const gap = hypot(camera.position.x - root.position.x, camera.position.z - root.position.z);
      hair.material.opacity = min(.42, .3 / max(.4, gap)); hair.visible = gap < 3.5;   // 線は1ドットより細く描けないので、離れるほど薄くして細く見せる
      if (mesh.geometry === far ? gap < 4.5 : gap > 5.2) mesh.geometry = mesh.geometry === far ? near || (near = makeGeo(skin(1.2))) : far;

      const breathe = sin(t * 2.4 + phase) * .007;
      hip.position.set(0, o.hy, o.hz); hip.rotation.set(o.hip, -o.sway * .5, 0); chest.rotation.set(o.chest - o.hip, o.sway, 0); chest.scale.set(1 + breathe, 1 + breathe, 1);
      neck.rotation.set(o.neck - o.chest, o.yaw * .35, 0); head.rotation.set(o.head - o.neck, o.yaw * .65, o.roll);
      const c0 = turn(CHEST[0] - HIP[0], CHEST[1] - HIP[1], o.hip), cy = o.hy + c0[0], cz = o.hz + c0[1];
      legs.forEach((k, i) => {
        const { g } = k, th = g.fore ? o.chest : o.hip, P = g.fore ? CHEST : HIP, foot = o['p' + i];
        let toeZ = o['z' + i]; const sl = g.fore ? [o.slide, mode === 'walk' ? (toeZ - STAND['z' + i]) * .22 : 0] : [0, 0];   // 肩甲骨の動き
        k.a.position.set(k.home.x, k.home.y + sl[0], k.home.z + sl[1]);
        const j = turn(g.L.j[0][0] - P[0] + sl[0], g.L.j[0][1] - P[1] + sl[1], th), sy = (g.fore ? cy : o.hy) + j[0], sz = (g.fore ? cz : o.hz) + j[1];
        const u = turn(g.up[0], g.up[1], foot), wy = o['y_' + i] + u[0], wz = toeZ + u[1];
        const d = min(g.l1 + g.l2 - .0004, max(abs(g.l1 - g.l2) + .004, hypot(wy - sy, wz - sz))), dir = ang(wy - sy, wz - sz), s = g.fore ? -1 : 1;
        const a1 = dir + s * Math.acos(sat((g.l1 * g.l1 + d * d - g.l2 * g.l2) / (2 * g.l1 * d))), ey = -g.l1 * cos(a1), ez = g.l1 * sin(a1), a2 = ang(-d * cos(dir) - ey, d * sin(dir) - ez);
        const r1 = g.a1 - a1, r2 = g.a2 - a2;
        k.a.rotation.set(r1 - th, 0, 0); k.b.rotation.x = r2 - r1; k.c.rotation.x = foot - r2; k.d.rotation.x = o['q' + i] - foot;
        if (!g.fore) { k.a.rotation.order = 'YXZ'; k.a.rotation.y = g.s * o.splay; }
      });
      tail.forEach((b, i) => { const wag = i > 5 ? o.y1 * 1.2 : o.y1; if (!i) b.quaternion.setFromAxisAngle(AX, -o.hip).multiply(Q.setFromAxisAngle(AY, o.y0)).multiply(Q.setFromAxisAngle(AX, o.t0)); else b.rotation.set((i < 3 ? o.t1 : i < 6 ? o.t2 : o.t3) + (i === 1 ? o.lift : 0), wag + (i > 1 ? o.curl : 0), 0); });
      const shut = max(o.squint, during(t + phase, 3.7, 0, .13) ? 1 : 0);
      eyes.forEach(([u, d]) => { u.rotation.x = -mix(.6, .02, shut); d.rotation.x = mix(.62, .0, shut); });
      ears.forEach((e, i) => { const s = i ? 1 : -1, tw = during(t + phase + i * 1.9, 5.3, 0, .22) ? sin(t * 40) * .28 : 0; e.rotation.set(-.12, s * .42 + tw, -s * .3, 'YXZ'); });
    }
    pose('stand', 0, 0); lastT = -1e9;
    return me;
  };
})();
