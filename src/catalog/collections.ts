import { round, source, type Watch, type Details } from './model';

function royalOak(ref: string, name: string, ...additional: Watch['sources']): Watch {
  const isJumbo = ref.startsWith('16202ST');
  const specs = round(
    isJumbo
      ? { diameter: 39, thickness: 8.1, movement: '7121', reserve: 52, water: 50 }
      : { diameter: 41, thickness: 10.5, movement: '4302', reserve: 70, water: 50 },
  );
  return {
    brand: 'Audemars Piguet',
    ref,
    name: 'Royal Oak ' + name,
    specs,
    sources: [
      source('Audemars Piguet', 'https://www.audemarspiguet.com/en/watch-collection/royal-oak/' + ref),
      ...additional,
    ],
  };
}
export const royalOaks: Watch[] = [
  royalOak('15510ST.OO.1320ST.06', '41 · Blue'),
  royalOak('15510ST.OO.1320ST.07', '41 · Black'),
  royalOak('15510ST.OO.1320ST.08', '41 · Silver'),
  royalOak('15510ST.OO.1320ST.09', '41 · Khaki'),
  royalOak('15510ST.OO.1320ST.10', '41 · Grey'),
  royalOak(
    '15500ST.OO.1220ST.01',
    '15500 · Blue',
    source('Horlobase', 'https://horlobase.com/en/watches/audemars-piguet-15500st-oo-1220st-01/'),
  ),
  royalOak('16202ST.OO.1240ST.02', 'Jumbo · Blue'),
];

function patek(ref: string, name: string, details: Details): Watch {
  const collection = name.split(' ')[0].toLowerCase();
  const page = ref.toLowerCase().replace('/', '-');
  return {
    brand: 'Patek Philippe',
    ref,
    name,
    specs: round(details),
    sources: [
      source('Patek Philippe', 'https://www.patek.com/en/collection/' + collection + '/' + page),
    ],
  };
}

const automatic = { movement: '26-330 S C', reserve: '35–45 h', water: 30 };
export const pateks: Watch[] = [
  patek('5167A-001', 'Aquanaut · Steel', { ...automatic, diameter: 40.8, thickness: 8.1 }),
  patek('5168G-010', 'Aquanaut · White gold', { ...automatic, diameter: 42.2, thickness: 8.25 }),
  patek('5811/1G-001', 'Nautilus · White gold', { ...automatic, diameter: 41, thickness: 8.2 }),
  patek('5712/1R-001', 'Nautilus · Moon phases', {
    diameter: 40,
    thickness: 8.52,
    movement: '240 PS IRM C LU',
    reserve: '38–48 h',
    water: 30,
  }),
  patek('6119R-001', 'Calatrava · Rose gold', {
    diameter: 39,
    thickness: 8.08,
    movement: '30-255 PS',
    reserve: '≥ 65 h',
    water: 30,
  }),
  {
    brand: 'Patek Philippe',
    ref: '5711/1A-010',
    name: 'Nautilus · Steel',
    specs: round({
      diameter: 40,
      thickness: 8.3,
      length: 44,
      movement: '324 S C or 26-330 S C',
      reserve: 'Up to 45 h',
      water: 120,
    }),
    sources: [
      source('Horlobase', 'https://horlobase.com/en/watches/patek-philippe-5711-1a-010/'),
      source(
        'Phillips · movement changes',
        'https://www.phillips.com/detail/patek-philippe/HK080122/807',
      ),
    ],
  },
];

function markXX(ref: string, dial: string, band: string): Watch {
  return {
    brand: 'IWC',
    ref,
    name: 'Pilot’s Watch Mark XX · ' + dial + ' / ' + band,
    specs: round({ diameter: 40, thickness: 10.8, movement: '32111', water: '10 bar', reserve: 120 }),
    sources: [
      source(
        'IWC',
        'https://www.iwc.com/gb-en/watches/pilot-watches/' + ref.toLowerCase() + '-pilots-watch-mark-xx',
      ),
    ],
  };
}
export const pilots: Watch[] = [
  markXX('IW328201', 'Black', 'leather'),
  markXX('IW328202', 'Black', 'bracelet'),
  markXX('IW328203', 'Blue', 'leather'),
  markXX('IW328204', 'Blue', 'bracelet'),
  markXX('IW328205', 'Green', 'leather'),
  markXX('IW328206', 'Green', 'bracelet'),
];

function reverso(ref: string, dial: string, thickness: number): Watch {
  const base =
    'https://www.jaeger-lecoultre.com/us-en/watches/reverso/reverso-tribute/reverso-tribute-monoface-small-seconds-stainless-steel-';
  return {
    brand: 'Jaeger-LeCoultre',
    ref,
    name: 'Reverso Tribute Small Seconds · ' + dial,
    specs: {
      'Case width': '27.4 mm',
      Thickness: thickness + ' mm',
      'Lug to lug': '45.6 mm',
      Movement: '822',
      'Water resistance': '3 bar',
      'Power reserve': '42 h',
    },
    sources: [source('Jaeger-LeCoultre', base + ref.toLowerCase())],
  };
}
export const reversos: Watch[] = [
  reverso('Q397848J', 'Blue', 8.51),
  reverso('Q397843J', 'Green', 8.5),
  {
    brand: 'Jaeger-LeCoultre',
    ref: '3858522',
    name: 'Reverso Classic Large Small Seconds',
    specs: {
      'Case width': '27.4 mm',
      Thickness: '8.5 mm',
      'Lug to lug': '45.6 mm',
      Movement: '822',
      'Water resistance': '3 bar',
      'Power reserve': '42 h',
    },
    sources: [
      source(
        'The Watch Agency',
        'https://www.thewatchagency.com/jaeger-lecoultre/reverso-classique/3858522/329213',
      ),
      source(
        'Uhren2000 · movement',
        'https://www.uhren2000.de/products/jaeger-lecoultre-reverso-classic-large-small-second-3858522',
      ),
    ],
  },
];

function mission(ref: string, destination: string): Watch {
  const line = 'Mission ' + destination;
  const slug = (line + ' ' + ref).toLowerCase().replaceAll(' ', '-');
  return {
    brand: 'Swatch',
    ref,
    name: 'MoonSwatch · ' + line,
    specs: round({ diameter: 42, thickness: 13.25, length: 47.3, movement: 'Quartz', water: '3 bar' }),
    sources: [source('Swatch', 'https://www.swatch.com/en-us/' + slug + '/' + ref + '.html')],
  };
}

export const moonSwatches: Watch[] = [
  mission('SO33M100', 'to the Moon'),
  mission('SO33J100', 'to the Sun'),
  mission('SO33A100', 'to Mercury'),
  mission('SO33P100', 'to Venus'),
  mission('SO33G100', 'on Earth'),
  mission('SO33R100', 'to Mars'),
  mission('SO33C100', 'to Jupiter'),
  mission('SO33T100', 'to Saturn'),
  mission('SO33L100', 'to Uranus'),
  mission('SO33N100', 'to Neptune'),
  mission('SO33M101', 'to Pluto'),
];
