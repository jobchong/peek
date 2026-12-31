import assert from 'node:assert/strict';
import test from 'node:test';
import { matchWatch, watches } from '../src/catalog';
import { ranked, searchScore, watchQuery, withoutReference } from '../src/shared/search';

function suggestions(query: string) {
  const score = searchScore(watchQuery(query));
  return ranked(watches, (watch) => score(watch.brand + ' ' + watch.name, watch.ref)).map(
    (watch) => watch.ref,
  );
}

test('watch search accepts reordered words, seller phrases, accents and small typos', () => {
  for (const [query, expected] of [
    ['blue tudro black bay 58 full set', 'M79030B-0001'],
    ['BB58 navy with box and papers', 'M79030B-0001'],
    ['Grand Seiko Snowflke', 'SBGA211'],
    ['snowflakex grand seiko', 'SBGA211'],
    ['Grand Seiko Snowfloke', 'SBGA211'],
    ['nomos glashutte orion', '389'],
    ['JLC reverso tribuet blue', 'Q397848J'],
    ['31030425001002', '310.30.42.50.01.002'],
    ['tudor m79030n0001', 'M79030N-0001'],
  ])
    assert.equal(suggestions(query)[0], expected, query);
  assert.equal(matchWatch('Grand Seiko Snowflke'), null);
});

test('literal matches outrank partial and fuzzy ones, with stable ties', () => {
  const score = searchScore('moon');
  const words = ['moom', 'Moonwatch', 'Ultra Thin Moon', 'Blue Moon', 'Moon'];
  assert.deepEqual(
    ranked(words, (word) => score(word)),
    ['Moon', 'Ultra Thin Moon', 'Blue Moon', 'Moonwatch', 'moom'],
  );
  assert.equal(words[0], 'moom');
});

test('seller titles and misspellings find the Moon family without assigning a reference', () => {
  const title = 'Jaeger-LeCoultre Master Ultra Thin Moon full set';
  const refs = suggestions(title);
  assert.ok(refs.includes('Q1368420'));
  assert.ok(refs.includes('Q1368430'));
  assert.ok(!refs.includes('Q397848J'));
  assert.deepEqual(suggestions('JLC Moon Master Ulrta Thin'), refs);
  assert.equal(matchWatch(title), null);
});

test('an explicit name retry drops equivalent spellings of the original reference', () => {
  const name = 'Jaeger-LeCoultre Master Ultra Thin Moon';
  for (const suffix of ['1368431', 'Ref. Q1368431', '136 84 31', 'Q1368431 full set']) {
    assert.equal(withoutReference(name + ' ' + suffix, 'Jaeger-LeCoultre', 'Q1368431'), name);
  }
  assert.equal(withoutReference(name + ' 36 mm', 'Jaeger-LeCoultre', 'Q1368431'), name + ' 36 mm');
});

test('seller text, an unrelated model by the same maker, and similar references are insufficient', () => {
  for (const query of [
    'full set',
    'box & papers',
    '  ',
    '---',
    'Jaeger-LeCoultre Master Ultra Thin Calendar full set',
    'Q1368431',
    'SBGA212',
    'M79030N-0002',
    'Rolex 124060-0002',
    '310.30.42.50.01.003',
  ])
    assert.deepEqual(suggestions(query), [], query);
});
