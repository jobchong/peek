import { clean } from './dom';

export interface Price {
  amount: number;
  /** An ISO 4217 code, or an empty string if the page only gives a symbol like $. */
  currency: string;
  raw: string;
}

const SYMBOLS = new Map([
  ['$', ''],
  ['¥', ''],
  ['£', 'GBP'],
  ['€', 'EUR'],
  ['₹', 'INR'],
  ['₩', 'KRW'],
  ['฿', 'THB'],
  ['₱', 'PHP'],
  ['₫', 'VND'],
  ['US$', 'USD'],
  ['S$', 'SGD'],
  ['SG$', 'SGD'],
  ['HK$', 'HKD'],
  ['AU$', 'AUD'],
  ['A$', 'AUD'],
  ['CA$', 'CAD'],
  ['C$', 'CAD'],
  ['NZ$', 'NZD'],
  ['NT$', 'TWD'],
  ['R$', 'BRL'],
  ['RM', 'MYR'],
  ['CN¥', 'CNY'],
  ['JP¥', 'JPY'],
]);
const CODES = new Set(Intl.supportedValuesOf('currency'));
const codes = '(?:' + [...CODES].join('|') + ')';
const currency =
  '(?:' + codes + '|' + [...SYMBOLS.keys()].map((c) => c.replace('$', '\\$')).join('|') + ')';
const number = String.raw`\d+(?:[.,'’]\d+| \d{3}(?!\d))*`;
const priced = new RegExp(
  String.raw`(?<![a-zA-Z])(${currency})\s*\$?\s*(${number})(?:\s*(${codes})\b)?|(${number})\s*(${currency})(?![a-zA-Z]|\s*\d)`,
);

function code(token: string | undefined): string {
  const upper = token?.toUpperCase() ?? '';
  return SYMBOLS.get(upper) ?? (CODES.has(upper) ? upper : '');
}

// A comma or dot followed by exactly three digits is usually a grouping
// separator. Other lengths are interpreted as decimals (including 1 499,50).
function amount(raw: string): number {
  let s = raw.replace(/['’\s]/g, '');
  const sep = Math.max(s.lastIndexOf(','), s.lastIndexOf('.'));
  if (sep >= 0 && s.length - sep !== 4) {
    s = s.slice(0, sep).replace(/[.,]/g, '') + '.' + s.slice(sep + 1);
  } else s = s.replace(/[.,]/g, '');
  return Number(s);
}

export function parsePrice(
  raw: string | number | null | undefined,
  currencyHint?: string,
  structured = false,
): Price | undefined {
  if (raw == null) return;
  const text = clean(String(raw), 250);
  const match = text.match(priced);
  let value: number;
  let iso = code(currencyHint);
  let label = text;
  if (match) {
    const [, prefix, a, suffix, b, postfix] = match;
    const before = text.slice(0, match.index);
    const after = text.slice((match.index ?? 0) + match[0].length);
    if (
      /\b(?:from|starting at|save|up to|was|per month|installments? of)\s*$/i.test(before) ||
      /^\s*(?:[-–—]|to\s+\d|\/\s*(?:mo|month|wk|yr)|per month)/i.test(after) ||
      priced.test(after)
    )
      return;
    value = amount(a || b);
    iso = code(prefix || postfix) || code(suffix) || iso;
    if ((prefix || postfix) === '¥' && !['JPY', 'CNY'].includes(iso)) iso = '';
    if (
      (prefix || postfix) === '$' &&
      iso &&
      !/^(?:USD|CAD|SGD|HKD|AUD|NZD|MXN|TWD|BND|XCD|FJD|JMD|BSD|BBD)$/.test(iso)
    )
      iso = '';
    label = match[0].trim();
  } else if (structured && /^\d[\d,.'’ ]*$/.test(text)) {
    value = typeof raw === 'number' ? raw : amount(text);
  } else return;

  if (value <= 0 || !Number.isFinite(value) || value > 1e12) return;
  return { amount: value, currency: iso, raw: label };
}
