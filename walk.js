// エリアの散策と、猫・カモメ・ウへのおすそわけ
'use strict';
// 場所ごとの歩ける範囲と建物（solid は x0,x1,z0,z1）
const AREAS = [
  { x0: -29, x1: 29, z0: .75, z1: 29, solid: [[-20, -8, 12.2, 19.8], [8, 18, 18, 24], [-6, -2, 9.4, 10.8], [13, 15.4, 5, 6.6]] },   // 漁港: 倉庫・小屋・荷物
  { x0: -20, x1: 20, z0: .75, z1: 4.25, solid: [] },                                                                                 // 河口: 橋の上
  { x0: -23, x1: 23, z0: -1.1, z1: 24, solid: [[8, 16, 12, 17], [-12.5, -9, 5, 7]] },                                              // 砂浜: 海の家・舟
  { x0: -19, x1: 19, z0: .75, z1: 14, solid: [[10, 12.6, 9, 11.6]] },                                                             // 消波ブロック: 灯標
  { x0: -22, x1: 22, z0: .75, z1: 19.5, solid: [[9, 17, 12, 18], [-16, -9, 13.8, 19]] }                                            // 火力発電所: 変圧器・機器
];
let area = AREAS[0];
const groundY = z => area === AREAS[2] && z < 2.2 ? -.6 + (z + 3.5) / 5.7 * 2.1 : DECK;   // 砂浜は波打ち際へ下る
const spot = { x: 0, z: 4 };
const blocked = (x, z, r = .3) => x < area.x0 || x > area.x1 || z < area.z0 || z > area.z1 ||
  area.solid.some(b => x > b[0] - .3 && x < b[1] + .3 && z > b[2] - .3 && z < b[3] + .3) ||
  area.things.some(b => x > b[0] - r && x < b[1] + r && z > b[2] - r && z < b[3] + r);
const PET_R = .42;                                                          // 生き物の体の大きさ(頭や尾が物に入らないように)
// 置いてある物を形から拾う: 足もとから胸の高さにかかる物は、通り抜けられない。建物などの大きな物は solid に書いてある
for (const a of AREAS) a.things = [];
function findThings(a, roots) {
  const list = [], box3 = new THREE.Box3(), one = new THREE.Box3(), m = new THREE.Matrix4();
  const take = (b, o) => {
    const w = b.max.x - b.min.x, d = b.max.z - b.min.z, x = (b.min.x + b.max.x) / 2, z = (b.min.z + b.max.z) / 2, y = groundY(z);
    if (b.max.x < a.x0 || b.min.x > a.x1 || b.max.z < a.z0 || b.min.z > a.z1) return;
    if (b.max.y < y + .16 || b.min.y > y + .8) return;                        // 低いものはまたげる。高いものは下をくぐれる
    if (Math.max(w, d) < .07 || Math.min(w, d) > 3) return;                   // 草の茎は通れる。地面や建物は対象外
    list.push([b.min.x, b.max.x, b.min.z, b.max.z]);
  };
  const visit = o => {
    if (!o.visible || o.userData.soft) return;
    if (o.isMesh) {
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      if (o.isInstancedMesh) for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); take(one.copy(o.geometry.boundingBox).applyMatrix4(m.premultiply(o.matrixWorld)), o); }
      else take(box3.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld), o);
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

// ---------------- 猫とカモメとウ ----------------
const pets = [];
function addPet(type, kind, x, z) {
  const a = type === 'cat' ? Animals.cat(kind) : type === 'gull' ? Animals.gull() : Animals.cormorant();
  const P = { type, a, x, z, h: rnd(0, 6.3), y: DECK, state: 'idle', t: rnd(0, 3), tx: x, tz: z, phase: rnd(0, 6), food: null, voice: rnd(2, 8), fed: 0, want: true, rollT: 0,
    name: type === 'cat' ? `${a.name}の猫` : a.name };
  if (type !== 'cat') a.pose('stand', 0, P.phase);
  a.g.position.set(x, DECK, z); a.g.scale.setScalar(type === 'cat' ? 1.15 : 1.1); scene.add(a.g); pets.push(P);
}
[['kiji', -3, 5], ['cha', 5, 4], ['hachi', -10, 8], ['mike', 11, 16]].forEach(c => addPet('cat', c[0], c[1], c[2]));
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
  P.x = mx; P.z = mz; P.phase += step * (P.type === 'cat' ? 22 : 30);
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
  else { P.state = 'walk'; P.t = 2.5; P.tx = clamp(P.x + nx * 1.6, area.x0 + .5, area.x1 - .5); P.tz = clamp(P.z + nz * 1.6, area.z0 + .5, area.z1 - .5); }
}
function collidePets(bumping) {
  const list = pets.filter(P => P.a.g.visible);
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
    if (P.kick) {                                                            // ぶつかって跳ね返っている間
      const K = P.kick; K.t += dt; mode = 'walk';
      const v = 2.2 * Math.max(0, 1 - K.t / KICK_TIME) * dt; shift(P, K.x * v, K.z * v);
      if (K.t >= KICK_TIME) P.kick = null;
    } else if (P.food) {                                                            // もらった魚を食べる
      const F = P.food; F.t += dt;
      const land = Math.min(1, F.t / .5);
      F.m.position.set(F.from.x + (F.x - F.from.x) * land, F.from.y + (groundY(F.z) + F.len * .1 - F.from.y) * land + Math.sin(land * Math.PI) * .4, F.from.z + (F.z - F.from.z) * land);
      if (!F.arrived) { mode = 'walk'; F.arrived = land >= 1 && goTo(P, F.x, F.z, cat ? 1.6 : 1.1, dt, (cat ? .34 : .24) + F.len * .3); if (P.state === 'idle') { F.arrived = true; P.state = 'eat'; } }
      else {
        mode = 'eat'; F.eat += dt; const k = F.eat / F.need;
        F.m.scale.setScalar(Math.max(.05, 1 - Math.max(0, k - .25) / .75));
        if ((P.voice -= dt) <= 0) { P.voice = 1.4; if (P.type === 'gull') Snd.gull(0, .07); }
        if (k >= 1) {
          scene.remove(F.m); F.m.children[0].geometry.dispose(); F.m.children[1].geometry.dispose(); P.food = null; P.state = 'idle'; P.t = 4;
          if (cat) { Snd.meow(.16); toast(`${P.name}は満足そうだ（ごろごろ）`, '#ffe27a'); } else { Snd.splash(.4); toast(`${P.name}は丸のみにした！`, '#ffe27a'); }
        }
      }
    } else if (holding && dist < (cat ? 7 : 5) && wants(P, dt)) {                            // 魚を持っていると寄ってくる
      if (dist > 1.3) mode = goTo(P, spot.x, spot.z, cat ? 1.3 : .8, dt, 1.2) ? mode : 'walk';
      else goTo(P, spot.x, spot.z, 0, dt, 9);
      if ((P.voice -= dt) <= 0) { P.voice = rnd(4, 9); cat ? Snd.meow(.1) : P.type === 'gull' && Snd.gull(0, .08); }
    } else if (P.type === 'gull' && walking && dist < 1.3) {                  // 手ぶらで近づくと逃げる（ウは逃げない）
      P.state = 'walk'; P.t = 2; P.tx = clamp(P.x * 2 - spot.x * 1 + rnd(-1, 1), area.x0, area.x1); P.tz = clamp(P.z * 2 - spot.z + rnd(-1, 1), area.z0, area.z1);
      mode = goTo(P, P.tx, P.tz, 2.2, dt, .1) ? mode : 'walk';
    } else {
      if (cat) catVoice(P, dt);
      if (P.t <= 0) {
        if (P.state === 'walk' || Math.random() < .45) { P.state = 'idle'; P.t = rnd(3, 9); }
        else { P.state = 'walk'; P.t = rnd(3, 7); P.tx = clamp(P.x + rnd(-5, 5), area.x0 + 1, area.x1 - 1); P.tz = clamp(P.z + rnd(-4, 4), 1.2, Math.min(12, area.z1 - .3)); }
      }
      if (P.state === 'walk') mode = goTo(P, P.tx, P.tz, cat ? .65 : .4, dt, .15) ? mode : 'walk';
    }
    P.a.pose(mode, T, P.phase);
  }
  collidePets(true);
  for (const P of pets) {
    const hop = P.kick ? Math.sin(Math.PI * Math.min(1, P.kick.t / KICK_TIME)) * .32 : 0;
    P.a.g.position.set(P.x, groundY(P.z) + hop, P.z); P.a.g.rotation.y = P.h;
  }
}
function nearestPet() {
  let best = null, d = 2.6;
  for (const P of pets) { const k = Math.hypot(spot.x - P.x, spot.z - P.z); if (k < d && !P.food && P.a.g.visible) { d = k; best = P; } }
  return best;
}
function feed(index) {
  const P = nearestPet(); if (!P || !walking) return;
  const e = inv.bag[index]; if (!e) return;
  inv.bag.splice(index, 1);
  if (trophy && trophy.catch.entry === e) endTrophy();                     // 吊るしている魚をあげた
  const m = fishModel(e.sp, e.len); scene.add(m);
  const dx = spot.x - P.x, dz = spot.z - P.z, d = Math.hypot(dx, dz) || 1, k = Math.min(.55, d * .5);
  const x = P.x + dx / d * k, z = P.z + dz / d * k;
  m.rotation.set(0, rnd(0, 6.3), Math.PI / 2); m.position.set(spot.x, camera.position.y - .5, spot.z);
  P.fed++; P.want = false; P.rollT = 8;
  P.food = { m, len: e.len, x, z, from: m.position.clone(), t: 0, eat: 0, need: 2.5 + e.len * 9, arrived: false }; P.state = 'walk'; P.voice = .2;
  toast(`${P.name}に${fishName(e.sp, e.len)} ${cm(e.len)}cmをあげた`, '#bff5c0'); Snd.swing(); if (P.type === 'cat') Snd.meow(.14);
  save(); renderUI();
}

// ---------------- 散策モード ----------------
let shownNear = null;
function setWalking(on) {
  if (!playing || walking === on) return;
  walking = on; charge = null; drawPower(); clearRig(); updateLand();
  if (thief && thief.mode === 'hand') { thief.mode = 'leave'; thief.t = 0; }
  if (on) { spot.x = px; spot.z = 1.6; yaw = Math.PI; pitch = -.3;
    for (let k = 1; blocked(spot.x, spot.z) && k < 60; k++) spot.x = px + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * .25; }   // 物の上に立たない
  else { px = clamp(spot.x, -12, 12); yaw = 0; pitch = -.38; }
  hand.visible = !on; $('move').style.display = on ? 'none' : ''; showPoints(false); $('layers').style.display = on ? 'none' : ''; $('pad').style.display = on ? 'grid' : 'none';
  $('stop').textContent = on ? '釣りに戻る' : '中止（エリア散策）';
  $('help').innerHTML = on
    ? 'W A S D / 矢印ボタン：歩く（Shift：走る）　Q E / ドラッグ：向きを変える<br>近くの生き物に、魚籠の魚をあげられる（F：新しい1匹）<br>R / 右下のボタン：釣りに戻る'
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
function walkStep(dt) {
  const go = (...c) => c.some(k => keys[k] || pad[k]) ? 1 : 0;
  yaw += (go('KeyQ', 'TurnLeft') - go('KeyE', 'TurnRight')) * 1.8 * dt;       // 旋回(Q / E): 1秒で約100度。キーはレイメイと同じ配列
  const f = go('KeyW', 'ArrowUp') - go('KeyS', 'ArrowDown'), s = go('KeyD', 'ArrowRight') - go('KeyA', 'ArrowLeft');
  if (f || s) {
    const k = (go('ShiftLeft', 'ShiftRight') ? 5.5 : 3) * dt / Math.hypot(f, s), fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    const nx = spot.x + (fx * f - fz * s) * k, nz = spot.z + (fz * f + fx * s) * k;
    if (!blocked(nx, spot.z)) spot.x = nx;
    if (!blocked(spot.x, nz)) spot.z = nz;
  }
  camera.position.set(spot.x, groundY(spot.z) + EYE - DECK, spot.z); camera.rotation.set(pitch, yaw, 0); camera.updateMatrixWorld();
}
function walkUI() {                                                          // 近くの相手が変わった時だけ描き直す
  if (!walking) return;
  const P = nearestPet(), key = P ? P.name : '';
  if (key !== shownNear) { shownNear = key; renderUI(); }
}
