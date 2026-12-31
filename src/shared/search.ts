import { referenceKey } from './utils';

// Remove seller boilerplate while keeping references, sizes and complications.
export function watchQuery(query: string) {
  return query
    .normalize('NFKC')
    .replace(/[‐‑‒–—−]/g, '-')
    .replace(/\s+/g, ' ')
    .replace(
      /\b(?:(?:full|complete)[ -]?set|(?:with )?(?:original )?box *(?:&|and|\/) *papers|pre[ -]?owned|unworn|brand new)\b/gi,
      ' ',
    )
    .replace(/\bJLC\b/gi, 'Jaeger-LeCoultre')
    .replace(/\b(?:BB[ -]?58|Black Bay Fifty[ -]?Eight)\b/gi, 'Black Bay 58')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,|·()\/-]+|[\s,|·()\/-]+$/g, '');
}

// A deliberate name retry should not require the same missing reference
// again. Seller titles can spell it differently from a data sheet.
export function withoutReference(name: string, brand = '', ref = '') {
  if (!ref) return name;
  const key = referenceKey(brand, ref);
  const words = name.split(/\s+/).filter((word) => !/^ref(?:erence)?[.:]?$/i.test(word));
  for (let i = 0; i < words.length; i++) {
    let code = '';
    for (let j = i; j < Math.min(i + 9, words.length); j++) {
      code += words[j];
      if (referenceKey(brand, code) !== key) continue;
      words.splice(i, j - i + 1);
      i--;
      break;
    }
  }
  return watchQuery(words.join(' '));
}

// A single insertion, omission, substitution or adjacent transposition.
// A one-character difference in a reference can mean a different watch.
export function nearWord(a: string, b: string): boolean {
  if (a.length < 4 || b.length < 4 || Math.abs(a.length - b.length) > 1) return false;
  if (!/^\p{L}+$/u.test(a) || !/^\p{L}+$/u.test(b)) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length !== b.length)
    return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
  return (
    a.slice(i + 1) === b.slice(i + 1) ||
    (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2))
  );
}

function fold(value: string) {
  return value.normalize('NFKD').toLowerCase().replace(/\p{M}/gu, '');
}

const key = (value: string) => fold(value).replace(/[^\p{L}\p{N}]/gu, '');

/** Rank suggestions only. Never use a search score to identify a page or attach prices. */
export function searchScore(query: string) {
  const terms = fold(query)
    .split(/\s+/)
    .flatMap((part) => (/\d/.test(part) ? [key(part)] : (part.match(/\p{L}+/gu) ?? [])));
  const phrase = terms.join('');
  return (label: string, reference = '') => {
    if (!phrase) return 0;
    const ref = key(reference);
    if (ref === phrase) return 100;
    const words: string[] = fold(label).match(/[\p{L}\p{N}]+/gu) ?? [];
    const name = words.join('');
    if (name === phrase) return 90;
    let score = 0;
    for (const term of terms) {
      if (term === ref || words.includes(term)) score += 4;
      else if (ref.startsWith(term) || words.some((word) => word.startsWith(term))) score += 3;
      else if (ref.includes(term) || name.includes(term)) score += 2;
      else if (words.some((word) => nearWord(term, word))) score++;
      else return 0;
    }
    return score / terms.length + Number(name.includes(phrase));
  };
}

export function ranked<T>(items: T[], score: (item: T) => number) {
  return items
    .map((item) => ({ item, score: score(item) }))
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((row) => row.item);
}
