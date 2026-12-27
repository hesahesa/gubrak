/* Keeps the whole game on the device, so it starts and plays with no connection. build.cjs fills in the version and the file list. */
const VERSION = '13839a081f48', FILES = {"":["text/html; charset=utf-8",""],"style.css":["text/css; charset=utf-8","c17ad5292bccd64e24b8cfe625fee892f84b87812668735ad14f3657b84677b9"],"vendor.js":["text/javascript; charset=utf-8","6bf9882e2dbef74f15c492207e28b3775d758116f23159196f9c25bf43e7a197"],"gubrak.js":["text/javascript; charset=utf-8","9c37b328844eea8812b2f76f7ade7dab344fdf35eebb45ea14c3b21e9a47ed97"],"baloo2.woff2":["font/woff2","9b34822b72e781f46d67b4e628e2851c7fc645c9b9b85b5fa487615634b02caf"],"bowlby.ttf":["font/ttf","c46a806d7b51fd4987e5f0be449fe40a944cb407e43290ce1cdeed029a8cdc1d"],"icon-192.png":["image/png","c65103454337049d8bcc53687e54d46be7eae08312170dce043a17aa6dbe9381"],"icon-512.png":["image/png","67e82e0e38c9f1dab843fb2dbf08825ec70ce1a7e125bbd8dd102a14d047b90d"],"icon-mask.png":["image/png","550c20fd696c793c664738fb2a41356e8b2606dd717cf841f1ef0a0bda916fc1"],"icon-apple.png":["image/png","b3ad1ef10694b05d85547d514452bd143b3b358dad1153841ec5232903b3d322"],"manifest.json":["application/json","02bdd9a7767939cc281310b12bac72ca7e15b10c299972d06068e425485ae473"]};   // name -> [type, sha256]; '' is the page itself
const HOME = new URL('./', self.location).href, MINE = 'gubrak ' + new URL(HOME).pathname + ' ', CACHE = MINE + VERSION;
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');

// every file is fetched fresh and checked before any is kept: half an upload never becomes the installed game
async function fill() {
  const got = await Promise.all(Object.entries(FILES).map(async ([name, [type, sha]]) => {
    const r = await fetch(HOME + name + '?v=' + VERSION, { cache: 'no-store' }); if (!r.ok) throw new Error(name + ' ' + r.status);
    const body = await r.arrayBuffer();
    if (name === '' ? !new TextDecoder().decode(body).includes('data-version="' + VERSION + '"') : hex(await crypto.subtle.digest('SHA-256', body)) !== sha) throw new Error(name + ' is from another version');
    return [name, new Response(body, { headers: { 'Content-Type': type } })];
  }));
  const cache = await caches.open(CACHE); await Promise.all(got.map(([name, r]) => cache.put(HOME + name, r)));
}
self.addEventListener('install', e => e.waitUntil(fill()));
self.addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith(MINE) && k !== CACHE) await caches.delete(k); await self.clients.claim(); })()));
self.addEventListener('message', e => { if (e.data === 'use the new version') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || !u.href.startsWith(HOME)) return;
  let name = u.href.slice(HOME.length).split(/[?#]/)[0]; if (name === 'index.html') name = '';
  if (!(name in FILES)) return;
  e.respondWith((async () => (await (await caches.open(CACHE)).match(HOME + name)) || fetch(e.request))());
});
