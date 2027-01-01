// スナメリ登場（河口以外）。驚いたボラが豪快に跳ね、その間は少し掛かりにくい
'use strict';
const SUNA_TIME = 40, SUNA_HIT = .72;
let suna = null, sunaWait = rnd(80, 210);

const sunaSkin = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 110, specular: 0x8fa6b4, side: THREE.DoubleSide });
const BACK = [.27, .32, .35], FLANK = [.47, .53, .56], BELLY = [.76, .78, .77];
const mixC = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const speck = (a, b) => { const q = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return q - Math.floor(q); };
// 断面 [z, 中心y, 横半径, 縦半径]。丸く張り出した額、ゆるい首元、縦に平たい尾柄
const SUNA_RINGS = [[-.8, 0, .008, .018], [-.72, 0, .018, .038], [-.6, 0, .036, .066], [-.45, .002, .072, .104], [-.28, .004, .125, .148], [-.08, .004, .175, .185], [.12, 0, .196, .198],
  [.3, -.002, .188, .188], [.45, .002, .162, .162], [.54, .008, .152, .154], [.62, .012, .142, .148], [.69, .01, .122, .13], [.745, .002, .092, .1], [.785, -.012, .056, .062], [.805, -.022, .022, .026], [.812, -.025, .001, .001]];
function sunaBody() {
  const pos = [], col = [], idx = [], N = (SUNA_RINGS.length - 1) * 5, R = 40;
  const cr = (i, k, t) => { const p = j => SUNA_RINGS[clamp(j, 0, SUNA_RINGS.length - 1)][k]; const a = p(i - 1), b = p(i), c = p(i + 1), d = p(i + 2); return .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t); };
  for (let n = 0; n <= N; n++) {
    const i = Math.min(SUNA_RINGS.length - 2, Math.floor(n / 5)), t = n / 5 - i;
    const z = cr(i, 0, t), y = cr(i, 1, t), rx = Math.max(.001, cr(i, 2, t)), ry = Math.max(.001, cr(i, 3, t));
    for (let j = 0; j <= R; j++) {
      const a = j / R * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
      const ridge = sn > 0 ? Math.pow(sn, 24) * .016 * smooth(-.42, -.2, z) * (1 - smooth(.02, .24, z)) : 0;   // 背びれの代わりの低い隆起
      pos.push(c * rx, y + sn * ry + ridge, z);
      let k = mixC(BELLY, FLANK, smooth(-.55, .05, sn)); k = mixC(k, BACK, smooth(.15, .8, sn));
      if (z > .6 && Math.abs(sn - (-.3 + (z - .6) * .9)) < .05) k = mixC(k, [.12, .14, .16], .75);             // 口の線
      if (ridge > .006 && speck(n, j) > .5) k = mixC(k, [.6, .64, .66], .5);                                    // 隆起のざらつき
      const g = .95 + .1 * speck(Math.floor(n / 2), j % R); col.push(k[0] * g, k[1] * g, k[2] * g);
    }
  }
  for (let n = 0; n < N; n++) for (let j = 0; j < R; j++) { const a = n * (R + 1) + j, b = a + R + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx); geo.computeVertexNormals(); geo.userData.base = Float32Array.from(pos);
  return new THREE.Mesh(geo, sunaSkin);
}
function fin(shape, thick) {                                               // 厚みと丸い縁のあるひれ（xz 平面）
  const geo = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: true, bevelThickness: thick * .8, bevelSize: thick * .7, bevelSegments: 3, curveSegments: 16 });
  geo.translate(0, 0, -thick / 2); geo.rotateX(Math.PI / 2);
  const n = geo.attributes.position.count, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set(mixC(BACK, FLANK, .25), i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return new THREE.Mesh(geo, sunaSkin);
}
function sunaModel() {                                                     // 全長約1.6m。背びれなし、水平な尾びれ
  const g = new THREE.Group(), body = sunaBody(); g.add(body);
  const tail = new THREE.Group(); tail.position.z = -.76; g.add(tail);
  const fl = new THREE.Shape();                                            // 三日月形の尾びれ（中央に切れ込み）
  fl.moveTo(0, .06); fl.bezierCurveTo(.08, .02, .2, -.05, .31, -.19); fl.bezierCurveTo(.2, -.17, .09, -.17, .012, -.13); fl.lineTo(0, -.11); fl.lineTo(-.012, -.13);
  fl.bezierCurveTo(-.09, -.17, -.2, -.17, -.31, -.19); fl.bezierCurveTo(-.2, -.05, -.08, .02, 0, .06);
  tail.add(fin(fl, .012));
  for (const s of [-1, 1]) {                                               // 先の丸い胸びれ
    const sh = new THREE.Shape();
    sh.moveTo(0, .07); sh.bezierCurveTo(s * .09, .05, s * .2, -.05, s * .25, -.16); sh.bezierCurveTo(s * .25, -.2, s * .2, -.19, s * .16, -.15); sh.bezierCurveTo(s * .1, -.09, s * .05, -.08, 0, -.07); sh.lineTo(0, .07);
    const f = fin(sh, .018); f.position.set(s * .15, -.1, .33); f.rotation.set(0, 0, -s * .5); g.add(f);
    const eye = new THREE.Group(); eye.position.set(s * .136, .012, .635); eye.rotation.y = s * 1.15; g.add(eye);
    add(new THREE.SphereGeometry(.017, 12, 8), lam(0x3a4448), 0, 0, -.006, eye); add(new THREE.SphereGeometry(.011, 12, 8), phong(0x050505, 180), 0, 0, .006, eye);
    add(new THREE.SphereGeometry(.003, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffffff }), .004, .004, .016, eye);
  }
  const hole = add(new THREE.TorusGeometry(.018, .005, 6, 14, Math.PI), lam(0x141a1d), 0, .158, .58, g); hole.rotation.x = Math.PI / 2 - .2;   // 噴気孔
  g.traverse(o => { o.frustumCulled = false; });
  g.userData = { body, tail };
  return g;
}
function swim(m, ph) {                                                     // 尾を上下に打つ
  const { body, tail } = m.userData, geo = body.geometry, P = geo.attributes.position, B = geo.userData.base;
  const bend = z => { const q = clamp((.25 - z) / 1.05, 0, 1); return Math.sin(ph * 2.2 - q * 2.6) * q * q * .11; };
  for (let i = 0; i < P.count; i++) P.setY(i, B[i * 3 + 1] + bend(B[i * 3 + 2]));
  P.needsUpdate = true;
  tail.position.y = bend(-.76); tail.rotation.x = (bend(-.6) - bend(-.8)) * 3;
}
const mist = [], mistGeo = new THREE.SphereGeometry(1, 8, 6);
function blow(s) {                                                         // 息つぎの「プシュッ」と霧
  const at = V(0, .2, .58).multiplyScalar(s.m.scale.x).applyEuler(s.m.rotation).add(s.m.position);
  for (let i = 0; i < 26; i++) {
    const m = add(mistGeo, new THREE.MeshBasicMaterial({ color: 0xf2f8ff, transparent: true, opacity: .4, depthWrite: false }), at.x, Math.max(.03, at.y), at.z);
    m.scale.setScalar(rnd(.012, .035)); m.renderOrder = 4; mist.push({ m, t: 0, vx: rnd(-.25, .25), vy: rnd(.4, 1.5), vz: rnd(-.25, .25) });
  }
  if (!Snd.ctx) return;
  const c = Snd.ctx, t = c.currentTime, src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  src.buffer = Snd.buf; f.type = 'bandpass'; f.frequency.value = 2400; f.Q.value = .8;
  g.gain.setValueAtTime(.001, t); g.gain.linearRampToValueAtTime(.28, t + .04); g.gain.exponentialRampToValueAtTime(.001, t + .5);
  src.connect(f).connect(g).connect(c.destination); src.start(t, Math.random() * 2); src.stop(t + .52);
}
function updateMist(dt) {
  for (let i = mist.length - 1; i >= 0; i--) {
    const p = mist[i]; p.t += dt; p.vy -= 1.3 * dt;
    p.m.position.x += p.vx * dt; p.m.position.y += p.vy * dt; p.m.position.z += p.vz * dt; p.m.scale.multiplyScalar(1 + dt * 1.6); p.m.material.opacity = .4 * (1 - p.t / 1.1);
    if (p.t > 1.1) { scene.remove(p.m); p.m.material.dispose(); mist.splice(i, 1); }
  }
}
function startSuna() {
  if (suna || point === POINTS[1]) return;
  const dir = Math.random() < .5 ? 1 : -1;
  const list = [0, 1, 2].map(i => { const m = sunaModel(); m.scale.setScalar(i === 2 ? .7 : 1); scene.add(m); return { m, x: -dir * (13 + i * 2.2), z: (AREA.z1 < -10 ? AREA.z1 - 3 : -8) - i * 2.6, ph: i * 1.7, up: false }; });
  suna = { t: SUNA_TIME, dir, list, leap: .2 };
  scareMul = SUNA_HIT; toast('スナメリが現れた！', '#aee6ff'); Snd.splash(1);
}
function endSuna() {
  if (!suna) return;
  for (const s of suna.list) { scene.remove(s.m); s.m.userData.body.geometry.dispose(); }
  suna = null; scareMul = 1; sunaWait = rnd(90, 240); $('suna').style.display = 'none';
}
function updateEvents(dt) {
  if (!playing) return;
  updateMist(dt);
  if (ride || trail) { endSuna(); return; }                                 // 船やセグウェイで移動している間は出さない
  const away = strolling();                                                 // 散策中は新しく来ない。来ていたら、知らせずにそのまま泳ぎ去る
  if (!suna) { if (!away && point !== POINTS[1] && (sunaWait -= dt) <= 0) startSuna(); return; }
  const S = suna; S.t -= dt;
  if (S.t <= 0) { endSuna(); if (!away) toast('スナメリは沖へ帰っていった', '#cfe0ff'); return; }
  $('suna').style.display = away ? 'none' : 'block'; $('suna').textContent = `スナメリ出現中　ボラが逃げ回って掛かりにくい`;
  for (const s of S.list) {                                                 // 息つぎしながら沖を横切る
    s.x += S.dir * .75 * dt; s.ph += dt * 1.5;
    const wave = Math.sin(s.ph), y = -.55 + Math.max(0, wave) * .52;
    swim(s.m, s.ph);
    s.m.position.set(s.x, y, s.z); s.m.rotation.set(-Math.cos(s.ph) * .45 * (wave > -.3 ? 1 : .2), S.dir * Math.PI / 2, 0, 'YXZ');
    const up = wave > .35;
    if (up && !s.up) { splash(s.x, s.z, 14, 1.8); blow(s); scare(s.x, s.z, 3.5); }
    s.up = up;
  }
  if ((S.leap -= dt) <= 0) {                                                // ボラが豪快に跳ねる
    S.leap = rnd(.15, .5);
    const s = S.list[Math.floor(Math.random() * S.list.length)];
    const near = fish.filter(f => f.sp === 'bora' && f.jump <= 0 && !(rig && rig.fish === f) && !(thief && thief.f === f) && Math.hypot(f.x - s.x, f.z - s.z) < 9);
    if (near.length) { const f = near[Math.floor(Math.random() * near.length)]; f.y = -.2; f.jump = .9; f.boost = rnd(1.8, 3); splash(f.x, f.z, 16, 2.4); }
  }
}

// ここまで読み込めたら動かし始める（途中で始めると、まだ無い部品を呼んで止まる）
last = performance.now(); requestAnimationFrame(loop);
