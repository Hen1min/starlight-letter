import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { WishDeck } from '../src/ui/wishes.ts';
import { tripodPinch } from '../src/gestures/classifier.ts';
import { gift } from '../src/personalization.ts';

const source = readFileSync(new URL('../code_artifact.md', import.meta.url), 'utf8');
const lines = source.trimEnd().split(/\r?\n/);
const expected = new Set(lines);

test('the supplied 500 lines start a fresh deck of 499 distinct notes for returning readers', () => {
  assert.equal(lines.length, 500);
  assert.equal(expected.size, 499);
  const data = new Map([['aurora-wishes-v2', JSON.stringify({ bag: [0], last: 1 })]]);
  const storage = { getItem: k => data.get(k), setItem: (k, v) => data.set(k, v) };
  new WishDeck(source, storage).draw();
  assert.equal(JSON.parse(data.get('aurora-wishes-v3')).bag.length, expected.size - 1);
});

test('tripod pinch allows curled spare fingers and rejects a closed fist even with touching tips', () => {
  assert.equal(tripodPinch(0.13, 0.32, 0.24, 0.5, 0.97, 0.87, false), true);
  assert.equal(tripodPinch(0.35, 0.44, 0.3, 0.45, 0.98, 0.85, true), true);
  assert.equal(tripodPinch(0.23, 0.24, 0.23, 0.2, 0.68, 0.68, false), false);
  assert.equal(tripodPinch(0.32, 0.49, 0.23, 0.55, 0.72, 0.73, true), false);
});
test('wish deck survives a reload, exhausts every note once, and never repeats at a round boundary', () => {
  const data = new Map();
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
  let deck = new WishDeck(source, storage);
  const seen = new Set();
  let last;
  for (let i = 0; i < expected.size; i++) {
    if (i === 8) deck = new WishDeck(source, storage);
    last = deck.draw();
    assert.ok(!seen.has(last));
    seen.add(last);
  }
  assert.deepEqual(seen, expected);
  assert.notEqual(new WishDeck(source, storage).draw(), last);
  const withoutStorage = new WishDeck(source, {
    getItem() { throw Error(); },
    setItem() { throw Error(); },
  });
  assert.ok(expected.has(withoutStorage.draw()));
});

test('the first gift opens with Niko’s personal note exactly once, including after a reload', () => {
  assert.equal(gift.recipient, 'Niko');
  assert.equal(gift.salutation, 'Dear Niko,');
  assert.equal(gift.signature, '—— Min');
  assert.ok(gift.firstWish.endsWith('\n—— Min'));
  assert.match(gift.firstWish, /^Dear Niko，圣诞快乐。/);
  const giftData = new Map();
  const storage = {
    getItem: key => giftData.get(key) ?? null,
    setItem: (key, value) => giftData.set(key, value),
  };
  const deck = new WishDeck(source, storage, gift.firstWish);
  assert.equal(deck.draw(), gift.firstWish);
  assert.ok(expected.has(deck.draw()));
  assert.ok(expected.has(new WishDeck(source, storage, gift.firstWish).draw()));
});
