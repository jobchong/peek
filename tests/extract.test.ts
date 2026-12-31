import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { extractSelection, extractTarget, findTargets } from '../src/extract';
import { parsePrice } from '../src/extract/money';

const page = (body: string, head = '', path = '/item') =>
  new JSDOM(`<!doctype html><head>${head}</head><body>${body}</body>`, {
    url: 'https://shop.example' + path,
  }).window.document;
const json = (obj: unknown) => '<script type="application/ld+json">' + JSON.stringify(obj) + '</script>';
function at(doc: Document, selector = 'img') {
  const node = doc.querySelector(selector);
  assert.ok(node, selector);
  const result = extractTarget(node);
  assert.ok(result, selector);
  return result;
}

test('a product gallery uses its own JSON-LD, nested identities, dimensions and current offer', () => {
  const doc = page(
    '<main><h1>Camera Kit</h1><img src="/cam.jpg" alt="Camera Kit"></main>',
    json({
      '@graph': [
        { '@id': '#vendor', '@type': 'Brand', name: 'Zoom' },
        { '@id': '#offer', '@type': 'Offer', price: 1899.99, priceCurrency: 'SGD' },
        {
          '@type': 'Product',
          brand: { '@id': '#vendor' },
          name: 'Camera Kit',
          mpn: 'RC-7',
          sku: '74425',
          offers: { '@id': '#offer' },
          image: [{ url: '/cam.jpg' }],
          weight: { value: 480, unitCode: 'GRM' },
          additionalProperty: [
            { name: 'Sensor', value: 'Full-frame' },
            { name: 'Focal length', value: 50, unitText: 'mm' },
          ],
        },
      ],
    }),
  );
  const ev = at(doc);
  assert.equal(ev.title, 'Camera Kit');
  assert.equal(ev.kind, 'product');
  assert.equal(ev.reference, 'RC-7');
  assert.equal(ev.brand, 'Zoom');
  assert.equal(ev.price?.amount, 1899.99);
  assert.equal(ev.price?.currency, 'SGD');
  assert.equal(ev.facts.Weight, '480 g');
  assert.equal(ev.facts.Sensor, 'Full-frame');
  assert.equal(ev.facts['Focal length'], '50 mm');
  assert.equal(ev.image, 'https://shop.example/cam.jpg');
  assert.equal(ev.structured, true);
  assert.match(ev.text, /74425/);
});

test('listing grids isolate each price, link and reference, including overlaid links', () => {
  const doc = page(
    `
    <h1>Browse shoes</h1>
    <div class="product-card"><a href="/p/red"><img alt="Ruby trainer"></a>
      <h3>Ruby trainer</h3><div class="product-price">S$319</div></div>
    <div class="product-card"><a class="overlay" href="/p/blue"></a>
      <a href="/p/blue"><img alt="Ocean trainer"></a><h3>Ocean trainer</h3>
      <div class="product-price"><s>S$329</s><span class="sale-price">S$179</span></div></div>
    `,
    json({
      '@type': 'ItemList',
      itemListElement: [
        { item: { '@type': 'Product', name: 'Ruby trainer', sku: 'BT-432', url: '/p/red' } },
        { item: { '@type': 'Product', name: 'Ocean trainer', sku: 'BLU-1', url: '/p/blue' } },
      ],
    }),
  );
  for (const selector of ['.overlay', 'div:last-child h3', 'div:last-child img']) {
    const ev = at(doc, selector);
    assert.equal(ev.title, 'Ocean trainer');
    assert.equal(ev.reference, 'BLU-1');
    assert.equal(ev.price?.amount, 179);
    assert.equal(ev.price?.currency, 'SGD');
    assert.equal(ev.url, 'https://shop.example/p/blue');
    assert.doesNotMatch(ev.text, /Ruby|319|432/);
  }
});

test('an image in a related card never inherits a main product’s attributes', () => {
  const doc = page(
    `<main>
    <h1>Example watch</h1><img alt="Example watch" src="/watch.png">
    <article><a href="/other"><img alt="Steel strap"></a><strong>Steel strap</strong><span>$60</span></article>
    <img alt="Newsletter signup" src="/mail.png">
  </main>`,
    json({
      '@type': 'Product',
      name: 'Example watch',
      mpn: 'W-123',
      offers: { priceCurrency: 'USD', price: 1800 },
    }),
  );
  assert.equal(at(doc).price?.amount, 1800);
  const strap = at(doc, 'article img');
  assert.equal(strap.title, 'Steel strap');
  assert.equal(strap.reference, undefined);
  assert.equal(strap.price?.amount, 60);
  assert.equal(strap.price?.currency, '');
  assert.doesNotMatch(strap.text, /Example|W-123/);
  assert.equal(at(doc, '[alt^="Newsletter"]').price, undefined);
});

test('visible storefront prices and multi-measurement watch tables take precedence', () => {
  const doc = page(
    `<main><div class="productMain"><img alt="X42"><h1>X42</h1>
    <div class="_price">SGD1,520.20</div></div>
    <div class="productSpec"><dl><dt>Movement Type</dt><dd>Automatic</dd>
     <dt>Case Size</dt><dd>Thickness : 13.4 mm<br>Diameter : 42.5 mm<br>Lug-to-lug : 46.0 mm</dd>
     <dt>Power reserve</dt><dd>41 hours</dd></dl>
     <table><tr><th>Water Resistance:</th><td>10 bar</td></tr><tr><th>Band width:</th><td>22 mm</td></tr></table>
    </div>
    <a class="card-product" href="/Y43"><img alt="Y43"><div class="_price">SGD1,410</div></a>
    </main>`,
    json({ '@type': 'Product', name: 'X42', offers: { priceCurrency: 'USD', price: 1700 } }),
  );
  const ev = at(doc);
  assert.equal(ev.price?.amount, 1520.2);
  assert.equal(ev.price?.currency, 'SGD');
  assert.deepEqual(ev.facts, {
    Diameter: '42.5 mm',
    Thickness: '13.4 mm',
    'Lug to lug': '46.0 mm',
    Movement: 'Automatic',
    'Water resistance': '10 bar',
    'Power reserve': '41 hours',
    'Lug width': '22 mm',
  });
  assert.equal(at(doc, '.card-product img').price?.amount, 1410);
});

test('semantically named product image tiles are still part of their gallery', () => {
  const doc = page(
    `<div class="product-detail">
    <div class="gallery"><img class="product-tile" itemprop="image" alt="Front view of the watch Sample 40mm"></div>
    <h1>Sample</h1>
    <div class="row details" aria-label="Case thickness (mm) 10.93">
      <div aria-hidden="true">Case thickness (mm)</div><div aria-hidden="true">10.93</div>
    </div></div>`,
    json({ '@type': 'Product', name: 'Sample 40mm', mpn: 'T-137' }),
  );
  const ev = at(doc);
  assert.equal(ev.title, 'Sample 40mm');
  assert.equal(ev.facts.Thickness, '10.93 mm');
  assert.equal(ev.url, 'https://shop.example/item');
});

test('microdata and Open Graph work in the absence of valid JSON-LD', () => {
  const doc = page(
    `<div itemscope itemtype="https://schema.org/Product">
    <span itemprop="brand" itemscope><meta itemprop="name" content="Acme">Acme</span>
    <img src="img.png"><h2 itemprop="name">Hand mixer</h2><meta itemprop="sku" content="MX1">
    <div itemprop="offers"><meta itemprop="price" content="730.50"><meta itemprop="priceCurrency" content="EUR"></div>
    <meta itemprop="color" content="Blue"></div>`,
    '<script type="application/ld+json">broken JSON</script>',
  );
  const ev = at(doc);
  assert.equal(ev.title, 'Hand mixer');
  assert.equal(ev.reference, 'MX1');
  assert.equal(ev.brand, 'Acme');
  assert.equal(ev.price?.amount, 730.5);
  assert.equal(ev.price?.currency, 'EUR');
  assert.equal(ev.facts.Color, 'Blue');
  const og = page(
    '<img src="/abc.png">',
    `
    <meta property="og:type" content="product"><meta property="og:image" content="/abc.png">
    <meta property="og:title" content="Watch 8"><meta property="product:brand" content="Acme">
    <meta property="product:price:amount" content="900"><meta property="product:price:currency" content="HKD">`,
  );
  assert.equal(at(og).title, 'Watch 8');
  assert.equal(at(og).price?.currency, 'HKD');
});

test('unresolved variants and aggregate prices never become a made-up point price', () => {
  const variants = json({
    '@type': 'ProductGroup',
    name: 'Sweater',
    brand: 'Acme',
    hasVariant: [
      {
        '@type': 'Product',
        url: '/item?variant=red',
        sku: 'Red-L',
        color: 'red',
        offers: { price: 80, priceCurrency: 'USD' },
      },
      {
        '@type': 'Product',
        url: '/item?variant=blue',
        sku: 'Blue-L',
        color: 'blue',
        offers: { price: 90, priceCurrency: 'USD' },
      },
    ],
  });
  const body = '<h1>Sweater</h1><img alt="Sweater">';
  assert.equal(at(page(body, variants)).price, undefined);
  const blue = at(page(body, variants, '/item?variant=blue'));
  assert.equal(blue.price?.amount, 90);
  assert.equal(blue.facts.Color, 'blue');
  const range = at(
    page(
      body,
      json({
        '@type': 'Product',
        name: 'Sweater',
        offers: { '@type': 'AggregateOffer', lowPrice: 80, highPrice: 90, priceCurrency: 'USD' },
      }),
    ),
  );
  assert.equal(range.price, undefined);
  assert.equal(range.facts['Price range'], 'USD 80 – 90');
});

test('dynamic updates invalidate cached data, including different SKUs on the same route', () => {
  const doc = page(
    '<main><h1>Chair</h1><img alt="Chair"></main>',
    json({
      '@type': 'Product',
      name: 'Chair',
      sku: 'CHAIR-1',
      offers: { price: 50, priceCurrency: 'SGD' },
    }),
  );
  assert.equal(at(doc).price?.amount, 50);
  doc.querySelector('script')!.textContent = JSON.stringify({
    '@type': 'Product',
    name: 'Chair',
    sku: 'CHAIR-2',
    offers: { price: 90, priceCurrency: 'SGD' },
  });
  assert.equal(at(doc).price?.amount, 90);
  doc.querySelector('main')!.setAttribute('data-sku', 'CHAIR-3');
  assert.equal(at(doc).price, undefined);
});

test('only a selection intersecting the pointed element supersedes it', () => {
  const doc = page(
    '<p>Read about <b>Tokyo Tower</b>.</p><a href="/x">Elsewhere</a><textarea>Private</textarea>',
  );
  const range = doc.createRange();
  range.selectNodeContents(doc.querySelector('b')!);
  doc.getSelection()!.addRange(range);
  assert.equal(extractSelection(doc)?.title, 'Tokyo Tower');
  assert.equal(at(doc, 'p').selected, true);
  assert.equal(at(doc, 'a').title, 'Elsewhere');
  doc.querySelector('textarea')!.focus();
  assert.equal(extractSelection(doc), null);
});

test('private regions, dangerous links, giant strings and unrelated metadata are excluded', () => {
  const doc = page(`<article>
    <a href="javascript:alert(1)"><img src="data:x" alt="Camera"></a>
    <textarea>private-one</textarea><div contenteditable>private-two</div>
    <div data-private><img alt="private-three"></div>
    <div style="display:none">private-four</div>
    <style>.private-five{color:red}</style><script>private-six</script>
    <p>${'x'.repeat(50000)}</p></article>`);
  for (const selector of ['textarea', '[contenteditable]', '[data-private] img', '[style]']) {
    assert.equal(extractTarget(doc.querySelector(selector)!), null);
  }
  const ev = at(doc);
  assert.doesNotMatch(ev.text, /private/);
  assert.ok(ev.text.length <= 650);
  assert.equal(ev.url, undefined);
  assert.equal(ev.image, undefined);
  assert.equal(at(page('<img alt="Tim" src="https://u:p@example.com/photo.jpg">')).image, undefined);
});

test('unlabelled media stays available for a visual request without invented details', () => {
  const image = at(page('<img src="/unknown.jpg">'));
  assert.equal(image.title, 'Image');
  assert.equal(image.text, '');
  const video = at(
    page('<figure><video poster="/preview.jpg"></video><figcaption>Night sky</figcaption></figure>'),
    'video',
  );
  assert.equal(video.kind, 'video');
  assert.equal(video.title, 'Night sky');
  assert.equal(video.image, 'https://shop.example/preview.jpg');
});

test('ambient discovery skips icons, menus and hidden or private regions, with a cap', () => {
  const doc = page(`<nav><img alt="menu"></nav><img width="16" alt="tiny">
    <span hidden><img alt="secret"></span><span data-sensitive><img alt="account"></span>
    <img alt="featured"><video></video>
    ${'<div class="product-card"><img alt="Shoes"><h2>Shoes</h2></div>'.repeat(300)}`);
  const targets = findTargets(doc);
  assert.equal(targets.length, 240);
  assert.equal(targets[0].getAttribute('alt'), 'featured');
  assert.equal(targets[1].localName, 'video');
  assert.equal(targets[2].localName, 'img');
});

test('price conventions, grouping and ambiguity', () => {
  const samples: [string, number, string][] = [
    ['S$1,234.50', 1234.5, 'SGD'],
    ['1.899,00 €', 1899, 'EUR'],
    ['6 000 CHF', 6000, 'CHF'],
    ['¥19,000', 19000, ''],
    ['$19.00', 19, ''],
    ['US$4000', 4000, 'USD'],
    ['$1,202 CAD', 1202, 'CAD'],
    ['SGD403.30', 403.3, 'SGD'],
    ['Price HK$ 7,990', 7990, 'HKD'],
    ['£22.00', 22, 'GBP'],
    ['Phone 16 $799', 799, ''],
    ['Watch 124060 USD 9,000', 9000, 'USD'],
  ];
  for (const [sample, value, iso] of samples) {
    assert.equal(parsePrice(sample)?.amount, value, sample);
    assert.equal(parsePrice(sample)?.currency, iso, sample);
  }
  for (const sample of [
    '55.00',
    'from $20',
    'USD 15 /month',
    '1,234 reviews',
    'save $500',
    '€29 – €49',
    'All 300 items',
  ]) {
    assert.equal(parsePrice(sample), undefined, sample);
  }
});

test('a product wrapper can contain separate accessories and isolate their prices', () => {
  const doc = page(`<div class="product">
      <h1>Travel watch</h1><img src="/watch.jpg" alt="Travel watch">
      <div class="price"><del>US$900</del><span>US$850</span></div>
      <div class="row details" aria-label="Case material Stainless steel"><span aria-hidden="true">Case material</span>
        <span aria-hidden="true">Stainless steel</span></div>
      <img src="/strap.jpg" data-item-price="US$60" data-item-name="Rubber strap" data-item-reference="B-48"
        data-item-url="/strap" data-item-color="Black"></div>`);
  const watch = at(doc);
  assert.equal(watch.price?.amount, 850);
  assert.equal(watch.facts['Case material'], 'Stainless steel');
  const strap = at(doc, '[data-item-price]');
  assert.equal(strap.price?.amount, 60);
  assert.equal(strap.reference, 'B-48');
  assert.equal(strap.facts.Color, 'Black');
  assert.equal(strap.title, 'Rubber strap');
  assert.equal(strap.url, 'https://shop.example/strap');
});

test('local links in prose and unrelated media are not replaced by the page title', () => {
  const doc = page(
    `<article><h2>On the road</h2><p>Near <a href="/place">Osaka Castle</a>.</p></article>`,
  );
  assert.equal(at(doc, 'a').title, 'Osaka Castle');
  const related = page(
    '<main><h1>Office chair</h1><img alt="Newsletter signup" src="/mail.png"></main>',
    json({
      '@type': 'Product',
      name: 'Office chair',
      sku: 'CHAIR-1',
      offers: { price: 90, priceCurrency: 'SGD' },
    }),
  );
  assert.equal(at(related).price, undefined);
  assert.equal(at(related).title, 'Newsletter signup');
});

test('a URL change cannot leave a stale offer for another color', () => {
  const doc = page(
    '<h1>Board</h1><img alt="Board">',
    json({
      '@type': 'Product',
      name: 'Board',
      url: '/item?variant=red',
      sku: 'RED1',
      offers: { price: 900, priceCurrency: 'USD' },
    }),
    '/item?variant=red',
  );
  assert.equal(at(doc).price?.amount, 900);
  doc.defaultView!.history.pushState(null, '', '/item?variant=blue');
  assert.equal(at(doc).price, undefined);
});

test('opaque CSS class names still yield local prices, facts and identifiers', () => {
  const doc = page(`<main>
      <div class="zz1"><a href="/w1"><img></a><h3>First watch</h3><span data-price="US$800"></span>
        <ul class="specs"><li>Diameter: 42 mm</li></ul></div>
      <div class="zz1"><a href="/w2"><img></a><h3>Second watch</h3><span data-price="US$850"></span>
        <ul class="specs"><li>Diameter: 44 mm</li></ul></div>
    </main>`);
  const ev = at(doc, '[href="/w2"] img');
  assert.equal(ev.title, 'Second watch');
  assert.equal(ev.price?.amount, 850);
  assert.equal(ev.facts.Diameter, '44 mm');
  assert.doesNotMatch(ev.text, /First watch/);
});

test('linked figures, people and places use type-aware structured data', () => {
  for (const [schemaType, kind] of [
    ['Person', 'person'],
    ['TouristAttraction', 'place'],
    ['NewsArticle', 'article'],
  ]) {
    const doc = page(
      '<h1>Example</h1><img alt="Example" src="/x.jpg">',
      json({ '@type': schemaType, name: 'Example', description: 'An example.', image: '/x.jpg' }),
    );
    const ev = at(doc);
    assert.equal(ev.kind, kind);
    assert.equal(ev.description, 'An example.');
  }
});

test('an explicit sale wins over regular pricing; availability remains separate', () => {
  const doc = page(
    `<main><h1>Speaker</h1><img alt="Speaker">
      <div class="price"><span class="original-price">S$420</span><span class="current-price">S$320</span></div>
    </main>`,
    json({
      '@type': 'Product',
      name: 'Speaker',
      offers: {
        price: 420,
        priceCurrency: 'SGD',
        availability: 'https://schema.org/OutOfStock',
        itemCondition: 'https://schema.org/RefurbishedCondition',
      },
    }),
  );
  const ev = at(doc);
  assert.equal(ev.price?.amount, 320);
  assert.equal(ev.facts.Availability, 'Out Of Stock');
  assert.equal(ev.facts.Condition, 'Refurbished');
  assert.equal(parsePrice('S$300 S$200'), undefined);
  assert.equal(parsePrice('installments of $12'), undefined);
  assert.equal(parsePrice('$199', 'EUR')?.currency, '');
});

test('plain adjacent prices work without collecting incidental amounts from prose', () => {
  const doc = page('<main><h1>Stoneware bowl</h1><p>Price: €24,50</p><img alt="Stoneware bowl"></main>');
  assert.equal(at(doc).price?.amount, 24.5);
  doc.querySelector('p')!.textContent = 'Spend €50 for free shipping.';
  assert.equal(at(doc).price, undefined);
});

test('labelled vector drawings, video and inline background images can be pointed at', () => {
  const doc = page(`<figure><svg role="img" aria-label="Watch movement"><circle/></svg></figure>
    <div style="background-image:url('/dial.jpg')" aria-label="Enamel dial"></div>
    <button><video aria-label="Animation" poster="/poster.jpg"></video></button>`);
  const vector = at(doc, 'circle');
  assert.equal(vector.target.localName, 'svg');
  assert.equal(vector.title, 'Watch movement');
  const bg = at(doc, 'div');
  assert.equal(bg.image, 'https://shop.example/dial.jpg');
  assert.equal(bg.title, 'Enamel dial');
  assert.equal(at(doc, 'button').kind, 'video');
});

test('a shared CDN endpoint cannot associate an unrelated product image', () => {
  const doc = page(
    `<article><img alt="Lemon" src="/image?id=1&w=300"></article>
    <article><img alt="Berry" src="/image?id=2&w=300"></article>`,
    json({
      '@type': 'Product',
      name: 'Lemon fruit',
      sku: 'FRUIT-1',
      image: '/image?id=1&w=600',
      offers: { priceCurrency: 'SGD', price: 2 },
    }),
  );
  assert.equal(at(doc).reference, 'FRUIT-1');
  assert.equal(at(doc, 'article:last-child img').price, undefined);
});

test('stale structured data cannot overwrite a changed product heading', () => {
  const doc = page(
    '<main><img><h1>Oak table</h1></main>',
    json({
      '@type': 'Product',
      name: 'Oak table',
      sku: 'TBL-1',
      offers: { price: 300, priceCurrency: 'USD' },
    }),
  );
  assert.equal(at(doc).price?.amount, 300);
  doc.querySelector('h1')!.textContent = 'Foldable chair';
  const updated = at(doc);
  assert.equal(updated.title, 'Foldable chair');
  assert.equal(updated.reference, undefined);
  assert.equal(updated.price, undefined);
});
