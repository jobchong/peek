import type { Locator } from '@playwright/test';
import { expect, test, type Peek } from './fixture';

const tudor = 'M79030N-0001';
const snow = 'SBGA211';

async function center(element: Locator) {
  const rect = await element.boundingBox();
  if (!rect) throw new Error('Missing fixture geometry for ' + element);
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
}

async function frameWatch(peek: Peek) {
  const { page, host } = peek;
  const point = await center(page.locator('#tudor img'));
  await peek.command({ action: 'inspect' });
  await expect(host.getByRole('button', { name: 'Cancel' })).toBeVisible();
  await page.mouse.move(point.x - 70, point.y - 60);
  await page.mouse.down();
  await page.mouse.move(point.x + 70, point.y + 60, { steps: 5 });
  await page.mouse.up();
}

async function expectNoStoredImage(peek: Peek) {
  const storage = await peek.worker.evaluate(async () => [
    await chrome.storage.local.get(null),
    await chrome.storage.session.get(null),
  ]);
  expect(JSON.stringify(storage)).not.toContain('data:image/');
}

test('toolbar activation works on an unremembered site and site access can be revoked', async ({
  peek,
}) => {
  const { page, host, worker } = peek;
  const registrations = () =>
    worker.evaluate(async () =>
      (await chrome.scripting.getRegisteredContentScripts()).flatMap((s) => s.matches ?? []),
    );
  await page.goto(peek.origin + '/');
  await expect.poll(registrations).toEqual([]);
  await expect(host).toHaveCount(0);

  // Opening our own popup document in a background tab leaves the store
  // active, so its actual activation, mode and inspection handlers run.
  const [popup] = await Promise.all([
    page.context().waitForEvent('page'),
    worker.evaluate(async () => {
      await chrome.tabs.create({ active: false, url: chrome.runtime.getURL('popup.html') });
    }),
  ]);
  await expect(popup.getByText('Active here')).toBeVisible();
  await expect(host).toHaveCount(1);
  await expect(popup.getByRole('button', { name: 'On demand' })).toHaveAttribute('aria-pressed', 'true');
  await popup.getByRole('button', { name: 'Ambient' }).click();
  await expect(peek.markers.first()).toBeVisible();
  await popup.getByRole('button', { name: 'On demand' }).click();
  await expect(peek.markers).toHaveCount(0);
  await popup.getByRole('button', { name: /Inspect or frame/ }).click();
  await expect(host.getByRole('button', { name: 'Cancel' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(host.getByRole('button', { name: 'Cancel' })).toHaveCount(0);
  await expect(host).toHaveCount(1);
  await page.reload();
  await expect(host).toHaveCount(0);

  await peek.visit();
  await peek.configure({ sites: [] });
  await expect.poll(registrations).toEqual([]);
  await page.reload();
  await expect(host).toHaveCount(0);
});

test('Alt previews follow the pointer and disappear on release', async ({ peek }) => {
  await peek.visit();
  const { page, card } = peek;
  await page.locator('#tudor img').hover();
  await expect(card).toHaveCount(0);
  await page.keyboard.down('Alt');
  await expect(card).toBeVisible();
  await expect(card).toContainText(tudor);
  await expect(card.getByRole('button', { name: 'Pin card' })).toBeVisible();
  const point = await center(page.locator('#snow img'));
  await page.mouse.move(point.x, point.y);
  await expect(card).toContainText(snow);
  await expect(card).not.toContainText(tudor);
  await page.keyboard.up('Alt');
  await expect(card).toHaveCount(0);
  expect(await peek.saved()).toEqual([]);
});

test('Alt-click pins a linked watch, preserving source links and separating listed prices from sales', async ({
  peek,
}) => {
  await peek.visit();
  const { page, card } = peek;
  await peek.pin();
  await expect(page).toHaveURL(peek.origin + '/');
  await expect(card).toContainText('Reference match');
  await expect(card).toContainText(tudor);
  for (const measurement of ['39 mm', '11.9 mm', '47.5 mm'])
    await expect(card).toContainText(measurement);
  const price = card.getByRole('button', { name: 'Prices and history' });
  await expect(price).toContainText('SGD 4,820');
  await expect(price).not.toContainText(/5,490|6,199/);
  await price.click();
  await expect(card.getByRole('heading', { name: 'Prices' })).toBeVisible();
  await expect(card).toContainText('SGD 4,820');
  await expect(card).toContainText('Recorded sales · USD');
  await expect(card).toContainText('Median of these records');
  await expect(card.getByRole('img', { name: /Sold records/ })).toBeVisible();
  const sale = card.getByRole('listitem').filter({ hasText: 'USD 4,300' });
  await expect(sale).toContainText('24 Aug 2026');
  const original = sale.getByRole('link');
  await expect(original).toHaveAttribute('href', /^https:\/\/thewatchinfo\.com\/lot\/.*221041$/);
  await expect(original).toHaveAttribute('rel', /noopener.*noreferrer/);
  await expect(original).toHaveAttribute('referrerpolicy', 'no-referrer');
  await expect(original).toHaveAttribute('target', '_blank');
  await page.keyboard.press('Escape');
  await card.getByRole('button', { name: 'Sources' }).click();
  await expect(card.getByRole('link', { name: 'Professional Watches' })).toHaveAttribute(
    'href',
    /^https:\/\/professionalwatches\.com\//,
  );
  await expect(card.getByRole('link', { name: '127.0.0.1' })).toHaveAttribute(
    'href',
    peek.origin + '/details',
  );
  await card.getByRole('button', { name: 'Close Peek' }).click();
  await expect(card).toHaveCount(0);
  await page.locator('#tudor img').click();
  await expect(page).toHaveURL(peek.origin + '/details?private=example#cart');
});

test('saved observations stay local, omit private URL fields, and record changed prices once', async ({
  peek,
}) => {
  await peek.visit();
  const { page, card } = peek;
  const save = card.getByRole('button', { name: 'Save', exact: true });
  const saved = card.getByRole('button', { name: 'Saved', exact: true });
  const amounts = async () => (await peek.saved())[0]?.observations.map((q) => q.amount);
  await peek.pin();
  await save.click();
  await expect(saved).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(amounts).toEqual([4820]);
  const entries = await peek.saved();
  expect(entries).toHaveLength(1);
  expect(entries[0].observations[0]).toMatchObject({
    type: 'ask',
    currency: 'SGD',
    url: peek.origin + '/details',
  });
  expect(JSON.stringify(entries)).not.toMatch(/private=|#cart|Do not read|Private Rolex/);
  await page.keyboard.press('Escape');
  await peek.pin();
  await expect(saved).toBeVisible();
  expect(await amounts()).toEqual([4820]);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Change price' }).click();
  await peek.pin();
  await expect.poll(amounts).toEqual([4690, 4820]);
  await card.getByRole('button', { name: 'Prices and history' }).click();
  await expect(card).toContainText('Saved listings · SGD (2)');
  await saved.click();
  await expect.poll(() => peek.saved()).toEqual([]);
  await expect(save).toHaveAttribute('aria-pressed', 'false');
});

test('a bare dollar sign stays ambiguous even with a preferred currency', async ({ peek }) => {
  await peek.visit();
  await peek.pin('#snow img');
  const { card } = peek;
  await expect(card).toContainText(snow);
  await card.getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(async () => (await peek.saved())[0]?.observations).toEqual([]);
  await card.getByRole('button', { name: 'Prices and history' }).click();
  await expect(card).toContainText('$6,199');
  await expect(card).toContainText('Currency unclear');
  await expect(card).not.toContainText(/(?:SGD|USD) 6,199/);
});

test('a right-click inspects the exact card even with duplicate thumbnail URLs', async ({ peek }) => {
  await peek.visit();
  const { page, card } = peek;
  await page.locator('#snow img').click({ button: 'right' });
  await peek.command({ action: 'fromMenu', srcUrl: peek.origin + '/item.svg' });
  await expect(card).toContainText(snow);
  await expect(card).not.toContainText(tudor);
  await expect(card).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(card).toHaveCount(0);
});

test('selected text beats the rest of its paragraph and offline lookup can undo a manual choice', async ({
  peek,
}) => {
  await peek.visit();
  const { page, card } = peek;
  await page.locator('#phrase').selectText();
  await peek.command({ action: 'inspect' });
  await expect(card).toContainText(snow);
  await expect(card).not.toContainText('124060');
  await card.getByRole('button', { name: 'Look up' }).click();
  const input = card.getByRole('textbox', { name: 'Lookup query' });
  await expect(input).toBeFocused();
  await input.fill('blue tudro black bay 58 full set');
  await expect(card.getByRole('button', { name: /Navy Blue.*M79030B-0001/ })).toBeVisible();
  await input.fill('SBGA212');
  await expect(card.getByText('On this device')).toHaveCount(0);
  await input.fill(tudor);
  await card.getByRole('button', { name: /Tudor Black Bay 58.*M79030N-0001/ }).click();
  await expect(card).toContainText(tudor);
  await expect(card).toContainText('Your selection');
  await expect(card).not.toContainText('SGD 4,820');
  await card.getByRole('button', { name: 'Original item' }).click();
  await expect(card).toContainText(snow);
  await card.getByRole('button', { name: 'Look up' }).click();
  await page.keyboard.press('Escape');
  await expect(input).toHaveCount(0);
  await expect(card).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(card).toHaveCount(0);
});

test('a reference on Chrono24 opens one official watch offline and keeps asks separate from retail', async ({
  peek,
}) => {
  const { page, card } = peek;
  const origin = 'https://www.chrono24.sg';
  const listing = origin + '/jaegerlecoultre/master-ultra-thin-moon--id123456.htm';
  const family = '/jaegerlecoultre/ref-1368430.htm';
  await page.route(listing, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body:
        '<main><h1>Jaeger-LeCoultre Master Ultra Thin Moon full set</h1>' +
        '<div class="wt-listing-detail-page-price">S$8,009</div>' +
        '<table class="watch-data-sheet"><tr><th>Listing code</th><td>ABCD123</td></tr>' +
        '<tr><th>Brand</th><td>Jaeger-LeCoultre</td></tr>' +
        '<tr><th>Reference number</th><td><a href="' +
        family +
        '">Q1368430</a></td></tr>' +
        '<tr><th>Dealer product code</th><td>Q1368480</td></tr></table></main>',
    }),
  );
  await page.goto(listing);
  await peek.openToolbar();
  await peek.pin('h1');
  await expect(card).toContainText('Reference match');
  await expect(card).toContainText('9.3 mm');
  await expect(card).toContainText('70 h');
  await expect(card).not.toContainText('Choose a match');
  await expect(card).not.toContainText('Q1368480');
  const maker = card.getByRole('link', { name: 'Official page' });
  await expect(maker).toHaveAttribute(
    'href',
    'https://www.jaeger-lecoultre.com/sg-en/watches/master-ultra-thin/master-ultra-thin-moon-stainless-steel-q1368430',
  );
  await expect(maker).toHaveAttribute('referrerpolicy', 'no-referrer');
  await card.getByRole('button', { name: 'Look up' }).click();
  await expect(card.getByRole('textbox')).toHaveValue('Q1368430');
  await expect(card.locator('.choice')).toHaveCount(1);
  await card.getByRole('textbox').press('Enter');
  await expect(card).toContainText('Reference match');
  await card.getByRole('button', { name: 'Prices and history' }).click();
  await expect(card).toContainText('SGD 8,009');
  await expect(card).toContainText('SGD 17,200');
  await expect(card).toContainText('Retail prices');
  await expect(card.getByRole('link', { name: 'Chrono24' })).toHaveAttribute('href', origin + family);
  await expect(card.getByRole('link', { name: 'WatchCharts' })).toHaveAttribute(
    'href',
    'https://marketplace.watchcharts.com/listings/watch_model/35898',
  );
  await expect(card.getByRole('button', { name: 'Search Dials by name' })).toHaveCount(0);
  await card.getByRole('button', { name: 'Look up' }).click();
  await card.getByRole('textbox').fill('SBGD201');
  await expect(card.getByRole('link', { name: /Grand Seiko/ })).toHaveAttribute(
    'href',
    'https://www.grand-seiko.com/sg-en/collections/sbgd201j',
  );
  await card.getByRole('textbox').press('Enter');
  await expect(card.getByRole('link', { name: 'Official page' })).toHaveAttribute(
    'href',
    'https://www.grand-seiko.com/sg-en/collections/sbgd201j',
  );
  await expect(card).not.toContainText('8,009');
});

test('a missed reference can be searched by name without transferring a seller price', async ({
  peek,
}) => {
  await peek.visit();
  const { page, card } = peek;
  const title = 'Jaeger-LeCoultre Master Ultra Thin Moon';
  const product = page.locator('#tudor');
  await product.evaluate((el, title) => {
    el.setAttribute('data-brand', 'Jaeger-LeCoultre');
    el.setAttribute('data-reference', 'Q1368XXX');
    el.querySelector('h2')!.textContent = title;
    el.querySelector('img')!.alt = title;
    el.querySelector('span')!.remove();
    el.querySelector('.sale-price')!.textContent = 'S$8,009';
  }, title + ' full set');

  const model = {
    id: 'silver',
    slug: 'q1368430',
    referenceNumber: 'Q1368430',
    name: 'Master Ultra Thin Moon Stainless Steel / Silver',
    brand: { name: 'Jaeger-LeCoultre', slug: 'jaeger-lecoultre' },
    series: { slug: 'master-ultra-thin' },
    listingCount: 1,
  };
  const requests: URL[] = [];
  await page.context().route('https://api.dials.co/v1/**', (route) => {
    const url = new URL(route.request().url());
    requests.push(url);
    if (url.pathname === '/v1/models') {
      if (url.searchParams.get('id') === model.id)
        return route.fulfill({ json: { data: [model], total: 1 } });
      if (url.searchParams.get('q') === 'Master Ultra Thin Moon')
        return route.fulfill({
          json: {
            data: [
              {
                ...model,
                id: 'blue',
                slug: 'q1368480',
                referenceNumber: 'Q1368480',
                name: 'Master Ultra Thin Moon Blue',
                listingCount: 0,
              },
              model,
            ],
            total: 2,
          },
        });
      return route.fulfill({ json: { data: [], total: 0 } });
    }
    if (url.pathname === '/v1/listings')
      return route.fulfill({
        json: {
          data: [
            {
              id: 'ask',
              modelId: model.id,
              status: 'ACTIVE',
              availability: 'IN_STOCK',
              scrapedReference: model.referenceNumber,
              lastSeenAt: '2026-06-01',
              price: 9300,
              currency: 'SGD',
            },
          ],
        },
      });
    return route.fulfill({ json: { ...model, diameter: 39 } });
  });
  await peek.pin();
  const prices = card.getByRole('button', { name: 'Prices and history' });
  await prices.click();
  expect(requests).toHaveLength(0);
  await card.getByRole('button', { name: /Check Dials/ }).click();
  await expect(card).toContainText('No exact reference match');
  await expect(card).toContainText('SGD 8,009');
  expect(requests.map((url) => url.searchParams.get('q'))).toEqual(['Q1368XXX']);
  await card.getByRole('button', { name: 'Look up' }).click();
  await expect(card.getByRole('textbox')).toHaveValue('Q1368XXX');
  await expect(card.locator('.choice')).toHaveCount(0);
  await card.getByRole('textbox').press('Enter');
  await expect(card).toContainText('No exact reference match');
  const search = card.getByRole('button', { name: 'Search Dials by name' });
  await search.click();
  await expect(card.getByRole('textbox', { name: 'Lookup query' })).toHaveValue(title);
  const silver = card.getByRole('button', { name: /Q1368430 · 1 listing/ });
  await expect(silver).toBeVisible();
  await expect(card.getByRole('button', { name: /Q1368480 · No listings/ })).toBeVisible();
  expect(requests).toHaveLength(2);
  expect(requests[1].searchParams.get('brand')).toBe('jaeger-lecoultre');
  await silver.click();
  await expect(card).toContainText('Your selection');
  expect([...requests[2].searchParams]).toEqual([['id', 'silver']]);
  await prices.click();
  await expect(card).toContainText('SGD 9,300');
  await expect(card).not.toContainText('8,009');
  await card.getByRole('button', { name: 'Back to details' }).click();
  await card.getByRole('button', { name: 'Original item' }).click();
  await expect(prices).toContainText('SGD 8,009');
  await expect(prices).not.toContainText('9,300');
  expect(await peek.saved()).toEqual([]);

  await page.keyboard.press('Escape');
  await product.evaluate((el) => el.removeAttribute('data-reference'));
  await peek.pin();
  await prices.click();
  await expect(search).toBeVisible();
  await expect(card.getByRole('button', { name: /Check Dials/ })).toHaveCount(0);
});

test('inspect mode captures a click without following the link, then cancels cleanly', async ({
  peek,
}) => {
  await peek.visit();
  const { page, host, card } = peek;
  const point = await center(page.locator('#tudor img'));
  const cancel = host.getByRole('button', { name: 'Cancel' });
  await peek.command({ action: 'inspect' });
  await expect(cancel).toBeVisible();
  await page.mouse.click(point.x, point.y);
  await expect(card).toContainText(tudor);
  await expect(card).toBeFocused();
  await expect(card.getByRole('button', { name: 'Unpin' })).toBeVisible();
  await expect(page).toHaveURL(peek.origin + '/');
  await peek.command({ action: 'inspect' });
  await cancel.click();
  await expect(cancel).toHaveCount(0);
  await expect(card).toHaveCount(0);
  await page.getByRole('button', { name: 'Add a product' }).click();
  await expect(page.locator('#extra img')).toBeVisible();
});

test('dragging a frame without an activeTab grant gives an actionable warning and stores no image', async ({
  peek,
}) => {
  await peek.visit();
  const { page, host, card } = peek;
  await frameWatch(peek);
  await expect(card.getByRole('heading', { name: 'Identify an object' })).toBeVisible();
  await expect(card).toContainText('Open the Peek toolbar button');
  await expect(card.getByRole('img', { name: 'Preview of your selection' })).toHaveCount(0);
  await card.getByRole('button', { name: 'Draw a box' }).click();
  await expect(host.getByRole('button', { name: 'Cancel' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(card).toHaveCount(0);
  await expectNoStoredImage(peek);
});

test('private fields, marked private text and page-generated pointer events cannot trigger inspection', async ({
  peek,
}) => {
  await peek.visit();
  const { page, host, card } = peek;
  await page.locator('#tudor img').dispatchEvent('pointerdown', { altKey: true, button: 0 });
  await expect(card).toHaveCount(0);
  for (const target of [page.getByRole('textbox', { name: 'Private input' }), page.locator('#secret')]) {
    await target.selectText();
    await peek.command({ action: 'inspect' });
    await expect(host.getByRole('button', { name: 'Cancel' })).toBeVisible();
    const point = await center(target);
    await page.mouse.click(point.x, point.y);
    await expect(host.getByText(/No details here/)).toBeVisible();
    await expect(card).toHaveCount(0);
    await expect(host).not.toContainText(/Do not read|Private Rolex/);
    await page.keyboard.press('Escape');
  }
  expect(await peek.saved()).toEqual([]);
});

async function markerOver(markers: Locator, item: Locator) {
  const box = await item.boundingBox();
  if (!box) throw new Error('Missing product image');
  let index = -1;
  await expect
    .poll(async () => {
      index = await markers.evaluateAll(
        (nodes, rect) =>
          nodes.findIndex((node) => {
            const { x, y, width, height } = node.getBoundingClientRect();
            return (
              x + width / 2 >= rect.x &&
              x + width / 2 < rect.x + rect.width &&
              y + height / 2 >= rect.y &&
              y + height / 2 < rect.y + rect.height
            );
          }),
        box,
      );
      return index;
    })
    .toBeGreaterThanOrEqual(0);
  return markers.nth(index);
}

test('ambient markers follow new products, pin on click and disappear on demand', async ({ peek }) => {
  await peek.visit();
  const { page, card, markers } = peek;
  await expect(markers).toHaveCount(0);
  await peek.configure({ ambient: true });
  const first = await markerOver(markers, page.locator('#tudor img'));
  await first.hover();
  await expect(card).toContainText(tudor);
  await first.click();
  await expect(card.getByRole('button', { name: 'Unpin' })).toBeVisible();
  await page.mouse.move(500, 770);
  await expect(card).toContainText(tudor);
  await page.keyboard.press('Escape');
  await expect(card).toHaveCount(0);
  await page.getByRole('button', { name: 'Add a product' }).click();
  const next = await markerOver(markers, page.locator('#extra img'));
  await next.click();
  await expect(card).toContainText('T137.407.11.041.00');
  await expect(card).not.toContainText(tudor);
  await peek.command({ action: 'pause' });
  await expect(card).toHaveCount(0);
  await expect(markers).toHaveCount(0);
  await peek.command({ action: 'wake' });
  await expect(markers.first()).toBeVisible();
  await peek.configure({ ambient: false });
  await expect(markers).toHaveCount(0);
});

test('a product page combines structured and visible facts without contaminating an accessory', async ({
  peek,
}) => {
  await peek.visit('/camera');
  const { page, card } = peek;
  await peek.pin('.gallery img');
  await expect(card.getByRole('heading', { name: 'Orchid Camera' })).toBeVisible();
  for (const fact of ['Violet', 'VC-22', '450 g', 'Full-frame', '22 MP', 'EUR 1,999'])
    await expect(card).toContainText(fact);
  await expect(card).not.toContainText(/Camera strap|EUR 32/);
  await page.keyboard.press('Escape');
  await peek.pin('.product-card img');
  await expect(card).toContainText('Camera strap');
  await expect(card).toContainText('EUR 32');
  await expect(card).not.toContainText(/Orchid|VC-22|Full-frame|22 MP|1,999/);
});

test('a narrow viewport keeps the entire card, price history and close control reachable', async ({
  peek,
}) => {
  const { page, card } = peek;
  await page.setViewportSize({ width: 320, height: 470 });
  await peek.visit();
  // A freshly pinned card can cover the entire image between pointerdown
  // and pointerup. Send the same pointer sequence a user would.
  const point = await center(page.locator('#tudor img'));
  await page.mouse.move(point.x, point.y);
  await page.keyboard.down('Alt');
  await page.mouse.click(point.x, point.y);
  await page.keyboard.up('Alt');
  await expect(card.getByRole('button', { name: 'Unpin' })).toBeVisible();
  await expect(page).toHaveURL(peek.origin + '/');
  const assertFits = async () => {
    await expect(card).toBeInViewport({ ratio: 1 });
    expect(await card.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
    await expect(card.getByRole('button', { name: 'Close Peek' })).toBeInViewport({ ratio: 1 });
  };
  await assertFits();
  await card.getByRole('button', { name: 'Prices and history' }).click();
  await card.getByRole('listitem').last().scrollIntoViewIfNeeded();
  await assertFits();
  await card.getByRole('button', { name: 'Close Peek' }).click();
  await expect(card).toHaveCount(0);
});

test('a real toolbar grant enables a bounded crop of the selected page pixels', async ({ peek }) => {
  const { page, card } = peek;
  await page.goto(peek.origin + '/');
  await peek.openToolbar();
  await frameWatch(peek);
  const preview = card.getByRole('img', { name: 'Preview of your selection' });
  await expect(preview).toBeVisible();
  const crop = await preview.evaluate((element) => {
    if (!(element instanceof HTMLCanvasElement)) throw new Error('Expected a canvas preview');
    const ctx = element.getContext('2d')!;
    return {
      width: element.width,
      height: element.height,
      center: ctx.getImageData(70, 60, 1, 1).data[0],
      corner: ctx.getImageData(5, 5, 1, 1).data[0],
    };
  });
  await expect(page.locator('img[src^="data:image/"]')).toHaveCount(0);
  expect(crop).toMatchObject({ width: 140, height: 120 });
  // The original thumbnail has a pale disc on a dark navy background.
  expect(crop.center).toBeGreaterThan(190);
  expect(crop.corner).toBeLessThan(90);
  await expect(card.getByText('From the page', { exact: true })).toBeVisible();
  await card.getByRole('button', { name: /Tudor Black Bay 58/ }).click();
  await expect(card.getByText(tudor, { exact: true })).toBeVisible();
  await expect(preview).toHaveCount(0);
  await card.getByRole('button', { name: 'Close Peek' }).click();
  await expect(preview).toHaveCount(0);
  await expectNoStoredImage(peek);
});

test('open web components preserve the hovered product when the user clicks to pin', async ({
  peek,
}) => {
  await peek.visit('/component');
  const { page, card } = peek;
  const image = page.locator('shop-product img');
  const downloads: string[] = [];
  page.on('download', (d) => downloads.push(d.url()));
  const point = await center(image);
  await page.mouse.move(point.x, point.y);
  await page.keyboard.down('Alt');
  await expect(card).toContainText(tudor);
  await page.mouse.click(point.x, point.y);
  await page.keyboard.up('Alt');
  await expect(card.getByRole('button', { name: 'Unpin' })).toBeVisible();
  await expect(card).toContainText(tudor);
  await expect(card).toContainText('SGD 4,820');
  await expect(page).toHaveURL(peek.origin + '/component');
  await page.keyboard.press('Escape');
  await image.click({ button: 'right' });
  await peek.command({ action: 'fromMenu', srcUrl: peek.origin + '/item.svg' });
  await expect(card).toContainText(tudor);
  expect(downloads).toEqual([]);
});

test('long lookup queries leave the Search label on one line at full and narrow widths', async ({
  peek,
}) => {
  await peek.visit();
  await peek.pin();
  const { page, card } = peek;
  await card.getByRole('button', { name: 'Look up' }).click();
  const input = card.getByRole('textbox', { name: 'Lookup query' });
  const search = card.getByRole('button', { name: 'Search', exact: true });
  await input.fill('Jaeger-LeCoultre Master Ultra Thin Moon full set');
  for (const width of [1120, 320]) {
    await page.setViewportSize({ width, height: 470 });
    await expect(input).toBeInViewport({ ratio: 1 });
    await expect(search).toBeInViewport({ ratio: 1 });
    const lines = await search.evaluate((button) => {
      const label = document.createRange();
      label.selectNodeContents(button);
      return label.getClientRects().length;
    });
    expect(lines).toBe(1);
    expect(await search.evaluate((button) => button.scrollWidth <= button.clientWidth)).toBe(true);
  }
});
