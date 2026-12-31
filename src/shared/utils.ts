import type { Item, PagePrice, Settings } from './types';
import type { Quote } from '../market';

export const mac = () => /Mac|iPhone|iPad/.test(navigator.platform);
export const altKey = () => (mac() ? 'Option' : 'Alt');
export function norm(value: string): string {
  return value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '');
}
export function brandKey(brand: string): string {
  const key = norm(brand.normalize('NFD').replace(/\p{M}/gu, ''));
  if (key === 'jlc') return 'jaegerlecoultre';
  if (key === 'nomos' || key === 'nomosglashuette') return 'nomosglashutte';
  return key;
}
// Chrono24 may display Q1368420 but link to ref-1368420. Only accept
// this alternative spelling for Jaeger-LeCoultre's seven-digit references.
export function referenceKey(brand: string, ref: string): string {
  const key = norm(ref);
  if (brandKey(brand) === 'jaegerlecoultre') return key.replace(/^(?:jl)?q(?=\d{7}$)/, '');
  if (/^(?:Tudor|Rolex)$/i.test(brand)) return key.replace(/^m(?=\d)/, '');
  return key;
}
export function compact(value: unknown, max = 100): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069\s]+/gu, ' ')
    .trim()
    .slice(0, max)
    .trim();
}
export function safeLink(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > 2048) return;
  try {
    const url = new URL(value);
    if (url.username || url.password || !['https:', 'http:'].includes(url.protocol)) return;
    return url.href;
  } catch {
    return;
  }
}
// A private page's query string or fragment may contain credentials or searches.
export function pageLink(value: unknown): string | undefined {
  const safe = safeLink(value);
  if (!safe) return;
  const url = new URL(safe);
  url.hash = '';
  url.search = '';
  return url.href;
}
export function sitePattern(value: unknown): string | undefined {
  const url = safeLink(value);
  if (!url) return;
  const { protocol, hostname } = new URL(url);
  if (hostname === 'chromewebstore.google.com' || hostname.includes(':')) return;
  return protocol + '//' + hostname + '/*';
}
export function isAutoSite(settings: Settings, url: unknown): boolean {
  const site = sitePattern(url);
  return !!site && (settings.everywhere || settings.sites.includes(site));
}
export function hostname(value?: string): string {
  return value && safeLink(value) ? new URL(value).hostname.replace(/^www\./, '') : 'This page';
}
export function money(amount: number, currency: string): string {
  if (!currency || currency === 'XXX') return amount.toLocaleString('en-US');
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      currencyDisplay: 'code',
      minimumFractionDigits: 0,
      maximumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    })
      .format(amount)
      .replace(/\s+/g, ' ');
  } catch {
    return amount.toLocaleString('en-US');
  }
}
export function formatPrice(price: PagePrice): string {
  return !price.currency || price.currency === 'XXX'
    ? compact(price.raw, 46)
    : money(price.amount, price.currency);
}
export const day = (date = new Date()) => date.toISOString().slice(0, 10);
export function dateLabel(date: string): string {
  const value = new Date(date);
  return Number.isFinite(value.getTime())
    ? value.toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      })
    : 'Undated';
}
export function itemTitle(item: Item): string {
  return item.brand && !norm(item.title).startsWith(norm(item.brand))
    ? item.brand + ' ' + item.title
    : item.title;
}
export function cleanSpecs(input: unknown, limit = 22) {
  const specs: Record<string, string> = Object.create(null);
  if (input && typeof input === 'object' && !Array.isArray(input)) {
    for (const [key, value] of Object.entries(input)) {
      const k = compact(key, 45),
        v = compact(value, 150);
      if (!k || !v || k in Object.prototype) continue;
      specs[k] = v;
      if (Object.keys(specs).length >= limit) break;
    }
  }
  return specs;
}
export function partitionQuotes(quotes: Quote[]) {
  const groups = new Map<string, Quote[]>();
  for (const q of quotes) {
    if (!(q.amount > 0 && Number.isFinite(q.amount) && q.currency && q.currency !== 'XXX')) continue;
    const key = [q.type, q.currency, q.source === 'Saved listing' ? 'saved' : 'market'].join('/');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(q);
  }
  return [...groups.values()]
    .map((rows) => {
      rows.sort((a, b) => b.date.localeCompare(a.date));
      const amounts = rows.map((r) => r.amount).sort((a, b) => a - b);
      const middle = Math.floor(amounts.length / 2);
      const median = amounts.length % 2 ? amounts[middle] : (amounts[middle] + amounts[middle - 1]) / 2;
      return {
        type: rows[0].type,
        currency: rows[0].currency,
        rows,
        median,
        low: amounts[0],
        high: amounts[amounts.length - 1],
        latest: rows[0].date,
      };
    })
    .sort((a, b) => b.latest.localeCompare(a.latest));
}
export function errorMessage(error: unknown) {
  const msg = error instanceof Error ? error.message : 'Please try again.';
  if (/Extension context invalidated|Could not establish connection/i.test(msg))
    return 'Refresh this page to reconnect Peek.';
  if (/fetch|timed? ?out|network|aborted/i.test(msg))
    return 'Couldn’t reach the service. Check your connection and try again.';
  return compact(msg, 220);
}
