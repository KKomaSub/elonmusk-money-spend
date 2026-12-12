let registration;
let registrationTask;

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
  if(!permissionsAvailable()) return 'unsupported';
  if(Notification.permission==='granted') return 'enabled';
  return Notification.permission==='denied'?'denied':'ready';
}

export async function enableNotifications() {
  if(!permissionsAvailable()) return 'unsupported';
  // Ask during the user gesture. Service worker registration can finish afterward.
  const permission=await Notification.requestPermission().catch(()=>Notification.permission);
  if(permission!=='granted') return notificationStatus();
  return await register()?'enabled':'error';
}

export async function deliverNotification({title,body,tag}) {
  if(notificationStatus()!=='enabled') return false;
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
