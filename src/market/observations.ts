import { rolexVariants } from '../catalog/rolex';
import type { Quote } from './index';
import { retailPrices } from './retail';

// A small, hand-checked selection of public results. Each entry links to its
// individual lot. These are examples only, never a price index or valuation.
// Preserve the source currency and distinguish hammer from all-in results.
function bezel(
  ref: string,
  date: string,
  amount: number,
  lot: string,
  condition: 'Pre-owned' | 'Unworn',
  details?: string,
): Quote {
  return {
    ref,
    date,
    amount,
    type: 'sale',
    currency: 'USD',
    source: 'Bezel via The Watch Info',
    url: 'https://thewatchinfo.com/lot/' + lot,
    note: [details, condition, 'reported winning bid before fees'].filter(Boolean).join(' · '),
  };
}

function firstState(ref: string, date: string, amount: number, lot: string, details?: string): Quote {
  return {
    ref,
    date,
    amount,
    type: 'sale',
    currency: 'AUD',
    source: 'First State Auctions',
    url: 'https://www.firststateauctions.com.au/s/past-sales/' + lot,
    note: [details, 'Winning bid before buyer’s premium'].filter(Boolean).join(' · '),
  };
}

function christies(
  ref: string,
  date: string,
  amount: number,
  currency: 'USD' | 'CHF' | 'HKD',
  lot: string,
  details?: string,
): Quote {
  return {
    ref,
    date,
    amount,
    type: 'sale',
    currency,
    source: 'Christie’s',
    url: /^\d+$/.test(lot)
      ? 'https://www.christies.com/en/lot/lot-' + lot
      : 'https://onlineonly.christies.com/s/' + lot,
    note: [details, 'Includes buyer’s premium'].filter(Boolean).join(' · '),
  };
}

function phillips(
  ref: string,
  date: string,
  amount: number,
  currency: 'USD' | 'HKD',
  lot: string,
): Quote {
  return {
    ref,
    date,
    amount,
    type: 'sale',
    currency,
    source: 'Phillips',
    url: 'https://www.phillips.com/detail/' + lot,
    note: 'Includes buyer’s premium',
  };
}

function heritage(ref: string, date: string, amount: number, lot: string): Quote {
  return {
    ref,
    date,
    amount,
    type: 'sale',
    currency: 'USD',
    source: 'Heritage Auctions',
    url: 'https://jewelry.ha.com/itm/timepieces/wristwatch/' + lot,
    note: 'Includes buyer’s premium',
  };
}

const sales: Quote[] = [
  bezel(
    'M79030N-0001',
    '2026-08-24',
    4300,
    'tudor-black-bay-fifty-eight-m79030n-0001-221041',
    'Pre-owned',
    '2026 watch with box and papers',
  ),
  bezel(
    'M79030N-0001',
    '2026-04-19',
    4000,
    'tudor-black-bay-fifty-eight-m79030n-0001-237471',
    'Pre-owned',
    '2022 watch with box and papers',
  ),
  bezel(
    'M79030N-0001',
    '2026-04-05',
    3450,
    'tudor-black-bay-fifty-eight-m79030n-0001-239019',
    'Pre-owned',
    '2021 watch with box and papers',
  ),
  bezel('M79030B-0001', '2026-11-23', 3350, 'tudor-black-bay-m79030b-0001-258669', 'Pre-owned'),
  bezel('M79030B-0001', '2026-11-02', 3550, 'tudor-black-bay-m79030b-0001-213709', 'Pre-owned'),
  bezel('M79030B-0001', '2026-10-12', 3850, 'tudor-black-bay-m79030b-0001-216007', 'Pre-owned'),
  bezel('M79000N-0001', '2026-07-13', 4100, 'tudor-black-bay-m79000n-0001-226120', 'Unworn'),
  bezel('M25407N-0001', '2026-11-26', 4900, 'tudor-pelagos-m25407n-0001-260533', 'Unworn'),
  bezel('M25407N-0001', '2026-11-08', 4100, 'tudor-pelagos-m25407n-0001-213009', 'Pre-owned'),
  bezel('M25407N-0001', '2026-10-17', 3977, 'tudor-pelagos-m25407n-0001-215500', 'Pre-owned'),
  bezel('M25600TN-0001', '2026-11-11', 4600, 'tudor-pelagos-m25600tn-0001-212657', 'Unworn'),
  bezel('M25600TN-0001', '2026-10-14', 3800, 'tudor-pelagos-m25600tn-0001-215810', 'Pre-owned'),
  bezel('M25600TN-0001', '2026-08-21', 5013, 'tudor-pelagos-m25600tn-0001-221323', 'Unworn'),
  bezel('M79470-0001', '2026-08-10', 3100, 'tudor-black-bay-pro-m79470-0001-222404', 'Pre-owned'),
  bezel('M79470-0001', '2026-07-24', 3700, 'tudor-black-bay-pro-m79470-0001-224544', 'Pre-owned'),
  bezel('M79470-0001', '2026-07-06', 3400, 'tudor-black-bay-pro-m79470-0001-226983', 'Pre-owned'),

  bezel(
    '310.30.42.50.01.002',
    '2026-12-21',
    6300,
    'omega-speedmaster-moonwatch-professional-310-30-42-50-01-002-266172',
    'Pre-owned',
  ),
  bezel(
    '310.30.42.50.01.002',
    '2026-12-19',
    7470,
    'omega-speedmaster-moonwatch-professional-310-30-42-50-01-002-264443',
    'Unworn',
  ),
  bezel(
    '310.30.42.50.01.002',
    '2026-11-30',
    7880,
    'omega-speedmaster-moonwatch-professional-310-30-42-50-01-002-262351',
    'Unworn',
  ),
  bezel(
    '310.30.42.50.01.001',
    '2026-11-05',
    6460,
    'omega-speedmaster-moonwatch-professional-310-30-42-50-01-001-213359',
    'Unworn',
  ),
  heritage(
    '310.30.42.50.01.001',
    '2026-08-24',
    6562.5,
    'omega-speedmaster-professional-moonwatch-black-dial-ref-31030425001001/a/21194-13020.s',
  ),
  bezel(
    '210.30.42.20.01.001',
    '2026-08-02',
    4800,
    'omega-seamaster-diver-300m-210-30-42-20-01-001-223248',
    'Pre-owned',
  ),

  bezel(
    '311.30.42.30.01.005',
    '2026-11-22',
    4700,
    'omega-speedmaster-moonwatch-professional-311-30-42-30-01-005-258775',
    'Pre-owned',
  ),

  bezel('124060', '2026-11-27', 13118, 'rolex-submariner-124060-0001-260347', 'Pre-owned'),
  {
    ref: '124060',
    date: '2026-11-25',
    amount: 7700,
    type: 'sale',
    currency: 'GBP',
    source: 'Gardiner Houlgate',
    url: 'https://www.watch-auctions.co.uk/sale/87/67',
    note: 'Lot 67 · 2020 watch with guarantee card',
  },
  bezel('124060', '2026-11-14', 13000, 'rolex-submariner-124060-0001-212256', 'Pre-owned'),
  bezel('124060', '2026-11-06', 13333, 'rolex-submariner-124060-0001-213263', 'Unworn'),
  bezel('126610LN', '2026-12-12', 13800, 'rolex-submariner-date-126610ln-0001-263341', 'Unworn'),
  christies(
    '126610LN',
    '2026-12-11',
    12160,
    'USD',
    'watches-online/rolex-desirable-stainless-steel-submariner-date-ref-126610ln-241/334780',
  ),
  bezel(
    '126610LV',
    '2026-12-12',
    12550,
    'rolex-submariner-date-126610lv-0002-263261',
    'Pre-owned',
    '126610LV-0002',
  ),
  firstState('124270', '2026-12-13', 9800, 'rolex-oyster-perpetual-explorer-watch-124270/167225'),
  firstState('226570', '2026-12-06', 14000, 'rolex-explorer-ii-mens-watch-226570/166555', 'White dial'),
  firstState('226570', '2026-11-08', 13750, 'rolex-explorer-ii-mens-watch-226570/164366', 'White dial'),
  firstState(
    '114060',
    '2026-12-06',
    14500,
    'rolex-oyster-perpetual-submariner-mens-watch-114060/166532',
  ),
  firstState(
    '114060',
    '2026-10-04',
    16000,
    'rolex-oyster-perpetual-submariner-mens-watch-114060/159566',
  ),
  firstState('116610LN', '2026-02-22', 16250, 'rolex-submariner-date-mens-watch-116610ln/146199'),
  firstState('116610LV', '2026-11-29', 21000, 'rolex-submariner-date-hulk-mens-watch-116610lv/166059'),
  firstState('116610LV', '2026-05-17', 26500, 'rolex-submariner-date-hulk-watch-116610lv/151139'),
  firstState('14060M', '2026-03-22', 11750, 'rolex-submariner-mens-watch-14060m/147542'),
  firstState('16610', '2026-12-13', 10750, 'rolex-submariner-date-mens-watch-16610/167303'),
  firstState('16610', '2026-03-29', 14250, 'rolex-submariner-date-mens-watch-16610/148106'),
  firstState(
    '124300',
    '2026-12-06',
    11500,
    'rolex-oyster-perpetual-mens-watch-124300/166458',
    'Silver dial',
  ),
  firstState('114270', '2026-11-08', 8200, 'rolex-oyster-perpetual-explorer-i-mens-watch-114270/164154'),
  heritage(
    '214270',
    '2026-09-16',
    6000,
    'rolex-oyster-perpetual-explorer-38-mm-ref-214270/a/5583-54170.s',
  ),
  christies(
    '116500LN',
    '2026-04-14',
    241300,
    'HKD',
    'watches-online-hong-kong-edit/rolex-daytona-ref-116500ln-188/293898',
    'White dial',
  ),
  bezel(
    '126710BLRO',
    '2026-12-03',
    26000,
    'rolex-gmt-master-ii-126710blro-0002-261991',
    'Unworn',
    '126710BLRO-0002',
  ),
  bezel('126334', '2026-12-17', 17750, 'rolex-datejust-126334-0028-264799', 'Unworn', '126334-0028'),
  bezel('126334', '2026-12-13', 17850, 'rolex-datejust-126334-0028-263192', 'Unworn', '126334-0028'),
  bezel('126200', '2026-12-01', 10500, 'rolex-datejust-126200-0024-262299', 'Pre-owned', '126200-0024'),
  christies(
    '126710BLNR',
    '2026-10-22',
    14080,
    'CHF',
    'watches-online-geneva-edit/rolex-stainless-steel-gmt-master-ii-ref-126710blnr-554/328440',
  ),
  firstState(
    '126720VTNR',
    '2026-12-13',
    21000,
    'rolex-gmt-master-ii-sprite-watch-126720vtnr/167071',
    'Oyster bracelet',
  ),
  christies(
    '126720VTNR',
    '2026-10-22',
    15360,
    'CHF',
    'watches-online-geneva-edit/rolex-left-handed-stainless-steel-gmt-master-ii-ref-126720vtnr-550/328434',
  ),

  bezel('SBGA211', '2026-12-03', 5400, 'grand-seiko-spring-drive-sbga211-262017', 'Pre-owned'),
  {
    ref: 'SKX007',
    date: '2026-05-02',
    amount: 3700,
    type: 'sale',
    currency: 'SEK',
    source: 'Kaplans Auktioner',
    url: 'https://www.kaplans.se/en/auktioner/4695/vara/2066240',
    note: 'Lot 154 · hammer price before fees',
  },
  {
    ref: 'SKX009',
    date: '2026-02-28',
    amount: 2800,
    type: 'sale',
    currency: 'SEK',
    source: 'Kaplans Auktioner',
    url: 'https://www.kaplans.se/en/auktioner/4669/vara/2061162',
    note: 'Lot 91 · hammer price before fees',
  },
  bezel(
    '15510ST.OO.1320ST.10',
    '2026-07-03',
    49698,
    'audemars-piguet-royal-oak-15510st-oo-1320st-10-227414',
    'Pre-owned',
  ),
  christies('5168G-010', '2026-05-28', 698500, 'HKD', '6583912'),
  christies('5712/1R-001', '2026-11-09', 217600, 'CHF', '6612125'),
  phillips('5711/1A-010', '2026-05-30', 952500, 'HKD', 'patek-philippe/232322'),
  phillips('5811/1G-001', '2026-12-05', 177800, 'USD', 'patek-philippe/233537'),
  phillips('6119R-001', '2026-10-01', 33020, 'USD', 'patek-philippe/233497'),
  bezel('5167A-001', '2026-11-16', 70125, 'patek-philippe-aquanaut-5167a-001-211962', 'Pre-owned'),
  heritage(
    'WSSA0018',
    '2026-06-15',
    5500,
    'cartier-santos-stainless-steel-white-dial-ref-wssa0018/a/5592-54159.s',
  ),
];

const prices = [...sales, ...retailPrices].sort((a, b) => b.date.localeCompare(a.date));

// WatchCharts Marketplace links verified against each model's displayed
// reference. These are external listings, never observations or valuations.
const watchChartsIds = new Map([
  ['Q1368420', 6663],
  ['Q1362520', 6661],
  ['Q1368430', 35898],
  ['Q1368480', 35899],
  ['Q1248420', 35900],
  ['Q1368471', 35901],
  ['Q1362510', 35903],
  ['Q1362580', 46348],
  ['Q1362503', 46353],
  ['Q1248421', 56510],
  ['Q1362512', 57401],
]);

export function watchChartsListings(ref: string) {
  const id = watchChartsIds.get(ref);
  if (id) return 'https://marketplace.watchcharts.com/listings/watch_model/' + id;
}

// Links only. The history pages contain their own current estimates, as
// distinct from the individually sourced auction examples above.
const guides = new Map<string, string>([
  ['M79030N-0001', 'tudor-black-bay-58-m79030n-0001'],
  ['M79030B-0001', 'tudor-black-bay-58-m79030b-0001'],
  ['M79000N-0001', 'tudor-black-bay-54-m79000n-0001'],
  ['M25407N-0001', 'tudor-pelagos-39-m25407n-0001'],
  ['M79470-0001', 'tudor-black-bay-pro-m79470-0001'],
  ['M79950-0001', 'tudor-ranger-m79950-0001'],
  ['M79830RB-0001', 'tudor-black-bay-gmt-m79830rb-0001'],
  ['310.30.42.50.01.002', 'omega-speedmaster-moonwatch-professional-310-30-42-50-01-002'],
  ['310.30.42.50.01.001', 'omega-speedmaster-moonwatch-professional-310-30-42-50-01-001'],
  ['210.30.42.20.01.001', 'omega-seamaster-diver-300m-210-30-42-20-01-001'],
  ['210.30.42.20.03.001', 'omega-seamaster-diver-300m-210-30-42-20-03-001'],
  ['210.30.42.20.10.001', 'omega-seamaster-diver-300m-210-30-42-20-10-001'],
  ['124060', 'rolex-submariner-124060'],
  ['126610LN', 'rolex-submariner-date-126610ln'],
  ['126610LV', 'rolex-submariner-date-126610lv'],
  ['124270', 'rolex-explorer-124270'],
  ['114270', 'rolex-explorer-36-114270'],
  ['226570', 'rolex-explorer-ii-226570'],
  ['126710BLNR', 'rolex-gmt-master-ii-126710blnr'],
  ['126710BLRO', 'rolex-gmt-master-ii-126710blro'],
  ['126720VTNR', 'rolex-gmt-master-ii-126720vtnr'],
  ['126500LN', 'rolex-cosmograph-daytona-126500ln'],
  ['126200', 'rolex-datejust-36-126200'],
  ['126334', 'rolex-datejust-41-126334'],
  ['SBGA211', 'grand-seiko-snowflake-sbga211'],
  ['SBGA413', 'grand-seiko-heritage-sbga413'],
  ['WSSA0029', 'cartier-santos-de-cartier-medium-wssa0029'],
  ['WSSA0018', 'cartier-santos-de-cartier-large-wssa0018'],
]);

// Only collapse reference spellings that identify the same specific model.
// In particular a bare Tudor reference does not identify its bracelet.
function knownRef(value: string): string {
  const ref = value.trim().toUpperCase();
  const rolex = /^M?(\d{6}[A-Z]{0,4})(?:-(\d{4}))?$/.exec(ref);
  if (rolex && (!rolex[2] || rolexVariants[rolex[1]] === rolex[2])) return rolex[1];
  if (/^[27]\d{3}[A-Z0-9]{1,7}-0001$/.test(ref)) return 'M' + ref;
  return ref;
}

export function offlineQuotes(ref: string): Quote[] {
  const key = knownRef(ref);
  return prices.filter((row) => row.ref === key).map((row) => ({ ...row, ref }));
}

export function marketGuide(ref: string): { url: string } | null {
  const slug = guides.get(knownRef(ref));
  return slug ? { url: 'https://watch.markets/watches/' + slug } : null;
}
