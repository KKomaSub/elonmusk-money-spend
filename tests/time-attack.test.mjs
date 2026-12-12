import test from 'node:test';
import assert from 'node:assert/strict';
import { beginRun, finishRun, remainingMs, runStatus, timeDisplay, validRun, worldRank } from '../public/time-attack.js';

test('difficulty deadlines use wall time and survive reloading',()=>{
  const easy=beginRun('e','easy',123n,{},1000);
  const normal=beginRun('n','normal',123n,{},1000);
  const hard=beginRun('h','hard',123n,{},1000);
  assert.deepEqual([easy.deadline,normal.deadline,hard.deadline],[301000,181000,61000]);
  const stored=JSON.parse(JSON.stringify(hard));
  assert.ok(validRun(stored));
  assert.equal(runStatus(stored,60999),'running');
  assert.equal(runStatus(stored,61000),'lost');
  assert.equal(timeDisplay(remainingMs(stored,60001)),'00:01');
});

test('only a zero balance reached before the deadline wins',()=>{
  const won=beginRun('w','hard',123n,{},1000);
  assert.equal(finishRun(won,1100,1n),false);
  assert.ok(finishRun(won,60950,0n));
  assert.equal(runStatus(won,99000),'won');
  assert.equal(remainingMs(won,99000),50);
  const lost=beginRun('l','hard',123n,{},1000);
  assert.ok(finishRun(lost,61000,0n));
  assert.equal(lost.status,'lost');
});

test('failure ranks tie equally and hide anything below 200th',()=>{
  const worths=Array.from({length:200},(_,i)=>200-i);
  assert.equal(worldRank(205000n,1000,worths),1);
  assert.equal(worldRank(199000n,1000,worths),2);
  assert.equal(worldRank(1000n,1000,worths),200);
  assert.equal(worldRank(999n,1000,worths),null);
  assert.equal(worldRank(205000n,1000,worths.slice(0,10)),null);
});
