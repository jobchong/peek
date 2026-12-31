import assert from 'node:assert/strict';
import test from 'node:test';
import { matchWatch, watches } from '../src/catalog';
import { rolexVariants } from '../src/catalog/rolex';
import { similarWatches } from '../src/visual';
import { scores } from '../src/visual/compare';
import { decode, encode, features, trainSize } from '../src/visual/features';
import { models } from '../src/visual/models';
import { templates } from '../src/visual/templates';

// Offline tests use analytic pixel patterns, no catalogue photos or requests.
// "npx tsx src/visual/generate.ts --check" separately checks the real sources.
function pattern(size: number, sample: (x: number, y: number) => number): ImageData {
  const data = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (x + y * size) * 4;
      data[i] = data[i + 1] = data[i + 2] = sample(x, y);
      data[i + 3] = 255;
    }
  }
  return { width: size, height: size, data } as ImageData;
}

function fixture(size: number, scale: number, background: number) {
  return pattern(size, (x, y) => {
    const dx = ((x / size - 0.48) * 200) / scale;
    const dy = ((y / size - 0.465) * 200) / scale;
    const radius = Math.hypot(dx, dy);
    if (radius > 56) return Math.abs(dx) < 25 ? (Math.abs(dx) < 12 ? 144 : 200) : background;
    if (radius > 51) return 80;
    if (radius > 47) return 222;
    const angle = Math.atan2(dy, dx);
    if (radius > 36 && Math.cos(angle * 12) > 0.62) return dx > 10 ? 205 : 167;
    if (
      radius < 5 ||
      (dx < 1 && Math.abs(dy - dx * 0.4) < 1.8) ||
      (dy < 0 && Math.abs(dx + dy * 0.75) < 1.6)
    )
      return 242;
    if (Math.abs(dx - 24) < 6 && Math.abs(dy) < 5) return 178;
    if (radius > 20 && radius < 32 && Math.cos(angle * 5) > 0.9) return 110;
    return 17;
  });
}

test('every visual suggestion maps to the local brand, reference and supported variant', () => {
  assert.ok(models.length >= 75);
  const compact = (s: string) =>
    s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[^a-z0-9]/g, '');
  for (const model of models) {
    const watch = watches.find((w) => w.ref === model.ref);
    assert.ok(watch, model.ref);
    assert.equal(watch.brand.toLowerCase(), model.brand.toLowerCase(), model.ref);
    const [, , brand, , slug] = new URL(model.url).pathname.split('/');
    assert.equal(compact(brand), compact(watch.brand), model.url);
    if (watch.brand === 'Rolex') {
      const suffix = rolexVariants[watch.ref];
      if (suffix) assert.equal(slug, watch.ref.toLowerCase() + '-' + suffix, model.url);
      else assert.equal(slug.replace(/-\d{4}$/, ''), watch.ref.toLowerCase(), model.url);
    } else if (compact(slug) !== compact(watch.ref)) {
      // Some Dials references omit Tudor's M or include Seiko's K1/K2.
      const alias = matchWatch(watch.brand + ' ' + slug);
      assert.equal(alias?.kind, 'reference', model.url);
      assert.deepEqual(alias?.matches, [watch], model.url);
    }
  }
});

test('each catalogue descriptor is bounded, opaque and linked to its Dials source', () => {
  assert.ok(new Set(models.map((m) => m.brand)).size >= 15);
  assert.equal(new Set(models.map((m) => m.ref)).size, models.length);
  assert.deepEqual(Object.keys(templates).sort(), models.map((m) => m.ref).sort());
  for (const model of models) {
    assert.match(model.url, /^https:\/\/dials\.co\/watches\/[a-z0-9-]+\/[a-z0-9-]+\/[a-z0-9-]+$/);
    const points = decode(templates[model.ref]);
    assert.ok(points.length >= 24 && points.length <= 40, model.ref);
    assert.ok(points.every((p) => p.x < trainSize && p.y < trainSize));
    assert.equal(encode(points), templates[model.ref]);
  }
  for (const ref of ['M79030N-0001', 'SBGA211', '124060', '310.30.42.50.01.002', 'T137.407.11.041.00']) {
    assert.ok(templates[ref], ref);
  }
});

test('geometrically consistent corners survive rescaling, padding and a center crop', () => {
  const points = features(fixture(400, 1, 255), trainSize, true);
  const train = decode(encode(points));
  assert.deepEqual(train, points);
  for (const [size, scale, background] of [
    [400, 1, 255],
    [140, 1, 30],
    [240, 0.8, 150],
    [300, 1.3, 244],
  ]) {
    const query = fixture(size, scale, background);
    const value = scores(query, [train])[0];
    assert.ok(value >= 7, 'score ' + value + ' at ' + size + 'px and ' + scale + 'x');
  }
});

test('inconsistent spatial arrangements cannot win on local appearance alone', () => {
  const image = fixture(400, 1, 255);
  const points = features(image, trainSize, true);
  const shuffled = points.map((point, i) => ({
    ...point,
    x: ((i * 17) % 120) + 30,
    y: ((i * 31) % 130) + 30,
  }));
  assert.ok(scores(image, [shuffled])[0] < 7);
});

test('non-watch patterns and tiny images return no candidates', () => {
  let state = 4;
  const examples = [
    pattern(100, () => 173),
    pattern(200, (x, y) => x),
    pattern(200, (x, y) => (((x >> 3) ^ (y >> 3)) & 1 ? 225 : 24)),
    pattern(200, (x, y) => (Math.hypot(x - 100, y - 100) % 12 > 9 ? 250 : 12)),
    pattern(240, () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state >>> 24;
    }),
    fixture(32, 1, 255),
  ];
  for (const image of examples) assert.deepEqual(similarWatches(image), []);
});
