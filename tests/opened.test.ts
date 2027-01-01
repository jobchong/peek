import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { opened } from '../src/shared/opened';

test('startup waits for a prerendered page to be opened', async () => {
  const { window } = new JSDOM('');
  await opened(window.document);

  Object.defineProperty(window.document, 'prerendering', { value: true });
  let started = false;
  const start = opened(window.document).then(() => (started = true));
  await new Promise((resolve) => setTimeout(resolve, 5));
  assert.equal(started, false);
  window.document.dispatchEvent(new window.Event('prerenderingchange'));
  await start;
  assert.equal(started, true);
});
