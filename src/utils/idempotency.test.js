import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  acquireIdempotencyKey,
  isDefinitiveOutcome,
  settleIdempotencyKey,
  withIdempotencyKey,
  __resetIdempotencyKeysForTests,
} from './idempotency.js';

beforeEach(() => __resetIdempotencyKeysForTests());

test('the same logical operation keeps one key across retries', () => {
  const first = acquireIdempotencyKey(['wallet', 'add', 'u1', 10, 'top-up']);
  const second = acquireIdempotencyKey(['wallet', 'add', 'u1', 10, 'top-up']);
  assert.equal(first, second);
  assert.ok(first);
});

test('different operations get different keys', () => {
  const a = acquireIdempotencyKey(['wallet', 'add', 'u1', 10]);
  const b = acquireIdempotencyKey(['wallet', 'add', 'u1', 11]);
  const c = acquireIdempotencyKey(['wallet', 'set', 'u1', 10]);
  assert.notEqual(a, b);
  assert.notEqual(a, c);
});

test('an ambiguous failure keeps the key so the retry is deduplicated', async () => {
  const parts = ['wallet', 'add', 'u1', 5];
  const network = Object.assign(new Error('timeout'), { status: 0 });
  const original = acquireIdempotencyKey(parts);
  await assert.rejects(withIdempotencyKey(parts, () => { throw network; }), /timeout/);
  assert.equal(acquireIdempotencyKey(parts), original);

  const freeze = Object.assign(new Error('freeze'), { status: 503 });
  assert.equal(isDefinitiveOutcome(freeze), false);
  const rateLimited = Object.assign(new Error('slow down'), { status: 429 });
  assert.equal(isDefinitiveOutcome(rateLimited), false);
});

test('a definitive 4xx releases the key', () => {
  for (const status of [400, 403, 409, 422]) {
    assert.equal(isDefinitiveOutcome(Object.assign(new Error('x'), { status })), true);
  }
  const parts = ['wallet', 'deduct', 'u2', 3];
  const original = acquireIdempotencyKey(parts);
  settleIdempotencyKey(parts, Object.assign(new Error('bad'), { status: 400 }));
  const fresh = acquireIdempotencyKey(parts);
  assert.notEqual(fresh, original);
});

test('success releases the key for that operation', async () => {
  const parts = ['wallet', 'set', 'u3', 100];
  const original = acquireIdempotencyKey(parts);
  await withIdempotencyKey(parts, async (key) => {
    assert.equal(key, original);
    assert.ok(key);
    return 'ok';
  });
  assert.notEqual(acquireIdempotencyKey(parts), original);
});
test('concurrent submissions share one request and one financial key', async () => {
  let calls = 0;
  const results = await Promise.all(Array.from({length: 8}, () => withIdempotencyKey(['wallet','add','u4',10], async () => { calls++; await new Promise(resolve => setTimeout(resolve,5)); return 'one'; })));
  assert.equal(calls,1); assert.deepEqual(results,Array(8).fill('one'));
});
test('an uncertain earlier outcome keeps its key through later authentication errors', () => {
  const parts = ['wallet','add','u5',10]; const key=acquireIdempotencyKey(parts);
  settleIdempotencyKey(parts,new Error('connection lost'));
  settleIdempotencyKey(parts,{status:401});
  assert.equal(acquireIdempotencyKey(parts),key);
});
test('pending key survives a tab reload without storing a bearer token', () => {
  const previous=globalThis.window; const storage=new Map();
  globalThis.window={sessionStorage:{getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)}};
  try {
    const parts=['wallet','add','u6',10]; const key=acquireIdempotencyKey(parts);
    settleIdempotencyKey(parts,{status:503}); __resetIdempotencyKeysForTests(false);
    assert.equal(acquireIdempotencyKey(parts),key);
  } finally { __resetIdempotencyKeysForTests(); if(previous===undefined)delete globalThis.window;else globalThis.window=previous; }
});

test('shared storage restores the uncertain operation in another tab and keeps accounts separate', () => {
  const previous=globalThis.window; const storage=new Map();
  globalThis.window={localStorage:{getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)}};
  try {
    const parts=['wallet','admin-A','add','customer',10]; const original=acquireIdempotencyKey(parts);
    settleIdempotencyKey(parts,new Error('lost response')); __resetIdempotencyKeysForTests(false);
    assert.equal(acquireIdempotencyKey(parts),original);
    assert.notEqual(acquireIdempotencyKey(['wallet','admin-B','add','customer',10]),original);
    settleIdempotencyKey(parts,{status:401});
    __resetIdempotencyKeysForTests(false);
    assert.equal(acquireIdempotencyKey(parts),original);
  } finally { __resetIdempotencyKeysForTests(); if(previous===undefined)delete globalThis.window;else globalThis.window=previous; }
});
