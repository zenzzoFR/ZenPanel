/* ZenPanel : service worker minimal pour afficher les notifications et ouvrir l'appli au clic */
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('notificationclick',e=>{
  e.notification.close();
  const data=e.notification.data||{};
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(list=>{
    for(const c of list){
      if('focus' in c){c.postMessage(data);return c.focus()}
    }
    return self.clients.openWindow('./');
  }));
});
