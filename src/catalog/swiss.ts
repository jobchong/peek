import { rolexVariants } from './rolex';
import { round, source, type Watch, type Details } from './model';

function tudor(ref: string, name: string, family: string, details: Details): Watch {
  return {
    brand: 'Tudor',
    ref,
    name,
    specs: round(details),
    sources: [
      source('Tudor', 'https://www.tudorwatch.com/en/watches/' + family + '/' + ref.toLowerCase()),
    ],
  };
}

// The original models now redirect to the collection page. Use contemporary reviews
// for the older cases to avoid attributing the new 11.7 mm measurements to them.
const original58 = round({
  diameter: 39,
  thickness: 11.9,
  length: 47.5,
  movement: 'MT5402',
  water: 200,
  reserve: 70,
  lugs: 20,
});

export const tudors: Watch[] = [
  {
    brand: 'Tudor',
    ref: 'M79030N-0001',
    name: 'Black Bay 58 · Black',
    specs: original58,
    sources: [
      source(
        'Hourstriker',
        'https://www.hourstriker.com/database/tudor-black-bay-58-stainless-steel-39-mm-black-m79030n0001-5159',
      ),
      source('Professional Watches', 'https://professionalwatches.com/review-tudor-black-bay-58/'),
    ],
  },
  {
    brand: 'Tudor',
    ref: 'M79030B-0001',
    name: 'Black Bay 58 · Navy Blue',
    specs: original58,
    sources: [
      source(
        'Perpetual Hour',
        'https://www.perpetualhour.com/watches/tudor-black-bay-fifty-eight-39mm-navy-blue-m79030b-0001',
      ),
      source(
        'Professional Watches',
        'https://professionalwatches.com/review-tudor-black-bay-fifty-eight-navy-blue/',
      ),
    ],
  },
  tudor('M79000N-0001', 'Black Bay 54 · Black', 'black-bay-54', {
    diameter: 37,
    thickness: 11.2,
    movement: 'MT5400',
    water: 200,
    reserve: 70,
    lugs: 20,
  }),
  tudor('M7939A1A0NU-0001', 'Black Bay 58 · Black METAS', 'black-bay-58', {
    diameter: 39,
    thickness: 11.7,
    movement: 'MT5400-U',
    water: 200,
    reserve: 65,
    lugs: 20,
  }),
  tudor('M7939A1A0RU-0001', 'Black Bay 58 · Burgundy', 'black-bay-58', {
    diameter: 39,
    thickness: 11.7,
    movement: 'MT5400-U',
    water: 200,
    reserve: 65,
    lugs: 20,
  }),
  tudor('M7939G1A0NRU-0001', 'Black Bay 58 GMT', 'black-bay-58', {
    diameter: 39,
    thickness: 12.8,
    movement: 'MT5450-U',
    water: 200,
    reserve: 65,
    lugs: 20,
  }),
  tudor('M79018V-0001', 'Black Bay 58 18K', 'black-bay-58', {
    diameter: 39,
    thickness: 12.6,
    movement: 'MT5400',
    water: 200,
    reserve: 70,
    lugs: 20,
  }),
  tudor('M25407N-0001', 'Pelagos 39', 'pelagos', {
    diameter: 39,
    thickness: 11.8,
    movement: 'MT5400',
    water: 200,
    reserve: 70,
    lugs: 21,
  }),
  tudor('M25600TN-0001', 'Pelagos 42 · Black', 'pelagos', {
    diameter: 42,
    thickness: 14.3,
    movement: 'MT5612',
    water: 500,
    reserve: 70,
    lugs: 22,
  }),
  tudor('M25600TB-0001', 'Pelagos 42 · Blue', 'pelagos', {
    diameter: 42,
    thickness: 14.3,
    movement: 'MT5612',
    water: 500,
    reserve: 70,
    lugs: 22,
  }),
  tudor('M79470-0001', 'Black Bay Pro · Black', 'black-bay-pro', {
    diameter: 39,
    thickness: 14.6,
    movement: 'MT5652',
    water: 200,
    reserve: 70,
    lugs: 20,
  }),
  tudor('M79950-0001', 'Ranger 39', 'ranger', {
    diameter: 39,
    thickness: 12,
    movement: 'MT5402',
    water: 100,
    reserve: 70,
    lugs: 20,
  }),
];

// Rolex publishes nominal diameter but usually omits thickness and lug-to-lug.
// Distinguish measurements from official specifications in the source list.
function rolex(
  ref: string,
  name: string,
  details: Details,
  family?: string,
  dimensions = source(
    'Horlobase · measurements',
    'https://horlobase.com/en/watches/rolex-' + ref.toLowerCase() + '/',
  ),
): Watch {
  const sources = [dimensions];
  if (family) {
    const [line, variant = rolexVariants[ref] ?? '0001'] = family.split('/');
    sources.unshift(
      source(
        'Rolex',
        'https://www.rolex.com/watches/' + line + '/m' + ref.toLowerCase() + '-' + variant,
      ),
    );
  }
  if (ref === '114270')
    sources.push(
      source('The Gentleman’s Reference', 'https://gentlemansreference.com/rolex/explorer/114270/'),
    );
  if (ref === '14060M')
    sources.push(
      source('Luxury Bazaar', 'https://www.luxurybazaar.com/grey-market/rolex-submariner-14060-14060m/'),
    );
  if (ref === '16610')
    sources.push(
      source(
        'The Watch Observer',
        'https://www.thewatchobserver.com/tests-watches/submariner-date-16610-4751/',
      ),
    );
  const specs = round(details);
  specs.Thickness = '≈ ' + specs.Thickness;
  if (specs['Lug to lug']) specs['Lug to lug'] = '≈ ' + specs['Lug to lug'];
  return { brand: 'Rolex', ref, name, specs, sources };
}
const almanac = (path: string) =>
  source('Watch Almanac · measurements', 'https://watchalmanac.com/watches/rolex/' + path);
const sub41 = { diameter: 41, thickness: 12.5, length: 47.6, movement: '3235', water: 300, reserve: 70 };
const gmt = { diameter: 40, thickness: 12.2, length: 48, movement: '3285', water: 100, reserve: 70 };

export const rolexes: Watch[] = [
  rolex(
    '124060',
    'Submariner · No Date',
    { ...sub41, movement: '3230' },
    'submariner',
    almanac('submariner/124060'),
  ),
  rolex('126610LN', 'Submariner Date · Black', sub41, 'submariner', almanac('submariner/126610ln')),
  rolex('126610LV', 'Submariner Date · Green', sub41, 'submariner', almanac('submariner/126610lv')),
  rolex(
    '124270',
    'Explorer 36',
    { diameter: 36, thickness: 11.5, length: 43, movement: '3230', water: 100, reserve: 70 },
    'explorer',
    almanac('explorer/124270'),
  ),
  rolex(
    '224270',
    'Explorer 40',
    { diameter: 40, thickness: 11.6, length: 48, movement: '3230', water: 100, reserve: 70, lugs: 21 },
    'explorer',
    source(
      'Monochrome · measurements',
      'https://monochrome-watches.com/review-thoughts-about-2023-rolex-explorer-40-reference-224270-specs-price/',
    ),
  ),
  rolex(
    '226570',
    'Explorer II',
    { diameter: 42, thickness: 12.5, length: 50.5, movement: '3285', water: 100, reserve: 70 },
    'explorer-ii',
  ),
  rolex(
    '126710BLNR',
    'GMT-Master II · Blue / black',
    { ...gmt, lugs: 20 },
    'gmt-master-ii/0003',
    almanac('gmt-master-ii/126710blnr'),
  ),
  rolex('126710BLRO', 'GMT-Master II · Blue / red', gmt),
  rolex(
    '126720VTNR',
    'GMT-Master II · Green / black',
    { ...gmt, thickness: 12, lugs: 20 },
    'gmt-master-ii',
    almanac('gmt-master-ii/126720vtnr'),
  ),
  rolex(
    '126710GRNR',
    'GMT-Master II · Grey / black',
    { ...gmt, thickness: 12.3 },
    'gmt-master-ii',
    source(
      'HPW · measurements',
      'https://hailwoodpeters.com.au/en/watches/rolex-gmt-master-ii-black-grey-600087',
    ),
  ),
  rolex(
    '126500LN',
    'Cosmograph Daytona',
    { diameter: 40, thickness: 11.9, length: 46.5, movement: '4131', water: 100, reserve: 72, lugs: 20 },
    'cosmograph-daytona',
  ),
  rolex(
    '126334',
    'Datejust 41 · Fluted',
    { diameter: 41, thickness: 11.9, length: 46.5, movement: '3235', water: 100, reserve: 70, lugs: 21 },
    'datejust',
  ),
  rolex(
    '126200',
    'Datejust 36 · Domed',
    { diameter: 36, thickness: 11.5, length: 44, movement: '3235', water: 100, reserve: 70, lugs: 20 },
    'datejust',
  ),
  rolex(
    '126900',
    'Air-King 40',
    { diameter: 40, thickness: 11.6, length: 48, movement: '3230', water: 100, reserve: 70 },
    'air-king',
  ),
  rolex(
    '126000',
    'Oyster Perpetual 36',
    { diameter: 36, thickness: 11.6, length: 44, movement: '3230', water: 100, reserve: 70, lugs: 20 },
    'oyster-perpetual',
  ),
  rolex('124300', 'Oyster Perpetual 41', {
    diameter: 41,
    thickness: 11.6,
    length: 47,
    movement: '3230',
    water: 100,
    reserve: 70,
    lugs: 21,
  }),
  rolex('116500LN', 'Cosmograph Daytona · 4130', {
    diameter: 40,
    thickness: 12.2,
    length: 47.5,
    lugs: 20,
    movement: '4130',
    water: 100,
    reserve: 72,
  }),
  rolex(
    '116610LV',
    'Submariner Date 40 · Hulk',
    { diameter: 40, thickness: 12.5, movement: '3135', water: '30 bar', reserve: 48 },
    undefined,
    source('Uhren2000', 'https://www.uhren2000.de/en/products/rolex-submariner-date-116610-lv'),
  ),
  rolex('214270', 'Explorer 39', {
    diameter: 39,
    thickness: 11.5,
    length: 47,
    lugs: 20,
    movement: '3132',
    water: 100,
    reserve: 48,
  }),
  rolex('114270', 'Explorer 36 · 3130', {
    diameter: 36,
    thickness: 12,
    length: 44,
    lugs: 20,
    movement: '3130',
    water: 100,
    reserve: 48,
  }),
  rolex('14060M', 'Submariner 40 · No Date 3130', {
    diameter: 40,
    thickness: 12,
    length: 48,
    lugs: 20,
    movement: '3130',
    water: 300,
    reserve: 48,
  }),
  rolex('16610', 'Submariner Date 40 · 3135', {
    diameter: 40,
    thickness: 12.7,
    length: 46.8,
    lugs: 20,
    movement: '3135',
    water: 300,
  }),
  rolex('114060', 'Submariner 40 · No Date', {
    diameter: 40,
    thickness: 12.5,
    length: 48,
    movement: '3130',
    water: 300,
    reserve: 48,
    lugs: 20,
  }),
  rolex('116610LN', 'Submariner Date 40 · Black', {
    diameter: 40,
    thickness: 12.4,
    length: 47.8,
    movement: '3135',
    water: 300,
    reserve: 48,
    lugs: 20,
  }),
];

function omega(ref: string, name: string, details: Details): Watch {
  return {
    brand: 'Omega',
    ref,
    name,
    specs: round(details),
    sources: [
      source('Jacques Tissot', 'https://www.jacques-tissot.ch/products/' + ref.replaceAll('.', '-')),
    ],
  };
}

const moonwatch = {
  diameter: 42,
  thickness: 13.18,
  length: 47.5,
  lugs: 20,
  movement: '3861',
  water: 50,
  reserve: 50,
  crystal: 'Sapphire',
};
const seamaster = {
  diameter: 42,
  thickness: 13.56,
  length: 49.9,
  lugs: 20,
  movement: '8800',
  water: 300,
  reserve: 55,
  crystal: 'Sapphire',
};
export const omegas: Watch[] = [
  omega('310.30.42.50.01.002', 'Speedmaster Moonwatch · Sapphire', moonwatch),
  omega('310.30.42.50.01.001', 'Speedmaster Moonwatch · Hesalite', {
    ...moonwatch,
    thickness: 13.54,
    crystal: 'Hesalite',
  }),
  omega('310.30.42.50.04.001', 'Speedmaster Moonwatch · White', moonwatch),
  {
    brand: 'Omega',
    ref: '311.30.42.30.01.005',
    name: 'Speedmaster Moonwatch · 1861',
    specs: round({
      diameter: 42,
      thickness: 13.8,
      length: 48.2,
      lugs: 20,
      movement: '1861',
      water: 50,
      reserve: 48,
    }),
    sources: [source('Horlobase', 'https://horlobase.com/en/watches/omega-311-30-42-30-01-005/')],
  },
  omega('210.30.42.20.01.001', 'Seamaster Diver 300M · Black', seamaster),
  omega('210.30.42.20.03.001', 'Seamaster Diver 300M · Blue', seamaster),
  omega('210.30.42.20.04.001', 'Seamaster Diver 300M · White', seamaster),
  omega('210.30.42.20.10.001', 'Seamaster Diver 300M · Green', { ...seamaster, length: 49.93 }),
  omega('210.90.42.20.01.001', 'Seamaster Diver 300M · 007', {
    ...seamaster,
    thickness: 12.99,
    length: 49.6,
    movement: '8806',
  }),
  omega('220.10.38.20.03.001', 'Seamaster Aqua Terra 38 · Blue', {
    diameter: 38,
    thickness: 12.24,
    length: 45,
    lugs: 19,
    movement: '8800',
    water: 150,
    reserve: 55,
    crystal: 'Sapphire',
  }),
  omega('220.10.41.21.01.001', 'Seamaster Aqua Terra 41 · Black', {
    diameter: 41,
    thickness: 13.2,
    length: 47.9,
    lugs: 20,
    movement: '8900',
    water: 150,
    reserve: 60,
    crystal: 'Sapphire',
  }),
];

function tissot(ref: string, name: string, details: Details): Watch {
  return {
    brand: 'Tissot',
    ref,
    name,
    specs: round(details),
    sources: [
      source('Tissot', 'https://www.tissotwatches.com/en-us/' + ref.replaceAll('.', '') + '.html'),
    ],
  };
}

const prx40 = {
  diameter: 40,
  thickness: 10.93,
  movement: 'Powermatic 80',
  water: 100,
  reserve: 80,
  weight: 138,
};
const prx35 = { ...prx40, diameter: 35, weight: 104 };
const quartz40 = { diameter: 40, thickness: 10.4, movement: 'Quartz', water: 100, weight: 130 };
const gentleman = { ...prx40, thickness: 11.5, weight: 164 };
export const tissots: Watch[] = [
  tissot('T137.407.11.041.00', 'PRX Powermatic 80 · 40 Blue', prx40),
  tissot('T137.407.11.051.00', 'PRX Powermatic 80 · 40 Black', prx40),
  tissot('T137.407.11.091.00', 'PRX Powermatic 80 · 40 Green', prx40),
  tissot('T137.407.11.351.00', 'PRX Powermatic 80 · 40 Ice Blue', prx40),
  tissot('T137.207.11.041.00', 'PRX Powermatic 80 · 35 Blue', prx35),
  tissot('T137.207.11.051.00', 'PRX Powermatic 80 · 35 Black', prx35),
  tissot('T137.207.11.091.00', 'PRX Powermatic 80 · 35 Green', prx35),
  tissot('T137.410.11.041.00', 'PRX Quartz · 40 Blue', quartz40),
  tissot('T137.410.11.051.00', 'PRX Quartz · 40 Black', quartz40),
  tissot('T137.210.11.041.00', 'PRX Quartz · 35 Blue', {
    ...quartz40,
    diameter: 35,
    thickness: 9.6,
    weight: 97,
  }),
  tissot('T137.907.97.201.00', 'PRX Powermatic 80 · Carbon', {
    ...prx40,
    diameter: 40.5,
    thickness: 11.23,
    weight: 75,
  }),
  tissot('T127.407.11.041.00', 'Gentleman Powermatic 80 · Blue', gentleman),
  tissot('T127.407.11.051.00', 'Gentleman Powermatic 80 · Black', gentleman),
  tissot('T127.407.11.091.01', 'Gentleman Powermatic 80 · Green', gentleman),
  tissot('T006.407.11.033.00', 'Le Locle Powermatic 80 · Silver', {
    ...prx40,
    diameter: 39.3,
    thickness: 9.75,
    water: 30,
    weight: 122,
  }),
  tissot('T120.407.11.041.03', 'Seastar 1000 Powermatic 80 · 43 Blue', {
    ...prx40,
    diameter: 43,
    thickness: 12.7,
    water: 300,
    weight: 184,
  }),
  tissot('T120.807.11.051.00', 'Seastar 1000 Powermatic 80 · 40 Black', {
    ...prx40,
    thickness: 12.48,
    water: 300,
    weight: 148,
  }),
];

function cartier(ref: string, name: string, path: string, specs: Watch['specs']): Watch {
  return {
    brand: 'Cartier',
    ref,
    name,
    specs,
    sources: [
      source(
        'Cartier',
        'https://www.cartier.com/en-us/watches/collections/' + path + '-watch-CR' + ref + '.html',
      ),
    ],
  };
}

const santos = 'santos-de-cartier/santos-de-cartier';
const medium = {
  'Case width': '35.1 mm',
  Thickness: '8.83 mm',
  Movement: '1847 MC',
  'Water resistance': '100 m',
  'Case material': 'Steel',
  Crystal: 'Sapphire',
};
const large = { ...medium, 'Case width': '39.8 mm', Thickness: '9.38 mm' };
const tank = 'tank/tank-must-de-cartier';
const small = {
  'Case width': '22 mm',
  Thickness: '6.6 mm',
  'Case length': '29.5 mm',
  Movement: 'Quartz',
  'Water resistance': '30 m',
  'Case material': 'Steel',
};
export const cartiers: Watch[] = [
  cartier('WSSA0029', 'Santos de Cartier · Medium Silver', santos, medium),
  cartier('WSSA0018', 'Santos de Cartier · Large Silver', santos, large),
  cartier('WSSA0061', 'Santos de Cartier · Medium Green', santos, medium),
  cartier('WSSA0062', 'Santos de Cartier · Large Green', santos, large),
  cartier('WSTA0107', 'Tank Must · Small', tank, small),
  cartier('WSTA0106', 'Tank Must · Large', tank, {
    ...small,
    'Case width': '25.5 mm',
    'Case length': '33.7 mm',
  }),
  cartier('WSTA0053', 'Tank Must · XL', 'tank/tank-must', {
    ...small,
    'Case width': '31 mm',
    'Case length': '41 mm',
    Thickness: '8.4 mm',
    Movement: 'Automatic',
  }),
];

function hamilton(ref: string, name: string, page: string, details: Details): Watch {
  return {
    brand: 'Hamilton',
    ref,
    name,
    specs: round(details),
    sources: [
      source(
        'Hamilton',
        'https://www.hamiltonwatch.com/en-us/' + ref.toLowerCase() + '-' + page + '.html',
      ),
    ],
  };
}
const murph38 = {
  diameter: 38,
  thickness: 11.1,
  movement: 'H-10',
  water: 100,
  reserve: 80,
  lugs: 20,
  crystal: 'Sapphire',
};
const field38 = { ...murph38, thickness: 9.5, movement: 'H-50', water: 50, length: 47 };
const fieldAuto = { ...murph38, thickness: 11, length: 47 };
export const hamiltons: Watch[] = [
  hamilton('H70405730', 'Khaki Field Murph 38 · Black leather', 'khaki-field-murph-38mm', murph38),
  hamilton('H70405710', 'Khaki Field Murph 38 · White dial', 'khaki-field-murph-auto', murph38),
  hamilton('H70405130', 'Khaki Field Murph 38 · Bracelet', 'khaki-field-murph-auto', murph38),
  hamilton('H70605731', 'Khaki Field Murph 42', 'khaki-field-murph-auto', {
    ...murph38,
    diameter: 42,
    thickness: 11,
    length: 53,
    lugs: 22,
  }),
  hamilton('H69439931', 'Khaki Field Mechanical 38 · Black', 'khaki-field-mechanical', field38),
  hamilton('H69439511', 'Khaki Field Mechanical 38 · White', 'khaki-field', field38),
  hamilton('H70455533', 'Khaki Field Auto 38 · Leather', 'khaki-field-auto', fieldAuto),
  hamilton('H70455133', 'Khaki Field Auto 38 · Bracelet', 'khaki-field-auto', fieldAuto),
  hamilton('H64455533', 'Khaki Field King Auto', 'khaki-field-kingauto', {
    ...murph38,
    diameter: 40,
    thickness: 11.15,
    water: 50,
    movement: 'H-40',
  }),
  hamilton('H64615135', 'Khaki Aviation Pilot Day Date', 'khaki-aviation-pilot-day-date-auto', {
    ...murph38,
    diameter: 42,
    thickness: 11.85,
    movement: 'H-40',
  }),
];

function longines(ref: string, name: string, page: string, details: Details): Watch {
  const slug = ref.replaceAll('.', '-').toLowerCase();
  const measurements =
    ref === 'L3.812.4.63.6'
      ? source('Horlobase · measurements', 'https://horlobase.com/en/watches/longines-' + slug + '/')
      : source('Jacques Tissot · measurements', 'https://www.jacques-tissot.ch/products/' + slug);
  return {
    brand: 'Longines',
    ref,
    name,
    specs: round(details),
    sources: [
      source('Longines', 'https://www.longines.com/en-us/p/watch-' + page + '-' + slug),
      measurements,
    ],
  };
}
const zulu39 = {
  diameter: 39,
  thickness: 13.5,
  length: 46.8,
  lugs: 21,
  movement: 'L844.4',
  water: '10 bar',
  reserve: 72,
  crystal: 'Sapphire',
};
const hydro = {
  diameter: 41,
  thickness: 11.9,
  length: 51.1,
  lugs: 21,
  movement: 'L888',
  water: '30 bar',
  reserve: 72,
  crystal: 'Sapphire',
};
export const longinesWatches: Watch[] = [
  longines('L3.802.4.63.6', 'Spirit Zulu Time 39 · Anthracite', 'longines-spirit-zulu-time', zulu39),
  longines('L3.802.4.53.6', 'Spirit Zulu Time 39 · Black', 'longines-spirit-zulu-time', zulu39),
  longines('L3.802.4.93.6', 'Spirit Zulu Time 39 · Blue', 'longines-spirit-zulu-time', zulu39),
  longines('L3.812.4.63.6', 'Spirit Zulu Time 42 · Anthracite', 'longines-spirit-zulu-time', {
    diameter: 42,
    thickness: 14.1,
    length: 49.4,
    lugs: 22,
    movement: 'L844',
    water: '10 bar',
    reserve: 72,
    crystal: 'Sapphire',
  }),
  longines('L3.410.4.53.6', 'Spirit 37 · Black', 'longines-spirit', {
    diameter: 37,
    thickness: 11.7,
    length: 44.8,
    lugs: 19,
    movement: 'L888.4',
    water: '10 bar',
    reserve: 72,
    crystal: 'Sapphire',
  }),
  longines('L3.830.4.92.6', 'Conquest 41 · Blue', 'conquest', {
    diameter: 41,
    thickness: 10.9,
    length: 49.1,
    lugs: 21,
    movement: 'L888',
    water: '10 bar',
    reserve: 72,
    crystal: 'Sapphire',
  }),
  longines('L3.759.4.58.6', 'Conquest Quartz 41 · Black', 'conquest', {
    diameter: 41,
    thickness: 11.8,
    length: 51,
    lugs: 21,
    movement: 'L157 · Quartz',
    water: '30 bar',
    crystal: 'Sapphire',
  }),
  longines('L3.781.4.56.6', 'HydroConquest 41 · Black', 'hydroconquest', hydro),
  longines('L3.781.4.96.6', 'HydroConquest 41 · Blue', 'hydroconquest', hydro),
];
