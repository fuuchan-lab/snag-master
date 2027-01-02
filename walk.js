// エリアの散策と、猫・カモメ・ウへのおすそわけ
'use strict';
// 場所ごとの歩ける範囲と建物（solid は x0,x1,z0,z1）
const AREAS = [
  { x0: -55, x1: 55, z0: .75, z1: 29, roam: 28, lanes: [[-62.4, -50, 24.2, 29], [50, 62.8, 24.2, 29]], solid: [[-48.4, -35.6, 11.2, 19], [34.6, 49.4, 11.2, 19], [-20, -8, 12.2, 19.8], [8, 18, 18, 24], [-6, -2, 9.4, 10.8], [13, 15.4, 5, 6.6]] },   // 漁港: 倉庫・小屋・荷物
  { x0: -20, x1: 20, z0: .75, z1: 4.25, lanes: [[-40.2, -19, .75, 4.25], [19, 39.8, .75, 4.25]], solid: [] },                                                                                 // 河口: 橋の上
  { x0: -23, x1: 23, z0: -1.1, z1: 24, lanes: [[22, 39.9, 21.2, 24.8], [-22.4, -20.6, -12, -1], [-22.4, -19, -12, -8.9]], solid: [[8, 16, 12, 17], [-12.5, -9, 5, 7]] },                                              // 砂浜: 海の家・舟
  { x0: -19, x1: 19, z0: .75, z1: 14, lanes: [[-1.5, 1.5, 13, 29], [-16, 16, 24.4, 29.6]], solid: [] },                                                             // 消波ブロック
  { x0: -22, x1: 28, z0: .75, z1: 19.5, roam: 22, lanes: [[-39.3, -21, 5.9, 10.1], [-22.5, -20.9, -1.45, .8], [-29.2, -22.4, -1.45, -.35]], solid: [[9, 17, 12, 18], [-16, -9, 13.8, 19]] }                                            // 火力発電所: 変圧器・機器
];
let area = AREAS[0];
const PIER = .9, PIER_X = -21.5;                                                            // 砂浜の桟橋の高さ
const QUAY = { top: -22.5, foot: -25.5, y: .36 };                              // 発電所の船着場: 岸壁から下りる階段の上と下、床の高さ
const groundY = (z, x = 0) => area === AREAS[4] && z < .05 && x < -20.5 ? QUAY.y + (DECK + .13 - QUAY.y) * clamp((x - QUAY.foot) / (QUAY.top - QUAY.foot), 0, 1) :
  area === AREAS[2] && z < .57 && x > PIER_X - 1.1 && x < PIER_X + (z < -8.6 ? 2.7 : 1.1) ? PIER : area === AREAS[2] && z < 2.2 ? -.6 + (z + 3.5) / 5.7 * 2.1 : DECK;   // 砂浜は波打ち際へ下る
const spot = { x: 0, z: 4 };
// 歩けるのは、場所の範囲と、となりの場所へ続く道(lanes)の上。生き物は roam(横の幅)の内側で暮らす
const inside = (x, z) => (x >= area.x0 && x <= area.x1 && z >= area.z0 && z <= area.z1) || area.lanes.some(b => x > b[0] && x < b[1] && z > b[2] && z < b[3]);
const roam = s => s * Math.min(area.x1, area.roam || 99);
const blocked = (x, z, r = .3) => !inside(x, z) ||
  area.solid.some(b => x > b[0] - .3 && x < b[1] + .3 && z > b[2] - .3 && z < b[3] + .3) ||
  area.things.some(b => x > b[0] - r && x < b[1] + r && z > b[2] - r && z < b[3] + r);
const PET_R = .42;                                                          // 生き物の体の大きさ(頭や尾が物に入らないように)
// 置いてある物を形から拾う: 足もとから胸の高さにかかる物は、通り抜けられない。建物などの大きな物は solid に書いてある
for (const a of AREAS) a.things = [];
function findThings(a, roots) {
  const list = [], one = new THREE.Box3(), m = new THREE.Matrix4();
  const take = b => {
    const w = b.max.x - b.min.x, d = b.max.z - b.min.z, z = (b.min.z + b.max.z) / 2, y = groundY(z);
    if (b.max.x < -70 || b.min.x > 70 || b.max.z < a.z0 || b.min.z > 30) return;
    if (b.max.y < y + .16 || b.min.y > y + .8) return;                        // 低いものはまたげる。高いものは下をくぐれる
    if (Math.max(w, d) < .07 || Math.min(w, d) > 3) return;                   // 草の茎は通れる。地面や建物は対象外
    list.push([b.min.x, b.max.x, b.min.z, b.max.z]);
  };
  const visit = o => {
    if (!o.visible || o.userData.soft) return;
    if (o.userData.parts) o.userData.parts.forEach(b => take(one.copy(b).applyMatrix4(o.matrixWorld)));   // まとめた物(optimize.js)は、元の形ごとに
    else if (o.isMesh) {
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      if (o.isInstancedMesh) for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); take(one.copy(o.geometry.boundingBox).applyMatrix4(m.premultiply(o.matrixWorld))); }
      else take(one.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld));
    }
    o.children.forEach(visit);
  };
  for (const r of roots) { r.updateMatrixWorld(true); visit(r); }
  a.things = list;
}

function buildProps() {
  const roof = aged('#66767a', { ribs: 16, rust: 2, rx: 3 }), post = aged('#7a7e7c', { rust: 1.6, ry: 2 });
  add(box(10, .25, 6), roof, 13, DECK + 3.1, 21);                            // 荷さばき小屋
  for (const x of [8.3, 17.7]) for (const z of [18.3, 23.7]) add(cylg(.1, .1, 3, 10), post, x, DECK + 1.5, z);
  add(box(8, 1, 2.2), aged('#9a9a92', { rust: .6, rx: 3 }), 13, DECK + .5, 22.6);
  for (const [x, y, z, col, ice] of [[-5.4, .17, 9.8, 0x2f6fb5], [-4.5, .17, 9.9, 0x2f6fb5], [-5, .52, 9.85, 0xd8b21c, true], [-3.2, .17, 10.4, 0x2f8f5a, true], [-2.6, .17, 9.8, 0xd8b21c],
   [13.5, .17, 5.3, 0x2f6fb5], [14.4, .17, 5.6, 0x2f6fb5], [13.9, .52, 5.45, 0xc0442f, true], [14, .17, 6.2, 0x2f8f5a, true]]) fishCrate(x, DECK + y, z, col, ice);
  // 干してある漁網: 網目の布を重ねて盛り上げ、ふちに浮きとロープ
  for (const [col, lift, turn] of [[0x2d6b5f, .02, 0], [0x35557a, .09, .9], [0x3f7d6a, .15, 2.1]]) {
    const geo = new THREE.PlaneGeometry(2.6, 1.7, 30, 20), P = geo.attributes.position;
    for (let i = 0; i < P.count; i++) { const u = P.getX(i), v = P.getY(i), edge = Math.max(0, 1 - Math.pow(u / 1.3, 2) - Math.pow(v / .85, 2) * .7); P.setXYZ(i, u + Math.sin(v * 5 + col) * .09, v + Math.sin(u * 4) * .1, edge * (.12 + Math.abs(Math.sin(u * 6 + v * 3 + lift * 40)) * .14)); }
    geo.computeVertexNormals();
    const net = add(geo, new THREE.MeshBasicMaterial({ color: col, wireframe: true }), 6, DECK + lift, 9); net.rotation.set(-Math.PI / 2, 0, turn);
  }
  const rope = phong(0xc9bb8e, 8), cork = phong(0xe6b52a, 40);
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; add(cylg(.055, .055, .16, 10), cork, 6 + Math.cos(a) * 1.22, DECK + .08, 9 + Math.sin(a) * .8).rotation.set(0, -a, Math.PI / 2, 'YXZ'); }
  for (let i = 0; i < 5; i++) { const c = add(new THREE.TorusGeometry(.34 - i * .012, .028, 6, 30), rope, 4.3 + rnd(-.03, .03), DECK + .03 + i * .045, 9.5 + rnd(-.03, .03)); c.rotation.x = Math.PI / 2 + rnd(-.05, .05); }   // 巻いたロープ
  for (let i = 0; i < 6; i++) {                                               // 丸い浮き
    const x = 7.4 + rnd(-.3, .5), z = 8 + i * .36;
    add(new THREE.SphereGeometry(.2, 18, 12), phong(0xf08a24, 80), x, DECK + .2, z); add(new THREE.TorusGeometry(.2, .012, 6, 24), phong(0xb8601a, 40), x, DECK + .2, z).rotation.x = Math.PI / 2;
    add(new THREE.TorusGeometry(.05, .016, 6, 12), phong(0xb8601a, 40), x, DECK + .43, z).rotation.y = rnd(0, 3);
  }
  for (let x = -28; x <= 28; x += 4) add(box(2, .012, .16), lam(0xd8d4c4), x, DECK + .006, 7);
  add(box(112, .9, .35), lam(0x9a978c), 0, DECK + .45, 29.8);
}
harbor.target = harbor.decor; buildProps(); harbor.target = null;

// ---------------- もらった魚の食べ方 ----------------
const BITES = 32;
// 食べられる魚だけ材質を作り直し、かじった所(球)と飲み込んだ所(z が clip より前)を描かないようにする。裏側は身の色
function edible(m) {
  const U = { uClip: { value: 99 }, uN: { value: 0 }, uBite: { value: Array.from({ length: BITES }, () => new THREE.Vector4()) } };
  const mats = [0, 1].map(i => {
    const mat = m.children[i].material.clone();
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, U, { uFlesh: { value: i ? 0 : 1 } });
      s.vertexShader = 'varying vec3 vP;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vP = position;');
      s.fragmentShader = `varying vec3 vP; uniform float uClip, uFlesh; uniform int uN; uniform vec4 uBite[${BITES}];\n` + s.fragmentShader
        .replace('void main() {', `void main() {
          if (vP.z > uClip) discard;
          float edge = 9.;
          for (int i = 0; i < ${BITES}; i++) {
            if (i >= uN) break;
            vec4 b = uBite[i]; vec3 d = vP - b.xyz; float f = 40. / b.w;
            float r = length(d) / (b.w * (1. + .16 * sin(d.y * f * .2) * sin(d.z * f * .2)));
            if (r < 1.) discard;
            edge = min(edge, r);
          }`)
        .replace('#include <dithering_fragment>', `#include <dithering_fragment>
          if (uFlesh > .5) {
            if (gl_FrontFacing) gl_FragColor.rgb = vec3(.66, .27, .24);                  // この体の面は内向きなので、表に見えるのは中身
            else if (edge < 1.22) gl_FragColor.rgb = mix(vec3(.72, .3, .28), gl_FragColor.rgb, smoothstep(1.08, 1.22, edge));
          }`);
    };
    m.children[i].material = mat; return mat;
  });
  const eyes = m.children.slice(2);
  const hideEyes = () => eyes.forEach(e => {
    const p = e.position; e.visible = p.z < U.uClip.value && !U.uBite.value.slice(0, U.uN.value).some(b => Math.hypot(p.x - b.x, p.y - b.y, p.z - b.z) < b.w);
  });
  return { U, mats, hideEyes };
}
// 猫用: かじる順番(頭の方から尾へ)と、身の中の骨
function biteMarks(F) {
  const L = F.len, list = F.fish.U.uBite.value;
  let n = 0;
  for (let c = 0; c < 9; c++) for (const y of [.085, -.085, 0].sort(() => Math.random() - .5)) list[n++].set(rnd(-.02, .02) * L, (y + rnd(-.015, .015) - (c === 3 || c === 4 ? .01 : 0)) * L, (.47 - c * .095 + rnd(-.015, .015)) * L, rnd(.098, .112) * L);
  F.bites = n;
  const bone = lam(0xe8e2d0);
  F.bones = [];
  for (let i = 0; i < 9; i++) {
    const g = new THREE.Group(), z = (.3 - i * .075) * L; g.position.z = z;
    const spine = new THREE.Mesh(new THREE.CylinderGeometry(.007 * L, .007 * L, .08 * L, 6), bone); spine.rotation.x = Math.PI / 2; g.add(spine);
    const rib = new THREE.Mesh(new THREE.CylinderGeometry(.004 * L, .004 * L, (.17 - i * .012) * L, 5), bone); g.add(rib);
    F.m.add(g); F.bones.push(g);
  }
}
function dropFood(F) {
  if (F.m.parent) F.m.parent.remove(F.m);
  F.m.children[0].geometry.dispose(); F.m.children[1].geometry.dispose(); F.fish.mats.forEach(m => m.dispose());
  if (F.bones) F.bones.forEach(g => g.children.forEach(c => c.geometry.dispose()));
}
const ramp = (t, a, b) => { const k = clamp((t - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const MUZZLE = .385;                                                        // 食べる猫の、体の中心から口もとまで(少し食い込む)
const catLow = len => clamp((.058 - len * .1) / .1845, 0, .16);             // 小さい魚は低いので、口をその高さまで下げる
// かじり残った身の、頭側の端(z)。背骨の高さで、いちばん奥までかじった所。間に残った切れ端は数えない
function fishFront(F) {
  const L = F.len, n = F.fish.U.uN.value;
  if (!n) { const p = F.m.children[0].geometry.attributes.position; let z = -L; for (let i = 0; i < p.count; i++) z = Math.max(z, p.getZ(i)); return z; }
  return F.fish.U.uBite.value.slice(0, n).reduce((z, b) => Math.min(z, b.z - Math.sqrt(Math.max(0, b.w * b.w - b.y * b.y))), F.front);
}
// 猫が口をつける所(地面の座標)
const biteSpot = F => ({ x: F.x + Math.sin(F.m.rotation.y) * F.front, z: F.z + Math.cos(F.m.rotation.y) * F.front });
const BILL = { gull: [0, -.012, .097], cormorant: [0, -.012, .098] };       // くちばしでくわえる位置(頭の座標)
function grab(P, F) {                                                       // くちばしに横向きにくわえる
  F.held = true; F.ht = 0; P.a.head.add(F.m);
  F.m.position.set(...BILL[P.type]); F.m.rotation.set(0, Math.PI / 2, 0); F.m.scale.setScalar(1 / P.a.g.scale.x);
  if (P.type === 'gull') pinch(P, F);
}
// カモメ: 上下のくちばしの間に身を挟む。太い魚は、くちばしに収まる太さの尾の付け根の方をくわえる
function pinch(P, F) {
  const [, , bz] = BILL.gull, k = 1 / P.a.g.scale.x, v = new THREE.Vector3();
  F.m.position.set(0, 0, bz); F.m.rotation.set(0, Math.PI / 2, 1.15);
  const body = new THREE.Mesh(F.m.children[0].geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), ray = new THREE.Raycaster();
  let best = null;
  for (let i = 0; i <= 9; i++) {
    const x = F.len * .05 * i * k; F.m.position.x = x; F.m.updateMatrix();
    let lo = 9, hi = -9;                                                     // ひれを除いた身の厚みを、上下から当てて測る
    body.matrixWorld.copy(F.m.matrix);
    for (const dx of [-.006, 0, .006]) for (const up of [-1, 1]) {
      ray.set(v.set(dx, -up * 2, bz), new THREE.Vector3(0, up, 0));
      for (const h of ray.intersectObject(body)) { lo = Math.min(lo, h.point.y); hi = Math.max(hi, h.point.y); }
    }
    if (hi > lo && (!best || hi - lo < best.h)) best = { x, lo, hi, h: hi - lo };
    if (best && best.h <= .032) break;
  }
  if (!best) return;
  const d = bz - .04, h = best.h;
  F.m.position.set(best.x, -.008 + h * .35 - best.hi, bz);
  F.open = [Math.atan(h * .35 / d), Math.atan(h * .65 / d)];
}
// ウの丸のみ: 横ぐわえ → 首を振る → 放り上げて頭を向こうに → 首を上げる → 飲み込む → のどの膨らみが下りる
function swallow(P, F) {
  const t = F.ht, k = P.a.g.scale.x, L = F.len / k, gulp = 1.6 + F.len * 2.4;
  const shake = t > 1 && t < 1.8 ? Math.sin(t * 24) * .35 : 0;
  const turn = ramp(t, 1.9, 2.4), up = ramp(t, 2.3, 3), end = 3.3 + gulp + .5;
  // 呑み込みは尾の先が残った所でひと呼吸おく
  const eat = .84 * ramp(t, 3.3, 3.3 + gulp) + .16 * ramp(t, 3.3 + gulp + .5, end + .2);
  const wide = clamp(.45 + F.len * 1.3, .5, .95);                           // 大きい魚ほど口を大きく開ける
  const gulps = eat > 0 && eat < 1 ? Math.abs(Math.sin(eat * Math.PI * 4)) : 0;   // 何度かに分けて呑み込む
  const gape = .3 * ramp(t, 0, .2) + (wide - .3) * turn - wide * .7 * ramp(eat, .55, .84) - wide * .3 * ramp(t, end, end + .3) - .1 * gulps * (1 - ramp(eat, .55, .84));
  // 頭を向こうにした魚は、開いた口の真ん中の線に沿って、のどへ入っていく
  const [bx, by, bz] = BILL.cormorant, a = wide / 2, px = -.008, pz = .034, inside = .016;
  const s = L * .5 + inside - .012 - eat * L;                              // 口の奥から魚の中心まで
  const mid = (p, q) => p + (q - p) * turn;
  F.m.position.set(bx, mid(by, px - Math.sin(a) * s) + Math.sin(turn * Math.PI) * .035, mid(bz, pz + Math.cos(a) * s));
  F.m.rotation.set(a * turn, Math.PI / 2 * (1 + turn), 0);
  if (turn >= 1) { F.fish.U.uClip.value = (s - inside) * k; F.fish.hideEyes(); }
  F.m.visible = eat < 1;
  const bulge = clamp(F.len * 3.6, .75, 1.45) * ramp(t, 3.3, 3.8) * (1 - ramp(t, end + 1, end + 1.6)) * (1 + gulps * .12);
  const at = .9 - .78 * ramp(t, 3.8, end + 1.4);
  const done = ramp(t, end + 1.5, end + 2.1);
  const after = t > end + 2.1 ? Math.sin(t * 26) * .3 * (1 - ramp(t, end + 2.1, end + 2.7)) : 0;
  P.a.pose('hold', T, P.phase, { up: up * (1 - done), bulge, at, gape: Math.max(0, gape), tip: ramp(eat, .3, .84), shake: shake + after });
  return t > end + 2.7;
}
const petNews = (text, color) => { if (!ride && !trail) toast(text, color); };   // 船やセグウェイに乗っている間は、鳥や猫のお知らせを出さない
// カモメ: くわえたまま飛び去り、しばらくして手ぶらで戻ってくる
function takeOff(P, F) {
  const away = Math.atan2(P.x - spot.x, P.z - spot.z) + rnd(-.7, .7);
  P.fly = { t: 0, F, h: away, x: P.x, z: P.z }; P.food = null; P.kick = null;
  Snd.gull(0, .14); petNews(`${P.name}は魚をくわえて飛んでいった！`, '#ffe27a');
}
function flyPet(P, dt) {
  const Y = P.fly; Y.t += dt;
  if (!Y.back) {
    const heavy = 1 / (1 + Y.F.len * .8), v = 4.2 * heavy * ramp(Y.t, 0, 1.2) * dt;
    let turn = Y.h - P.h; turn = Math.atan2(Math.sin(turn), Math.cos(turn)); P.h += clamp(turn, -dt * 4, dt * 4);
    P.x += Math.sin(P.h) * v; P.z += Math.cos(P.h) * v; P.alt += 1.6 * heavy * ramp(Y.t, 0, .8) * dt;
    if (Y.t > 7) {
      dropFood(Y.F); Y.t = 0;
      let x = Y.x, z = Y.z;
      for (let k = 0; k < 30; k++) { const a = rnd(roam(-1) + 1, roam(1) - 1), b = rnd(1.2, Math.min(12, area.z1 - .3)); if (!blocked(a, b, PET_R)) { x = a; z = b; break; } }
      Y.back = { x, z, from: { x: P.x, z: P.z, alt: P.alt } };
    }
  } else {
    const B = Y.back, k = ramp(Y.t, 0, 7);
    P.h = Math.atan2(B.x - B.from.x, B.z - B.from.z);
    P.x = B.from.x + (B.x - B.from.x) * k; P.z = B.from.z + (B.z - B.from.z) * k; P.alt = B.from.alt * (1 - k);
    if (k >= 1) { P.fly = null; P.alt = 0; P.state = 'idle'; P.t = 4; }
  }
  P.a.pose(P.fly ? 'fly' : 'stand', T, P.phase);
}

// ---------------- トビの横取り ----------------
const STEAL = .25, SNATCH = .2;                                             // 魚をあげた時に、トビが来る確率 / 猫にあげた直後にさらう確率
const kite = { a: null, on: null };
Snd.kite = function (vol) {                                                 // 「ピーー ヒョロロロロー」
  if (!this.ctx) return;
  const c = this.ctx, t = c.currentTime, o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), g2 = c.createGain();
  const f = o.frequency;
  f.setValueAtTime(1750, t); f.exponentialRampToValueAtTime(2550, t + .22); f.linearRampToValueAtTime(2420, t + .68);   // ピーー
  f.exponentialRampToValueAtTime(1700, t + .82); f.exponentialRampToValueAtTime(2350, t + .94);                          // ヒョ
  for (let i = 0; i < 16; i++) f.linearRampToValueAtTime((i % 2 ? 2250 : 1820) - i * 28, t + .94 + (i + 1) * .055);      // ロロロロー
  g.gain.setValueAtTime(.001, t); g.gain.linearRampToValueAtTime(vol, t + .1); g.gain.setValueAtTime(vol, t + .66);
  g.gain.linearRampToValueAtTime(vol * .45, t + .8); g.gain.linearRampToValueAtTime(vol * .85, t + .98); g.gain.exponentialRampToValueAtTime(.001, t + 1.95);
  o2.type = 'triangle'; o2.frequency.setValueAtTime(3500, t); o2.frequency.exponentialRampToValueAtTime(5100, t + .22); o2.frequency.linearRampToValueAtTime(3600, t + 1.8);
  g2.gain.value = .08;                                                      // かすかな倍音
  o.connect(g); o2.connect(g2).connect(g); g.connect(c.destination); o.start(t); o2.start(t); o.stop(t + 2); o2.stop(t + 2);
};
const coming = P => kite.on && kite.on.P === P && kite.on.state !== 'away';
function callKite(P, F, dur) {                                                   // 見ている人の向こう側の空から舞い降りる
  if (kite.on) return;
  if (!kite.a) { kite.a = Animals.kite(); kite.a.g.scale.setScalar(1.45); kite.a.g.rotation.order = 'YXZ'; scene.add(kite.a.g); }
  const at = F.m.getWorldPosition(new THREE.Vector3()), dir = Math.atan2(at.x - spot.x, at.z - spot.z) + rnd(-1.2, 1.2);
  kite.on = { P, F, state: 'dive', dur: dur || 1.8, t: 0, h: dir + Math.PI, from: new THREE.Vector3(at.x + Math.sin(dir) * 10, at.y + 6.5, at.z + Math.cos(dir) * 10), at };
  kite.a.g.visible = true; kite.a.g.position.copy(kite.on.from); Snd.kite(.16);
}
function updateKite(dt) {
  const K = kite.on; if (!K) return;
  const g = kite.a.g; K.t += dt;
  if (K.state !== 'away') {
    if (K.P.food !== K.F) { K.state = 'away'; K.t = 0; K.F = null; return; }   // 先に食べ終わった
    K.back = K.back || fishBack(K.F.m, K.F.len); K.F.m.updateWorldMatrix(true, false); K.F.m.localToWorld(K.at.copy(K.back)); K.at.y += .012;   // 爪が背中に届く高さ
  }
  if (K.state === 'dive') {
    const k = Math.min(1, K.t / K.dur), e = k * k * (3 - 2 * k);
    g.position.lerpVectors(K.from, K.at, e); g.position.y = K.at.y + (K.from.y - K.at.y) * (1 - k) * (1 - k);
    g.rotation.set(.5 * Math.sin(k * Math.PI) - .35 * ramp(k, .75, 1), K.h, 0);
    kite.a.pose(T, ramp(k, .72, .9));                                       // 滑空してきて、つかむ前に羽ばたく
    if (k >= 1) { K.state = 'tug'; K.t = 0; }
  } else if (K.state === 'tug') {                                           // くわえている鳥とは、少し引っ張り合う
    const pull = K.F.held ? .9 : .15;
    g.position.copy(K.at); g.position.y += Math.abs(Math.sin(K.t * 11)) * .012;
    g.position.x += Math.sin(K.t * 17) * .01 * (K.F.held ? 1 : 0);
    g.rotation.set(-.35, K.h, Math.sin(K.t * 13) * .12); kite.a.pose(T * 1.4, 1);
    if (K.t >= pull) {
      const P = K.P, F = K.F;
      g.attach(F.m); F.m.scale.setScalar(1 / g.scale.x); F.m.visible = true; K.turn = F.m.quaternion.clone();
      P.food = null; P.state = 'idle'; P.t = 3.5; K.state = 'away'; K.t = 0;
      if (P.type === 'cat') Snd.meow(.16, 2); else if (P.type === 'gull') Snd.gull(0, .16);
      petNews('トビにとられた！', '#ff9d8a');
    }
  } else {
    const v = 5 * ramp(K.t, 0, 1) * dt;
    g.position.x += Math.sin(K.h) * v; g.position.z += Math.cos(K.h) * v; g.position.y += (.6 + 2 * ramp(K.t, 0, .7)) * dt;
    g.rotation.set(-.2, K.h, 0); kite.a.pose(T, 1 - .7 * ramp(K.t, 2, 3.5));
    if (K.F) { const m = K.F.m; m.quaternion.copy(K.turn).slerp(new THREE.Quaternion(), ramp(K.t, 0, .4)); m.position.set(0, -.014, .012).sub(K.back.clone().multiply(m.scale).applyQuaternion(m.quaternion)); }   // 爪から離れない
    if (K.t > 7) { if (K.F) dropFood(K.F); g.visible = false; kite.on = null; }
  }
}

// ---------------- 水面で狩りをするウ ----------------
// ときどき現れて泳ぎ、潜って水の中を泳ぎながら薄れて消え、魚をくわえて浮かび上がり、水面で丸のみにする。まわりの魚は避ける
const HUNT_SCALE = 1.8, SHY = 2.3;                                          // SHY: 魚がウを避ける距離
const hunter = { a: null, F: null, mode: null, wait: rnd(12, 25), t: 0, x: 0, z: 0, h: 0, at: null };
function endHunt() {
  if (hunter.F) { dropFood(hunter.F); hunter.F = null; }
  if (hunter.a) hunter.a.g.visible = false;
  hunter.mode = null; hunter.wait = rnd(35, 80);
}
function startHunt() {
  const H = hunter;
  if (!H.a) { H.a = Animals.cormorant(); H.a.float = 1; H.a.g.scale.setScalar(HUNT_SCALE); H.a.g.rotation.order = 'YXZ'; scene.add(H.a.g); }
  const side = Math.random() < .5 ? -1 : 1;
  H.x = camera.position.x + side * rnd(2.4, 4); H.z = rnd(-7.5, -5); H.t = 0; H.at = point; H.mode = 'swim';
  H.h = Math.atan2(camera.position.x - H.x, camera.position.z - H.z) - side * rnd(1.2, 1.5);   // 横顔が見える向き(手前へは少しだけ)
  splash(H.x, H.z, 0, 0);
}
function catchFish(H) {                                                     // くわえて浮かび上がる
  const sp = ['bora', 'konoshiro', 'seigo'][Math.floor(Math.random() * 3)], len = rnd(.3, .42), m = fishModel(sp, len);
  m.scale.setScalar(1 / HUNT_SCALE); H.a.head.add(m);
  H.F = { m, len, fish: edible(m), ht: 0 };
  splash(H.x, H.z, 34, 2.8); Snd.splash(.55, 4);
  if (!rig) petNews('ウが魚を捕まえた！', '#bff5c0');
}
function updateHunter(dt) {
  const H = hunter;
  if (!H.mode) { if (playing && !ride && !trail && (H.wait -= dt) <= 0) startHunt(); return; }   // 乗り物に乗っている間は、新しく来ない
  if (H.at !== point) { endHunt(); return; }                                // 場所を移った
  const before = H.t, g = H.a.g, passed = s => before < s && H.t >= s;
  H.t += dt;
  const next = mode => { H.mode = mode; H.t = 0; };
  const ahead = d => [H.x + Math.sin(H.h) * d, H.z + Math.cos(H.h) * d];
  const still = reach => H.a.pose('hold', T, 1, { up: 0, bulge: 0, at: 0, gape: 0, tip: 0, shake: 0, reach });
  let sink = 0, lean = 0, speed = .12, seen = 1;
  if (H.mode === 'swim' || H.mode === 'leave') {                            // 泳いでから、頭から潜る
    const go = H.mode === 'swim' ? 2.2 : 1.4; still(ramp(H.t, go, go + .7));
    sink = Math.max(H.mode === 'swim' ? 1 - ramp(H.t, 0, .7) : 0, ramp(H.t, go + .15, go + .9)); lean = .95 * ramp(H.t, go, go + .5);
    if (passed(go + .4)) { splash(...ahead(.25), 16, 1.8); Snd.splash(.3, 4); }
    if (H.t > go + .95) { next(H.mode === 'leave' ? 'gone' : 'under'); sink = 1; }
  } else if (H.mode === 'under' || H.mode === 'gone') {                     // 水の中: 足でけって前の斜め下へ泳ぎ続け、だんだん薄れて消える。波紋は進んでいく
    still(1); sink = 1 + .78 * H.t; lean = .95 - .42 * ramp(H.t, 0, .6); speed = .12 + .73 * ramp(H.t, 0, .4); seen = 1 - ramp(H.t, .5, 2.5);
    if (Math.floor(before / .5) !== Math.floor(H.t / .5)) splash(H.x, H.z, 2, .5);
    if (H.t > 2.6) { if (H.mode === 'gone') { endHunt(); return; } next('eat'); catchFish(H); sink = 1; seen = 0; }
  } else {                                                                  // 浮かび上がって、水面で丸のみ
    sink = 1 - ramp(H.t, 0, .35);
    const F = H.F; F.ht = Math.max(0, H.t - .5);
    const done = swallow({ a: H.a, phase: 1 }, F);
    if (F.ht < 1.9) F.m.rotation.x += Math.sin(H.t * 19) * .4 * (1 - ramp(F.ht, 1.3, 1.9));   // くわえられて暴れる
    if (Math.floor(before / .45) !== Math.floor(H.t / .45) && F.ht < 2) splash(...ahead(.3), 5, .9);
    if (done) { dropFood(F); H.F = null; next('leave'); sink = 0; }
  }
  H.x += Math.sin(H.h) * speed * dt; H.z += Math.cos(H.h) * speed * dt;
  if (H.mode !== 'under' && Math.floor(before / 1.4) !== Math.floor(H.t / 1.4)) splash(H.x, H.z, 0, 0);   // 泳ぐ波紋
  scare(H.x, H.z, SHY);
  if (H.mode === 'swim' && H.t < .7) seen = Math.min(1, 1.2 * (1 - sink));    // 浮かんでくる時も、すっと現れる
  fadeOut(g, seen);
  g.position.set(H.x, WATER - .2 * HUNT_SCALE - sink * .75 + Math.sin(T * 2.1) * .012, H.z);
  g.rotation.set(.22 + lean, H.h, 0);                                      // 足をたたみ、体を水平にして浮かぶ
}

// ---------------- 猫とカモメとウ ----------------
const pets = [];
function addPet(type, kind, x, z) {
  const a = type === 'cat' ? Animals.cat(kind) : type === 'gull' ? Animals.gull() : Animals.cormorant();
  const P = { type, a, x, z, h: rnd(0, 6.3), y: DECK, alt: 0, fly: null, state: 'idle', t: rnd(0, 3), tx: x, tz: z, phase: rnd(0, 6), food: null, voice: rnd(2, 8), fed: 0, want: true, rollT: 0,
    name: type === 'cat' ? (kind === 'kuro' ? '黒猫' : `${a.name}の猫`) : a.name };
  if (type !== 'cat') a.pose('stand', 0, P.phase);
  a.g.position.set(x, DECK, z); a.g.scale.setScalar(type === 'cat' ? 1.15 : 1.1); scene.add(a.g); pets.push(P);
}
[['kiji', -3, 5], ['cha', 5, 4], ['hachi', -10, 8], ['mike', 11, 16], ['ame', 3, 7], ['kuro', -4, 3]].forEach(c => addPet('cat', c[0], c[1], c[2]));
[[2, 2.2], [-6, 1.6], [9, 2.6], [-15, 4], [17, 9]].forEach(c => addPet('gull', null, c[0], c[1]));
[[-3.5, 1.3], [12, 1.4]].forEach(c => addPet('cormorant', null, c[0], c[1]));

// 猫の鳴き声: ニャー / ニャッ(短い) / ニャーオ(長い) / ミャッミャッ(二声)
Snd.meow = function (vol, kind) {
  if (!this.ctx) return;
  const c = this.ctx, base = rnd(520, 680);
  const voice = (at, len, hi, end, pitch) => {
    const t = c.currentTime + at, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(pitch, t); o.frequency.linearRampToValueAtTime(pitch * hi, t + len * .3); o.frequency.exponentialRampToValueAtTime(pitch * end, t + len);
    f.type = 'bandpass'; f.Q.value = 3; f.frequency.setValueAtTime(900, t); f.frequency.linearRampToValueAtTime(1900, t + len * .32); f.frequency.linearRampToValueAtTime(800, t + len);
    g.gain.setValueAtTime(.001, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(.08, len * .25)); g.gain.exponentialRampToValueAtTime(.001, t + len);
    o.connect(f).connect(g).connect(c.destination); o.start(t); o.stop(t + len + .02);
  };
  const k = kind === undefined ? Math.floor(Math.random() * 4) : kind;
  if (k === 1) voice(0, .22, 1.3, 1.05, base * 1.15);
  else if (k === 2) voice(0, 1.15, 1.45, .55, base * .9);
  else if (k === 3) { voice(0, .2, 1.3, 1, base * 1.25); voice(.28, .3, 1.35, .9, base * 1.2); }
  else voice(0, .65, 1.4, .75, base);
};
function catVoice(P, dt) {                                                  // 猫はときどき鳴く(遠いほど小さく)
  if (!playing || !P.a.g.visible || (P.voice -= dt) > 0) return;
  P.voice = rnd(6, 20);
  const d = Math.hypot(camera.position.x - P.x, camera.position.z - P.z);
  if (d < 22) Snd.meow(.11 * (1 - d / 26));
}

function goTo(P, x, z, speed, dt, stop) {                                   // 目的地へ歩く。着いたら true
  const dx = x - P.x, dz = z - P.z, d = Math.hypot(dx, dz);
  let turn = Math.atan2(dx, dz) - P.h; turn = Math.atan2(Math.sin(turn), Math.cos(turn)); P.h += clamp(turn, -dt * 5, dt * 5);
  if (d <= stop + .02) return Math.abs(turn) < .5;
  const step = Math.min(speed * dt, d - stop), nx = P.x + dx / d * step, nz = P.z + dz / d * step;
  let mx = nx, mz = nz;
  if (blocked(mx, mz, PET_R)) {                                             // 物があれば、横へよけて回り込む
    const ang = Math.atan2(dx, dz), side = [.8, -.8, 1.5, -1.5].map(k => ang + k * (P.side || (P.side = Math.random() < .5 ? -1 : 1))).find(t => !blocked(P.x + Math.sin(t) * step, P.z + Math.cos(t) * step, PET_R));
    if (side === undefined || (P.stuck = (P.stuck || 0) + dt) > 4) { P.state = 'idle'; P.t = 0; P.stuck = 0; P.side = 0; return false; }
    mx = P.x + Math.sin(side) * step; mz = P.z + Math.cos(side) * step; P.h = side;
  } else { P.stuck = 0; P.side = 0; }
  P.x = mx; P.z = mz; P.phase += step * (P.type === 'cat' ? 20 : 30);
  return false;
}
function wants(P, dt) {                                                    // 一度もらった子は、ついて来る頻度が下がる
  if (!P.fed) return true;
  if ((P.rollT -= dt) <= 0) { P.rollT = 8; P.want = Math.random() < 1 / (1 + P.fed * 2); }
  return P.want;
}
// 陸の生き物どうしは重ならない。体を前後に並べた円で当たりを調べ、ぶつかったら両方とも跳ね返る
const BODY = { cat: { at: [-.2, .08, .34], r: .19 }, gull: { at: [-.12, .14], r: .17 }, cormorant: { at: [-.12, .18], r: .19 } };
const KICK_TIME = .45;
function overlap(A, B) {                                                    // 一番深くめり込んでいる所(深さと、A から B への向き)
  let best = null;
  const a = BODY[A.type], b = BODY[B.type];
  if (Math.abs(B.x - A.x) > 1.1 || Math.abs(B.z - A.z) > 1.1) return null;   // 体の届かない遠さ(いちばん大きい猫どうしで 1.06)
  for (const i of a.at) for (const j of b.at) {
    const dx = B.x + Math.sin(B.h) * j - A.x - Math.sin(A.h) * i, dz = B.z + Math.cos(B.h) * j - A.z - Math.cos(A.h) * i, d = Math.hypot(dx, dz), deep = a.r + b.r - d;
    if (deep > 0 && (!best || deep > best.deep)) best = { deep, x: d > 1e-4 ? dx / d : Math.cos(A.h), z: d > 1e-4 ? dz / d : -Math.sin(A.h) };
  }
  return best;
}
function shift(P, dx, dz) { if (blocked(P.x + dx, P.z + dz, PET_R)) return false; P.x += dx; P.z += dz; return true; }
function bounce(P, nx, nz) {                                                // nx, nz の方へ跳ねる
  P.kick = { t: 0, x: nx, z: nz }; P.bumpWait = 1.1;
  if (P.food) { P.state = 'walk'; P.food.arrived = false; }                  // 食べている途中なら、あとで魚の所へ戻る
  else { P.state = 'walk'; P.t = 2.5; P.tx = clamp(P.x + nx * 1.6, roam(-1) + .5, roam(1) - .5); P.tz = clamp(P.z + nz * 1.6, area.z0 + .5, area.z1 - .5); }
}
function collidePets(bumping) {
  const list = pets.filter(P => P.a.g.visible && !P.fly && !(P.food && P.food.held));
  for (let pass = 0; pass < 4; pass++) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const A = list[i], B = list[j], o = overlap(A, B); if (!o) continue;
    const d = o.deep / 2 + .002, a = shift(A, -o.x * d, -o.z * d), b = shift(B, o.x * d, o.z * d);
    if (!a) shift(B, o.x * d, o.z * d);                                     // 壁ぎわの子は動けないので、相手がよける
    if (!b) shift(A, -o.x * d, -o.z * d);
    if (bumping && o.deep > .01 && !(A.bumpWait > 0) && !(B.bumpWait > 0)) {
      bounce(A, -o.x, -o.z); bounce(B, o.x, o.z);
      const cat = A.type === 'cat' ? A : B.type === 'cat' ? B : null;
      if (cat && Math.hypot(camera.position.x - cat.x, camera.position.z - cat.z) < 10) Snd.meow(.07, 1);
    }
  }
}
function updatePets(dt) {
  const holding = walking && inv.bag.length;
  for (const P of pets) {
    const dist = Math.hypot(spot.x - P.x, spot.z - P.z), cat = P.type === 'cat';
    P.t -= dt; P.bumpWait -= dt; let mode = cat ? 'sit' : 'stand';
    if (P.fly) { flyPet(P, dt); continue; }
    if (P.kick) {                                                            // ぶつかって跳ね返っている間
      const K = P.kick; K.t += dt; mode = 'walk';
      const v = 2.2 * Math.max(0, 1 - K.t / KICK_TIME) * dt; shift(P, K.x * v, K.z * v);
      if (K.t >= KICK_TIME) P.kick = null;
    } else if (P.food) {                                                            // もらった魚を食べる
      const F = P.food; F.t += dt;
      if (F.steal && F.t >= F.steal) { F.steal = 0; if (P.type === 'gull' || (cat ? F.eat / F.need < .35 : !F.held || F.ht < 1)) callKite(P, F, F.quick && 1.1); }
      const land = Math.min(1, F.t / .5), B = cat ? biteSpot(F) : F;
      if (!F.held) F.m.position.set(F.from.x + (F.x - F.from.x) * land, F.from.y + (groundY(F.z) + F.len * .1 - F.from.y) * land + Math.sin(land * Math.PI) * .4, F.from.z + (F.z - F.from.z) * land);
      if (!F.arrived) { mode = 'walk'; F.arrived = land >= 1 && goTo(P, B.x, B.z, cat ? 1.6 : 1.1, dt, cat ? MUZZLE : .24 + F.len * .12); if (P.state === 'idle') { F.arrived = true; P.state = 'eat'; } }
      else if (cat) {                                                        // 猫: 頭の方から少しずつかじる
        mode = 'eat'; P.a.low = catLow(F.len); F.eat += dt; const k = F.eat / F.need, n = Math.min(F.bites, Math.floor(ramp(k, .02, .92) * .4 * F.bites + clamp((k - .02) / .9, 0, 1) * .6 * F.bites));
        if (n !== F.fish.U.uN.value) {
          F.fish.U.uN.value = n; F.front = Math.max(-.33 * F.len, fishFront(F));   // 最後は尾の付け根まで
          F.fish.U.uClip.value = F.front + F.len * .045; F.fish.hideEyes();   // 身から離れた切れ端は残さない
          F.bones.forEach(g => { g.visible = g.position.z + F.len * .03 < F.front; });
        }
        const at = biteSpot(F), dx = at.x - P.x, dz = at.z - P.z, gap = Math.hypot(dx, dz) || 1, want = MUZZLE;
        goTo(P, at.x, at.z, gap > want + .004 ? .35 : 0, dt, gap > want + .004 ? want - .02 : 99);   // 向き直り、減った分だけ前へ
        if (gap < want) { const back = Math.min(want - gap, dt * 1.2); shift(P, -dx / gap * back, -dz / gap * back); }   // 魚にめり込まない所まで下がる
        if ((P.voice -= dt) <= 0) P.voice = 1.4;
        if (k >= 1) { dropFood(F); P.food = null; P.state = 'idle'; P.t = 4; Snd.meow(.16); petNews(`${P.name}は満足そうだ（ごろごろ）`, '#ffe27a'); }
      } else {                                                              // 鳥: まずくちばしで拾い上げる
        F.eat += dt;
        if (!F.held) { mode = 'eat'; if (F.eat > .6) grab(P, F); }
        else {
          mode = 'hold'; F.ht += dt;
          if (P.type === 'gull') { if (F.ht > .9 && !coming(P)) { takeOff(P, F); continue; } }
          else if (coming(P) && (F.ht = Math.min(F.ht, 1.7)) >= 0 && swallow(P, F)) continue;   // 取られまいと首を振る
          else if (!coming(P) && swallow(P, F)) { dropFood(F); P.food = null; P.state = 'idle'; P.t = 4; Snd.splash(.4); petNews(`${P.name}は丸のみにした！`, '#ffe27a'); }
          else continue;                                                    // ウの首は swallow が動かす
        }
      }
    } else if (holding && dist < (cat ? 7 : 5) && wants(P, dt)) {                            // 魚を持っていると寄ってくる
      if (dist > 1.3) mode = goTo(P, spot.x, spot.z, cat ? 1.3 : .8, dt, 1.2) ? mode : 'walk';
      else goTo(P, spot.x, spot.z, 0, dt, 9);
      if ((P.voice -= dt) <= 0) { P.voice = rnd(4, 9); cat ? Snd.meow(.1) : P.type === 'gull' && Snd.gull(0, .08); }
    } else if (P.type === 'gull' && walking && dist < 1.3) {                  // 手ぶらで近づくと逃げる（ウは逃げない）
      P.state = 'walk'; P.t = 2; P.tx = clamp(P.x * 2 - spot.x * 1 + rnd(-1, 1), roam(-1), roam(1)); P.tz = clamp(P.z * 2 - spot.z + rnd(-1, 1), area.z0, area.z1);
      mode = goTo(P, P.tx, P.tz, 2.2, dt, .1) ? mode : 'walk';
    } else {
      if (cat) catVoice(P, dt);
      if (P.t <= 0) {
        if (P.state === 'walk' || Math.random() < .45) { P.state = 'idle'; P.t = rnd(3, 9); }
        else { P.state = 'walk'; P.t = rnd(3, 7); P.tx = clamp(P.x + rnd(-5, 5), roam(-1) + 1, roam(1) - 1); P.tz = clamp(P.z + rnd(-4, 4), 1.2, Math.min(12, area.z1 - .3)); }
      }
      if (P.state === 'walk') mode = goTo(P, P.tx, P.tz, cat ? .65 : .4, dt, .15) ? mode : 'walk';
    }
    P.a.pose(mode, T, P.phase);
  }
  updateKite(dt);
  updateHunter(dt);
  collidePets(true);
  for (const P of pets) {
    const hop = P.fly ? P.alt : P.kick ? Math.sin(Math.PI * Math.min(1, P.kick.t / KICK_TIME)) * .32 : 0;
    P.a.g.position.set(P.x, groundY(P.z, P.x) + hop, P.z); P.a.g.rotation.y = P.h;
    if (P.a.gape) { const F = P.food || (P.fly && P.fly.F); P.a.gape(...(F && F.open && F.m.parent === P.a.head ? F.open : [0, 0])); }
  }
}
function nearestPet() {
  let best = null, d = 2.6;
  for (const P of pets) { const k = Math.hypot(spot.x - P.x, spot.z - P.z); if (k < d && !P.food && !P.fly && P.a.g.visible) { d = k; best = P; } }
  return best;
}
function feed(index) {
  const P = nearestPet(); if (!P || !walking || ride || trail) return;
  const e = inv.bag[index]; if (!e) return;
  inv.bag.splice(index, 1);
  if (trophy && trophy.catch.entry === e) endTrophy();                     // 吊るしている魚をあげた
  const m = fishModel(e.sp, e.len); scene.add(m);
  const fishy = edible(m);
  const dx = spot.x - P.x, dz = spot.z - P.z, d = Math.hypot(dx, dz) || 1, k = Math.min(.55, d * .5);
  const far = P.type === 'cat' ? Math.max(k, MUZZLE + e.len * .5) : k;   // 猫には、口先より向こうに落とす
  const x = P.x + dx / d * far, z = P.z + dz / d * far;
  m.rotation.set(0, Math.atan2(P.x - x, P.z - z) + rnd(-.25, .25), Math.PI / 2);     // 頭を相手に向けて落ちる
  m.position.set(spot.x, camera.position.y - .5, spot.z);
  P.fed++; P.want = false; P.rollT = 8;
  P.food = { m, len: e.len, x, z, from: m.position.clone(), t: 0, eat: 0, need: 4 + e.len * 9, arrived: false, held: false, fish: fishy, steal: Math.random() < STEAL ? rnd(.6, 2) : 0 };
  if (P.type === 'cat') { P.food.quick = Math.random() < SNATCH; if (P.food.quick) P.food.steal = .05; else if (Math.random() < .6) P.food.steal = 0; }
  if (P.type === 'cat') { biteMarks(P.food); P.food.front = fishFront(P.food); } P.state = 'walk'; P.voice = .2;
  toast(`${P.name}に${fishName(e.sp, e.len)} ${cm(e.len)}cmをあげた`, '#bff5c0'); Snd.swing(); if (P.type === 'cat') Snd.meow(.14);
  save(); renderUI();
}

// ---------------- 散策モード ----------------
let shownNear = null;
function setWalking(on) {
  if (!playing || walking === on) return;
  endVoyage(); showMap(false);
  walking = on; document.body.classList.toggle('walking', on); charge = null; drawPower(); clearRig(); updateLand();
  if (thief && thief.mode === 'hand') { thief.mode = 'leave'; thief.t = 0; }
  if (on) { spot.x = px; spot.z = 1.6; yaw = Math.PI; pitch = -.3; standClear(); }
  else { px = clamp(spot.x, -12, 12); yaw = 0; pitch = -.38; }
  hand.visible = !on; $('move').style.display = on ? 'none' : ''; showPoints(false); $('layers').style.display = on ? 'none' : ''; $('pad').style.display = on ? 'grid' : 'none';
  $('stop').textContent = on ? '釣りに戻る' : '中止（エリア散策）';
  $('help').innerHTML = on
    ? 'W A S D / 矢印ボタン：歩く（押し続けると速く、Shiftですぐ走る）　Q E / ドラッグ：向きを変える<br>近くの生き物に、魚籠の魚をあげられる（F：新しい1匹）<br>道の端のポートに正面から向かうと、セグウェイに乗れる（M：地図）<br>R / 右下のボタン：釣りに戻る'
    : fishingHelp;
  shownNear = null; renderUI();
}
const fishingHelp = $('help').innerHTML;
const pad = {};
for (const b of document.querySelectorAll('#pad button')) {
  const k = b.dataset.k;
  b.addEventListener('pointerdown', e => { e.preventDefault(); pad[k] = true; });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, () => { pad[k] = false; });
}
$('stop').onclick = () => { $('stop').blur(); setWalking(!walking); };
addEventListener('keydown', e => {
  if (e.code === 'KeyR' && !e.repeat && !e.ctrlKey && !e.metaKey) setWalking(!walking);
  if (e.code === 'KeyF' && walking) feed(inv.bag.length - 1);
});
function standClear() {                                                      // 物の上に立たない
  const x = spot.x;
  for (let k = 1; blocked(spot.x, spot.z) && k < 60; k++) spot.x = x + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * .25;
}
let stride = 0, held = 0;                                                   // 今の歩く速さと、歩き続けている時間
function walkStep(dt) {
  if (trailStep(dt) || rideStep(dt)) return;
  const busy = voyageStep(dt) || mapBox.style.display === 'flex';
  const go = (...c) => !busy && c.some(k => keys[k] || pad[k]) ? 1 : 0;
  yaw += (go('KeyQ', 'TurnLeft') - go('KeyE', 'TurnRight')) * 1.8 * dt;       // 旋回(Q / E): 1秒で約100度。キーはレイメイと同じ配列
  const f = go('KeyW', 'ArrowUp') - go('KeyS', 'ArrowDown'), s = go('KeyD', 'ArrowRight') - go('KeyA', 'ArrowLeft');
  if (f || s) {
    held += dt; stride = go('ShiftLeft', 'ShiftRight') ? 8 : Math.min(8, Math.max(stride, 4) + (held > .5 ? 3.4 * dt : 0));       // 歩き出しは 4m/秒。押し続けると、1.7秒ほどで小走り(8m/秒)になる
    const k = stride * dt / Math.hypot(f, s), fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    const nx = spot.x + (fx * f - fz * s) * k, nz = spot.z + (fz * f + fx * s) * k;
    if (!blocked(nx, spot.z)) spot.x = nx;
    if (!blocked(spot.x, nz)) spot.z = nz;
    checkExits(); if (f > 0) pushPort(nx, nz);
  } else stride = held = 0;
  askRide(f > 0);
  camera.position.set(spot.x, groundY(spot.z, spot.x) + EYE - DECK, spot.z); camera.rotation.set(pitch, yaw, 0); camera.updateMatrixWorld();
}
function walkUI() {                                                          // 近くの相手が変わった時だけ描き直す
  if (!walking) return;
  const P = ride || trail ? null : nearestPet(), key = P ? P.name : '';
  if (key !== shownNear) { shownNear = key; renderUI(); }
}
