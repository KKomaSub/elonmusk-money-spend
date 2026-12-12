import test from 'node:test';
import assert from 'node:assert/strict';
import { access } from 'node:fs/promises';
import { byId, categories, featured, products } from '../public/catalog.js';
import { distance } from '../public/_worker.js';
import { maximumQuantity, stockIssue, stockLeft } from '../public/inventory.js';
import { formatWon } from '../public/prices.js';

test('catalog preserves stable products and adds an independently sourced assortment', async()=>{
  assert.equal(products.length,229);
  assert.equal(products.length,byId.size);
  assert.equal(categories.length,14);
  assert.ok(featured.every(id=>byId.has(id)));
  const locations=new Set();
  for(const product of products) {
    assert.ok(product.name);
    assert.equal(typeof product.desc,'string');
    assert.equal(typeof product.spec,'string');
    assert.ok(product.price>0n && product.stock.limit>0n);
    if(!product.photo) continue;
    const {src,sheet,x,y}=product.photo;
    const address=src??`${sheet},${x},${y}`;
    assert.ok(!locations.has(address),product.id);
    locations.add(address);
    if(sheet!==undefined) await access(new URL(`../public/images/photos-${sheet}.webp`,import.meta.url));
  }
  assert.equal(byId.get('impact-16').price,1n);
  assert.equal(byId.get('car-16').stock.limit,2500n);
  assert.equal(byId.get('flight-16').stock.limit,20n);
  for(const category of ['country','region']) assert.ok(products.filter(p=>p.category===category).every(p=>p.stock.limit===1n));
});

test('old orders reduce stock and a direct checkout cannot repurchase a single asset',()=>{
  const product=byId.get('real-16');
  assert.equal(stockLeft(product,[]),1n);
  assert.equal(maximumQuantity(product,[],product.price*2n),1n);
  assert.equal(maximumQuantity(product,[],product.price-1n),0n);
  const orders=[{items:[[product.id,'1']]}];
  assert.equal(stockLeft(product,orders),0n);
  assert.equal(stockIssue([[product,1n]],orders),product);
  assert.equal(stockIssue([[product,1n]],[]),null);
});

test('unit notation retains every won and works above the safe Number range',()=>{
  assert.equal(formatWon(149000000n,'units'),'1억 4,900만원');
  assert.equal(formatWon(1000200030004n,'units'),'1조 2억 3만 4원');
  assert.equal(formatWon(10000000000000003n,'units'),'1경 3원');
  assert.equal(formatWon(-10001n,'units'),'−1만 1원');
  assert.equal(formatWon(0n,'units'),'0원');
  assert.equal(formatWon(149000000n),'149,000,000원');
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
