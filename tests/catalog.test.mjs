import test from 'node:test';
import assert from 'node:assert/strict';
import { access } from 'node:fs/promises';
import { byId, categories, featured, products } from '../public/catalog.js';
import { distance } from '../public/_worker.js';

test('catalog contains 181 uniquely addressable products and usable category artwork', async()=>{
  assert.equal(products.length,181);
  assert.equal(products.length,byId.size);
  assert.equal(categories.length,12);
  assert.ok(featured.every(id=>byId.has(id)));
  for(const product of products) {
    assert.ok(product.name && product.desc && product.spec);
    assert.ok(product.price>0n);
    if(product.photo!==undefined) await access(new URL(`../public/images/item-${product.photo}.webp`,import.meta.url));
  }
  assert.equal(byId.get('impact-16').price,1n);
});

test('bank ranking uses straight-line distance',()=>{
  assert.equal(distance(37.566,126.978,37.566,126.978),0);
  assert.ok(distance(37.566,126.978,37.567,126.978)>100);
  assert.ok(distance(37.566,126.978,37.567,126.978)<120);
});

test('every selectable area resolves to a bank without relying on an external request',async()=>{
  const {bankAreas}=await import('../public/bank-data.js');
  const {default:worker}=await import('../public/_worker.js');
  assert.equal(bankAreas.length,22);
  for(const {lat,lon} of bankAreas) {
    const request=new Request(`https://musk-market.test/api/banks?lat=${lat.toFixed(3)}&lon=${lon.toFixed(3)}`);
    const res=await worker.fetch(request,{},{});
    assert.equal(res.status,200);
    const bank=await res.json();
    assert.ok(bank.name);
    assert.ok(Number.isInteger(bank.meters) && bank.meters<1500);
  }
});
