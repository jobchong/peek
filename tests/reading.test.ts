import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import type { Evidence } from '../src/extract';
import { readEvidence } from '../src/shared/reading';

const home = 'https://news.example/';
const doc = new JSDOM().window.document;
const story: Evidence = {
  target: doc.createElement('img'),
  kind: 'article',
  title: 'Watch the New Year Arrive',
  text: 'Watch the New Year Arrive',
  description: 'Celebrations began at dusk.',
  facts: { Author: 'Lee Tan', Published: '2 hours ago', 'Read time': '5 min read' },
  url: home + 'world/new-year?ref=front#lead',
};

test('articles keep the headline and source even when the subject matches a watch', () => {
  for (const title of [
    story.title,
    'Rolex Submariner 124060 sells at auction',
    'An unexpected result',
  ]) {
    const reading = readEvidence({ ...story, title, text: title }, home);
    assert.equal(reading.item.category, 'Article');
    assert.equal(reading.item.title, title);
    assert.equal(reading.item.description, story.description);
    assert.deepEqual({ ...reading.item.specs }, story.facts);
    assert.equal(reading.item.url, home + 'world/new-year');
    assert.doesNotMatch(reading.item.id, /[?#]/);
    assert.equal(reading.watchLike, false);
    assert.equal(reading.isMedia, true);
    assert.deepEqual(reading.choices, []);
    assert.deepEqual(reading.quotes, []);
  }
});

test('an article with no valid destination does not link to the homepage or crop its headline', () => {
  const reading = readEvidence(
    {
      ...story,
      target: doc.createElement('h2'),
      description: story.title,
      image: home + 'preview.png',
      url: 'javascript:void(0)',
    },
    home,
  );
  assert.equal(reading.item.url, undefined);
  assert.equal(reading.item.description, undefined);
  assert.equal(reading.isMedia, false);
});
