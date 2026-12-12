let registration;
let registrationTask;
let androidPort;
let androidStatus;
let requestId=0;
const pending=new Map();

globalThis.window?.addEventListener('message',event=>{
  if(event.data!=='musk-market-android'||event.ports.length!==1) return;
  androidPort?.close();
  androidPort=event.ports[0];
  androidPort.onmessage=event=>{
    const reply=JSON.parse(event.data);
    const changed=androidStatus!==reply.status;
    androidStatus=reply.status;
    pending.get(reply.id)?.(reply);
    if(changed) window.dispatchEvent(new Event('market-notification-status'));
  };
  requestAndroid('status');
});
globalThis.document?.addEventListener('visibilitychange',()=>{
  if(androidPort&&!document.hidden) requestAndroid('status');
});

function requestAndroid(type,payload={}) {
  const id=++requestId;
  return new Promise(resolve=>{
    const timer=setTimeout(()=>{
      pending.delete(id);
      resolve(null);
    },type==='permission'?60000:4000);
    pending.set(id,reply=>{
      clearTimeout(timer);
      pending.delete(id);
      resolve(reply);
    });
    try { androidPort.postMessage(JSON.stringify({id,type,...payload})); }
    catch { pending.get(id)(null); }
  });
}

export const permissionsAvailable = () => Boolean(window.isSecureContext && 'Notification' in window && 'serviceWorker' in navigator);

function register() {
  if(!permissionsAvailable()) return Promise.resolve(null);
  registrationTask ??= navigator.serviceWorker.register('/service-worker.js').then(async () => {
    const active=await navigator.serviceWorker.ready;
    registration=active;
    return active;
  }).catch(() => {
    registrationTask=null;
    return null;
  });
  return registrationTask;
}

export function prepareNotifications() {
  if(permissionsAvailable()) void register();
}

export function notificationStatus() {
  if(androidPort) return androidStatus??'ready';
  if(!permissionsAvailable()) return 'unsupported';
  if(Notification.permission==='granted') return 'enabled';
  return Notification.permission==='denied'?'denied':'ready';
}

export async function enableNotifications() {
  if(androidPort) return (await requestAndroid('permission'))?.status??'error';
  if(!permissionsAvailable()) return 'unsupported';
  // Ask during the user gesture. Service worker registration can finish afterward.
  const permission=await Notification.requestPermission().catch(()=>Notification.permission);
  if(permission!=='granted') return notificationStatus();
  return await register()?'enabled':'error';
}

export async function deliverNotification({title,body,tag}) {
  if(notificationStatus()!=='enabled') return false;
  if(androidPort) return (await requestAndroid('notification',{title,body,tag}))?.sent===true;
  const active=registration??await register();
  if(!active) return false;
  try {
    await active.showNotification(title,{
      body,tag,icon:'/images/musk-192.png',badge:'/images/notification-badge.png',
      data:{target:'/#/orders'},
    });
    return true;
  } catch {
    return false;
  }
}
