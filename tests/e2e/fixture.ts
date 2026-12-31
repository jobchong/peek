import { chromium, expect, test as base, type Page, type Worker } from '@playwright/test';
import { resolve } from 'node:path';
import type { LocalCommand, Saved, Settings } from '../../src/shared/types';
import { startShop } from './shop';

const pattern = 'http://127.0.0.1/*';

export class Peek {
  constructor(
    readonly page: Page,
    readonly worker: Worker,
    readonly origin: string,
  ) {}
  get host() {
    return this.page.locator('[data-peek-overlay]');
  }
  get card() {
    return this.host.getByRole('dialog', { name: 'Peek details' });
  }
  get markers() {
    return this.host.getByRole('button', { name: 'Peek at this item' });
  }

  async configure(changes: Partial<Settings>) {
    await this.worker.evaluate(async (updates) => {
      const current = await chrome.storage.local.get<{ settings?: Partial<Settings> }>('settings');
      await chrome.storage.local.set({ settings: { ...current.settings, ...updates } });
    }, changes);
  }

  async visit(path = '/') {
    await this.configure({ sites: [pattern], autoMarket: false, currency: 'SGD', vision: 'off' });
    await expect
      .poll(() =>
        this.worker.evaluate(async () =>
          (await chrome.scripting.getRegisteredContentScripts()).flatMap((item) => item.matches || []),
        ),
      )
      .toContain(pattern);
    await this.page.goto(this.origin + path);
    await expect(this.host).toHaveCount(1);
  }

  // Trigger Chromium's real toolbar action to grant activeTab. Host access
  // alone only enables content scripts and cannot authorize screenshots.
  async openToolbar() {
    const browser = this.page.context().browser();
    if (!browser) throw new Error('Expected local Chromium');
    const session = await browser.newBrowserCDPSession();
    try {
      const { targetInfos } = await session.send('Target.getTargets', { filter: [{ type: 'tab' }] });
      const tab = targetInfos.find((t) => t.url === this.page.url());
      if (!tab) throw new Error('Missing shop tab');
      await session.send('Extensions.triggerAction', {
        id: new URL(this.worker.url()).host,
        targetId: tab.targetId,
      });
      await expect(this.host).toHaveCount(1);
    } finally {
      await session.detach();
    }
  }

  // Deliver exactly the message the extension worker sends to the top frame.
  // Chromium's native context-menu picker is outside the web page.
  async command(command: LocalCommand) {
    return this.worker.evaluate(
      async ({ url, command }) => {
        const tab = (await chrome.tabs.query({})).find((t) => t.url === url);
        if (!tab?.id) throw new Error('Fixture tab not found');
        return chrome.tabs.sendMessage(tab.id, command, { frameId: 0 });
      },
      { url: this.page.url(), command },
    );
  }

  async saved(): Promise<Saved[]> {
    return this.worker.evaluate(
      async () => (await chrome.storage.local.get<{ saved?: Saved[] }>('saved')).saved || [],
    );
  }

  async pin(selector = '#tudor img') {
    await this.page.locator(selector).click({ modifiers: ['Alt'] });
    await expect(this.card.getByRole('button', { name: 'Unpin' })).toBeVisible();
  }
}

export const test = base.extend<{ peek: Peek }>({
  peek: async ({}, use, testInfo) => {
    const shop = await startShop();
    const extension = resolve('build/test');
    const problems: string[] = [];
    try {
      // The empty userDataDir is a fresh, disposable profile per test.
      const context = await chromium.launchPersistentContext('', {
        channel: 'chromium',
        headless: true,
        viewport: { width: 1120, height: 830 },
        reducedMotion: 'reduce',
        args: [
          '--disable-extensions-except=' + extension,
          '--load-extension=' + extension,
          '--disable-background-networking',
          '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
        ],
      });
      try {
        await context.route(/^https?:\/\//, (route) => {
          const url = new URL(route.request().url());
          if (url.origin === shop.origin) return route.continue();
          problems.push('Unexpected network request to ' + url.origin);
          return route.abort();
        });
        const worker =
          context.serviceWorkers().find((w) => w.url().endsWith('/background.js')) ||
          (await context.waitForEvent('serviceworker', {
            predicate: (w) => w.url().endsWith('/background.js'),
            timeout: 7000,
          }));
        const page = context.pages()[0] || (await context.newPage());
        context.on('weberror', (error) => problems.push(error.error().message));
        await use(new Peek(page, worker, shop.origin));
        if (testInfo.status !== testInfo.expectedStatus && !page.isClosed()) {
          await testInfo.attach('page', { body: await page.screenshot(), contentType: 'image/png' });
        }
        expect(problems).toEqual([]);
      } finally {
        await context.close();
      }
    } finally {
      await shop.close();
    }
  },
});
export { expect };
