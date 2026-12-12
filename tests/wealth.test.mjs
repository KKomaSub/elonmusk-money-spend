import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../public/_worker.js';

test('wealth refreshes after 30 seconds and reuses the exchange rate',async()=>{
  let now=0;
  let estimates=0;
  let exchanges=0;
  const cache=new Map();
  const originalFetch=globalThis.fetch;
  const originalCaches=globalThis.caches;
  globalThis.caches={default:{
    async match(key){
      const entry=cache.get(key.url);
      if(entry?.until>now) return entry.response.clone();
    },
    async put(key,response){
      const ttl=Number(response.headers.get('Cache-Control').match(/max-age=(\d+)/)[1]);
      cache.set(key.url,{response:response.clone(),until:now+ttl});
    },
  }};
  globalThis.fetch=async url=>{
    if(url.includes('forbes.com')) {
      estimates++;
      return Response.json({personList:{personsLists:[{uri:'elon-musk',finalWorth:900000+estimates}]}});
    }
    exchanges++;
    return Response.json({rate:1300,date:'2026-12-11'});
  };
  const get=async()=>{
    const pending=[];
    const response=await worker.fetch(new Request('https://musk-market.test/api/wealth'),{},{waitUntil:promise=>pending.push(promise)});
    await Promise.all(pending);
    return response.json();
  };
  try{
    assert.equal((await get()).usd,'900001000000');
    now=29;
    assert.equal((await get()).usd,'900001000000');
    now=31;
    assert.equal((await get()).usd,'900002000000');
    assert.equal(estimates,2);
    assert.equal(exchanges,1);
  } finally {
    globalThis.fetch=originalFetch;
    if(originalCaches===undefined) delete globalThis.caches;
    else globalThis.caches=originalCaches;
  }
});
