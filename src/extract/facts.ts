import { clean, field, read, PRIVATE } from './dom';

export type Facts = Record<string, string>;

// Also set display order. Important measurements are often buried deep in
// the page, after dozens of boilerplate rows about packaging or warranties.
const labels: [string, RegExp][] = [
  ['Diameter', /^(?:case )?diamet(?:er|re)$/i],
  ['Thickness', /^(?:case )?(?:thickness|height of case)$/i],
  ['Lug to lug', /^(?:case )?lug[- ]to[- ]lug(?: distance| length)?$/i],
  ['Case width', /^case width$/i],
  ['Case length', /^case length$/i],
  ['Movement', /^(?:type of )?movement(?: type)?$/i],
  ['Caliber', /^calib(?:er|re)(?: no\.?| number)?$/i],
  ['Water resistance', /^(?:case )?water[- ]?(?:resistance|resistant|proof|proofness)$/i],
  ['Power reserve', /^power reserve(?: time)?$/i],
  ['Lug width', /^(?:distance between lugs|(?:case )?lug width|band width)$/i],
  ['Case material', /^(?:case material|exterior)$/i],
  ['Crystal', /^(?:crystal|glass(?: material)?)$/i],
  ['Color', /^colou?r$/i],
  ['Dimensions', /^(?:(?:case|product|item) )?(?:dimensions|size of case|case size)$/i],
  ['Weight', /^(?:product |item |total |net )?weight$/i],
  ['Width', /^width$/i],
  ['Height', /^height$/i],
  ['Depth', /^depth$/i],
  ['Reference', /^(?:ref(?:erence)?|model)(?:(?: no\.?)| number)?[.#]?$/i],
  ['Material', /^materials?$/i],
  ['Dial', /^dial(?: colou?r)?$/i],
  ['Size', /^size$/i],
  ['Condition', /^(?:item )?condition$/i],
  ['Year', /^(?:(?:model|production|release) year|year(?: of (?:manufacture|production))?)$/i],
  ['Sensor', /^(?:image )?sensor(?: type)?$/i],
  ['Resolution', /^(?:display |image )?resolution$/i],
  ['Battery life', /^battery life$/i],
  ['Storage', /^(?:storage|capacity|storage capacity)$/i],
  ['Processor', /^(?:processor|cpu)$/i],
  ['Display', /^(?:display|screen size)$/i],
  ['Memory', /^(?:memory|ram)$/i],
  ['Manufacturer', /^(?:manufacturer|brand)$/i],
  ['Author', /^author$/i],
  ['Published', /^(publication date|date published|published)$/i],
  ['Country', /^country(?: of origin)?$/i],
];
const ordinal = new Map(labels.map(([key], i) => [key, i]));
const privateKey =
  /^(?:__proto__|constructor|prototype)$|password|account|address|email|phone number|payment|shipping|user ?name|credit card|billing|token|secret|session/i;

export function addFact(facts: Facts, label: string, raw: string, allowCustom = false) {
  let key = clean(label, 55)
    .replace(/[：:]$/, '')
    .trim();
  let value = clean(raw, 150);
  if (
    !key ||
    !value ||
    key.length > 42 ||
    value.length > 125 ||
    key === value ||
    privateKey.test(key) ||
    /@\S+\.|https?:\/\/|^[-–—]+$/.test(value)
  )
    return;
  const units = key.match(/\s*\((mm|cm|in|kg|g|oz|h|m)\)$/i);
  if (units) {
    key = key.slice(0, units.index).trim();
    if (/^[\d.,]+$/.test(value)) value += ' ' + units[1].toLowerCase();
  }

  const labelName = labels.find(([, pattern]) => pattern.test(key))?.[0];
  if (!labelName && !allowCustom) return;
  key = labelName || key;

  // Some manufacturers put three different measurements into one cell.
  if (key === 'Dimensions') {
    const sizes = [
      ...value.matchAll(/(diameter|lug[- ]to[- ]lug|thickness)\s*:?\s*([\d.,]+)\s*(mm|cm|in)\b/gi),
    ];
    if (sizes.length) {
      for (const [, k, size, unit] of sizes) addFact(facts, k, size + ' ' + unit);
      return;
    }
  }
  if (key === 'Caliber') value = value.replace(/\s+(?:instructions|manual)$/i, '');
  if (!Object.hasOwn(facts, key)) facts[key] = value;
}

export function ordered(facts: Facts): Facts {
  const entries = Object.entries(facts);
  entries.sort(([a], [b]) => (ordinal.get(a) ?? 99) - (ordinal.get(b) ?? 99));
  return Object.fromEntries(entries.slice(0, 14));
}

export function readSpecs(root: Element, exclude: string): Facts {
  const facts: Facts = {};
  const rows = root.querySelectorAll(
    'tr, dt, [role="row"], [itemprop~="additionalProperty"], :scope > ul > li, .features li, [class*="spec" i] li, [class*="spec" i] .row, [class*="details" i].row, .spec, .spec-row, .specification, .attribute-row',
  );
  for (const row of [...rows].slice(0, 150)) {
    const parentCard = row.closest(exclude);
    if (parentCard && root !== parentCard && root.contains(parentCard)) continue;
    if (row.closest(PRIVATE + ', [hidden], script, nav, footer, [inert]')) continue;
    const specRegion = !!row.closest(
      '[class*="spec" i], [id*="spec" i], [itemprop~="additionalProperty"]',
    );
    const children = row.children;
    if (row.matches('[itemprop~="additionalProperty"]')) {
      addFact(
        facts,
        field(row.querySelector('[itemprop~="name"]')),
        field(row.querySelector('[itemprop~="value"]')),
        true,
      );
    } else if (row.localName === 'dt' && row.nextElementSibling?.localName === 'dd') {
      addFact(facts, read(row), read(row.nextElementSibling), specRegion);
    } else if (children.length === 2 && !row.querySelector('tr, dt, input')) {
      addFact(facts, read(children[0]), read(children[1]), specRegion);
    }
    const text = row.getAttribute('aria-label') || (row.localName === 'li' ? read(row) : '');
    const pair = clean(text).match(/^(.{1,38}?)(?:\s*[:：]\s*|(?<=\))\s+)(.+)$/);
    if (pair) addFact(facts, pair[1], pair[2], specRegion);
    else if (text && !read(row)) {
      // Some rows expose just one aria-label for two aria-hidden columns.
      const words = clean(text).split(' ');
      for (let n = Math.min(5, words.length - 1); n > 0; n--) {
        const prefix = words.slice(0, n).join(' ');
        if (!labels.some(([, pattern]) => pattern.test(prefix))) continue;
        addFact(facts, prefix, words.slice(n).join(' '));
        break;
      }
    }
  }
  return facts;
}
