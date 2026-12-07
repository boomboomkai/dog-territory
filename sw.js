/* 汪汪領地離線快取：先用手機裡存的版本開啟，背景再抓新版 */
const CACHE='dog-territory-v1';
const HOME=new URL('./',self.location).href;
const STATIC_HOSTS=['www.gstatic.com','fonts.gstatic.com'];
let homeCheck=null;   // 這次開啟時，背景檢查新版的結果（true＝有新版）

self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const key of await caches.keys()) if(key.startsWith('dog-territory-')&&key!==CACHE) await caches.delete(key);
  await self.clients.claim();
})()));

const storable=res=>res&&(res.ok||res.type==='opaque');
async function refreshHome(cache){
  const fresh=await fetch(HOME,{cache:'no-cache'});
  if(!fresh.ok) throw new Error('bad response');
  const old=await cache.match(HOME);
  const changed=!old||(await old.text())!==(await fresh.clone().text());
  if(changed) await cache.put(HOME,fresh.clone());
  return {fresh,changed:changed&&!!old};
}
async function homePage(event){
  const cache=await caches.open(CACHE);
  const cached=await cache.match(HOME);
  const task=refreshHome(cache);
  homeCheck=task.then(r=>r.changed,()=>false);
  event.waitUntil(homeCheck);
  if(cached) return cached;
  return (await task).fresh;
}
async function cacheFirst(request){
  const cache=await caches.open(CACHE);
  const cached=await cache.match(request);
  if(cached) return cached;
  const res=await fetch(request);
  if(storable(res)) cache.put(request,res.clone()).catch(()=>{});
  return res;
}
async function staleWhileRevalidate(event){
  const cache=await caches.open(CACHE);
  const cached=await cache.match(event.request);
  const task=fetch(event.request).then(res=>{ if(storable(res)) cache.put(event.request,res.clone()).catch(()=>{}); return res; });
  if(cached){ event.waitUntil(task.catch(()=>{})); return cached; }
  return task;
}
self.addEventListener('fetch',event=>{
  const {request}=event;
  if(request.method!=='GET') return;
  const url=new URL(request.url);
  if(request.mode==='navigate'){
    if(url.origin===self.location.origin&&url.pathname===new URL(HOME).pathname) event.respondWith(homePage(event));
    return;
  }
  if(url.origin===self.location.origin&&url.pathname.includes('/assets/')) return event.respondWith(cacheFirst(request));
  if(STATIC_HOSTS.includes(url.hostname)) return event.respondWith(cacheFirst(request));
  if(url.hostname==='fonts.googleapis.com') return event.respondWith(staleWhileRevalidate(event));
});
self.addEventListener('message',event=>{
  if(event.data!=='dt-check'||!homeCheck) return;
  event.waitUntil(homeCheck.then(changed=>{ if(changed) event.source.postMessage('dt-update'); }));
});
