// 影: 太陽(夜は月)の向きから、舟・建物・パラソル・木・道具・生き物すべてに同じ仕組みで影を落とす
'use strict';
{
  const phone = matchMedia('(pointer: coarse)').matches, HALF = 42;          // 影を落とすのは、見ている先の約80m四方
  renderer.shadowMap.enabled = true; renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  sunLight.castShadow = true;
  const sh = sunLight.shadow;
  const SIZE = phone ? 1024 : 2048; sh.mapSize.set(SIZE, SIZE);
  Object.assign(sh.camera, { left: -HALF, right: HALF, top: HALF, bottom: -HALF, near: 1, far: 220 });
  sh.camera.updateProjectionMatrix();
  sh.bias = -.0004; sh.normalBias = .03;
  scene.add(sunLight.target);

  // 水面は専用の描き方で影を受けないので、岸の手前に影だけを写す透明な面を重ねる(舟や堤防の影)
  const onWater = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), new THREE.ShadowMaterial({ opacity: .32, depthWrite: false }));
  onWater.rotation.x = -Math.PI / 2; onWater.receiveShadow = true; onWater.userData.shadowSet = true; onWater.renderOrder = 2; scene.add(onWater);

  // 影の1マス(スマホで約8cm、PCで約4cm)より小さい物(目、くぎ、竿のガイドなど)は、影に写らないので描かない
  const tiny = (o, size = V(0, 0, 0)) => {
    if (o.isInstancedMesh || o.isSkinnedMesh) return false;
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
    o.getWorldScale(size); return o.geometry.boundingSphere.radius * Math.max(Math.abs(size.x), Math.abs(size.y), Math.abs(size.z)) < .02;
  };

  // 物に影の設定をする。後から出てくる物(魚やエサ)もあるので、時々見直す
  const mark = () => scene.traverse(o => {
    if (!o.isMesh || o.userData.shadowSet) return;
    o.userData.shadowSet = true;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!(m.isMeshLambertMaterial || m.isMeshPhongMaterial || m.isMeshStandardMaterial)) return;   // 空・水面・光は除く
    o.receiveShadow = !m.userData.noShadow;
    o.castShadow = !m.transparent && !tiny(o) && !(o.isInstancedMesh && m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile);   // 風にそよぐ草は落とさない
  });

  const dir = V(0, 1, 0), ahead = V(0, 0, 0), mid = V(0, 0, 0), was = V(1e9, 0, 0);
  let n = 0;
  scene.onBeforeRender = () => {
    if (n++ % 30 === 0 || scene.userData.fresh) { mark(); scene.userData.fresh = false; }
    camera.getWorldDirection(ahead); ahead.y = 0; ahead.normalize();
    mid.set(Math.round(camera.position.x + ahead.x * 24), 0, Math.round(camera.position.z + ahead.z * 24));   // 1m 刻みで動かして、影のちらつきを抑える
    if (trail && trail.s > 30 && trail.s < TRAIL_LEN - 30) { was.copy(mid); return; }   // 林道や海岸の道にいる間、釣り場の影は近くにない
    if (n % quality.shadowEvery === 0 || !was.equals(mid)) renderer.shadowMap.needsUpdate = true;   // 影は毎コマ描き直さなくても滑らかに見える
    was.copy(mid);
    if (quality.shadowSize && sh.mapSize.x !== SIZE * quality.shadowSize) { sh.mapSize.setScalar(SIZE * quality.shadowSize); if (sh.map) { sh.map.dispose(); sh.map = null; } renderer.shadowMap.needsUpdate = true; }
    dir.copy(SUN); dir.y = Math.max(dir.y, .3); dir.normalize();             // 日が低すぎる時も、影は伸びすぎない
    sunLight.position.copy(mid).addScaledVector(dir, 100);
    sunLight.target.position.copy(mid);
    sunLight.updateMatrixWorld(); sunLight.target.updateMatrixWorld();
    onWater.position.set(mid.x, .12, ride ? mid.z : Math.min(mid.z, -HALF + .02));          // 岸壁(z=0)より沖だけ。船の上では船のまわり
    onWater.updateMatrixWorld();
  };
}
