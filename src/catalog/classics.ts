import { round, source, type Watch } from './model';

// Individual models outside the larger families in the catalog. Some retired
// references are documented by retailers because the maker redirects to a
// newer model with different measurements.
export const classics: Watch[] = [
  {
    brand: 'Breitling',
    ref: 'AB0138211B1A1',
    name: 'Navitimer B01 Chronograph 43',
    specs: round({
      diameter: 43,
      thickness: 13.69,
      movement: 'Breitling 01',
      water: 30,
      reserve: 70,
      lugs: 22,
    }),
    sources: [
      source(
        'Breitling',
        'https://www.breitling.com/us-en/watches/navitimer/navitimer-b01-chronograph-43-my22/AB0138211B1A1/',
      ),
    ],
  },
  {
    brand: 'Hublot',
    ref: '301.SB.131.RX',
    name: 'Big Bang Original 44 · Ceramic',
    specs: round({ diameter: 44, thickness: 14.5, movement: 'HUB4100', water: 100, reserve: 42 }),
    sources: [
      source(
        'Happy Jewelers',
        'https://happyjewelers.com/products/hublot-big-bang-stainless-steel-44mm-black-carbon-dial-watch-reference-301-sb-131-rx',
      ),
    ],
  },
  {
    brand: 'Mido',
    ref: 'M026.430.11.041.00',
    name: 'Ocean Star 200 · Blue',
    specs: round({
      diameter: 42.5,
      thickness: 11.8,
      movement: 'Automatic',
      water: 200,
      reserve: 80,
      lugs: 22,
    }),
    sources: [source('Jacques Tissot', 'https://www.jacques-tissot.ch/products/m026-430-11-041-00')],
  },
  {
    brand: 'Oris',
    ref: '01 733 7730 4135-07 8 24 05PEB',
    name: 'Aquis Date 43.5 · Blue',
    specs: round({
      diameter: 43.5,
      thickness: 12.6,
      movement: '733-1',
      water: '30 bar',
      reserve: 41,
      lugs: 24,
    }),
    sources: [
      source(
        'Oris',
        'https://www.oris.ch/en-US/product/watch/aquis/aquis-date/01-733-7730-4135-07-8-24-05PEB',
      ),
      source(
        'Jomashop · thickness',
        'https://www.jomashop.com/oris-watch-01-733-7730-4135-07-8-24-05peb.html',
      ),
    ],
  },
  {
    brand: 'Panerai',
    ref: 'PAM01312',
    name: 'Luminor Marina 44',
    specs: round({
      diameter: 44,
      thickness: 15.6,
      length: 53,
      lugs: 24,
      movement: 'P.9010',
      water: 300,
      reserve: 72,
    }),
    sources: [
      source('WatchSize.io', 'https://www.watchsize.io/watches/panerai/panerai-luminor-marina-pam01312'),
    ],
  },
  {
    brand: 'Sinn',
    ref: '556.010',
    name: '556 I',
    specs: round({ diameter: 38.5, thickness: 11, lugs: 20, movement: 'SW200-1', water: '20 bar' }),
    sources: [
      source(
        'James Porter & Son',
        'https://www.james-porter.co.uk/sinn-556-i-black-leather-strap-556-010.html',
      ),
    ],
  },
  {
    brand: 'TAG Heuer',
    ref: 'CAW211P.FC6356',
    name: 'Monaco Calibre 11 · Steve McQueen',
    specs: {
      'Case width': '39 mm',
      Thickness: '15 mm',
      Movement: 'Calibre 11',
      'Water resistance': '100 m',
      'Power reserve': '40 h',
      'Lug width': '22 mm',
    },
    sources: [
      source(
        'TAG Heuer',
        'https://www.tagheuer.com/us/en/timepieces/collections/tag-heuer-monaco/39-mm-calibre-11-automatic/CAW211P.FC6356.html',
      ),
    ],
  },
  {
    brand: 'Zenith',
    ref: '03.3100.3600/69.M3100',
    name: 'Chronomaster Sport · White',
    specs: round({
      diameter: 41,
      thickness: 13.6,
      movement: 'El Primero 3600',
      water: 100,
      reserve: 60,
    }),
    sources: [source('Tanaka Plus', 'https://tanaka-plus.jp/en/watch/zenith-03-3100-3600-69-m3100/')],
  },
];
