import { brandKey, norm, referenceKey } from '../shared/utils';
import { catalogReference, catalogWatch } from './index';
import products from './products.json';
import { sitemaps, type Maker } from './sitemaps';

interface Product {
  brand: Maker;
  ref: string;
  url: string;
}

function buildIndex() {
  const exact = new Map<string, Product>();
  const aliases = new Map<string, Product | null>();
  const configurations = new Map<string, number>();
  function add(ref: string, product: Product) {
    const key = norm(ref);
    // An ambiguous shorthand must never select a variant by insertion order.
    aliases.set(key, aliases.has(key) ? null : product);
  }
  for (const brand of Object.keys(sitemaps) as Maker[]) {
    for (const [prefix, refs] of Object.entries(products[brand])) {
      for (const sku of refs.split(' ')) {
        const ref = sku.toUpperCase();
        const url = sitemaps[brand].base + prefix + sku + (brand === 'Tissot' ? '.html' : '');
        const product = { brand, ref, url };
        exact.set(norm(ref), product);
        if (brand === 'Jaeger-LeCoultre') {
          add('JL' + ref, product);
          if (/^Q\d{7}$/.test(ref)) add(ref.slice(1), product);
        }
        if (brand === 'Rolex' || brand === 'Tudor') {
          add(ref.slice(1), product);
          const base = brandKey(brand) + ':' + referenceKey(brand, ref.split('-')[0]);
          configurations.set(base, (configurations.get(base) ?? 0) + 1);
        }
        if (brand === 'Grand Seiko') add(ref.slice(0, -1), product);
        if (brand === 'Seiko' && /[JK]\d$/.test(ref)) add(ref.slice(0, -2), product);
      }
    }
  }
  return { exact, aliases, configurations };
}

let index: ReturnType<typeof buildIndex> | undefined;

// A published base number can cover multiple dials or bracelets. In that
// case the catalog's example configuration is not enough to price a listing.
export function needsVariant(brand?: string, ref?: string) {
  if (!ref || !brand || !/^(Rolex|Tudor)$/i.test(brand)) return false;
  index ??= buildIndex();
  const key = brandKey(brand) + ':' + referenceKey(brand, ref);
  return (index.configurations.get(key) ?? 0) > 1;
}

// The reference only selects an existing URL. It never becomes part of a
// network request or an interpolated path on a manufacturer's website.
export function manufacturerProduct(ref?: string, brand?: string): Product | undefined {
  if (!ref || ref.length > 48) return;
  ref = ref.normalize('NFKC').trim();
  if (!/^(?=.*\d)[a-z\d]+(?:[ ./‐‑‒–—−_-][a-z\d]+)*$/i.test(ref)) return;
  index ??= buildIndex();
  const key = norm(ref);
  const product = index.exact.get(key) ?? index.aliases.get(key);
  if (product && (!brand || brandKey(brand) === brandKey(product.brand))) return product;
}

// The lookup field accepts either a bare reference or a brand followed by
// the reference. A conflicting brand must not be discarded as filler text.
export function lookupReference(query: string, maker?: string) {
  const words = query.trim().split(/\s+/);
  for (let i = 0; i < Math.min(words.length, 4); i++) {
    const brand = i ? words.slice(0, i).join(' ') : maker;
    const ref = words.slice(i).join(' ');
    const watch = brand ? catalogWatch(brand, ref) : catalogReference(ref);
    if (needsVariant(brand || watch?.brand, ref)) return { ref, needsVariant: true };
    if (watch) return { ref, watch };
    const product = manufacturerProduct(ref, brand);
    if (product) return { ref, product };
    if (maker) break;
  }
}
