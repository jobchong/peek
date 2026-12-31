import { round, source, type Watch, type Details } from './model';

function gs(ref: string, name: string, details: Details, archive?: string): Watch {
  const code = ref.toLowerCase();
  const sources = [
    source(
      'Grand Seiko',
      'https://www.grand-seiko.com/' + (archive ?? 'us-en/collections/' + code + 'g'),
    ),
  ];
  if (archive)
    sources.push(
      source(
        'Carat & Caliber · measurements',
        'https://www.caratandcaliber.com/grand-seiko/' + code + '-' + code,
      ),
    );
  return { brand: 'Grand Seiko', ref, name, specs: round(details), sources };
}

const springDrive = { movement: '9R65 · Spring Drive', water: '10 bar', reserve: 72 };
const seasons = { ...springDrive, diameter: 40, length: 47, thickness: 12.8, lugs: 21, weight: 102 };
const nineF = {
  diameter: 37,
  thickness: 10,
  length: 44.6,
  lugs: 19,
  movement: '9F62 · Quartz',
  water: '10 bar',
  weight: 134,
};

export const grandSeikos: Watch[] = [
  gs('SBGA211', 'Snowflake', {
    ...springDrive,
    diameter: 41,
    thickness: 12.5,
    length: 49,
    lugs: 20,
    weight: 100,
  }),
  gs('SBGA413', 'Shunbun · Spring', seasons),
  gs('SBGA415', 'Taisetsu · Winter', seasons),
  gs('SBGA407', 'Skyflake', { ...springDrive, diameter: 40.2, thickness: 12.8, length: 48.5, lugs: 19 }),
  gs('SBGA375', '44GS · Midnight Blue', {
    ...springDrive,
    diameter: 40,
    thickness: 12.5,
    length: 46.2,
    lugs: 19,
    weight: 148,
  }),
  gs('SBGA465', 'Heritage · Frost', {
    ...springDrive,
    diameter: 40,
    thickness: 12.3,
    length: 46.6,
    lugs: 20,
    weight: 157,
  }),
  gs('SBGA469', 'Heritage · Katsuiro', {
    ...springDrive,
    diameter: 41,
    thickness: 12.5,
    length: 49,
    lugs: 20,
    weight: 150,
  }),
  gs('SBGE285', 'Evolution 9 GMT · Mist Flake', {
    diameter: 41,
    thickness: 13.9,
    length: 48.3,
    lugs: 22,
    movement: '9R66 · Spring Drive',
    water: '10 bar',
    reserve: 72,
    weight: 122,
  }),
  gs('SBGM221', 'Elegance GMT', {
    diameter: 39.5,
    thickness: 13.7,
    length: 46.9,
    lugs: 19,
    movement: '9S66',
    water: 'Splash resistant',
    reserve: 72,
    weight: 88,
  }),
  gs('SBGW301', 'Elegance · Manual', {
    diameter: 37.3,
    thickness: 11.7,
    length: 44.3,
    lugs: 19,
    movement: '9S64',
    water: 'Splash resistant',
    reserve: 72,
    weight: 61,
  }),
  gs('SBGY007', 'Omiwatari', {
    diameter: 38.5,
    thickness: 10.2,
    length: 43.7,
    lugs: 19,
    movement: '9R31 · Spring Drive',
    water: 'Splash resistant',
    reserve: 72,
    weight: 68,
  }),
  gs('SBGX261', 'Heritage Quartz · Black', nineF),
  gs('SBGX263', 'Heritage Quartz · Champagne', nineF),
  gs('SBGX355', 'Snowflake · Quartz', { ...nineF, thickness: 10.6, weight: 80 }),
  gs(
    'SLGH005',
    'White Birch · Hi-Beat',
    {
      diameter: 40,
      thickness: 11.7,
      length: 47,
      lugs: 22,
      movement: '9SA5',
      water: '10 bar',
      reserve: 80,
      weight: 178,
    },
    'benelux-en/news/20210212',
  ),
  gs(
    'SLGA009',
    'White Birch · Spring Drive',
    {
      diameter: 40,
      thickness: 11.8,
      length: 47.9,
      lugs: 22,
      movement: '9RA2 · Spring Drive',
      water: '10 bar',
      reserve: 120,
      weight: 176,
    },
    'nz-en/news/20220111',
  ),
];

function seiko(ref: string, name: string, details: Details, url: string): Watch {
  return { brand: 'Seiko', ref, name, specs: round(details), sources: [source('Seiko', url)] };
}
function prospex(ref: string, name: string, details: Details, region = 'global-en'): Watch {
  return seiko(
    ref,
    'Prospex ' + name,
    details,
    'https://www.seikowatches.com/' + region + '/products/prospex/' + ref.toLowerCase(),
  );
}
function presage(ref: string, name: string, details: Details): Watch {
  return seiko(
    ref,
    'Presage Cocktail Time · ' + name,
    details,
    'https://www.seikowatches.com/global-en/products/presage/' + ref.toLowerCase(),
  );
}
function usa(ref: string, name: string, details: Details): Watch {
  return seiko(
    ref,
    name,
    details,
    'https://seikousa.com/products/' + ref.replace(/K1$/, '').toLowerCase(),
  );
}
const diver1965 = {
  diameter: 40,
  thickness: 13,
  length: 46.4,
  lugs: 20,
  movement: '6R55',
  water: 300,
  reserve: 72,
  weight: 168,
};
const sports = {
  diameter: 42.5,
  thickness: 13.4,
  length: 46,
  lugs: 22,
  movement: '4R36',
  water: 100,
  reserve: 41,
};
const sportsGMT = { ...sports, thickness: 13.6, movement: '4R34' };
const cocktail = {
  diameter: 40.5,
  thickness: 11.8,
  lugs: 20,
  movement: '4R35',
  water: '5 bar',
  reserve: 41,
};
const cocktail38 = { ...cocktail, diameter: 38.5, length: 45.4, weight: 63 };
function skx(ref: string, name: string): Watch {
  return {
    brand: 'Seiko',
    ref,
    name,
    specs: round({
      diameter: 42.5,
      thickness: 13.25,
      length: 46,
      lugs: 22,
      movement: '7S26',
      water: 200,
      reserve: 41,
    }),
    sources: [source('Tockory', 'https://tockory.com/learn-seiko-skx007-vs-skx009.html')],
  };
}
export const seikos: Watch[] = [
  skx('SKX007', 'SKX Diver · Black'),
  skx('SKX009', 'SKX Diver · Blue and red'),
  prospex(
    'SPB143J1',
    '1965 Diver · Grey',
    {
      diameter: 40.5,
      thickness: 13.2,
      length: 47.6,
      lugs: 20,
      movement: '6R35',
      water: 200,
      reserve: 70,
      weight: 180,
    },
    'ph-en',
  ),
  prospex('SPB453J1', '1965 Heritage Diver · Black', diver1965),
  prospex('SPB451J1', '1965 Heritage Diver · Blue', diver1965),
  prospex(
    'SPB077J1',
    '1968 Diver',
    {
      diameter: 44,
      thickness: 12.7,
      length: 51,
      lugs: 20,
      movement: '6R15',
      water: 200,
      reserve: 50,
      weight: 184,
    },
    'ph-en',
  ),
  prospex(
    'SPB153J1',
    '1970 Diver · Green',
    {
      diameter: 42.7,
      thickness: 13.2,
      length: 46.6,
      lugs: 20,
      movement: '6R35',
      water: 200,
      reserve: 70,
      weight: 111,
    },
    'uk-en',
  ),
  prospex('SPB317J1', 'Slim Turtle', {
    diameter: 41,
    thickness: 12.3,
    length: 46.9,
    lugs: 20,
    movement: '6R35',
    water: 200,
    reserve: 70,
    weight: 100,
  }),
  prospex('SPB155J1', 'Baby Alpinist · Green', {
    diameter: 38,
    thickness: 12.9,
    length: 46,
    lugs: 20,
    movement: '6R35',
    water: '20 bar',
    reserve: 70,
    weight: 144,
  }),
  seiko(
    'SPB121J1',
    'Prospex Alpinist · Green',
    { diameter: 39.5, thickness: 13.2, length: 46.4, movement: '6R35', water: '20 bar', reserve: 70 },
    'https://seikoboutique.com.my/product/spb121j1/',
  ),
  seiko(
    'SSC813P1',
    'Prospex Speedtimer · Panda',
    {
      diameter: 39,
      thickness: 13.3,
      length: 45.5,
      lugs: 20,
      movement: 'V192 · Solar',
      water: '10 bar',
      reserve: '6 months',
      weight: 161,
    },
    'https://www.seikowatches.com/middleeast-en/products/prospex/ssc813',
  ),
  seiko(
    'SSC911P1',
    'Prospex Speedtimer · Silver',
    {
      diameter: 41.4,
      thickness: 13,
      length: 45.9,
      lugs: 21,
      movement: 'V192 · Solar',
      water: '10 bar',
      reserve: '6 months',
      weight: 164,
    },
    'https://www.seikowatches.com/global-en/products/prospex/ssc911',
  ),
  usa('SRPD55K1', '5 Sports · Black', sports),
  usa('SRPD51K1', '5 Sports · Blue', sports),
  usa('SRPD65K1', '5 Sports · Black coating', sports),
  usa('SRPE57K1', '5 Sports · Gold accents', {
    ...sports,
    diameter: 40,
    thickness: 11.5,
    length: 44.6,
    lugs: 20,
  }),
  usa('SRPK29K1', '5 Sports · 38 Black', {
    ...sports,
    diameter: 38,
    thickness: 12.1,
    length: 44.2,
    lugs: 20,
  }),
  usa('SRPG27K1', '5 Sports Field · Black', {
    ...sports,
    diameter: 39.4,
    thickness: 13.2,
    length: 48.1,
    lugs: 20,
  }),
  usa('SRPE93K1', 'Prospex Turtle · Black', {
    diameter: 45,
    thickness: 13.42,
    lugs: 22,
    movement: '4R36',
    water: 200,
    reserve: 41,
  }),
  usa('SSK001K1', '5 Sports GMT · Black', sportsGMT),
  usa('SSK003K1', '5 Sports GMT · Blue', sportsGMT),
  usa('SSK005K1', '5 Sports GMT · Orange', sportsGMT),
  usa('SSK023K1', '5 Sports Field GMT', { ...sportsGMT, diameter: 39.4, length: 47.9, lugs: 20 }),
  presage('SRPB41J1', 'Blue', { ...cocktail, weight: 135 }),
  presage('SRPB43J1', 'Skydiving', { ...cocktail, weight: 70 }),
  presage('SRPD37J1', 'Mockingbird', { ...cocktail, length: 47.5, weight: 70 }),
  presage('SRPE43J1', 'Old Clock', cocktail38),
  presage('SRPE45J1', 'Mojito', cocktail38),
  presage('SSA343J1', 'Power Reserve', { ...cocktail, thickness: 14.4, movement: '4R57', weight: 84 }),
];

function orient(ref: string, name: string, details: Details): Watch {
  return {
    brand: 'Orient',
    ref,
    name,
    specs: round(details),
    sources: [source('Orient USA', 'https://www.orientwatchusa.com/products/' + ref.toLowerCase())],
  };
}
const kamasu = {
  diameter: 41.8,
  thickness: 12.8,
  length: 47,
  lugs: 22,
  movement: 'F6922',
  water: 200,
  reserve: 40,
  crystal: 'Sapphire',
};
const bambino = {
  diameter: 38.4,
  thickness: 12.5,
  length: 44,
  lugs: 20,
  movement: 'F6724',
  water: 30,
  reserve: 40,
  crystal: 'Mineral',
};
export const orients: Watch[] = [
  orient('RA-AA0001B39B', 'Kamasu · Black', kamasu),
  orient('RA-AA0002L39B', 'Kamasu · Blue', kamasu),
  orient('RA-AA0003R39B', 'Kamasu · Red', { ...kamasu, diameter: 41.88 }),
  orient('RA-AA0004E39B', 'Kamasu · Green', { ...kamasu, length: 46.8 }),
  orient('RA-AC0M04Y30B', 'Bambino Version 7 · Champagne', bambino),
  orient('RA-AC0M03S30B', 'Bambino Version 7 · White', bambino),
];

// Casio lists L × W × H. Retain the distinction between width and diameter.
function casio(
  ref: string,
  name: string,
  size: [number, number, number],
  weight: number,
  water: number | undefined,
  battery: number | 'solar',
  region = 'intl',
): Watch {
  const [length, width, thickness] = size;
  const family = name.startsWith('G-Shock') ? 'gshock' : 'casio';
  const url = 'https://www.casio.com/' + region + '/watches/' + family + '/product.' + ref + '/';
  return {
    brand: 'Casio',
    ref,
    name,
    specs: {
      'Case width': width + ' mm',
      Thickness: thickness + ' mm',
      'Case length': length + ' mm',
      'Water resistance': water ? water + ' m' : 'Water resistant',
      Weight: weight + ' g',
      ...(battery === 'solar' ? { Power: 'Tough Solar' } : { 'Battery life': battery + ' years' }),
    },
    sources: [source('Casio', url)],
  };
}
export const casios: Watch[] = [
  casio('MDV-106-1AV', 'Duro · Black', [48.5, 44.2, 12.1], 92, 200, 3, 'ca-en'),
  casio('F-91W-1', 'F-91W · Classic', [38.2, 35.2, 8.5], 21, undefined, 7),
  casio('A168WA-1', 'A168 · Vintage', [38.6, 36.3, 9.6], 50, undefined, 7),
  casio('A158WA-1', 'A158 · Vintage', [36.8, 33.2, 8.2], 46, undefined, 7),
  casio('AE-1200WH-1AV', 'World Time · Resin', [45, 42.1, 12.5], 39, 100, 10),
  casio('AE-1200WHD-1AV', 'World Time · Steel bracelet', [45, 42.1, 12.5], 91, 100, 10),
  casio('F-105W-1A', 'F-105W · Illuminator', [39, 35.4, 9.6], 21, undefined, 7),
  casio('W-800H-1AV', 'W-800H · Dual Time', [44.2, 36.8, 13.4], 37, 100, 10),
  casio('DW-5600UE-1', 'G-Shock DW-5600UE', [48.9, 42.8, 13.4], 52, 200, 5),
  casio('DW-5600E-1V', 'G-Shock DW-5600E', [48.9, 42.8, 13.4], 53, 200, 2, 'us'),
  casio('GW-M5610U-1', 'G-Shock GW-M5610U', [46.7, 43.2, 12.7], 52, 200, 'solar', 'europe'),
  casio('GA-2100-1A1', 'G-Shock GA-2100 · Black', [48.5, 45.4, 11.8], 51, 200, 3),
  casio('GA-B2100-1A', 'G-Shock GA-B2100 · Solar', [48.5, 45.4, 11.9], 52, 200, 'solar'),
  casio('GMW-B5000D-1', 'G-Shock GMW-B5000D', [49.3, 43.2, 13], 167, 200, 'solar'),
];

function tsuyosa(ref: string, color: string, diameter: 37 | 40): Watch {
  return {
    brand: 'Citizen',
    ref,
    name: 'Tsuyosa ' + diameter + ' · ' + color,
    specs: round({
      diameter,
      thickness: diameter === 37 ? 11.5 : 11.7,
      movement: '8210',
      water: '5 bar',
      reserve: 42,
      crystal: 'Sapphire',
    }),
    sources: [source('Citizen', 'https://citizenwatch-global.com/news/2025/20250221_3/index.html')],
  };
}
export const citizens: Watch[] = [
  tsuyosa('NJ0150-81Z', 'Yellow', 40),
  tsuyosa('NJ0150-81X', 'Green', 40),
  tsuyosa('NJ0151-88M', 'Ice Blue', 40),
  tsuyosa('NJ0200-50L', 'Ice Blue', 37),
  tsuyosa('NJ0200-50Z', 'Pastel Pink', 37),
  tsuyosa('NJ0200-50X', 'Dark Green', 37),
];
