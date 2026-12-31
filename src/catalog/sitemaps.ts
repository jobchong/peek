// Only accept product paths from these manufacturers. The capture groups
// separate the shared collection path from the complete product reference.
export const sitemaps = {
  'Jaeger-LeCoultre': {
    xml: 'https://www.jaeger-lecoultre.com/sg-en/sitemap.xml',
    base: 'https://www.jaeger-lecoultre.com/sg-en/watches/',
    route: /^([a-z0-9/&-]+[-/])(q[a-z0-9]{7})$/i,
  },
  Rolex: {
    xml: 'https://www.rolex.com/api/sm/en-sg/sitemap.xml',
    base: 'https://www.rolex.com/en-sg/watches/',
    route: /^([a-z0-9-]+\/)(m\d[a-z0-9]*-\d{4})$/,
  },
  Tudor: {
    xml: 'https://www.tudorwatch.com/sitemap_en.xml',
    base: 'https://www.tudorwatch.com/en/watches/',
    route: /^([a-z0-9-]+\/)(m\d[a-z0-9]*-\d{4})$/,
  },
  'Grand Seiko': {
    xml: 'https://www.grand-seiko.com/vendor/sitemap?xml=sg-enGrandSeikoSitemap1.xml',
    base: 'https://www.grand-seiko.com/sg-en/collections/',
    route: /^()([a-z]{4}\d{3}[gj])$/,
  },
  Seiko: {
    xml: 'https://www.seikowatches.com/vendor/sitemap?xml=sg-enSeikoSitemap1.xml',
    base: 'https://www.seikowatches.com/sg-en/products/',
    route:
      /^((?:kingseiko|prospex|presage|astron|5sports|discovermore)\/)([a-z]{3,4}\d{2,3}(?:[a-z]\d)?)$/,
  },
  Tissot: {
    // The Singapore sitemap index publishes the en_SG file under en-au.
    xml: 'https://www.tissotwatches.com/en-au/sitemap-custom-sitemap_0-product-en_SG.xml',
    base: 'https://www.tissotwatches.com/en-sg/',
    route: /^()(T\d{13})\.html$/,
  },
};
export type Maker = keyof typeof sitemaps;
