import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { extractTarget, findTargets } from '../src/extract';
import { readEvidence } from '../src/shared/reading';

const origin = 'https://www.chrono24.sg';
const filtered = '/tudor/ref-m79030n0001.htm';
const title = 'Tudor Black Bay Fifty-Eight';
function entry(id: number, price: string, name = title) {
  return (
    '<article class="listing-item wt-listing-item"><div class="listing-item-image">' +
    '<img alt="' +
    name +
    '" src="/' +
    id +
    '.jpg">' +
    '<img alt="Other view"><img alt="Case back"></div>' +
    '<a class="listing-item-link" href="/tudor/black-bay--id' +
    id +
    '.htm?show=1">' +
    name +
    '</a>' +
    '<div class="wt-listing-item-price">' +
    price +
    '</div>+ S$125 shipping</article>'
  );
}
function doc(html: string, path = filtered, heading = 'Tudor M79030N-0001') {
  return new JSDOM('<main><h1>' + heading + '</h1>' + html + '</main>', { url: origin + path }).window
    .document;
}
function inspect(page: Document, selector = 'img') {
  const e = extractTarget(page.querySelector(selector)!);
  assert.ok(e);
  return readEvidence(e, page.URL);
}
test('Chrono24 selects a single gallery card and distinguishes its reference filter', () => {
  const page = doc(entry(1, 'S$3,814') + entry(2, 'S$4,583'));
  const a = inspect(page);
  const b = inspect(page, 'article:nth-of-type(2) a');
  assert.equal(a.item.ref, 'M79030N-0001');
  assert.equal(a.fromFilter, true);
  assert.equal(a.item.confidence, 'suggestion');
  assert.equal(a.item.specs.Thickness, '11.9 mm');
  assert.equal(a.item.specs.Diameter, '39 mm');
  assert.equal(a.item.price?.amount, 3814);
  assert.equal(b.item.price?.amount, 4583);
  assert.equal(a.item.url, origin + '/tudor/black-bay--id1.htm');
  assert.equal(a.choices.length, 0);
  assert.equal(a.asking, undefined);
  assert.equal(findTargets(page).filter((x) => x.closest('article')).length, 2);
});
test('median excludes repeated IDs, hidden promos, accessories, other brands, variants and currencies', () => {
  const page = doc(
    [
      entry(1, 'S$3,814'),
      entry(2, 'S$4,583'),
      entry(3, 'S$4,400', title + ' 79030N'),
      entry(4, 'S$4,100', title + ' M79030N-0001'),
      entry(4, 'S$4,100'),
      entry(5, 'S$9,000', title + ' M79030B-0001'),
      entry(6, 'S$3,000', title + ' M79030N-0003'),
      entry(7, 'S$900', title + ' replacement strap only'),
      entry(8, 'S$2,300', 'Omega Seamaster'),
      entry(9, 'HK$32,000'),
      entry(10, 'Price on request'),
      entry(11, 'S$24 – S$26'),
      '<div hidden>' + entry(12, 'S$5,000') + '</div>',
      '<c24-sales-monitor-preview-app>' + entry(13, 'S$2,350') + '</c24-sales-monitor-preview-app>',
    ].join(''),
  );
  assert.deepEqual(inspect(page).asking, {
    count: 4,
    currency: 'SGD',
    median: 4250,
    low: 3814,
    high: 4583,
    url: origin + filtered,
  });
  const blue = inspect(page, 'article:nth-of-type(6) img');
  assert.equal(blue.item.ref, 'M79030B-0001');
  assert.equal(blue.asking, undefined);
  const other = inspect(page, 'article:nth-of-type(7) img');
  assert.notEqual(other.item.ref, 'M79030N-0001');
  assert.equal(extractTarget(page.querySelector('c24-sales-monitor-preview-app img')!), null);
});
test('ordinary searches and conflicting headers never inherit a reference or mix offers', () => {
  for (const p of [
    doc(entry(1, 'S$3,300'), '/search/index.htm'),
    doc(entry(1, 'S$3,300'), filtered, 'Tudor M79030B-0001'),
  ]) {
    const result = inspect(p);
    assert.ok(result.choices.length > 1);
    assert.equal(result.item.price?.amount, 3300);
    assert.equal(result.item.ref, undefined);
    assert.equal(result.asking, undefined);
  }
});
test('Chrono24 detail reads the seller reference and main price instead of model family or foreign estimate', () => {
  const p = doc(
    '<img class="listing-image-gallery-image" src="/1.jpg"><div class="wt-listing-detail-page-price">S$3,814</div>' +
      '<table class="watch-data-sheet"><tr><td>Brand</td><td>Tudor</td></tr><tr><td>Model</td><td>Black Bay Fifty-Eight</td></tr>' +
      '<tr><td>Reference number</td><td><a href="/tudor/ref-m79030n0001.htm">M79030N-0001</a></td></tr>' +
      '<tr><td>Year of production</td><td>2022</td></tr><tr><td>Condition</td><td><button>Very good</button>Extra notes</td></tr>' +
      '<tr><td>Price</td><td>US$3,000 (S$3,814)</td></tr></table>',
    '/tudor/black-bay-fifty-eight--id49288902.htm',
    title + ' Full set',
  );
  for (const sel of ['img', 'h1', '.wt-listing-detail-page-price']) {
    const r = inspect(p, sel);
    assert.equal(r.item.confidence, 'reference');
    assert.equal(r.item.ref, 'M79030N-0001');
    assert.equal(r.item.specs.Thickness, '11.9 mm');
    assert.equal(r.item.specs.Condition, 'Very good');
    assert.equal(r.item.specs.Year, '2022');
    assert.equal(r.item.price?.currency, 'SGD');
    assert.equal(r.item.price?.amount, 3814);
    assert.equal(r.fromFilter, undefined);
    assert.equal(r.otherListings, origin + filtered);
    assert.ok(r.quotes.some((quote) => quote.type === 'sale'));
  }
});

const jlc = 'Jaeger-LeCoultre';
const moonTitle = jlc + ' Master Ultra Thin Moon full set';

function moonPage(ref: string, href: string, heading = moonTitle) {
  return doc(
    '<img class="listing-image-gallery-image" src="/1.jpg"><div class="wt-listing-detail-page-price">S$8,009</div>' +
      '<table class="watch-data-sheet"><tr><th>Listing code</th><td>TZ7MY9</td></tr>' +
      '<tr><th>Brand</th><td>' +
      jlc +
      '</td></tr>' +
      '<tr><th>Reference number</th><td><a href="' +
      href +
      '">' +
      ref +
      '</a> (more)</td></tr>' +
      '<tr><th>Dealer product code</th><td>Q1368480</td></tr>' +
      '<tr hidden><th>Reference number</th><td>Q1368471</td></tr></table>',
    '/jaegerlecoultre/master-ultra-thin-moon--id50351722.htm',
    heading,
  );
}

test('the linked Chrono24 reference outranks conflicting title, listing and dealer codes', () => {
  const path = '/jaegerlecoultre/ref-1368420.htm';
  const old = inspect(moonPage('Q1368420', path + '?source=listing', moonTitle + ' Q1368430'));
  assert.equal(old.item.confidence, 'reference');
  assert.equal(old.item.ref, 'Q1368420');
  assert.equal(old.item.specs.Thickness, '9.9 mm');
  assert.equal(old.item.specs['Power reserve'], '38 h');
  assert.equal(old.item.price?.amount, 8009);
  assert.equal(old.otherListings, origin + path);
  assert.deepEqual(old.choices, []);
  assert.deepEqual(old.quotes, []);
  const sibling = inspect(moonPage('1368430', '/jaegerlecoultre/ref-q1368430.htm'));
  assert.equal(sibling.item.ref, '1368430');
  assert.equal(sibling.item.specs.Thickness, '9.3 mm');
  assert.equal(sibling.item.specs['Power reserve'], '70 h');
  assert.equal(sibling.quotes[0].ref, 'Q1368430');
  assert.equal(sibling.quotes[0].currency, 'SGD');
  assert.equal(sibling.quotes[0].amount, 17200);
  assert.match(sibling.quotes[0].url, /-q1368430$/);
  assert.equal(sibling.choices.length, 0);
});

test('a labelled but uncatalogued reference never substitutes a similar model or a mismatched link', () => {
  for (const url of ['/jaegerlecoultre/ref-1368430.htm', 'https://example.com/ref-1368431.htm']) {
    const reading = inspect(moonPage('Q1368431', url, moonTitle + ' Q1368430'));
    assert.equal(reading.item.ref, 'Q1368431');
    assert.equal(reading.otherListings, undefined);
    assert.equal(reading.item.specs.Thickness, undefined);
    assert.equal(reading.item.confidence, 'page');
    assert.deepEqual(reading.choices, []);
    assert.deepEqual(reading.quotes, []);
  }
  const unknown = inspect(
    doc(
      '<table class="watch-data-sheet"><tr><th>Brand</th><td>Tudor</td></tr>' +
        '<tr><th>Reference no.</th><td>M79030N-0003</td></tr></table>',
      '/tudor/black-bay--id55123.htm',
      'Tudor Black Bay 58 full set',
    ),
    'h1',
  );
  assert.equal(unknown.item.ref, 'M79030N-0003');
  assert.deepEqual(unknown.choices, []);
  assert.deepEqual(unknown.quotes, []);
});

test('the JLC filter allows a missing Q prefix but excludes different Moon variants', () => {
  const result = inspect(
    doc(
      [
        entry(1, 'S$8,009', moonTitle),
        entry(2, 'S$8,500', moonTitle + ' Q1368420'),
        entry(3, 'S$7,900', moonTitle + ' 1368420'),
        entry(4, 'S$12,000', moonTitle + ' Q1368430'),
        entry(5, 'S$12,500', moonTitle + ' 1368431'),
      ].join(''),
      '/jaegerlecoultre/ref-1368420.htm',
      jlc + ' Q1368420',
    ),
  );
  assert.equal(result.fromFilter, true);
  assert.equal(result.item.ref, 'Q1368420');
  assert.equal(result.asking?.count, 3);
  assert.equal(result.asking?.median, 8009);
});

test('unfiltered cards use their own printed reference and preserve the full configuration', () => {
  const search = '/search/index.htm';
  const link = '<a href="/jaegerlecoultre/ref-1368420.htm">Q1368420</a>';
  const page = doc(
    entry(1, 'S$8,009', moonTitle).replace('</article>', link + '</article>') +
      entry(2, 'S$9,600', moonTitle + ' Q1368480'),
    search,
    'Watches',
  );
  const first = inspect(page);
  assert.equal(first.item.ref, 'Q1368420');
  assert.equal(first.otherListings, origin + '/jaegerlecoultre/ref-1368420.htm');
  assert.equal(first.item.specs.Thickness, '9.9 mm');
  assert.equal(first.fromFilter, false);
  assert.equal(inspect(page, 'article:nth-of-type(2) img').item.ref, 'Q1368480');

  for (const sku of ['126334 0003', '126334 – 0003', '126334-0003']) {
    const other = inspect(doc(entry(1, 'S$12,000', 'Rolex Datejust ' + sku), search));
    assert.equal(other.item.ref, '126334-0003');
    assert.match(other.item.sources[0].url, /m126334-0003$/);
    assert.deepEqual(other.quotes, []);
  }
  for (const label of ['Rolex 124060 0002', moonTitle + ' Q1368430-001']) {
    const unknown = inspect(doc(entry(1, 'S$8,009', label), search));
    assert.notEqual(unknown.item.confidence, 'reference');
    assert.deepEqual(unknown.quotes, []);
  }
});

test('a conflicting printed reference cannot join the page median', () => {
  const page = doc(
    entry(1, 'S$3,800') +
      entry(2, 'S$4,000') +
      entry(3, 'S$7,200').replace('<article ', '<article data-reference="M79030B-0001" '),
  );
  const result = inspect(page);
  assert.equal(result.asking, undefined);
  const last = inspect(page, 'article:nth-of-type(3) img');
  assert.equal(last.item.ref, 'M79030B-0001');
  assert.equal(last.fromFilter, false);
  assert.equal(last.asking, undefined);
});

test('a missing brand row cannot let an indexed reference override a conflicting maker', () => {
  const p = moonPage('Q1368430', '/jaegerlecoultre/ref-1368430.htm', 'Omega Seamaster');
  p.querySelectorAll('tr')[1].remove();
  const reading = inspect(p);
  assert.equal(reading.item.brand, 'Omega');
  assert.equal(reading.item.confidence, 'page');
  assert.deepEqual(reading.quotes, []);
  assert.deepEqual(reading.item.sources, []);
  p.querySelector('h1')!.textContent = moonTitle;
  assert.equal(inspect(p).item.confidence, 'reference');
});

test('a shared base number cannot attach a particular dial or bracelet price to the listing', () => {
  const page = doc(
    '<table class="watch-data-sheet"><tr><th>Brand</th><td>Rolex</td></tr>' +
      '<tr><th>Reference number</th><td>126334</td></tr></table>' +
      '<div class="wt-listing-detail-page-price">S$14,500</div>',
    '/rolex/datejust--id12345.htm',
    'Rolex Datejust 41',
  );
  for (const item of [
    inspect(page, 'h1'),
    inspect(doc(entry(1, 'S$14,500', 'Rolex Datejust 126334'), '/search/index.htm')),
  ]) {
    assert.equal(item.item.confidence, 'page');
    assert.equal(item.item.ref, '126334');
    assert.equal(item.item.price?.amount, 14500);
    assert.ok(item.needsVariant);
    assert.deepEqual(item.item.sources, []);
    assert.deepEqual(item.choices, []);
    assert.deepEqual(item.quotes, []);
  }
  page.querySelector('tr:nth-of-type(2) td')!.textContent = '126334-0028';
  const exact = inspect(page, 'h1');
  assert.equal(exact.item.confidence, 'reference');
  assert.equal(exact.item.ref, '126334-0028');
  assert.ok(exact.quotes.length);
});

test('a localised data sheet can identify the product from a single matching reference link', () => {
  const p = moonPage('Q1368420', '/jaegerlecoultre/ref-1368420.htm');
  const rows = p.querySelectorAll('tr');
  rows[1].querySelector('th')!.textContent = 'Marke';
  rows[2].querySelector('th')!.textContent = 'Referenznummer';
  assert.equal(inspect(p).item.ref, 'Q1368420');
  rows[2].querySelector('a')!.href = '/jaegerlecoultre/ref-1368430.htm';
  assert.equal(inspect(p).item.ref, undefined);
});
