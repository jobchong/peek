import type { Topic } from '../shared/types';
import { compact } from '../shared/utils';

const invalidSearch = 'Use a short name or phrase.';
const headers = { 'Api-User-Agent': 'Peek/0.1 (https://github.com/jobchong/peek)' };

async function query(domain: 'en.wikipedia.org' | 'www.wikidata.org', params: Record<string, string>) {
  const url =
    'https://' +
    domain +
    '/w/api.php?' +
    new URLSearchParams({ origin: '*', format: 'json', formatversion: '2', ...params });
  const response = await fetch(url, {
    headers,
    signal: AbortSignal.timeout(10000),
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    redirect: 'error',
  });
  if (!response.ok) throw new Error('Wikimedia is unavailable. Try again later.');
  const data = await response.json();
  if (data.error) throw new Error('Wikimedia search is busy. Try again later.');
  return data;
}

interface PageResult {
  title: string;
  pageid: number;
  index: number;
  extract?: string;
  description?: string;
  pageprops?: { wikibase_item?: string; disambiguation?: string };
}
export async function topics(input: string): Promise<Topic[]> {
  const phrase = compact(input, 110);
  if (!phrase || /https?:\/\/|[\w.+-]+@[\w.-]+\.\w+/.test(phrase)) throw new Error(invalidSearch);
  const base = {
    action: 'query',
    prop: 'extracts|pageprops|description',
    ppprop: 'wikibase_item|disambiguation',
    exintro: '1',
    explaintext: '1',
    exlimit: '5',
    exchars: '365',
    redirects: '1',
  };
  let data;
  try {
    data = await query('en.wikipedia.org', {
      ...base,
      generator: 'search',
      gsrsearch: phrase,
      gsrlimit: '5',
    });
  } catch {
    data = await query('en.wikipedia.org', {
      ...base,
      generator: 'prefixsearch',
      gpssearch: phrase,
      gpslimit: '5',
    });
  }
  const pages: PageResult[] = data?.query?.pages || [];
  return pages
    .filter((p) => p?.title && p.pageprops?.disambiguation === undefined)
    .sort((a, b) => a.index - b.index)
    .slice(0, 5)
    .map((p) => ({
      title: compact(p.title, 150),
      id: String(p.pageid),
      url: 'https://en.wikipedia.org/wiki/' + encodeURIComponent(p.title.replaceAll(' ', '_')),
      summary: compact(p.extract, 400),
      description: compact(p.description, 150),
      wikidata: /^Q\d+$/.test(p.pageprops?.wikibase_item || '') ? p.pageprops?.wikibase_item : undefined,
    }));
}

const properties: Record<string, string> = {
  P569: 'Born',
  P19: 'Birthplace',
  P106: 'Occupation',
  P50: 'Author',
  P57: 'Director',
  P161: 'Cast',
  P136: 'Genre',
  P577: 'Published',
  P2047: 'Duration',
  P84: 'Architect',
  P149: 'Style',
  P2048: 'Height',
  P131: 'Located in',
  P17: 'Country',
  P571: 'Established',
  P170: 'Creator',
  P186: 'Material',
  P176: 'Manufacturer',
  P495: 'Origin',
  P127: 'Owner',
  P178: 'Developer',
  P527: 'Features',
  P31: 'Type',
};
interface Value {
  id?: string;
  amount?: string;
  unit?: string;
  time?: string;
  precision?: number;
}
interface Claim {
  rank: string;
  mainsnak?: { datavalue?: { value?: Value } };
}
export function selectedFacts(claims: Record<string, Claim[]>) {
  const selected: { key: string; values: Value[] }[] = [];
  const ids = new Set<string>();
  for (const [prop, key] of Object.entries(properties)) {
    let rows = claims[prop]?.filter((r) => r.rank !== 'deprecated') ?? [];
    if (rows.some((r) => r.rank === 'preferred')) rows = rows.filter((r) => r.rank === 'preferred');
    const list: Value[] = [];
    for (const row of rows.slice(0, 4)) {
      const v = row.mainsnak?.datavalue?.value;
      if (!v || typeof v !== 'object') continue;
      if (v.id && /^Q\d+$/.test(v.id)) {
        ids.add(v.id);
        list.push(v);
      } else if (v.time && /^\+\d{4}-/.test(v.time) && (v.precision ?? 0) >= 9) {
        list.push(v);
      } else if (v.amount && v.unit && Number.isFinite(Number(v.amount))) {
        const unit = v.unit.split('/').pop();
        if (unit && /^Q\d+$/.test(unit)) {
          ids.add(unit);
          list.push({ ...v, unit });
        }
      }
      if (
        list.length === (['Occupation', 'Cast', 'Features', 'Material', 'Genre'].includes(key) ? 3 : 1)
      )
        break;
    }
    if (list.length) selected.push({ key, values: list });
    if (selected.length >= 8) break;
  }
  return { selected, ids: [...ids] };
}
export async function topicFacts(id: string) {
  if (!/^Q\d{1,12}$/.test(id)) throw new Error(invalidSearch);
  const data = await query('www.wikidata.org', { action: 'wbgetentities', ids: id, props: 'claims' });
  const { selected, ids } = selectedFacts(data.entities?.[id]?.claims || {});
  const names = ids.length
    ? (
        await query('www.wikidata.org', {
          action: 'wbgetentities',
          ids: ids.join('|'),
          languages: 'en',
          props: 'labels',
        })
      ).entities
    : {};
  const label = (value: string) => compact(names[value]?.labels?.en?.value, 62);
  const facts: Record<string, string> = {};
  for (const { key, values } of selected) {
    const strings = values
      .map((v) => {
        if (v.id) return label(v.id);
        if (v.time) return v.time.slice(1, (v.precision ?? 9) >= 11 ? 11 : v.precision === 10 ? 8 : 5);
        if (v.amount && v.unit && label(v.unit)) {
          const units: Record<string, string> = {
            metre: 'm',
            kilometre: 'km',
            millimetre: 'mm',
            centimetre: 'cm',
            foot: 'ft',
            inch: 'in',
            minute: 'min',
            second: 's',
            hour: 'h',
            kilogram: 'kg',
            gram: 'g',
          };
          const unit = label(v.unit);
          return (
            Number(v.amount).toLocaleString('en-US') +
            ' ' +
            (Object.hasOwn(units, unit) ? units[unit] : unit)
          );
        }
        return '';
      })
      .filter(Boolean);
    if (strings.length) facts[key] = strings.join(', ');
  }
  return facts;
}
