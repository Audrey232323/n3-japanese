/* 看盤台：程式與資料都先抓最新，斷線時才用上次的內容 */
const C='kpt-v1', SHELL=['./','./style.css','./core.js','./charts.js','./site.js','./app.js','./manifest.json','./icon-192.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(SHELL.map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('kpt-')&&x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{ const u=new URL(e.request.url), own=u.origin===location.origin&&u.pathname.startsWith(new URL('./',self.registration.scope).pathname), data=u.hostname==='raw.githubusercontent.com'; if(e.request.method!=='GET'||!(own||data)) return;
  const key=u.origin+u.pathname; e.respondWith(fetch(e.request,own?{cache:'no-cache'}:undefined).then(r=>{ if(r.ok){ const c=r.clone(); caches.open(C).then(x=>x.put(key,c)); } return r; }).catch(()=>caches.match(key).then(r=>r||Response.error()))); });
self.addEventListener('notificationclick',e=>{ e.notification.close(); e.waitUntil(self.clients.matchAll({type:'window'}).then(w=>w[0]?w[0].focus():self.clients.openWindow('./'))); });
