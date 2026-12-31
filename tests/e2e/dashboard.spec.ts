import type { Worker } from '@playwright/test';
import type { Settings } from '../../src/shared/types';
import { test, expect } from './fixture';

function dashboard(worker: Worker, view: 'library' | 'settings') {
  return new URL('dashboard.html#' + view, worker.url()).href;
}

test('comparing an unsaved card starts with its details and offers other local watches', async ({
  peek,
}) => {
  await peek.visit();
  await peek.pin();
  const [page] = await Promise.all([
    peek.page.context().waitForEvent('page'),
    peek.card.getByRole('button', { name: 'Compare' }).click(),
  ]);
  await expect(page).toHaveURL(/dashboard\.html#compare$/);
  await expect(page.getByText('M79030N-0001', { exact: true })).toBeVisible();
  const input = page.getByRole('searchbox');
  await input.fill('snowflkae grand seiko');
  await expect(page.getByRole('button', { name: /Grand Seiko Snowflake SBGA211/ })).toBeVisible();
  await input.fill('snowflake');
  await page.getByRole('button', { name: /Grand Seiko Snowflake SBGA211/ }).click();
  const table = page.getByRole('table');
  await expect(table).toContainText('SBGA211');
  await expect(table.getByRole('row', { name: /Thickness/ })).toContainText('11.9 mm');
  await expect(table).toContainText('SGD 4,820');
  await page.getByRole('button', { name: 'Add item' }).click();
  await input.fill('124060');
  await page.getByRole('button', { name: /Rolex Submariner/ }).click();
  await expect(table.getByRole('columnheader').filter({ has: page.getByRole('heading') })).toHaveCount(
    3,
  );
  await expect(page.getByRole('button', { name: 'Add item' })).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 810 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByRole('button', { name: /Remove Rolex/ }).click();
  await expect(table.getByRole('columnheader').filter({ has: page.getByRole('heading') })).toHaveCount(
    2,
  );
  await page.getByRole('button', { name: 'Clear' }).click();
  await expect(page.getByRole('heading', { name: 'Choose an item' })).toBeVisible();
  await input.fill('M79030N-0001');
  await page.getByRole('button', { name: /Tudor Black Bay 58 .*M79030N-0001/ }).click();
  await input.fill('M79030B-0001');
  await page.getByRole('button', { name: /Tudor Black Bay 58 .*M79030B-0001/ }).click();
  const hide = page.getByRole('checkbox', { name: 'Hide identical specs' });
  await hide.check();
  await expect(table.getByText('Thickness', { exact: true })).toBeHidden();
  await hide.uncheck();
  await expect(table.getByText('Thickness', { exact: true })).toBeVisible();
  expect(await peek.saved()).toEqual([]);
});

test('saved details show observations and sources, feed comparison and confirm removal', async ({
  peek,
}) => {
  await peek.visit();
  const { page, worker, card } = peek;
  await peek.pin();
  await card.getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(async () => (await peek.saved()).length).toBe(1);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Change price' }).click();
  await peek.pin();
  await expect.poll(async () => (await peek.saved())[0].observations.length).toBe(2);
  await page.goto(dashboard(worker, 'library'));
  const details = page.getByRole('article', { name: 'Item details' });
  await expect(details).toContainText('11.9 mm');
  const history = details.locator('details').filter({ hasText: 'Saved price history' });
  await expect(history.getByRole('listitem')).toHaveCount(2);
  await expect(history.getByRole('listitem').first()).toContainText('SGD 4,690');
  await expect(history.getByRole('link').first()).toHaveAttribute('href', peek.origin + '/details');
  await expect(details.getByRole('link', { name: 'Professional Watches' })).toHaveAttribute(
    'rel',
    /noopener.*noreferrer/,
  );
  await details.getByRole('button', { name: 'Compare' }).click();
  await expect(page.getByRole('heading', { name: 'Compare', exact: true })).toBeVisible();
  await expect(page.getByText('M79030N-0001', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Saved items' }).click();
  const input = page.getByRole('searchbox', { name: 'Search saved items' });
  await input.fill('Tudro BB58');
  await expect(details).toContainText('M79030N-0001');
  await input.fill('no matching item');
  await page.getByRole('button', { name: 'Clear search' }).click();
  await details.getByRole('button', { name: 'Remove', exact: true }).click();
  await details.getByRole('button', { name: 'Cancel' }).click();
  expect(await peek.saved()).toHaveLength(1);
  await details.getByRole('button', { name: 'Remove', exact: true }).click();
  await details.getByRole('button', { name: 'Remove item' }).click();
  await expect(page.getByText('Your saved items will appear here')).toBeVisible();
  expect(await peek.saved()).toEqual([]);
});

test('preferences persist, revoke remembered sites and require a choice before using local vision', async ({
  peek,
}) => {
  const { page, worker } = peek;
  await peek.visit();
  const read = () =>
    worker.evaluate(
      async () => (await chrome.storage.local.get<{ settings: Settings }>('settings')).settings,
    );
  let requests = 0;
  // The test build already grants the loopback origin. Intercept the exact
  // route so no local process is contacted and no real models are needed.
  await page.route('http://127.0.0.1:1234/v1/models', (route) => {
    requests++;
    return route.fulfill({ json: { data: [{ id: 'local-one' }, { id: 'local-two' }] } });
  });
  await page.goto(dashboard(worker, 'settings'));
  await page.getByRole('button', { name: 'Ambient' }).click();
  await expect.poll(read).toMatchObject({ ambient: true, autoMarket: false });
  await page.getByLabel('Listing currency').selectOption('EUR');
  await expect.poll(read).toMatchObject({ currency: 'EUR' });
  await page.getByRole('switch', { name: 'Check Dials on pin' }).check();
  await expect.poll(read).toMatchObject({ autoMarket: true });
  await page.getByRole('button', { name: 'Remove http://127.0.0.1' }).click();
  await expect.poll(read).toMatchObject({ sites: [] });
  await page.reload();
  await expect(page.getByLabel('Listing currency')).toHaveValue('EUR');
  await expect(page.getByRole('button', { name: 'Ambient' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('switch', { name: 'Check Dials on pin' })).toBeChecked();
  expect(requests).toBe(0);
  await page.getByRole('button', { name: 'Connect LM Studio' }).click();
  await expect(page.getByLabel('LM Studio model')).toBeEnabled();
  expect(requests).toBe(1);
  expect((await read()).vision).toBe('off');
  await page.getByLabel('LM Studio model').selectOption('local-two');
  await expect.poll(read).toMatchObject({ vision: 'studio', studioModel: 'local-two' });
  await page.getByRole('button', { name: 'Disconnect' }).click();
  await expect.poll(read).toMatchObject({ vision: 'off', studioModel: '' });
});

test('Chrome AI download requires a click, even when available to download', async ({ peek }) => {
  const { page, worker } = peek;
  await page.addInitScript(() => {
    let downloaded = false;
    Object.defineProperty(globalThis, 'LanguageModel', {
      value: {
        availability: async () => (downloaded ? 'available' : 'downloadable'),
        create: async () => {
          downloaded = true;
          return { destroy() {} };
        },
      },
      configurable: true,
    });
  });
  await page.goto(dashboard(worker, 'settings'));
  await expect(page.getByText('Download available', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Download model' }).click();
  await expect(page.getByText('Ready', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Download model' })).toHaveCount(0);
});
