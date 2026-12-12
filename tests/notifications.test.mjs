import test from 'node:test';
import assert from 'node:assert/strict';
import { deliverNotification, enableNotifications, notificationStatus } from '../public/notifications.js';

test('checkout sends the bank and total through persistent system notifications after opt-in',async()=>{
  const originalNavigator=Object.getOwnPropertyDescriptor(globalThis,'navigator');
  const calls=[];
  globalThis.window={isSecureContext:true,Notification:class {}};
  globalThis.Notification={
    permission:'default',
    async requestPermission(){ this.permission='granted';return this.permission; },
  };
  const active={async showNotification(title,options){calls.push([title,options]);}};
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{
    serviceWorker:{
      async register(url){assert.equal(url,'/service-worker.js');return active;},
      ready:Promise.resolve(active),
    },
  }});
  try{
    const payload={title:'머스크 마켓 · 가상 결제 완료',body:'1억원 사용 · 가까운 은행 농협',tag:'order-test'};
    assert.equal(notificationStatus(),'ready');
    assert.equal(await deliverNotification(payload),false);
    assert.equal(await enableNotifications(),'enabled');
    assert.equal(await deliverNotification(payload),true);
    assert.equal(calls.length,1);
    assert.equal(calls[0][0],payload.title);
    assert.equal(calls[0][1].body,payload.body);
    assert.equal(calls[0][1].data.target,'/#/orders');
  }finally{
    delete globalThis.window;
    delete globalThis.Notification;
    Object.defineProperty(globalThis,'navigator',originalNavigator);
  }
});
