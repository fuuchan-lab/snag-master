// 端末まわり: メモリの節約、ページを離れる時と戻った時の始末、戻るボタン、裏に回った時の音。
// ブラウザでも、ホーム画面に置いた時も、Android アプリ(android/)の中でも、同じように動く

// ---------------- 使い終わった模様の下絵を手放す ----------------
// 模様は canvas に描いて画面へ送る。送った後は下絵がいらないので、大きさを 0 にしてメモリを返す
const sparePaint = (() => {
  const seen = new WeakSet(), users = new Map();                            // users: 下絵 → まだ画面へ送っていない模様
  const watch = t => {
    if (!t || !t.isCanvasTexture || seen.has(t)) return; seen.add(t);
    const c = t.image; if (!c || !c.getContext || !c.width) return;
    if (renderer.properties.get(t).__version === t.version) { if (!users.has(c)) users.set(c, new Set()); return; }
    if (!users.has(c)) users.set(c, new Set()); users.get(c).add(t);
    const then = t.onUpdate; t.onUpdate = x => { if (then) then(x); users.get(c)?.delete(t); };
  };
  return () => {
    const look = m => { for (const k in m) watch(m[k]); if (m.uniforms) for (const k in m.uniforms) watch(m.uniforms[k].value); };
    for (const root of new Set([scene, woodland, ...scenery])) { watch(root.background); root.traverse(o => { if (o.material) [].concat(o.material).forEach(look); }); }
    for (const [c, left] of users) if (!left.size) { c.width = c.height = 0; users.delete(c); }
  };
})();
setInterval(() => { if (!document.hidden) sparePaint(); }, 3000);

// ---------------- ページを離れる時・戻った時 ----------------
// 離れたページのメモリが残ったまま次のページが始まると、スマホではブラウザごと落ちる。離れる時にすぐ空け、戻ってきたら読み込み直す
let gone = false;
function letGo() {
  if (gone) return; gone = true; playing = false; save();
  engineSound(null); trailSound(null); if (Snd.ctx && Snd.ctx.close) Snd.ctx.close().catch(() => { /* もう閉じている */ });
  for (const root of new Set([scene, woodland, ...scenery])) root.traverse(o => {
    if (o.geometry) { o.geometry.attributes = {}; o.geometry.index = null; }
    if (o.material) for (const m of [].concat(o.material)) for (const k in m) if (m[k] && m[k].isCanvasTexture && m[k].image) m[k].image.width = m[k].image.height = 0;
  });
  scene.clear(); woodland.clear(); renderer.forceContextLoss(); renderer.domElement.width = renderer.domElement.height = 1;
}
addEventListener('pagehide', () => { liveMark(false); letGo(); });
addEventListener('pageshow', e => { if (e.persisted && gone) location.reload(); });
// 裏に回っている間に、端末が画面のデータを捨てることがある。戻ってきた時に読み込み直す(続けて起きる時は、くり返さない)
renderer.domElement.addEventListener('webglcontextlost', () => {
  if (gone) return; save();
  const again = () => {
    if (document.hidden) return; document.removeEventListener('visibilitychange', again);
    let before = 0; try { before = +sessionStorage.getItem('snag-lost') || 0; sessionStorage.setItem('snag-lost', Date.now()); } catch (e) { /* 覚えられない環境 */ }
    if (Date.now() - before > 60000) location.reload();
  };
  document.addEventListener('visibilitychange', again); setTimeout(again, 300);
});
document.addEventListener('visibilitychange', () => {
  if (gone) return; liveMark(!document.hidden);                              // 裏で端末に閉じられたのは、落ちた数に入れない
  if (document.hidden) { save(); if (Snd.ctx && Snd.ctx.suspend) Snd.ctx.suspend(); } else if (playing && Snd.ctx && Snd.ctx.resume) Snd.ctx.resume();
});

// ---------------- 戻るボタン ----------------
// 遊んでいる間の「戻る」は、開いている表を閉じるか、最初の画面へ戻る。最初の画面での「戻る」は、ふつうにページやアプリを出る
const inPlay = () => !!(history.state && history.state.play);
const stepIn = () => { if (!inPlay()) history.pushState({ play: 1 }, ''); };
if (inPlay()) history.back();                                                // 遊んでいる途中で読み込み直した時は、最初の画面の位置へ
$('start').addEventListener('click', stepIn);
$('home').addEventListener('click', () => { if (!playing && inPlay()) history.back(); });
addEventListener('popstate', () => {
  if (!playing || inPlay()) return;
  const open = id => $(id) && getComputedStyle($(id)).display !== 'none';
  if (open('points')) { showPoints(false); stepIn(); } else if (open('map')) { showMap(false); stepIn(); } else goTitle();
});
