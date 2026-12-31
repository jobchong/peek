// Refresh the offline product links only. Builds and lookups never need the network.
import { writeFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { sitemaps } from '../src/catalog/sitemaps';

const products: Record<string, Record<string, string>> = {};
for (const [brand, { xml, base, route }] of Object.entries(sitemaps)) {
  const response = await fetch(xml, { signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(brand + ' sitemap returned ' + response.status);
  const { window } = new JSDOM(await response.text(), { contentType: 'text/xml' });
  const paths = new Map<string, string>();
  for (const loc of window.document.querySelectorAll('url > loc')) {
    const url = loc.textContent.trim();
    if (!url.startsWith(base)) continue;
    const match = route.exec(url.slice(base.length));
    if (!match) continue;
    const [, prefix, ref] = match;
    if (paths.has(ref) && paths.get(ref) !== prefix)
      throw new Error(brand + ' has conflicting routes for ' + ref);
    paths.set(ref, prefix);
  }
  window.close();
  if (!paths.size) throw new Error('Missing product links for ' + brand);
  // Store repeated collection paths once, preserving regional SKU suffixes.
  const groups = new Map<string, string[]>();
  for (const [ref, prefix] of paths) {
    if (!groups.has(prefix)) groups.set(prefix, []);
    groups.get(prefix)!.push(ref);
  }
  products[brand] = Object.fromEntries(
    [...groups.keys()].sort().map((prefix) => [prefix, groups.get(prefix)!.sort().join(' ')]),
  );
  console.log(brand, paths.size);
}
await writeFile(
  new URL('../src/catalog/products.json', import.meta.url),
  JSON.stringify(products, null, 2) + '\n',
);
