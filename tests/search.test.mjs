import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSearch, searchSuggestions } from '../public/search.js';

test('search suggestions understand model number punctuation and favor term prefixes',()=>{
  const terms=['테슬라 로드스터','테슬라 인수','B-2 스피릿','RTX 5090','RTX 5080','로드스터 콘셉트'];
  assert.equal(normalizeSearch(' B-2 '),'b2');
  assert.deepEqual(searchSuggestions('b2',terms,[]),['B-2 스피릿']);
  assert.deepEqual(searchSuggestions('로드',terms,[]),['로드스터 콘셉트','테슬라 로드스터']);
  assert.deepEqual(searchSuggestions('',terms,['백악관']),['백악관']);
  assert.deepEqual(searchSuggestions('없음',terms,[]),[]);
});
