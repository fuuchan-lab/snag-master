// ゲームのファイルを端末に置いておき、2回目からは通信を待たずに始める(電波がなくても遊べる)。
// 新しい版は、appver.js の確認(cache: 'no-cache' の読み込み)が来た時に全部そろえて取り、そろってから一度に入れ替える。
// ファイルの一覧は index.html から読み取るので、ここは変更しなくてよい
const PREFIX = 'snag-files-', INDEX = 'snag-index', scope = new URL(self.registration.scope), home = scope.href, marker = home + '__current';
let busy = null, checkedAt = 0, name;

const current = async () => {
  if (name === undefined) { const r = await (await caches.open(INDEX)).match(marker); name = r ? await r.text() : null; }
  return name && await caches.has(name) ? caches.open(name) : null;
};
const load = async url => { const r = await fetch(url, { cache: 'no-cache' }); if (!r.ok || r.redirected) throw new Error(url + ' ' + r.status); return r; };

async function refresh() {
  const page = await load(home), html = await page.clone().text();
  const urls = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map(m => new URL(m[1], home)).filter(u => u.origin === scope.origin).map(u => u.href);
  const files = [[home, page], ...await Promise.all(urls.map(async u => [u, await load(u)]))], old = await current();
  let same = !!old;
  for (const [u, r] of files) { if (!same) break; const o = await old.match(u); same = !!o && await o.text() === await r.clone().text(); }
  if (!same) {
    const next = PREFIX + Date.now(), box = await caches.open(next);
    await Promise.all(files.map(([u, r]) => box.put(u, r)));
    await (await caches.open(INDEX)).put(marker, new Response(next)); name = next;
    for (const k of await caches.keys()) if (k.startsWith(PREFIX) && k !== next) await caches.delete(k);
  }
  checkedAt = Date.now();
}
const refreshOnce = () => Date.now() - checkedAt < 10000 ? Promise.resolve() : busy || (busy = refresh().finally(() => { busy = null; }));

self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(refreshOnce()); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const q = e.request, u = new URL(q.url);
  if (q.method !== 'GET' || u.origin !== scope.origin) return;
  const isHome = u.pathname === scope.pathname || u.pathname === scope.pathname + 'index.html';
  if (!isHome && !/\.js$/.test(u.pathname)) return;                          // 紹介ページや画像は、ふつうに読み込む
  const key = isHome ? home : u.origin + u.pathname, check = q.destination === '' && q.cache === 'no-cache';
  e.respondWith((async () => {
    if (check) await refreshOnce();                                          // 失敗(圏外など)はそのまま伝え、次の機会に確かめる
    const box = await current(), hit = box && await box.match(key);
    return hit || fetch(q);
  })());
});
