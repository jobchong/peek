import assert from 'node:assert/strict';
import test from 'node:test';
import { cropGeometry } from '../src/background/crop';
import { selectedFacts, topicFacts, topics } from '../src/background/wiki';
import { parseGuess, inspectWithChrome, inspectWithStudio } from '../src/shared/vision';
import { topicReading } from '../src/shared/reading';
import { readFile } from 'node:fs/promises';

const area = { x: 25, y: 35, width: 500, height: 300, viewportWidth: 1000, viewportHeight: 600 };
test('image frames scale to device pixels, clip off-screen edges and bound the resulting image', () => {
  assert.deepEqual(cropGeometry(area, 2000, 1200), {
    sx: 50,
    sy: 70,
    sw: 1000,
    sh: 600,
    w: 768,
    h: 461,
  });
  assert.deepEqual(cropGeometry({ ...area, x: -10.5, y: 500.25, width: 70, height: 400 }, 1000, 600), {
    sx: 0,
    sy: 501,
    sw: 59,
    sh: 99,
    w: 59,
    h: 99,
  });
  assert.throws(() => cropGeometry({ ...area, x: Infinity }, 2000, 1200), /changed size/);
  assert.throws(() => cropGeometry(area, 3000, 1200), /changed size/);
  assert.throws(() => cropGeometry({ ...area, x: 980 }, 1000, 600), /24 pixels/);
  assert.throws(() => cropGeometry({ ...area, width: -16 }, 1000, 600), /24 pixels/);
});
test('guess output is bounded, untrusted and cannot direct searches to links or email addresses', () => {
  const result = parseGuess(
    'Extra text {"title":"Dark dial","alternatives":["Model 1","Model 2","Other"],"query":"https://bad.example/","amount":300} end',
  );
  assert.deepEqual(result, {
    title: 'Dark dial',
    description: '',
    query: 'Dark dial',
    alternatives: ['Model 1', 'Model 2'],
  });
  for (const bad of [
    '{}',
    'not JSON',
    JSON.stringify({ title: 'http://bad.example' }),
    JSON.stringify({ title: 'x@host' }),
    JSON.stringify({ title: 'Unknown' }),
    'x'.repeat(5001),
  ]) {
    assert.throws(() => parseGuess(bad), /clear identification/);
  }
});
test('Chrome image prompts run only if the model is ready and always release sessions', async (t) => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'LanguageModel');
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'LanguageModel', previous);
    else Reflect.deleteProperty(globalThis, 'LanguageModel');
  });
  let inits = 0,
    disposed = 0;
  let state = 'downloadable';
  Object.defineProperty(globalThis, 'LanguageModel', {
    configurable: true,
    value: {
      availability: async () => state,
      create: async () => {
        ++inits;
        return {
          prompt: async (message: { content: { type: string; value: unknown }[] }[]) => {
            assert.equal(message[0].content[1].type, 'image');
            assert.ok(message[0].content[1].value instanceof Blob);
            return '{"title":"Wristwatch","query":"wristwatch"}';
          },
          destroy: () => ++disposed,
        };
      },
    },
  });
  const jpeg = 'data:image/jpeg;base64,AA==';
  const signal = new AbortController().signal;
  await assert.rejects(inspectWithChrome(jpeg, signal), /isn’t ready/);
  assert.equal(inits, 0);
  state = 'available';
  assert.equal((await inspectWithChrome(jpeg, signal)).title, 'Wristwatch');
  assert.equal(disposed, 1);
});
test('LM Studio explicitly uses loopback without redirects, cookies, or page context', async (t) => {
  const jpeg = 'data:image/jpeg;base64,AA==';
  const mock = t.mock.method(globalThis, 'fetch', async (url: string, req: RequestInit) => {
    assert.equal(url, 'http://127.0.0.1:1234/v1/chat/completions');
    assert.equal(req.credentials, 'omit');
    assert.equal(req.redirect, 'error');
    assert.equal(req.referrerPolicy, 'no-referrer');
    const body = JSON.parse(String(req.body));
    assert.equal(body.model, 'local-source');
    assert.equal(body.messages[0].content[1].image_url.url, jpeg);
    return Response.json({ choices: [{ message: { content: '{"title":"Wristwatch"}' } }] });
  });
  await assert.rejects(inspectWithStudio('https://example.org/picture', 'local-source'));
  await assert.rejects(inspectWithStudio(jpeg, ''));
  assert.equal(mock.mock.callCount(), 0);
  assert.equal((await inspectWithStudio(jpeg, 'local-source')).query, 'Wristwatch');
  assert.equal(mock.mock.callCount(), 1);
});

const claim = (value: object, rank = 'normal') => ({ rank, mainsnak: { datavalue: { value } } });
test('topic facts prefer non-deprecated claims and avoid spurious date precision and bad entities', () => {
  const { selected, ids } = selectedFacts({
    P17: [claim({ id: 'Q12' }), claim({ id: 'Q13' }, 'preferred'), claim({ id: 'Q14' }, 'deprecated')],
    P2048: [claim({ amount: '+330', unit: 'http://www.wikidata.org/entity/Q11573' })],
    P577: [claim({ time: '+1889-00-00T00:00:00Z', precision: 9 })],
    P569: [claim({ time: '+1800-00-00T00:00:00Z', precision: 6 })],
    P31: [claim({ id: 'Q5&other=1' })],
  });
  assert.deepEqual(ids, ['Q11573', 'Q13']);
  assert.deepEqual(
    selected.map((v) => v.key),
    ['Published', 'Height', 'Country'],
  );
});
test('Wikimedia lookup excludes private queries and keeps source attribution', async (t) => {
  const mock = t.mock.method(globalThis, 'fetch', async (target: string, init: RequestInit) => {
    const url = new URL(target);
    assert.equal(url.searchParams.get('origin'), '*');
    assert.equal(init.credentials, 'omit');
    assert.equal(init.redirect, 'error');
    assert.equal(init.referrerPolicy, 'no-referrer');
    if (url.host === 'en.wikipedia.org') {
      assert.equal(url.searchParams.get('gsrsearch'), 'Eiffel Tower');
      return Response.json({
        query: {
          pages: [
            { title: 'Disambiguation', pageid: 7, index: 1, pageprops: { disambiguation: '' } },
            {
              title: 'Eiffel Tower',
              pageid: 8,
              index: 2,
              extract: 'An iron tower in Paris.',
              pageprops: { wikibase_item: 'Q243' },
            },
          ],
        },
      });
    }
    assert.equal(url.host, 'www.wikidata.org');
    if (url.searchParams.get('props') === 'claims') {
      return Response.json({
        entities: {
          Q243: {
            claims: {
              P2048: [claim({ amount: '+330', unit: 'http://www.wikidata.org/entity/Q11573' })],
              P571: [claim({ time: '+1887-00-00T00:00:00Z', precision: 9 })],
            },
          },
        },
      });
    }
    assert.equal(url.searchParams.get('ids'), 'Q11573');
    return Response.json({ entities: { Q11573: { labels: { en: { value: 'metre' } } } } });
  });
  await assert.rejects(topics('https://site.example/path'));
  await assert.rejects(topics('private@example.org'));
  await assert.rejects(topicFacts('Q1&P123'));
  assert.equal(mock.mock.callCount(), 0);
  const rows = await topics('Eiffel Tower');
  assert.equal(rows.length, 1);
  const result = topicReading(rows[0], await topicFacts(rows[0].wikidata!));
  assert.equal(result.item.specs.Height, '330 m');
  assert.equal(result.item.specs.Established, '1887');
  assert.deepEqual(
    result.item.sources.map((s) => s.url),
    [
      'https://en.wikipedia.org/wiki/Eiffel_Tower',
      'https://creativecommons.org/licenses/by-sa/4.0/',
      'https://www.wikidata.org/wiki/Q243',
    ],
  );
  assert.equal(mock.mock.callCount(), 3);
});
test('production manifest stays on demand and excludes testing origins and automatic site access', async () => {
  const manifest = JSON.parse(await readFile('static/manifest.json', 'utf8'));
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.content_scripts, undefined);
  assert.equal(manifest.externally_connectable, undefined);
  assert.deepEqual(manifest.host_permissions, ['https://api.dials.co/*']);
  assert.deepEqual(manifest.permissions.toSorted(), [
    'activeTab',
    'contextMenus',
    'scripting',
    'storage',
  ]);
  assert.match(manifest.content_security_policy.extension_pages, /script-src 'self'/);
});
