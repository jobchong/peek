import { expect, test } from './fixture';

test('ambient news previews pair each photo with its story and leave page controls usable', async ({
  peek,
}) => {
  const { page, markers, card } = peek;
  await peek.visit('/news');
  await peek.configure({ ambient: true });
  await expect(markers).toHaveCount(2);
  const lead = peek.host.getByRole('button', { name: /First Night Ferry/ });
  const side = peek.host.getByRole('button', { name: /Lost Garden/ });
  const photo = await page.locator('#lead img').boundingBox();
  const garden = await page.locator('#side img').boundingBox();
  const eye = await lead.boundingBox();
  const other = await side.boundingBox();
  if (!photo || !garden || !eye || !other) throw new Error('Missing photo or marker');
  expect(eye.x).toBeGreaterThan(photo.x + photo.width - 50);
  expect(eye.y).toBeLessThan(photo.y + 40);
  expect(other.x).toBeLessThan(garden.x + 50);
  expect(other.y).toBeGreaterThan(garden.y + garden.height - 50);
  await page.getByRole('button', { name: 'Bookmark story' }).click({ trial: true });
  await lead.hover();
  await expect(card.getByRole('heading')).toHaveText('The Harbor Gets Its First Night Ferry');
  await expect(card).toContainText('A new crossing takes just twelve minutes.');
  await expect(card).toContainText('5 min read');
  await expect(card).not.toContainText(/Lost Garden|Compare|Find context|few identifying details/);
  await expect(card.getByRole('link', { name: 'Open article' })).toHaveAttribute(
    'href',
    peek.origin + '/local/night-ferry.html',
  );
  const preview = await card.boundingBox();
  if (!preview) throw new Error('Missing lead preview');
  expect(preview.x).toBeGreaterThanOrEqual(photo.x + photo.width);
  expect(preview.x - eye.x - eye.width).toBeLessThan(25);
  await lead.click();
  await expect(markers).toHaveCount(1);
  await card.getByRole('button', { name: 'Save', exact: true }).click();
  await expect
    .poll(() => peek.saved())
    .toMatchObject([
      {
        item: {
          category: 'Article',
          title: 'The Harbor Gets Its First Night Ferry',
          url: peek.origin + '/local/night-ferry.html',
        },
      },
    ]);
  await page.keyboard.press('Escape');
  await expect(markers).toHaveCount(2);
  await side.hover();
  await expect(card).toContainText('Volunteers uncovered a century of seeds');
  await expect(card).not.toContainText('Ferry');
  const sidePreview = await card.boundingBox();
  if (!sidePreview) throw new Error('Missing second preview');
  expect(sidePreview.x + sidePreview.width).toBeLessThanOrEqual(garden.x);
  expect(other.x - sidePreview.x - sidePreview.width).toBeLessThan(25);
  await card.getByRole('button', { name: 'Pin card' }).click();
  await expect(card.getByRole('button', { name: 'Unpin' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.locator('#lead').evaluate((el) => el.remove());
  await expect(markers).toHaveCount(2);
  const repeat = await page.locator('#repeat img').boundingBox();
  if (!repeat) throw new Error('Missing repeated photo');
  await expect
    .poll(async () => {
      const box = await lead.boundingBox();
      return box && box.x >= repeat.x && box.x + box.width <= repeat.x + repeat.width;
    })
    .toBe(true);
});

test('a clipped story keeps a reachable marker and a centered heading stays readable', async ({
  peek,
}) => {
  const { page, markers, card } = peek;
  await peek.visit('/news');
  await page.setViewportSize({ width: 820, height: 390 });
  await page.locator('main').evaluate((main) => {
    const title = document.createElement('h1');
    title.textContent = 'Today';
    title.style.width = '155px';
    main.before(title);
    main.querySelector('#repeat')?.remove();
  });
  await peek.configure({ ambient: true });
  const lead = peek.host.getByRole('button', { name: /First Night Ferry/ });
  await expect(lead).toBeVisible();
  await expect(markers).toHaveCount(1);
  const photo = page.locator('#lead img');
  await photo.evaluate((img) => {
    document.body.style.paddingBottom = '600px';
    window.scrollBy(0, img.getBoundingClientRect().top + 50);
  });
  const clipped = await photo.boundingBox();
  if (!clipped) throw new Error('Missing lead image');
  expect(clipped.y).toBeLessThan(0);
  await expect
    .poll(async () => (await lead.boundingBox())?.y)
    .toBeGreaterThan(clipped.y + clipped.height - 50);
  await lead.hover();
  await expect(card.getByRole('heading')).toHaveText('The Harbor Gets Its First Night Ferry');
  await lead.click();
  await expect(card.getByRole('button', { name: 'Unpin' })).toBeVisible();
});

test('carousel slides and lazy photos only get a marker once they can be seen', async ({ peek }) => {
  const { page, markers, card } = peek;
  const eye = (name: RegExp) => peek.host.getByRole('button', { name });
  await peek.visit('/carousel');
  await peek.configure({ ambient: true });
  await expect(markers).toHaveCount(3);
  await expect(eye(/Plan a Garden/)).toBeVisible();
  await expect(eye(/Soups/)).toBeVisible();

  await eye(/Soups/).hover();
  await expect(card.getByRole('heading')).toHaveText('Soups for a Cold Week');
  const strip = page.locator('#strip');
  await strip.evaluate((el) => el.classList.add('next'));
  await expect(eye(/Names From/)).toBeVisible();
  await expect(eye(/Lamplighter/)).toBeVisible();
  await expect(markers).toHaveCount(3);
  await expect(card).toHaveCount(0);
  const frame = await page.locator('#window').boundingBox();
  for (const marker of await markers.all()) {
    const box = await marker.boundingBox();
    if (!box || !frame) throw new Error('Missing marker or carousel');
    expect(box.x).toBeGreaterThanOrEqual(frame.x);
    expect(box.x + box.width).toBeLessThanOrEqual(frame.x + frame.width);
  }

  await page.locator('#lazy img').evaluate((img) => ((img as HTMLImageElement).src = '/harbor.svg'));
  await expect(eye(/Late Arrival/)).toBeVisible();
});

test('the outline stays inside a partly clipped photo', async ({ peek }) => {
  const { page } = peek;
  await peek.visit('/carousel');
  await page.locator('#window').evaluate((el) => (el.scrollLeft = 40));
  const frame = await page.locator('#window').boundingBox();
  if (!frame) throw new Error('Missing carousel');
  // locator.click() would scroll the slide fully into view first.
  await page.keyboard.down('Alt');
  await page.mouse.click(frame.x + 50, frame.y + 70);
  await page.keyboard.up('Alt');
  await expect(peek.card.getByRole('button', { name: 'Unpin' })).toBeVisible();
  const outline = await peek.host.locator('.target').boundingBox();
  if (!outline) throw new Error('Missing outline');
  expect(outline.x).toBeGreaterThanOrEqual(frame.x - 4);
  expect(outline.width).toBeLessThan(151 - 40 + 8);
});

test('a photo with a hidden duplicate link follows its visible headline', async ({ peek }) => {
  const { page, card } = peek;
  await peek.visit('/carousel');
  await peek.configure({ ambient: true });
  const eye = peek.host.getByRole('button', { name: /Bridge at Noon/ });
  await eye.hover();
  await expect(card.getByRole('heading')).toHaveText('The Bridge at Noon');
  await page.keyboard.press('Escape');
  await peek.pin('#split img');
  await expect(card.getByRole('heading')).toHaveText('The Bridge at Noon');
  await page.keyboard.press('Escape');

  // Hidden by the stylesheet alone, with nothing in the markup to say so.
  await page.locator('#split section').evaluate((el) => {
    el.classList.add('hide');
    el.append(document.createElement('i'));
  });
  await expect(eye).toHaveCount(0);
});

test('eyes and outlines scroll natively with the page instead of trailing it', async ({ peek }) => {
  const { page, markers } = peek;
  await peek.visit('/carousel');
  await page.evaluate(() => (document.body.style.paddingBottom = '1500px'));
  const size = () =>
    page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight]);
  const before = await size();
  await peek.configure({ ambient: true });
  await expect(markers).toHaveCount(3);
  await peek.pin('#strip article:nth-child(1) img');
  // Measure in the same task as the scroll, before any handler can run.
  const drift = await page.evaluate(() => {
    const shadow = document.querySelector('[data-peek-overlay]')!.shadowRoot!;
    const nodes = [...shadow.querySelectorAll('.marker,.target')];
    const tops = nodes.map((node) => node.getBoundingClientRect().top);
    window.scrollBy(0, 37);
    return nodes.map((node, i) => tops[i]! - node.getBoundingClientRect().top);
  });
  expect(drift).toEqual([37, 37, 37]);
  expect(await size()).toEqual(before);
});

test('eyes stay on fixed photos and hide while an inner scroller moves', async ({ peek }) => {
  const { page } = peek;
  await peek.visit('/carousel');
  await page.evaluate(() => {
    document.body.style.paddingBottom = '1500px';
    document.getElementById('split')!.style.cssText = 'position:fixed;right:0;top:0;margin:0';
    document.getElementById('window')!.style.overflowX = 'auto';
  });
  await peek.configure({ ambient: true });
  const bridge = peek.host.getByRole('button', { name: /Bridge at Noon/ });
  await expect(bridge).toBeVisible();
  const top = (await bridge.boundingBox())!.y;
  await page.evaluate(() => window.scrollBy(0, 30));
  await expect.poll(async () => (await bridge.boundingBox())?.y).toBe(top);

  const hidden = await page.evaluate(async () => {
    const shadow = document.querySelector('[data-peek-overlay]')!.shadowRoot!;
    document.getElementById('window')!.scrollLeft = 20;
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    return [...shadow.querySelectorAll('.marker')].map(
      (node) => node.getAttribute('aria-label') + ':' + getComputedStyle(node).visibility,
    );
  });
  expect(hidden.find((eye) => /Soups/.test(eye))).toMatch(/hidden$/);
  expect(hidden.find((eye) => /Bridge/.test(eye))).toMatch(/visible$/);
  await expect(peek.host.getByRole('button', { name: /Soups/ })).toBeVisible();
});
