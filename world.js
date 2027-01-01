// 5つの場所をつなぐ: 海沿いの道、渡船、案内板、地図。どの場所も正面が北なので、左が西、右が東
'use strict';
// 湾を囲む輪: 砂浜(西) ― 河口の橋 ― 漁港(南) ― 火力発電所(東) は道で、発電所 ― 沖の消波ブロック(北東) ― 砂浜 は渡船でつながる
// at: 足を踏み入れると船に乗る範囲 [x0, x1, z0, z1]。陸の道は、乗り場からセグウェイで行く(trail.js): seam は林道・海岸の道につながる所の x、road は道の中央の z、lat は左側を走る時の中央からのずれ。start: その口から出てきた時に立つ所 [x, z, 向き]
const WEST = Math.PI / 2, EAST = -Math.PI / 2, SOUTH = Math.PI;
const EXITS = [
  { west: { to: 1, out: 'east', seam: -210, road: 26.6, lat: 1, start: [-58, 26.6, EAST] }, east: { to: 4, out: 'west', seam: 225, road: 26.6, lat: 1, start: [58, 26.6, WEST] } },
  { west: { to: 2, out: 'east', seam: -200, road: 2.5, lat: .6, start: [-38, 2.5, EAST] }, east: { to: 0, out: 'west', seam: 200, road: 2.5, lat: .6, start: [38, 2.5, WEST] } },
  { east: { to: 1, out: 'west', seam: 200, road: 23, lat: 0, start: [37.5, 23, WEST] }, ferry: { to: 3, out: 'ferryWest', at: [-23, -18, -12, -9.9], start: [-21.5, -6.5, SOUTH] } },
  { ferryEast: { to: 4, out: 'ferry', at: [10.9, 13.1, 28.5, 30], start: [12, 26, 0] }, ferryWest: { to: 2, out: 'ferry', at: [-13.1, -10.9, 28.5, 30], start: [-12, 26, 0] } },
  { west: { to: 0, out: 'east', seam: -215, road: 8, lat: 1, start: [-37, 8, EAST] }, ferry: { to: 3, out: 'ferryEast', at: [-30, -27, -1.6, -.2], start: [-26, -.9, EAST] } }
];

// ---------------- 渡しのボート ----------------
// 船外機つきのアルミ艇(長さ約3.9m): 紺の船べり、銀の船底とふち、灰色の内側、腰掛け3つ。舳先は +x
function skiff(g) {
  const L = 3.9, N = 36, blue = phong(0x16308c, 110), silver = phong(0xc3c9cd, 110), inner = lam(0xc4c9c8, { side: THREE.DoubleSide }), seat = phong(0xb4baba, 30), dark = phong(0x1c1f22, 50), cowl = phong(0xa3a6a2, 45);
  inner.userData.noShadow = true;                                            // 薄い板の内側に、外板の影のしま模様を出さない
  blue.side = silver.side = seat.side = THREE.DoubleSide;
  const sq = (k, p) => Math.pow(Math.max(0, k), p);
  const wide = u => .76 * (.93 + .07 * Math.min(1, u * 4)) * Math.sqrt(Math.max(0, 1 - sq((u - .38) / .62, 2.6))), low = u => .62 * Math.sqrt(Math.max(0, 1 - sq((u - .25) / .75, 2)));
  const top = u => .47 + .2 * u * u, keel = u => -.16 + .5 * sq((u - .62) / .38, 2.4), chine = u => keel(u) + .1 + .05 * u;
  // k: 0 船底の中央、1 船底の角、2 ふち。inset は板の厚み
  const at = (u, k, s, inset) => {
    const x = -L / 2 + L * u - (2 - k) * .2 * sq(u, 5), a = k <= 1 ? [0, keel(u), low(u), chine(u)] : [low(u), chine(u), wide(u), top(u)], t = k <= 1 ? k : k - 1;
    return [x - (u > .9 ? inset : 0), a[1] + (a[3] - a[1]) * t + (k < 1 ? inset : 0), s * Math.max(0, a[0] + (a[2] - a[0]) * t + (k > 1 ? Math.sin(t * Math.PI) * .03 : 0) - inset)];
  };
  const skin = (k0, k1, rows, inset, mat) => { for (const s of [-1, 1]) {
    const pos = [], idx = [];
    for (let i = 0; i <= N; i++) for (let j = 0; j <= rows; j++) pos.push(...at(i / N, k0 + (k1 - k0) * j / rows, s, inset));
    for (let i = 0; i < N; i++) for (let j = 0; j < rows; j++) { const a = i * (rows + 1) + j, b = a + rows + 1; s > 0 ? idx.push(a, b, a + 1, a + 1, b, b + 1) : idx.push(a, a + 1, b, a + 1, b + 1, b); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals(); add(geo, mat, 0, 0, 0, g);
  } };
  skin(0, 1, 3, 0, silver); skin(1, 1.16, 1, 0, silver); skin(1.16, 2, 5, 0, blue); skin(1, 2, 5, .025, inner);
  const line = (k, r, mat, lift) => { for (const s of [-1, 1]) add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 25 }, (_, i) => { const p = at(i / 24, k, s, 0); return V(p[0], p[1] + lift, p[2]); })), 60, r, 6), mat, 0, 0, 0, g); };
  line(2, .024, silver, .005); line(1.16, .011, silver, 0);                   // ふちと、紺と銀の境のモール
  // 高さ y での、船の内側の [前後の位置, 幅の半分]
  const room = (u, y) => {
    const a = keel(u), b = chine(u), c = top(u), k = y < b ? Math.max(0, (y - a) / (b - a)) : 1 + Math.min(1, (y - b) / (c - b)), w = y < a ? 0 : k < 1 ? low(u) * k : low(u) + (wide(u) - low(u)) * (k - 1);
    return [-L / 2 + L * u - (2 - k) * .2 * sq(u, 5), Math.max(0, w - .035)];
  };
  // 船の内側いっぱいの板。u0〜u1 は前後の範囲、y は高さ(関数なら前後で変わる)
  const plate = (u0, u1, y, mat, to = g) => {
    const n = 24, pos = [], uv = [], idx = [], yy = typeof y === 'function' ? y : () => y;
    for (let i = 0; i <= n; i++) { const u = u0 + (u1 - u0) * i / n, h = yy(u), [x, w] = room(u, h); pos.push(x, h, -w, x, h, w); uv.push(x, -w, x, w); if (i < n) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals(); return add(geo, mat, 0, 0, 0, to);
  };
  const wallAt = (u, y0, y1, mat) => {                                        // 船を横切る、縦の板
    const [x0, a] = room(u, y0), [x1, b] = room(u, y1), x = (x0 + x1) / 2, geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([x, y0, -a, x, y0, a, x, y1, b, x, y1, -b], 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); geo.setIndex([0, 1, 2, 0, 2, 3]); geo.computeVertexNormals(); add(geo, mat, 0, 0, 0, g);
  };
  plate(.01, .86, .02, seat);                                                 // 床
  const lid = plate(0, .97, .36, new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide })); lid.renderOrder = .5; lid.castShadow = false;   // 見えないふた: 船の中に海の水面を描かせない
  for (const [inset, mat] of [[0, blue], [.03, inner]]) {                     // 船尾の板
    const s = new THREE.Shape(), q = [[0, 0], [1, 0], [2, 0]].map(([k]) => at(0, k, 1, 0)); s.moveTo(-q[2][2], q[2][1]); s.lineTo(-q[1][2], q[1][1]); s.lineTo(0, q[0][1]); s.lineTo(q[1][2], q[1][1]); s.lineTo(q[2][2], q[2][1]);
    const geo = new THREE.ShapeGeometry(s); geo.rotateY(Math.PI / 2); add(geo, mat, -L / 2 + inset, 0, 0, g);
  }
  add(box(.05, .05, 1.45), silver, -L / 2, top(0), 0, g);
  const bench = (u0, u1, open) => {                                           // 腰掛け。後ろの2つは箱、前の1つは板だけ
    plate(u0, u1, .31, seat); wallAt(u0, open ? .26 : .02, .31, seat); wallAt(u1, open ? .26 : .02, .31, seat);
    if (!open) for (const s of [-1, 1]) { const u = (u0 + u1) / 2, [x, w] = room(u, .36); for (let i = -4; i <= 4; i++) add(cylg(.014, .014, .17, 6), seat, x + i * .034, .385, s * (w - .02), g).rotation.x = s * .25; }   // 両わきの、ギザギザの当て板
  };
  bench(.14, .27); bench(.45, .57); bench(.74, .8, true);
  for (const u of [.33, .39, .63, .69]) { const [x, w] = room(u, .035); add(box(.03, .03, w * 1.96), seat, x, .035, 0, g); }   // 床の補強
  plate(.83, .985, u => top(u) + .004, silver); wallAt(.83, top(.83) - .05, top(.83) + .004, silver);   // 舳先の三角の甲板
  add(box(.16, .03, .2), silver, 1.87, .675, 0, g); add(new THREE.TorusGeometry(.035, .011, 6, 16), silver, 1.87, .72, 0, g);
  // ロープ: 舳先の輪から甲板をわたり、前の腰掛けの手前で床へ下りて、下をくぐり、左の床にとぐろを巻く(外から内へ、2段目は内から外へ。重ならない間隔で)
  const rope = lam(0xd8cfa4), coil = [V(1.87, .74, 0), V(1.7, .69, .03), V(1.38, .665, 0), V(1.27, .63, -.01), V(1.225, .5, -.02), V(1.215, .25, -.03), V(1.18, .07, -.05), V(1.08, .037, -.09), V(.96, .05, -.16)];
  const TURNS = 4, STEPS = 14;
  for (let i = 0; i <= TURNS * STEPS * 2; i++) { const a = .5 - i / STEPS * 6.283, k = i / STEPS, q = k < TURNS ? .2 - k * .03 : .08 + (k - TURNS) * .03; coil.push(V(.69 + Math.cos(a) * q, .064 + .026 * Math.min(1, Math.max(0, k - TURNS + .5)), -.25 - Math.sin(a) * q)); }
  add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coil), 420, .0125, 5), rope, 0, 0, 0, g);
  // 積み荷: 左にクーラーボックス、右にガソリンタンク、前の床に救命浮環
  const tube = (pts, r, mat, n, to, closed) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, !!closed), n, r, 6, !!closed), mat, 0, 0, 0, to);
  const block = (w, h, d, r, mat, x, y, z, to, soft = .012) => {              // 角の丸い箱。x・z は中心、y は底
    const s = new THREE.Shape(), a = w / 2 - soft, b = d / 2 - soft, q = r - soft;
    s.moveTo(-a + q, -b); s.lineTo(a - q, -b); s.quadraticCurveTo(a, -b, a, -b + q); s.lineTo(a, b - q); s.quadraticCurveTo(a, b, a - q, b); s.lineTo(-a + q, b); s.quadraticCurveTo(-a, b, -a, b - q); s.lineTo(-a, -b + q); s.quadraticCurveTo(-a, -b, -a + q, -b);
    const geo = new THREE.ExtrudeGeometry(s, { depth: h - soft * 2, bevelEnabled: true, bevelThickness: soft, bevelSize: soft, bevelSegments: 3, curveSegments: 5 }); geo.rotateX(-Math.PI / 2); geo.translate(0, soft, 0); return add(geo, mat, x, y, z, to);
  };
  const ice = new THREE.Group(), gas = new THREE.Group(); ice.position.set(-.43, .05, -.23); gas.position.set(-.5, .05, .225); g.add(ice, gas);
  const white = phong(0xeff2f2, 50), teal = phong(0x1f7fb0, 50);
  block(.24, .17, .36, .03, teal, 0, 0, 0, ice); block(.25, .014, .37, .032, white, 0, .166, 0, ice, .004); block(.256, .042, .376, .034, white, 0, .182, 0, ice);   // 本体、合わせ目、ふた
  block(.17, .008, .28, .03, phong(0xdfe5e6, 50), 0, .222, 0, ice, .003);    // ふたの上の段
  add(box(.014, .07, .07), white, -.126, .165, 0, ice); add(box(.008, .02, .05), dark, -.135, .15, 0, ice);   // 留め具
  for (const s of [-1, 1]) { add(cylg(.014, .014, .02, 10), dark, 0, .15, s * .184, ice).rotation.x = Math.PI / 2; }
  tube([V(0, .15, -.196), V(.05, .165, -.2), V(.105, .2, -.198), V(.128, .238, -.17), V(.135, .246, 0), V(.128, .238, .17), V(.105, .2, .198), V(.05, .165, .2), V(0, .15, .196)], .008, dark, 48, ice);   // 倒した持ち手
  // ガソリンタンク(12L ほど): 手前の端が一段高く、そこから細長い持ち手が奥の大きなふたへ伸びる。左奥に黄色いラベル、右にホースの口
  const fuel = phong(0xc8201a, 70);
  block(.39, .135, .26, .05, fuel, 0, 0, 0, gas, .024); block(.4, .05, .268, .052, fuel, 0, .012, 0, gas, .01);   // 本体と、すその張り出し
  block(.115, .17, .262, .045, fuel, -.138, 0, 0, gas, .024);               // 手前の一段高いところ
  tube([V(-.1, .15, 0), V(-.07, .168, 0), V(-.02, .172, 0), V(.025, .17, 0), V(.05, .155, 0), V(.056, .125, 0)], .0145, fuel, 28, gas);   // 持ち手
  add(cylg(.04, .046, .016, 24), fuel, .118, .14, 0, gas); add(cylg(.041, .041, .026, 24), dark, .118, .158, 0, gas); add(cylg(.012, .015, .014, 12), dark, .118, .177, 0, gas);   // ふたと空気ねじ
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; add(box(.014, .028, .012), dark, .118 + Math.cos(a) * .041, .158, Math.sin(a) * .041, gas).rotation.y = -a; }   // ふたのまわりの滑り止め
  add(box(.1, .002, .052), lam(0xf2d21c), .1, .136, -.082, gas); for (let i = 0; i < 7; i++) add(box(.004, .0008, .042 - (i % 3) * .006), lam(0x6b5c12), .062 + i * .0125, .1374, -.082, gas);   // 注意書きのラベル
  add(cylg(.019, .021, .022, 14), dark, .03, .144, .078, gas); add(cylg(.006, .006, .04, 8), phong(0xb9bec0, 90), .055, .153, .078, gas).rotation.z = Math.PI / 2;   // ホースの口
  tube([V(-.44, .203, .298), V(-.4, .205, .3), V(-.36, .19, .325), V(-.37, .12, .375), V(-.45, .07, .395), V(-.62, .066, .395), V(-.79, .08, .39), V(-.858, .17, .38), V(-.895, .312, .372), V(-.97, .329, .37), V(-1.15, .327, .36), V(-1.34, .329, .34), V(-1.42, .3, .32), V(-1.47, .12, .29), V(-1.6, .045, .24), V(-1.8, .06, .17), V(-1.9, .3, .1), V(-1.95, .6, .06), V(-2.04, .68, .04)], .008, dark, 150, g);   // 船外機への燃料ホース
  const bulb = add(new THREE.SphereGeometry(.024, 12, 10), dark, -1.15, .334, .36, g); bulb.scale.set(2.1, 1, 1); bulb.rotation.y = .08;   // 手で押すポンプ
  // 救命浮環: 朱色の輪に白い反射帯が4本。帯と帯の間のくぼみから、白い綱がたるんで輪の外を回る
  const ring = new THREE.Group(), cord = lam(0xf1f0ea); ring.position.set(.66, .098, .25); ring.rotation.set(Math.PI / 2, 0, .35); g.add(ring);
  const buoy = add(new THREE.TorusGeometry(.155, .048, 16, 48), phong(0xf03a1c, 60), 0, 0, 0, ring); buoy.scale.z = .88;
  for (let i = 0; i < 4; i++) {
    const c = i * Math.PI / 2, k = c + Math.PI / 4, P = (a, r, z) => V(Math.cos(a) * r, Math.sin(a) * r, z), W = .3;
    const band = add(new THREE.TorusGeometry(.155, .0492, 16, 5, W), white, 0, 0, 0, ring); band.rotation.z = c - W / 2; band.scale.z = .88;
    const dent = add(new THREE.SphereGeometry(.02, 12, 8), phong(0xa82412, 30), Math.cos(k) * .196, Math.sin(k) * .196, -.008, ring); dent.scale.set(1, 1, .8);
    tube([P(k, .204, -.006), P(k + .12, .217, .012), P(k + .4, .222, .034), P(k + .785, .224, .038), P(k + 1.17, .222, .034), P(k + 1.45, .217, .012), P(k + Math.PI / 2, .204, -.006)], .0065, cord, 24, ring);
  }
  add(new THREE.TorusGeometry(.04, .01, 6, 16), silver, 1.79, .4, 0, g);       // 綱を結ぶ輪
  for (const s of [-1, 1]) add(box(.24, .03, .16), silver, -1.85, .49, s * .66, g);
  // 船外機: 灰色のカバー、黒い継ぎ目、取り付け金具、脚、かじ取りの柄
  const m = new THREE.Group(); m.position.set(-2.1, .62, 0); g.add(m);
  // カバーは平らな面の組み合わせ。断面ごとに [前後, 下の幅, 下の高さ, 肩の幅, 肩の高さ, 天面の幅, 天面の高さ]
  const CUT = [[.215, .116, 0, .11, .18, .09, .205], [.19, .13, 0, .122, .196, .098, .234], [.03, .152, .002, .142, .232, .107, .29], [-.135, .163, .006, .152, .264, .113, .345], [-.262, .167, .01, .155, .286, .112, .31], [-.298, .162, .012, .15, .284, .106, .29]];   // 後ろへ行くほど、少し高く広い
  const fx = (c, y) => c[0] + (c[0] < -.2 ? .09 * y : c[0] > .15 ? -.1 * y : 0);   // 前と後ろの面は、わずかに内へ倒れる
  cowl.side = THREE.DoubleSide;
  const face = (rows, mat = cowl) => {                                        // rows[i][k] の点を張った1枚の面。面ごとに分けるので、角が立つ
    const n = rows[0].length, pos = rows.flat(2), idx = [];
    for (let r = 0; r < rows.length - 1; r++) for (let k = 0; k < n - 1; k++) { const a = r * n + k; idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals(); return add(geo, mat, 0, 0, 0, m);
  };
  const edge = (pts, r, mat, closed) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => V(...p)), !!closed, 'catmullrom', .15), pts.length * 8, r, 6, !!closed), mat, 0, 0, 0, m);
  const mid = (a, b) => { const o = []; for (let i = 0; i <= 8; i++) { const q = i / 8; o.push(a.map((v, k) => v + (b[k] - v) * q)); } return o; };
  // 前の角から後ろの角までは、ゆるくふくらんだひと続きの面にする
  const long = new THREE.CatmullRomCurve3([1, 2, 3].map(i => V(CUT[i][1], CUT[i][3], CUT[i][5]))), high = new THREE.CatmullRomCurve3([1, 2, 3].map(i => V(CUT[i][2], CUT[i][4], CUT[i][6])));
  const body = Array.from({ length: 13 }, (_, i) => { const q = i / 12, w = long.getPoint(q), h = high.getPoint(q), x = q < .5 ? CUT[1][0] + (CUT[2][0] - CUT[1][0]) * q * 2 : CUT[2][0] + (CUT[3][0] - CUT[2][0]) * (q * 2 - 1); return [x, w.x, h.x, w.y, h.y, w.z, h.z]; });
  for (const part of [mid(CUT[0], CUT[1]), body, mid(CUT[3], CUT[4]), mid(CUT[4], CUT[5])]) {
    for (const s of [-1, 1]) { face(part.map(c => [[fx(c, c[2]), c[2], s * c[1]], [fx(c, c[4]), c[4], s * c[3]]])); face(part.map(c => [[fx(c, c[4]), c[4], s * c[3]], [fx(c, c[6]), c[6], s * c[5]]])); }
    face(part.map(c => [[fx(c, c[6]), c[6], -c[5]], [fx(c, c[6]), c[6], c[5]]]));
  }
  for (const c of [CUT[0], CUT[5]]) { const p = k => [fx(c, c[k + 1]), c[k + 1], c[k]], e = v => [v[0], v[1], -v[2]]; face([[e(p(1)), p(1)], [e(p(3)), p(3)], [e(p(5)), p(5)]]);   // 前と後ろの面
    for (const s of [-1, 1]) edge([1, 3, 5].map(k => [fx(c, c[k + 1]) * .992, c[k + 1], s * (c[k] - .004)]), .007, cowl); }
  for (const s of [-1, 1]) { edge(CUT.map(c => [fx(c, c[4]), c[4] - .003, s * (c[3] - .004)]), .007, cowl); edge(CUT.map(c => [fx(c, c[6]), c[6] - .003, s * (c[5] - .004)]), .007, cowl); }   // 角の丸み
  const rim = [...CUT.map(c => [c[0], c[2], c[1]]), ...CUT.slice().reverse().map(c => [c[0], c[2], -c[1]])];
  for (const d of [-.008, .006]) edge(rim.map(p => [p[0], p[1] + d, p[2]]), .012, dark, true);                                        // ふちの黒いゴム
  { const ring = (x, k, w, y) => [...rim, rim[0]].map(p => [x + p[0] * k, y, p[2] * w]); const A = ring(0, .96, .94, 0), B = ring(-.005, .88, .84, -.045), C = ring(.0, .42, .36, -.2); face([A, B]); face([B, C]); }   // カバーの下: 脚へ向けて斜めにすぼまる
  { const a = CUT[3], b = CUT[4], at = (q, s) => { const y = a[6] + (b[6] - a[6]) * q, x = a[0] + (fx(b, b[6]) - a[0]) * q; return [x - .004, y + .005, s * (a[5] + (b[5] - a[5]) * q - .02)]; }; face([[at(.0, -1), at(.0, 1)], [at(.96, -1), at(.96, 1)]], dark); }   // 天面の後ろの、黒い吸気口
  // 文字: 両わきに HONDA、後ろの面に 9.9
  // 字体は端末のフォントに頼らず、図形で描く。1文字の高さを 1 とする
  const letters = (w, h, draw) => new THREE.MeshLambertMaterial({ alphaTest: .45, side: THREE.DoubleSide, map: canvasTex(w, h, c => { c.clearRect(0, 0, w, h); c.fillStyle = '#15171a'; draw(c); }, 1, 1) });
  const bars = (c, l) => l.forEach(b => c.fillRect(...b)), poly = (c, p) => { c.beginPath(); p.forEach(q => c.lineTo(...q)); c.fill(); };
  const SLAB = {                                                             // 横に広い、太い飾り足つきの字
    H: c => bars(c, [[.15, 0, .3, 1], [.85, 0, .3, 1], [.03, 0, .54, .15], [.03, .85, .54, .15], [.73, 0, .54, .15], [.73, .85, .54, .15], [.4, .42, .5, .16]]),
    O: c => { c.beginPath(); c.ellipse(.65, .5, .62, .52, 0, 0, 7); c.ellipse(.65, .5, .3, .36, 0, 0, 7); c.fill('evenodd'); },
    N: c => { bars(c, [[.17, 0, .17, 1], [.96, 0, .17, 1], [.03, .85, .46, .15], [.03, 0, .4, .15], [.8, 0, .48, .15]]); poly(c, [[.17, 0], [.55, 0], [1.13, 1], [.8, 1]]); },
    D: c => { bars(c, [[.15, 0, .3, 1], [.03, 0, .5, .15], [.03, .85, .5, .15]]); c.beginPath(); c.moveTo(.4, 0); c.bezierCurveTo(1.5, -.02, 1.5, 1.02, .4, 1); c.lineTo(.4, .85); c.bezierCurveTo(1.06, .87, 1.06, .13, .4, .15); c.fill(); },
    A: c => { poly(c, [[.5, 0], [.76, 0], [.34, 1], [.17, 1]]); poly(c, [[.5, 0], [.82, 0], [1.2, 1], [.84, 1]]); bars(c, [[.36, .6, .6, .14], [.02, .86, .46, .14], [.7, .86, .6, .14]]); }
  };
  const honda = (c, x, y, k) => { [...'HONDA'].forEach((ch, n) => { c.save(); c.translate(x + n * 1.33 * k, y); c.scale(k, k); SLAB[ch](c); c.restore(); }); };
  const nine = (c, x, y, w, h) => {                                          // 角の丸い四角から作った、太い 9
    const R = (a, b, p, q, r) => { c.moveTo(a + r, b); c.arcTo(a + p, b, a + p, b + q, r); c.arcTo(a + p, b + q, a, b + q, r); c.arcTo(a, b + q, a, b, r); c.arcTo(a, b, a + p, b, r); c.closePath(); };
    c.save(); c.translate(x, y); c.scale(w, h);
    c.beginPath(); R(0, 0, 1, .66, .2); R(.33, .18, .33, .28, .07); c.fill('evenodd');
    c.beginPath(); R(.66, .2, .34, .8, .16); c.fill(); c.beginPath(); R(0, .78, 1, .22, .1); c.fill(); c.fillRect(0, .72, .33, .16); c.restore();
  };
  const sheet = (rows, mat) => { const n = rows.length - 1, geo = new THREE.BufferGeometry(), idx = []; for (let k = 0; k < n; k++) idx.push(k * 2, k * 2 + 2, k * 2 + 1, k * 2 + 1, k * 2 + 2, k * 2 + 3);
    geo.setAttribute('position', new THREE.Float32BufferAttribute(rows.flat(2), 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(rows.flatMap((_, k) => [k / n, 0, k / n, 1]), 2)); geo.setIndex(idx); geo.computeVertexNormals(); return add(geo, mat, 0, 0, 0, m); };
  const maker = letters(768, 128, c => honda(c, 20, 10, 108)), side = x => { const k = Math.max(1, body.findIndex(c => c[0] <= x)), a = body[k - 1], b = body[k], q = (x - a[0]) / (b[0] - a[0]); return a.map((v, n) => v + (b[n] - v) * q); };
  for (const s of [-1, 1]) sheet(Array.from({ length: 13 }, (_, k) => { const x = s > 0 ? -.1 + k / 12 * .27 : .17 - k / 12 * .27, c = side(x), top = c[4] - .018, on = y => [x, y, s * (c[1] + (c[3] - c[1]) * (y - c[2]) / (c[4] - c[2]) + .0025)]; return [on(top - .046), on(top)]; }), maker);
  { const c = CUT[5], on = (z, y) => [fx(c, y) - .003, y, z]; sheet([[on(-.11, .135), on(-.11, .245)], [on(.11, .135), on(.11, .245)]], letters(512, 256, c => { honda(c, 160, 14, 29); nine(c, 36, 66, 208, 172); nine(c, 268, 66, 208, 172); c.fillRect(247, 214, 18, 24); })); }
  add(box(.01, .035, .09), dark, .205, .12, 0, m); const pull = add(cylg(.011, .011, .075, 8), dark, .226, .113, 0, m); pull.rotation.x = Math.PI / 2;   // 始動ロープの取っ手
  add(box(.17, .36, .075), cowl, .0, -.37, 0, m); for (const y of [-.4, -.45]) add(box(.21, .014, .1), cowl, .005, y, 0, m);   // 脚と、しぶきよけの段
  add(box(.33, .016, .16), cowl, -.07, -.54, 0, m); add(box(.13, .3, .035), cowl, .0, -.68, 0, m); add(cylg(.045, .03, .24, 12), cowl, -.04, -.66, 0, m).rotation.z = Math.PI / 2;
  for (let k = 0; k < 3; k++) { const b = add(box(.012, .11, .07), dark, -.18, -.66, 0, m); b.rotation.set(k * 2.094, .5, 0); b.translateY(.06); }   // プロペラ
  add(box(.17, .05, .2), silver, .09, -.1, 0, m); for (const s of [-1, 1]) { add(box(.05, .26, .04), silver, .17, -.2, s * .09, m); const screw = add(cylg(.014, .014, .1, 8), dark, .22, -.24, s * .09, m); screw.rotation.z = Math.PI / 2; }   // 船尾の板をはさむ金具
  { const h = new THREE.Group(); h.position.set(.12, -.07, .06); h.rotation.set(0, -.12, -.16); m.add(h); add(box(.3, .055, .05), silver, .15, 0, 0, h); const grip = add(cylg(.024, .028, .2, 14), dark, .4, 0, 0, h); grip.rotation.z = Math.PI / 2; }   // かじ取りの腕と握り
  // 浜へ引き上げる時の車輪(はね上げてある)
  for (const s of [-1, 1]) { const w = add(cylg(.13, .13, .07, 20), dark, -2.06, .62, s * .56, g); w.rotation.x = Math.PI / 2; const h = add(cylg(.07, .07, .075, 16), phong(0xd02822, 60), -2.06, .62, s * .56, g); h.rotation.x = Math.PI / 2; add(box(.04, .3, .03), silver, -2.0, .48, s * .5, g); }
  g.userData.soft = true;
}

// ---------------- つなぐ道と陸地 ----------------
{
  const [port, river, beach, offshore, plant] = scenery;
  const many = (n, f) => Array.from({ length: n }, f), steel = phong(0x8d959b, 60), plate = lam(0x5c666c);
  const put = (w, h, d, m, x, y, z, parent) => add(box(w, h, d), m, x, y, z, parent);
  // 案内板: 青い板に、矢印と行き先。yaw は板の正面の向き(0 で南から見える)
  const sign = (parent, x, z, yaw, rows, y = DECK) => {
    const g = new THREE.Group(), H = rows.length * .62 + .12; g.position.set(x, y, z); g.rotation.y = yaw; parent.add(g);
    for (const s of [-1, 1]) add(cylg(.045, .045, 1.5 + H, 10), steel, s * 1.05, (1.5 + H) / 2, -.05, g);
    put(2.7, H, .05, plate, 0, 1.5 + H / 2, 0, g);
    const face = canvasTex(1024, Math.round(1024 * H / 2.7), (c, w, h) => {
      h = h || Math.round(1024 * H / 2.7); w = w || 1024;
      c.fillStyle = '#14508c'; c.fillRect(0, 0, w, h); c.strokeStyle = '#f4f6f8'; c.lineWidth = 10; c.strokeRect(14, 14, w - 28, h - 28);
      c.fillStyle = '#f4f6f8'; c.textBaseline = 'middle';
      rows.forEach(([arrow, ja, en], i) => {
        const cy = 24 + (h - 48) * (i + .5) / rows.length, right = arrow === '→', ax = right ? w - 105 : 105, a = { '→': 0, '←': Math.PI, '↑': -Math.PI / 2 }[arrow];
        c.save(); c.translate(ax, cy); c.rotate(a); c.beginPath(); c.moveTo(56, 0); c.lineTo(4, -48); c.lineTo(4, -18); c.lineTo(-52, -18); c.lineTo(-52, 18); c.lineTo(4, 18); c.lineTo(4, 48); c.fill(); c.restore();
        c.textAlign = right ? 'right' : 'left'; const tx = right ? w - 190 : 190, fit = (t, size, yy, weight) => { c.font = `${weight} ${size}px sans-serif`; c.fillText(t, tx, yy, w - 240); };
        fit(ja, 76, cy - 44, 700); fit(en, 76, cy + 46, 600);
      });
    }, 1, 1);
    add(new THREE.PlaneGeometry(2.64, H - .06), lam(0xffffff, { map: face }), 0, 1.5 + H / 2, .03, g);
  };
  const asphalt = (w, d) => lam(0xffffff, { map: canvasTex(256, 256, speckle('#5f6265'), w / 6, d / 6) }), line = lam(0xe8e8e2), earth = turf(0x627f3d);
  // 道: 東西にのびる舗装。両端の白線と、中央の破線
  const road = (parent, x0, x1, z, half, y = DECK) => {
    const w = x1 - x0, x = (x0 + x1) / 2;
    const n = Math.ceil(w / 16); add(new THREE.BoxGeometry(w, .05, half * 2, n, 1, 1), asphalt(w, half * 2), x, y + .005, z, parent);   // 長い一枚板は、遠くまでの奥行きが粗くなって白線を隠すので、区切る
    for (const s of [-1, 1]) for (let i = 0; i < n; i++) put(w / n, .012, .13, line, x0 + w * (i + .5) / n, y + .035, z + s * (half - .25), parent);   // 細長すぎる形は、線が途切れて見えるので短く分ける
    for (let k = x0 + 2; k < x1 - 2; k += 6) put(2.6, .012, .11, line, k + 1.3, y + .035, z, parent);
  };
  // 陸: 上は草地、海側は石積みの護岸
  const land = (parent, x0, x1, z0, z1) => put(x1 - x0, 5, z1 - z0, earth, (x0 + x1) / 2, DECK - 2.53, (z0 + z1) / 2, parent);
  const shore = (parent, x0, x1, z) => {
    put(x1 - x0, 4.6, .4, lam(0x55584f), (x0 + x1) / 2, DECK - 2.55, z + .1, parent);   // 水の中に、草地の色が見えないように
    put(x1 - x0, .3, .7, lam(0xa5a298), (x0 + x1) / 2, DECK - .1, z + .2, parent);
    Foliage.scatter(parent, 'rock', many(Math.round((x1 - x0) * .9), () => ({ x: rnd(x0, x1), y: rnd(-.2, .7), z: z - rnd(.1, 1.3), s: rnd(.5, 1.1) })));
  };
  const woods = (parent, n, free) => {                                       // free(x, z): 植えてよい所
    const at = (x0, x1, z0, z1, h0, h1) => () => { const s = Math.random() < .5 ? -1 : 1; return { x: s * rnd(x0, x1), y: DECK - .1, z: rnd(z0, z1), h: rnd(h0, h1) }; };
    Foliage.plant(parent, 'oak', many(n, at(0, 120, 40, 75, 4.5, 8)).filter(p => free(p.x, p.z)));
    Foliage.plant(parent, 'pine', many(Math.round(n * .7), at(60, 130, 8, 45, 3.5, 6)).filter(p => free(p.x, p.z)));
    Foliage.grass(parent, many(600, at(57, 88, 14, 36)).map(p => ({ x: p.x, y: DECK - .03, z: p.z, s: rnd(.3, .7) })).filter(p => free(p.x, p.z)));
  };

  // 漁港: 倉庫の裏を通る道。岸壁の両端から先は、陸の上を西は河口へ、東は発電所へ続く
  // 海岸の道につながる所から先の陸は、別のまとまりにして、その道を走る間は消す(山や砂浜の地形と重なるため)
  const beyond = harbor.beyond = {}, apart = (i, make) => { const g = beyond[i] = new THREE.Group(); scenery[i].add(g); make(g); };
  const E0 = EXITS[0].east.seam, W4 = EXITS[4].west.seam;
  land(port, -300, -56, 17, 30); shore(port, -225, -56, 17); land(port, 56, E0, 17, 30); shore(port, 56, E0, 17);
  land(port, -300, E0, 30, 232); land(port, E0, 300, 125, 232); road(port, -300, E0, 26.6, 2.2);
  apart(0, g => { land(g, E0, 300, 17, 30); land(g, E0, 300, 30, 125); road(g, E0, 300, 26.6, 2.2); });
  woods(port, 48, (x, z) => (z > 32 || Math.abs(x) > 58) && z > 19.5 && Math.abs(z - 26.6) > (z < 26.6 ? 3.4 : 4.5) && Math.hypot(Math.abs(x) - 59.4, z - 23) > 4);   // セグウェイのポートの所はあける
  for (const x of [-74, -48, -25, 1, 28, 50, 76]) harbor.mercury(port, x, DECK, 29.25, 0, -1, .8);
  sign(port, 1.5, 11, Math.PI, [['←', '火力発電所', 'Power Plant'], ['→', '河口の橋・砂浜', 'River Bridge / Beach']]);
  sign(port, -53.5, 23.4, WEST, [['↑', '河口の橋・砂浜', 'River Bridge / Beach']]);
  sign(port, 53.5, 23.4, EAST, [['↑', '火力発電所', 'Power Plant']]);

  // 渡船: 岸に横づけした船と、歩み板
  const moored = harbor.ferries = [];
  const ferry = (parent, x, z, side, at, exit) => {                          // side: 岸のある方(+1 で南)
    const g = new THREE.Group(); g.position.set(x, 0, z); parent.add(g); skiff(g); bobbing.push({ g, ph: rnd(0, 6), calm: .4 }); moored.push({ g, at, exit });
    const wall = z + side * 1.35 - side * .1;                                // 岸壁の、はしごと手すり
    for (const s of [-1, 1]) { put(.05, 2.5, .05, steel, x + s * .24, DECK - .5, wall, parent); put(.05, .05, .5, steel, x + s * .24, DECK + .73, wall + side * .22, parent); put(.05, .73, .05, steel, x + s * .24, DECK + .36, wall + side * .45, parent); }
    for (let y = -.6; y < DECK; y += .3) put(.48, .035, .035, steel, x, y, wall, parent);
  };

  // 河口: 橋の先は、もとからある道路
  sign(river, 3.5, 4.62, Math.PI, [['←', '漁港・火力発電所', 'Harbor / Power Plant'], ['→', '砂浜', 'Sandy Beach']]);
  sign(river, -41, 5.9, WEST, [['↑', '砂浜', 'Sandy Beach']]);
  sign(river, 41, 5.9, EAST, [['↑', '漁港・火力発電所', 'Harbor / Power Plant']]);

  // 砂浜: 東の松林を抜ける小道
  { const g = new THREE.PlaneGeometry(1, 1, 150, 8), P = g.attributes.position, U = g.attributes.uv, color = [];
    for (let i = 0; i < P.count; i++) { const u = P.getX(i) + .5, v = P.getY(i), x = 19 + u * 184, z = 23 - v * 3.6 + Math.sin(x * .21) * .35, e = Math.min(1, u * 15) * (1 - Math.pow(Math.abs(v) * 2, 4));
      P.setXYZ(i, x, coastH(x, z) + .025, z); U.setXY(i, x / 3, z / 3); color.push(1, 1, 1, e); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(color, 4)); g.computeVertexNormals();
    add(g, new THREE.MeshLambertMaterial({ map: canvasTex(256, 256, speckle('#b79f74'), 1, 1), vertexColors: true, transparent: true, depthWrite: false }), 0, 0, 0, beach).renderOrder = 2;
  }
  sign(beach, 4.6, 11, Math.PI, [['←', '河口の橋・漁港', 'River Bridge / Harbor'], ['→', 'ボートのりば 沖行き', 'Boat to Offshore']]);
  { // 西の端の桟橋と渡船
    const wood = aged('#8d7a60', { planks: 5, rust: .2, rx: 1, ry: 4 }), post = lam(0x55483a), soft = m => { m.userData.soft = true; return m; };
    soft(put(1.9, .12, 11.8, wood, PIER_X, PIER - .06, -5.1, beach)); soft(put(1.7, .12, 2.3, wood, PIER_X + 1.8, PIER - .06, -9.85, beach));   // 先は幅を広げた船着場
    const pile = (x, z, up) => soft(add(cylg(.1, .11, 3.1 + up, 10), post, x, PIER - 1.55 - .15 + up / 2, z, beach));
    for (const s of [-1, 1]) for (let z = -10.6; z < 0; z += 3.4) pile(PIER_X + s * .95, z, .35);
    for (const z of [-10.8, -8.9]) pile(PIER_X + 2.6, z, .35);
    for (let z = -9.6; z < 0; z += 3.4) soft(put(2, .14, .14, post, PIER_X, PIER - .2, z, beach));                                        // 床を受ける横木
    const g = new THREE.Group(); g.position.set(PIER_X - 1.9, 0, -8); g.rotation.y = Math.PI / 2; beach.add(g); skiff(g); bobbing.push({ g, ph: 1, calm: .4 }); moored.push({ g, at: 2, exit: 'ferry' });
    sign(beach, -19.6, 1.6, 0, [['↑', 'ボートのりば 沖行き', 'Boat to Offshore']], coastH(-19.6, 1.6));
  }
  sign(beach, 25, 20.4, EAST, [['↑', '河口の橋・漁港', 'River Bridge / Harbor']]);

  // 沖: 南側の船着き場。東の船は発電所へ、西の船は砂浜へ
  ferry(offshore, 12, 31.35, -1, 3, 'ferryEast'); ferry(offshore, -12, 31.35, -1, 3, 'ferryWest'); moored[moored.length - 1].g.rotation.y = Math.PI;
  sign(offshore, 2.9, 13.9, Math.PI, [['↑', 'ボートのりば', 'Boat']]);
  sign(offshore, 0, 29.3, Math.PI, [['←', 'ボート 火力発電所行き', 'Boat to Power Plant'], ['→', 'ボート 砂浜行き', 'Boat to Beach']]);
  for (const x of [-16, -8, 8, 16]) add(cylg(.16, .2, .5, 14), lam(0x23272b), x, DECK + .25, 29.3, offshore);

  // 発電所: 西は漁港へ続く道、南は陸。送電線と構内の道路も、この陸を通る
  land(plant, W4, -30, 3, 30); shore(plant, W4, -30, 3); land(plant, 66, 300, 6, 30); shore(plant, 66, 170, 6); land(plant, W4, 300, 30, 232); land(plant, -300, W4, 125, 232);
  apart(4, g => { land(g, -300, W4, 3, 30); land(g, -300, W4, 30, 125); road(g, -300, W4, 8, 2.2); });
  road(plant, W4, -25, 8, 2.2); put(7, .05, 204, asphalt(7, 204), 40, DECK + .002, 130, plant);
  woods(plant, 48, (x, z) => (z > 32 || x < -32 || x > 69) && Math.abs(x - 40) > 7 && (x > 0 || Math.abs(z - 8) > 4.5) && Math.hypot(x - 55, z - 11) > 6 && Math.hypot(x - 56, z - 70) > 7);
  { // 西の端の船着場: 岸壁から海ぎわの低い床へ、コンクリートの階段で下りる
    const { top, foot, y } = QUAY, up = DECK + .13, steps = 7, soft = m => { m.userData.soft = true; return m; }, rail = phong(0xd9b23a, 50), w = 1.6, z = -.85, tread = lam(0xffffff, { map: canvasTex(128, 128, speckle('#a9a79d'), 1, 1) });
    soft(put(1.9, 3.6, 2.2, tread, top + .95, up - 1.8, -.55, plant));                                     // 階段の上の踊り場(岸壁のふちと同じ高さ)
    for (let i = 0; i < steps; i++) { const h = y + (up - y) * (i + 1) / (steps + 1), d = (top - foot) / steps; soft(put(d + .01, h + 2, w, tread, foot + d * (i + .5), h / 2 - 1, z, plant)); soft(put(.05, .02, w, lam(0xd9b23a), foot + d * i + .03, h + .005, z, plant)); }   // 段鼻は黄色
    soft(put(4.2, 2.4, w, tread, foot - 2.1, y - 1.2, z, plant)); soft(put(4.2, .16, .12, lam(0x23272b), foot - 2.1, y - .12, z - w / 2 - .06, plant));   // 低い床と、船の当たるゴム
    const bar = (x0, y0, x1, y1, zz, r = .028) => { const m = soft(add(cylg(r, r, Math.hypot(x1 - x0, y1 - y0), 8), rail, (x0 + x1) / 2, (y0 + y1) / 2, zz, plant)); m.rotation.z = Math.atan2(y1 - y0, x1 - x0) - Math.PI / 2; };
    for (const k of [.5, .95]) { bar(foot, y + k, top, up + k, z - w / 2 + .06); bar(top, up + k, top + 1.85, up + k, z - w / 2 + .06); }   // 海側の手すり
    for (let i = 0; i <= 5; i++) { const q = i / 3, x = i <= 3 ? foot + (top - foot) * q : top + (i - 3) * .92, b = i <= 3 ? y + (up - y) * q : up; bar(x, b, x, b + .95, z - w / 2 + .06); }
    for (const k of [.5, .95]) { const m = soft(add(cylg(.028, .028, 1.6, 8), rail, top + 1.85, up + k, -.8, plant)); m.rotation.x = Math.PI / 2; }
    for (const x of [foot - .6, foot - 3.7]) soft(add(cylg(.1, .13, .3, 12), lam(0x23272b), x, y + .15, z - w / 2 + .2, plant));           // 綱をとる杭
    const g = new THREE.Group(); g.position.set(-27.4, 0, -2.55); g.rotation.y = Math.PI; plant.add(g); skiff(g); bobbing.push({ g, ph: 2, calm: .4 }); moored.push({ g, at: 4, exit: 'ferry' });
    sign(plant, -18.6, 1.15, 0, [['←', 'ボートのりば 沖行き', 'Boat to Offshore']]); harbor.mercury(plant, -19.9, DECK, 2.6, -1, 0, .8);
  }
  for (const x of [-60, -42, -27]) harbor.mercury(plant, x, DECK, 10.9, 0, -1, .8);
  sign(plant, -2.5, 11.5, Math.PI, [['→', '漁港・河口・砂浜', 'Harbor / River / Beach'], ['→', 'ボートのりば 沖行き', 'Boat to Offshore']]);
  sign(plant, -25.5, 4.6, WEST, [['↑', '漁港・河口・砂浜', 'Harbor / River / Beach']]);
}
// 芝草: 短い葉の束を描いた板を、たくさん立てる(ところどころに小さな花)
const sward = (() => {
  const tex = canvasTex(256, 64, c => { c.clearRect(0, 0, 256, 64); for (let k = 0; k < 2; k++) for (let i = 0; i < 95; i++) { const x = rnd(8, 120) + k * 128, h = rnd(18, 58) * (1 - Math.pow(Math.abs((x - k * 128 - 64) / 64), 3) * .7), b = rnd(-12, 12), g = rnd(.62, 1); c.strokeStyle = `rgb(${215 * g | 0},${235 * g | 0},${190 * g | 0})`; c.lineWidth = rnd(1.3, 2.7); c.beginPath(); c.moveTo(x, 64); c.quadraticCurveTo(x, 64 - h * .6, x + b, 64 - h); c.stroke(); if (k && i % 16 === 0) { c.fillStyle = i % 32 ? '#fff6c0' : '#ffffff'; c.beginPath(); c.arc(x + b, Math.max(4, 64 - h), 3.4, 0, 7); c.fill(); } } }, 1, 1);
  const geo = flower => { const pos = [], uv = [], nor = [], idx = []; for (const a of [0, 1.57]) { const o = pos.length / 3; for (const [i, j] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { pos.push(Math.cos(a) * i * .55, j * .3, Math.sin(a) * i * .55); uv.push((i + 1) / 4 + (flower ? .5 : 0), j); nor.push(0, 1, 0); } idx.push(o, o + 1, o + 2, o, o + 2, o + 3); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.userData.reach = 100; return g; };
  const mat = new THREE.MeshLambertMaterial({ map: tex, alphaTest: .4, side: THREE.DoubleSide }); mat.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace(/gl_FrontFacing/g, 'true'); };
  const plain = geo(false), bloom = geo(true), m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color(), up = V(0, 1, 0);
  return (parent, list) => { for (const f of [false, true]) { const L = list.filter((_, i) => (i % 9 === 0) === f), o = new THREE.InstancedMesh(f ? bloom : plain, mat, L.length); L.forEach((t, i) => { o.setMatrixAt(i, m.compose(V(t.x, t.y - .02, t.z), q.setFromAxisAngle(up, rnd(0, 6.28)), V(t.s, t.s * rnd(.7, 1.3), t.s))); o.setColorAt(i, c.setRGB(rnd(.42, .6), rnd(.56, .7), rnd(.26, .36))); }); o.frustumCulled = false; o.userData.soft = true; parent.add(o); } };
})();
// 乗り場から林道・海岸の道までの間: 道の両側に、先へ行くほど木が増える
for (const [i, name] of [[0, 'west'], [0, 'east'], [1, 'west'], [1, 'east'], [2, 'east'], [4, 'west']]) {
  const e = EXITS[i][name], d = Math.sign(e.seam), far = Math.abs(e.seam), coastal = i === 4 || i === 0 && name === 'east', from = i === 2 ? 74 : i === 1 ? 60 : 132;
  const y = (x, z) => i === 2 ? (z > 29.5 ? DECK + Math.max(0, z - 34) * .16 : coastH(x, z)) : DECK, ok = p => Math.abs(p.z - e.road) > 4.6 && (i === 1 || p.z > (i === 0 ? 20 : i === 4 ? 6 : -4));
  const spots = (n, reach) => Array.from({ length: n }, () => { const x = d * (from + (far - 6 - from) * Math.pow(Math.random(), .6)), side = Math.random() < (i === 1 ? .5 : .15) ? -1 : 1, z = e.road + side * rnd(5, reach); return { x, z, y: y(x, z) - .1 }; }).filter(ok);
  Foliage.plant(scenery[i], i === 2 ? 'pine' : 'oak', spots(coastal ? 14 : 26, 40).map(p => ({ ...p, h: rnd(4, 7.5) }))); Foliage.plant(scenery[i], 'pine', spots(coastal ? 12 : 22, 34).map(p => ({ ...p, h: rnd(3.5, 7) })));
  // 道の両わきの芝草。道に近いほど密に生やす
  const P = { 0: [59.4, 23.15], 1: [36.8, 5.6], 2: [36.5, 19.6], 4: [36, 11.7] }[i], x0 = i === 0 ? 57 : i === 1 ? 42 : i === 2 ? 62 : 31, blades = Array.from({ length: 5200 }, () => { const x = d * rnd(x0, far + 4), z = e.road + (Math.random() < .5 ? -1 : 1) * (i === 2 ? 2.3 : 2.45 + .5 * Math.random()) + 0; return { x, z: z + Math.sign(z - e.road) * 30 * Math.pow(Math.random(), 2.2) }; })
    .filter(p => (i === 1 || p.z > (i === 0 ? 17.9 : i === 4 ? 3.9 : 2)) && !(Math.abs(Math.abs(p.x) - P[0]) < 3 && Math.abs(p.z - P[1]) < 1.7));
  sward(scenery[i], blades.map(p => ({ x: p.x, y: y(p.x, p.z), z: p.z, s: rnd(.6, 1.25) * (.55 + .45 * clamp(Math.abs(p.z - e.road) / 8, 0, 1)) })));
  Foliage.grass(scenery[i], spots(260, 14).map(p => ({ x: p.x, y: p.y + .08, z: p.z, s: rnd(.3, .7) })));
}
// 南の山並みは、漁港・河口・発電所で同じ物を使う。釣りの間は背中側で見えないので、歩く時だけ出す
harbor.southRange = at => {                                                  // at: 船で行く間、発電所の側に出しておく
  const i = at ?? inv.point, show = at !== undefined || i === 1 || (walking && (i === 0 || i === 4));
  if (!show && !harbor.upstream) return;
  if (!harbor.upstream) { harbor.buildUpstream(); for (const m of harbor.upstream) m.material.color.setRGB(sun.tint.x, sun.tint.y, sun.tint.z); }
  for (const m of harbor.upstream) if (show) scenery[i].add(m); else scene.attach && m.parent && m.parent.remove(m);
};

setTimeout(() => { if (!playing && !harbor.upstream) harbor.buildUpstream(); }, 1500);   // 作るのに少しかかるので、最初の画面を見ている間に用意しておく

// ---------------- 場所から場所へ ----------------
let voyage = null;                                                          // 移動中: 画面を暗くして、次の場所の同じ道に出る
const veil = document.body.appendChild(document.createElement('div')); veil.id = 'veil';
function travel(to, start) {
  if (voyage || ride || trail || !playing) return;
  voyage = { t: 0, to, start, done: false };
  veil.textContent = `${POINTS[to].name}へ`; veil.classList.add('on'); Snd.swing();
}
function clearPets() {
  for (const P of pets) {                                                   // 食べかけや飛んでいる途中は、ここで終わり
    if (P.food) dropFood(P.food); if (P.fly && !P.fly.back) dropFood(P.fly.F);
    P.food = P.fly = P.kick = null; P.alt = 0; P.state = 'idle'; P.t = rnd(0, 3); P.want = false; P.rollT = 8;
  }
  if (kite.on) { if (kite.on.state === 'away' && kite.on.F) dropFood(kite.on.F); kite.a.g.visible = false; kite.on = null; }
  endHunt();
  for (const P of pets) { P.x = rnd(-14, 14); P.z = rnd(1.4, 10); }
}
function arrive(V0) {
  clearPets();
  const [x, z, h] = V0.start; spot.x = x; spot.z = z;
  setPoint(V0.to);
  spot.x = x; spot.z = z; yaw = h; pitch = -.12; standClear();
}
function voyageStep(dt) {                                                    // 移動中は true
  if (!voyage) return false;
  voyage.t += dt;
  if (!voyage.done && voyage.t > .55) { voyage.done = true; arrive(voyage); }
  if (voyage.t > 1.15) veil.classList.remove('on');
  if (voyage.t > 1.5) voyage = null;
  return true;
}
function endVoyage() { endRide(); endTrail(); if (!voyage) return; if (!voyage.done) arrive(voyage); voyage = null; veil.classList.remove('on'); }
function checkExits() {
  for (const [name, e] of Object.entries(EXITS[inv.point])) {
    if (!e.at) continue; const [x0, x1, z0, z1] = e.at;
    if (spot.x > x0 && spot.x < x1 && spot.z > z0 && spot.z < z1) { board(inv.point, name); return; }
  }
}

// ---------------- 地図 ----------------
// 上が北。[各場所の釣り座の位置, 名前の位置]。1m = .8 の縮尺は場所の中だけで、場所どうしの間は縮めてある
const MAP_AT = [[420, 425, 430, 508], [235, 400, 200, 508], [95, 275, 88, 348], [655, 150, 508, 158], [640, 345, 636, 438]];
function mapSvg() {
  const pin = POINTS.map((p, i) => { const [x, y, tx, ty] = MAP_AT[i], here = p === point;
    return `<g class="place${here ? ' now' : ''}" data-i="${i}"><rect y="${ty - 30}" height="42" rx="10"/><circle cx="${x}" cy="${y}" r="11"/><text x="${tx}" y="${ty}">${window.translate ? window.translate(p.name) : p.name}</text></g>`; }).join('');
  const [mx, my] = MAP_AT[inv.point], sx = mx + (walking ? spot.x : px) * .8, sy = my + (walking ? spot.z : .9) * .8;
  return `<svg class="chart" viewBox="0 0 780 560" role="img"><rect width="780" height="560" fill="#2c6b8c"/>
  <path d="M0 0H590Q560 40 500 46Q420 34 350 62Q250 84 160 58Q80 46 0 84Z" fill="#6f8f58"/>
  <path d="M215 50L268 8Q280 2 292 8L345 50Z" fill="#6d86a0"/><path d="M252 21L268 8Q280 2 292 8L308 21L296 17L286 25L276 17L264 25Z" fill="#fff"/>
  <path d="M0 560V225Q28 176 50 188Q58 220 55 262Q58 282 95 282Q132 282 135 262Q132 220 140 188Q162 176 180 250Q190 320 219 338V560ZM251 560V346Q300 372 345 425H375V445H465V425H495Q530 372 590 366V345H690V352L780 340V560Z" fill="#7d9a5a"/>
  <path d="M55 259Q58 282 95 282Q132 282 135 259L144 277Q135 309 95 309Q55 309 46 277Z" fill="#e3cf9c"/>
  <path d="M365 425H475V448H365ZM592 345H690V368H592Z" fill="#b9bbb6"/><path d="M572 262H712V290H572Z" fill="#b9bbb6"/>
  <path d="M592 266h18v15h-18zM628 266h18v15h-18z" fill="#4f86b0"/><path d="M582 256v22M654 256v22" stroke="#d2554a" stroke-width="5"/>
  <path d="M675 290V384" stroke="#e9dcae" stroke-width="5"/><path d="M95 300Q160 306 176 350Q186 400 212 400H258Q300 404 340 450Q350 462 380 447H460Q500 462 530 420Q560 384 592 352H615" fill="none" stroke="#e9dcae" stroke-width="7" stroke-linejoin="round"/>
  <path d="M215 400H255" stroke="#b05a44" stroke-width="10"/><path d="M215 356H255" stroke="#d9d6cc" stroke-width="7"/>
  <path d="M374 376H466" stroke="#c9c6ba" stroke-width="6"/><circle cx="374" cy="376" r="6" fill="#d2463a"/><circle cx="466" cy="376" r="6" fill="#fff"/>
  <path d="M631 148H679V172H631Z" fill="#b9bbb6"/><path d="M667 115H770" stroke="#c9c6ba" stroke-width="6"/><circle cx="667" cy="115" r="7" fill="#fff"/>
  <path class="ferry" d="M628 342Q556 338 548 292Q540 226 648 177M640 176Q480 240 300 190C200 150 98 110 94 200Q93 232 84 254"/><text class="small" x="520" y="268">ボート</text><text class="small" x="330" y="184">ボート</text>
  <text class="small" x="392" y="36">富士山</text><path d="M740 20L752 52L740 44L728 52Z" fill="#fff"/><text class="small" x="740" y="74">北</text>
  ${pin}<path class="me" d="M0 -20L12 12L0 5L-12 12Z" transform="translate(${sx.toFixed(1)} ${sy.toFixed(1)}) rotate(${(-yaw * 180 / Math.PI).toFixed(0)})"/></svg>`;
}
// 地図の名前を、長さに合わせて枠で囲み、押せるようにする
function bindMap(root, go) {
  for (const g of root.querySelectorAll('.place')) {
    const b = g.querySelector('text').getBBox(), q = g.querySelector('rect'); q.setAttribute('x', b.x - 14); q.setAttribute('width', b.width + 28);
    g.onclick = () => go(+g.dataset.i);
  }
}
const mapBox = document.body.appendChild(document.createElement('div')); mapBox.id = 'map';
const mapBtn = document.body.appendChild(document.createElement('button')); mapBtn.id = 'mapbtn'; mapBtn.textContent = '地図';
function showMap(on) {
  if (on && (!playing || voyage || ride || trail || rig)) return;
  mapBox.style.display = on ? 'flex' : 'none'; if (!on) return;
  for (const k of Object.keys(pad)) pad[k] = false;
  charge = null; drawPower();
  mapBox.innerHTML = `<div><h2>地図</h2>${mapSvg()}<p>セグウェイとボートで、ぐるりと一周できる。道の端のポートや桟橋で乗ると、となりの場所へ。<br>場所の名前を押すと、そこへ移動する</p><button>閉じる</button></div>`;
  mapBox.querySelector('button').onclick = () => showMap(false);
  bindMap(mapBox, i => {
    showMap(false); if (i === inv.point) return;
    if (walking) travel(i, [0, 3.2, SOUTH]); else setPoint(i);
  });
}
mapBox.onclick = e => { if (e.target === mapBox) showMap(false); };
mapBtn.onclick = () => { mapBtn.blur(); showMap(true); };
addEventListener('keydown', e => {
  if (e.code === 'KeyM' && !e.repeat && !e.ctrlKey && !e.metaKey) showMap(mapBox.style.display !== 'flex');
  if (e.code === 'Escape') showMap(false);
});
