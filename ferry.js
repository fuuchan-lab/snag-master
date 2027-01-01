// 渡船: 乗り場から乗り場まで、船外機つきのボートで景色を見ながら行く。速さは 停止〜全速、後進で元の乗り場へ戻ることもできる
'use strict';
// 乗り場から沖までの航路(その場所の座標)。[場所][出口の名前]。沖の端で、行き先の場所の航路の端につながる
const ROUTES = {
  2: { ferry: [[-23.4, -8], [-22.6, -16], [-15, -36], [-2, -68], [22, -98], [66, -122]] },
  3: { ferryEast: [[12, 31.35], [24, 32.4], [37, 42], [40, 62], [22, 100], [-10, 145], [-45, 190]], ferryWest: [[-12, 31.35], [-24, 33], [-44, 46], [-85, 68], [-130, 88], [-180, 104]] },
  4: { ferry: [[-27.4, -2.55], [-34, -3.4], [-46, -9], [-66, -26], [-84, -52], [-98, -86], [-104, -116]] }
};
for (const r of Object.values(ROUTES)) for (const k of Object.keys(r)) { r[k] = new THREE.CatmullRomCurve3(r[k].map(([x, z]) => V(x, 0, z)), false, 'centripetal'); r[k].len = r[k].getLength(); }
const GEARS = [['全速', 14], ['中速', 8], ['微速', 4], ['停止', 0], ['後進', -4]], TOP = 14;
let ride = null;
const boatG = new THREE.Group(); boatG.visible = false; skiff(boatG); scene.add(boatG);
// 沖を走る間と、沖の船着き場では、海底を広く敷く(途切れ目が見えないように)
const wideBed = add(box(1200, .1, 1200), lam(0x34463a), 0, -4.2, 0); wideBed.visible = false;
function seaBed() { wideBed.visible = !!ride || (walking && inv.point === 3); }
// 航跡: 船尾から広がって消える白い泡と、舳先の波
const wakeTex = canvasTex(128, 256, c => {
  c.clearRect(0, 0, 128, 256);
  for (let i = 0; i < 2600; i++) { const v = Math.random(), e = Math.random() < .55 ? (Math.random() < .5 ? -1 : 1) * rnd(.72, 1) : rnd(-.7, .7); c.fillStyle = `rgba(255,255,255,${rnd(.15, .8) * (1 - v) ** 1.4})`; c.beginPath(); c.arc(64 + e * 60, v * 256, rnd(.6, 2.6), 0, 7); c.fill(); }
}, 1, 1);
const wakeGeo = new THREE.PlaneGeometry(1, 1, 1, 12);
{ const P = wakeGeo.attributes.position; for (let i = 0; i < P.count; i++) { const v = .5 - P.getY(i), u = P.getX(i); P.setXYZ(i, -1.9 - v * 17, .07, u * (.9 + v * 5.5)); } }
const wake = new THREE.Mesh(wakeGeo, new THREE.MeshBasicMaterial({ map: wakeTex, transparent: true, depthWrite: false, side: THREE.DoubleSide })); wake.renderOrder = 3; wake.frustumCulled = false; scene.add(wake); wake.visible = false;

const gearBox = document.body.appendChild(document.createElement('div')); gearBox.id = 'gears';
gearBox.innerHTML = '<div id="ridegoal"></div>' + GEARS.map(([n], i) => `<button data-g="${i}">${n}</button>`).join('') + '<button id="rideskip">すぐ着く</button>';
function setGear(i) {
  if (!ride) return;
  ride.gear = clamp(i, 0, GEARS.length - 1);
  for (const b of gearBox.querySelectorAll('[data-g]')) b.classList.toggle('now', +b.dataset.g === ride.gear);
}
for (const b of gearBox.querySelectorAll('[data-g]')) b.onclick = () => { b.blur(); setGear(+b.dataset.g); };
$('rideskip').onclick = () => { $('rideskip').blur(); if (ride && !ride.fade) leaveShip(true); };
addEventListener('keydown', e => {
  if (!ride || e.repeat) return;
  if (e.code === 'KeyW' || e.code === 'ArrowUp') setGear(ride.gear - 1);
  if (e.code === 'KeyS' || e.code === 'ArrowDown') setGear(ride.gear + 1);
});

// エンジンの音: 速いほど高く、大きく
const engine = { o: null };
function engineSound(v) {
  if (!Snd.ctx) return;
  const c = Snd.ctx, t = c.currentTime;
  if (v === null) { if (engine.o) { engine.g.gain.setTargetAtTime(0, t, .15); engine.o.stop(t + .8); engine.o = null; } return; }
  if (!engine.o) {
    const o = engine.o = c.createOscillator(), f = c.createBiquadFilter(), g = engine.g = c.createGain();
    o.type = 'sawtooth'; f.type = 'lowpass'; f.frequency.value = 260; g.gain.value = 0; o.connect(f).connect(g).connect(c.destination); o.start();
  }
  engine.o.frequency.setTargetAtTime(38 + Math.abs(v) * 3.4, t, .2); engine.g.gain.setTargetAtTime(.04 + Math.abs(v) * .003, t, .2);
}

const routeOf = k => ROUTES[ride.ends[k].at][ride.ends[k].exit];
// 乗り場の船は、乗っている間は消しておく
function hideMoored() { for (const d of harbor.ferries) d.g.visible = !(ride && ride.ends.some(e => e.at === d.at && e.exit === d.exit)); }
function board(from, exit) {                                                 // 乗りこむ(画面を暗くしてから)
  if (ride || voyage) return;
  const e = EXITS[from][exit];
  ride = { ends: [{ at: from, exit }, { at: e.to, exit: e.out }], side: 0, s: 0, v: 0, gear: 2, t: 0, h: null, fade: { t: 0, next: 'start' } };
  veil.textContent = `ボートで${POINTS[e.to].name}へ`; veil.classList.add('on'); Snd.swing();
}
function beginRide() {
  ride.len = [routeOf(0).len, routeOf(1).len]; ride.total = ride.len[0] + ride.len[1];
  document.body.classList.add('sailing'); boatG.visible = wake.visible = true; hideMoored(); seaBed(); setGear(2); pitch = -.12; placeShip(0); yaw = ride.h;
}
function leaveShip(ahead) { ride.fade = { t: 0, next: 'land', end: ahead ? 1 : 0 }; veil.textContent = `${POINTS[ride.ends[ahead ? 1 : 0].at].name}へ`; veil.classList.add('on'); }
function landShip(k) {                                                       // k: 0 元の乗り場 / 1 行き先
  const { at, exit } = ride.ends[k]; closeRide(); arrive({ to: at, start: EXITS[at][exit].start });
}
function closeRide() { ride = null; boatG.visible = wake.visible = false; document.body.classList.remove('sailing'); engineSound(null); hideMoored(); seaBed(); }
function placeShip(dt) {
  const first = ride.side === 0, c = routeOf(ride.side), d = first ? ride.s : ride.total - ride.s, u = clamp(d / c.len, 0, 1);
  const p = c.getPointAt(u), t = c.getTangentAt(u).multiplyScalar(first ? 1 : -1), head = Math.atan2(-t.x, -t.z);   // 後進でも、舳先は行き先を向いたまま
  if (ride.h !== null) yaw += Math.atan2(Math.sin(head - ride.h), Math.cos(head - ride.h)); ride.h = head;            // 向きを変える船と一緒に回る
  const speed = Math.abs(ride.v) / TOP, bob = Math.sin(T * 1.3) * .045 + Math.sin(T * 2.3) * .02 * (1 + speed), roll = Math.sin(T * .9) * .025, rise = .06 * ride.v / TOP + Math.sin(T * 1.5) * .012;
  boatG.position.set(p.x, bob, p.z); boatG.rotation.set(roll, head + Math.PI / 2, rise, 'YXZ'); boatG.updateMatrixWorld(true);
  wake.position.set(p.x, 0, p.z); wake.rotation.y = head + Math.PI / 2; wake.scale.set(.35 + .75 * speed, 1, .8 + .3 * speed); wake.material.opacity = ride.v > 0 ? clamp(speed * 2, 0, .85) * (.45 + .55 * sun.light) : 0;
  wakeTex.offset.y = (wakeTex.offset.y + ride.v * dt / 30) % 1;
  const eye = boatG.localToWorld(V(-1.15, 1.12, 0)); spot.x = eye.x; spot.z = eye.z;
  camera.position.copy(eye); camera.rotation.set(pitch, yaw, roll * .4); camera.updateMatrixWorld();
}
function rideStep(dt) {                                                      // 船の上にいる間は true
  if (!ride) return false;
  const F = ride.fade;
  if (F) {                                                                   // 暗くなってから、乗る・場所を切り替える・降りる
    F.t += dt;
    if (!F.done && F.t > .5) {
      F.done = true;
      if (F.next === 'start') beginRide();
      else if (F.next === 'cross') { ride.side = F.side; clearPets(); setPoint(ride.ends[ride.side].at, true); hideMoored(); ride.h = null; const look = yaw - F.h; placeShip(0); yaw = ride.h + look; placeShip(0); }
      else { landShip(F.end); veil.classList.remove('on'); return true; }
    }
    if (F.t > .85) { veil.classList.remove('on'); ride.fade = null; }
    if (!ride.total) return true;                                            // まだ桟橋の上
  }
  const go = k => keys[k] ? 1 : 0;
  yaw += (go('KeyQ') + go('KeyA') + go('ArrowLeft') - go('KeyE') - go('KeyD') - go('ArrowRight')) * 1.5 * dt;
  let want = ride.fade ? 0 : GEARS[ride.gear][1];
  const left = want >= 0 ? ride.total - ride.s : ride.s; want = clamp(want, -2 - left * .45, 2 + left * .45);   // 乗り場の手前でゆるめる
  if (!ride.fade) { ride.v += clamp(want - ride.v, -9 * dt, 6 * dt); ride.s = clamp(ride.s + ride.v * dt, 0, ride.total); }
  placeShip(dt); engineSound(ride.v);
  if (!ride.fade) {
    const side = ride.s < ride.len[0] ? 0 : 1;
    if (ride.s >= ride.total - .3 && ride.v > 0) leaveShip(true);
    else if (ride.s <= .3 && ride.v < 0) leaveShip(false);
    else if (side !== ride.side) { ride.fade = { t: 0, next: 'cross', side, h: ride.h }; veil.textContent = ''; veil.classList.add('on'); }
  }
  if (!ride.goal || (ride.t -= dt) <= 0) {
    ride.t = .5; const back = ride.v < -.1, m = Math.ceil((back ? ride.s : ride.total - ride.s) / 10) * 10; ride.goal = true;
    const text = `${POINTS[ride.ends[back ? 0 : 1].at].name}まで ${m}m`; if (text !== ride.text) $('ridegoal').textContent = ride.text = text;
  }
  return true;
}
function endRide() { if (ride) { const k = ride.total && ride.s > ride.len[0] ? 1 : 0; if (ride.total) landShip(k); else ride = null; veil.classList.remove('on'); } }   // 途中でやめた時は、近い方の乗り場へ
