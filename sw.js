const CACHE_NAME = 'finglass-shell-v5';
const SHELL = ['./','./index.html','./styles.css?v=5','./app.js?v=5','./firebase.js','./manifest.json','./icon.svg'];
self.addEventListener('install', e => {e.waitUntil(caches.open(CACHE_NAME).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting()));});
self.addEventListener('activate', e => {e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('finglass-shell-')&&k!==CACHE_NAME).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch', e=>{const r=e.request;if(r.method!=='GET'||new URL(r.url).origin!==self.location.origin)return;
 e.respondWith(fetch(r).then(res=>{if(res.ok){const copy=res.clone();caches.open(CACHE_NAME).then(c=>c.put(r,copy)).catch(()=>{});}return res;}).catch(()=>caches.match(r).then(c=>c||(r.mode==='navigate'?caches.match('./index.html'):Response.error()))));
});
