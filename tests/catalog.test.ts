import test from 'node:test';
import assert from 'node:assert/strict';
import { matchWatch, watches } from '../src/catalog';
import { models } from '../src/visual/models';
import { rolexVariants } from '../src/catalog/rolex';

function single(text: string, ref: string, kind: 'reference' | 'name' = 'reference') {
  const result = matchWatch(text);
  assert.equal(result?.kind, kind, text);
  assert.deepEqual(
    result?.matches.map((w) => w.ref),
    [ref],
    text,
  );
}

function ambiguous(text: string, ...refs: string[]) {
  const result = matchWatch(text);
  assert.equal(result?.kind, 'ambiguous', text);
  const matched = result!.matches.map((w) => w.ref);
  assert.ok(matched.length >= 2, text);
  assert.equal(new Set(matched).size, matched.length, text);
  for (const ref of refs) assert.ok(matched.includes(ref), text + ' should include ' + ref);
}

test('every watch has a unique, round-trippable reference and attributed dimensions', () => {
  const ids = new Set<string>();
  for (const watch of watches) {
    const { ref, brand, name, specs, sources } = watch;
    const key = ref.toLowerCase().replace(/[^a-z0-9]/g, '');
    assert.equal(ids.has(key), false, ref);
    ids.add(key);
    if (/^\d{1,4}$/.test(key)) assert.equal(matchWatch(ref), null);
    else {
      single(ref, ref);
      single(key, ref);
    }
    single(brand + ' ' + name + ' ' + ref.toLowerCase(), ref);
    assert.match(specs.Diameter || specs['Case width'], /^\d+(?:\.\d+)? mm$/, ref);
    assert.match(specs.Thickness, /^(?:≈ )?\d+(?:\.\d+)? mm$/, ref);
    assert.ok(specs['Water resistance'], ref);
    assert.ok(sources.length, ref);
    for (const { label, url } of sources) {
      assert.ok(label, ref);
      assert.equal(new URL(url).protocol, 'https:', ref);
    }
  }
});

test('each visual model resolves to the same local reference', () => {
  for (const model of models) {
    single(model.brand + ' ' + model.ref, model.ref);
    single(model.brand + ' ' + model.name + ' ' + model.ref, model.ref);
  }
});

test('normalizes common reference formats without guessing arbitrary prefixes', () => {
  single('Black Bay Fifty-Eight 79030N', 'M79030N-0001', 'name');
  single('TUDOR 79030N 2024 full set', 'M79030N-0001', 'name');
  single('Tudor 79030N 79030N-0001', 'M79030N-0001');
  single('Tudor 79030N-0001 79030N', 'M79030N-0001');
  single('Black Bay 58 M79030B‑0001 39 mm M79030B-0001', 'M79030B-0001');
  single('Tudor M79030N - 0001', 'M79030N-0001');
  single('Speedmaster 31030425001002', '310.30.42.50.01.002');
  single('Omega ref 310 30 42 50 01 001', '310.30.42.50.01.001');
  single('Rolex 124060 USD 13,000', '124060');
  single('NOMOS Tangente Ref. 139 USD 1,200', '139');
  single('Rolex · M124060-0001', '124060');
  single('m126610ln-0001', '126610LN');
  single('Rolex Submariner 126610 LN', '126610LN');
  single('ＴＩＳＳＯＴ T1374071104100', 'T137.407.11.041.00');
  single('Grand Seiko SBGA211G', 'SBGA211');
  single('Seiko SPB 143', 'SPB143J1');
  single('SRPD55', 'SRPD55K1');
  single('Patek Philippe 5811/1G-001', '5811/1G-001');
  single('Luxury Watch AP 15510ST.OO.1320ST.07', '15510ST.OO.1320ST.07');
  single('JLC Q3858522', '3858522');
  single('Reverso 385.85.22', '3858522');
  single('Sinn 556.010', '556.010');
  single('Panerai PAM 1312', 'PAM01312');
  single('Oris Aquis Date 01-733-7730-4135-07-8-24-05PEB', '01 733 7730 4135-07 8 24 05PEB');
  single('Longines L38024636', 'L3.802.4.63.6');
  single('Seiko SKX009K2', 'SKX009');
  single('Casio F91W', 'F-91W-1', 'name');
  single('G-SHOCK DW5600UE-1', 'DW-5600UE-1');
  single('Cartier Santos CRWSSA0029', 'WSSA0029');
  single('Orient Kamasu RA-AA0003R19A', 'RA-AA0003R39B');
});

test('uses only verified Rolex configurations even when the base reference is repeated', () => {
  for (const [ref, suffix] of Object.entries(rolexVariants)) {
    single('m' + ref.toLowerCase() + '-' + suffix, ref);
    single(ref + '-' + suffix, ref);
    single('Rolex ' + ref + suffix, ref);
    assert.equal(matchWatch('Rolex ' + ref + ' M' + ref + '-0999'), null, ref);
  }
  for (const title of [
    'Rolex GMT-Master II M126710BLRO-0001',
    'Rolex GMT-Master II 126710 BLRO 0001',
    'Rolex Datejust 126334-0003',
    'Rolex Datejust 126200-0001',
    'Rolex Cosmograph Daytona 126500LN-0002',
    'Rolex Submariner 124060-0002',
    'M1240600002',
    'Rolex Explorer II M226570-0001',
    'Rolex GMT-Master II 126710BLNR-0003',
  ])
    assert.equal(matchWatch(title), null, title);
  single('Rolex 124060 2024 full set', '124060');
});

test('distinguishes diameter, width, lug spacing and case revisions', () => {
  const specs = (ref: string) => matchWatch(ref)!.matches[0].specs;
  assert.equal(specs('M79030N-0001').Diameter, '39 mm');
  assert.equal(specs('M79030N-0001').Thickness, '11.9 mm');
  assert.equal(specs('M79030N-0001')['Lug to lug'], '47.5 mm');
  assert.equal(specs('M79030N-0001')['Lug width'], '20 mm');
  assert.equal(specs('M7939A1A0NU-0001').Thickness, '11.7 mm');
  assert.equal(specs('310.30.42.50.01.001').Thickness, '13.54 mm');
  assert.equal(specs('310.30.42.50.01.002').Thickness, '13.18 mm');
  assert.equal(specs('F91W')['Case width'], '35.2 mm');
  assert.equal(specs('F91W').Diameter, undefined);
  assert.equal(specs('WSSA0029')['Case width'], '35.1 mm');
  assert.equal(specs('WSSA0029').Diameter, undefined);
});

test('resolves distinctive model names as name matches only', () => {
  single('Tudor Black Bay Fifty-Eight Navy Blue', 'M79030B-0001', 'name');
  single('BB58 GMT', 'M7939G1A0NRU-0001', 'name');
  single('Tudor Black Bay 58 Burgundy', 'M7939A1A0RU-0001', 'name');
  single('Tudor Pelagos 39', 'M25407N-0001', 'name');
  single('Rolex Explorer 40mm', '224270', 'name');
  single('Rolex Explorer 36mm 3230', '124270', 'name');
  single('Citizen Tsuyosa yellow', 'NJ0150-81Z', 'name');
  single('Hamilton Murph 38mm white', 'H70405710', 'name');
  single('Longines Spirit Zulu Time 39mm blue', 'L3.802.4.93.6', 'name');
  single('Audemars Piguet Royal Oak 15500ST Blue', '15500ST.OO.1220ST.01', 'name');
  single('Sinn 556 I', '556.010', 'name');
  single('NOMOS Orion 38 Midnight Blue', '389', 'name');
  single('TAG Heuer Monaco Calibre 11 Steve McQueen', 'CAW211P.FC6356', 'name');
  single('NOMOS Tangente Ref. 139', '139');
  single('Nomos Club Campus 708', '708');
  single('Rolex Submariner No Date 41 mm', '124060', 'name');
  single('Grand Seiko Snowflake', 'SBGA211', 'name');
  single('Grand Seiko White Birch Hi-Beat', 'SLGH005', 'name');
  single('Omega Speedmaster Professional 3861 Hesalite', '310.30.42.50.01.001', 'name');
  single('Cartier Santos Medium Silver', 'WSSA0029', 'name');
  single('Tissot PRX Powermatic 80 Carbon 40.5 mm', 'T137.907.97.201.00', 'name');
  single('Rolex Submariner No Date 41mm USD 13000', '124060', 'name');
  single('Omega x Swatch MoonSwatch Mission to the Moon', 'SO33M100', 'name');
  single('IWC Mark XX Blue Bracelet', 'IW328204', 'name');
  single('JLC Reverso Tribute Small Seconds Blue', 'Q397848J', 'name');
  single('Cartier Tank Must XL', 'WSTA0053', 'name');
  single('Omega Seamaster Aqua Terra 38 mm Blue', '220.10.38.20.03.001', 'name');
  single('Tudor Black Bay 58 Black Bay 58 Navy Blue', 'M79030B-0001', 'name');
  single('Orient Kamasu Red', 'RA-AA0003R39B', 'name');
});

test('offers choices for underspecified families and conflicting references', () => {
  ambiguous('Rolex Explorer 36', '124270', '114270');
  ambiguous('Tudor BB58', 'M79030N-0001', 'M79030B-0001');
  ambiguous('Tudor Black Bay 58 Black', 'M79030N-0001', 'M7939A1A0NU-0001');
  ambiguous('Omega Speedmaster Moonwatch', '310.30.42.50.01.001', '310.30.42.50.01.002');
  ambiguous('AP 15510ST', '15510ST.OO.1320ST.06', '15510ST.OO.1320ST.07');
  ambiguous('Rolex Cosmograph Daytona', '116500LN', '126500LN');
  ambiguous('Patek Philippe Nautilus', '5711/1A-010', '5811/1G-001');
  ambiguous('Hamilton Khaki Field Mechanical', 'H69439931', 'H69439511');
  ambiguous('Grand Seiko White Birch', 'SLGA009', 'SLGH005');
  ambiguous('Tissot PRX Powermatic 80', 'T137.407.11.041.00', 'T137.207.11.041.00');
  ambiguous('Rolex Submariner Date', '126610LN', '126610LV');
  ambiguous('M79030B-0001 or M79030N-0001', 'M79030B-0001', 'M79030N-0001');
  ambiguous('Rolex 124060 vs Seiko SPB143', '124060', 'SPB143J1');
  ambiguous('124060 vs 126610LN', '124060', '126610LN');
});

test('rejects unsupported variants and numeric collisions', () => {
  for (const text of [
    '',
    'just a watch',
    'Rolex',
    'Seiko',
    'a snowflake',
    'Explorer 36',
    'PRX',
    'NOMOS 101 USD',
    'NOMOS Orion 38 Midnight Blue 388',
    'NOMOS Tangente Ref. 105',
    'NOMOS $1,389',
    'TAG Heuer Monaco Calibre 11 Blue CAW211Q.FC6544',
    'Sinn 556 I 556.011',
    'Rolex Submariner 16610 LV',
    'AP Royal Oak 15500ST Black',
    'Book NOMOS 101 introduction',
    'Casio GA-2100-1A',
    'Tudor Black Bay 58 Blue 44 mm',
    'Grand Seiko White Birch SLGA005',
    'Seiko SPB143 J2',
    'Omega x Swatch Mission to the Moonphase',
    'Cartier Santos 100',
    'AP Royal Oak 15510ST.OO.1320ST.04',
    'F-91W-7',
    'GX-124060A',
    'SPB143XYZ',
    'XSBGA211',
    'SBGA2110',
    '1124060',
    'Tudor Black Bay 58 M79030N-0002',
    'Tudor Black Bay 58 79030B - 0003',
    'Rolex Explorer 124273',
    'Rolex Submariner Date 16613',
    'Rolex Submariner 16613LB',
    'Omega Speedmaster 310.30.42.50.99.008',
    'Tissot PRX T137.407.11.888.00',
    'SKU 124060',
    'Camera model 124060',
    'Watch 139',
    'PO Box 101',
    'Order 3858522',
    'Invoice #556.010',
    'USD 556.010',
    'Sinn 556 I RS',
    'Apple Watch 3858522',
    'Apple Watch 556.010',
    'NOMOS 389 USD',
    'Rolex 124 060',
    'Catalog 708',
    'Reference 164',
    'Apple Watch 124060',
    'Watch $124060',
    'Watch 124060 USD',
    'Watch 124,060',
    'Watch 124060.99',
    '📚 124060 books',
  ])
    assert.equal(matchWatch(text), null, text);
});

test('does not transfer the price of an accessory to the watch', () => {
  for (const text of [
    'Replacement strap for Casio F91W',
    'Tudor BB58 bracelet only',
    'Black rubber strap compatible with SPB143',
    'Sapphire caseback for SBGA211',
    '126610LN replacement bezel',
    'Seiko SRPD55 aftermarket dial',
    'Spring bars for M79030N',
    'Leather strap for Rolex 124060',
    'Screen protector for Casio F-91W',
    'Replica Rolex Submariner 124060',
    'Casio F-91W watch band',
    'Seiko SKX007 compatible bracelet',
    'For Seiko SPB143J1 Leather Band 20mm',
    'Seiko SKX007 watch strap',
    'Rolex link 124060',
    'Rolex 126610LN bracelet',
    'Tissot PRX 40mm watch strap T85204200',
    'Official Tissot PRX Strap T852.048.462 · Front view of Tissot Official Black PRX 40mm Rubber Strap',
    'Diver homage to Black Bay 58',
    'Upgrade kit for F91W',
  ])
    assert.equal(matchWatch(text), null, text);
  single('Tudor M79030N-0001 with black rubber strap', 'M79030N-0001');
  single('Tudor M79030N-0001 on steel bracelet', 'M79030N-0001');
  single('Seiko SPB143 with box and papers', 'SPB143J1');
});

test('uses the reference spelling expected by each source', () => {
  const product = (ref: string) => new URL(matchWatch(ref)!.matches[0].sources[0].url);
  assert.equal(product('SRPD55K1').pathname, '/products/srpd55');
  assert.equal(product('T137.407.11.041.00').pathname, '/en-us/T1374071104100.html');
  assert.equal(product('M79000N-0001').pathname, '/en/watches/black-bay-54/m79000n-0001');
  assert.equal(product('SBGA211').pathname, '/us-en/collections/sbga211g');
  assert.equal(product('5811/1G-001').pathname, '/en/collection/nautilus/5811-1g-001');
});
