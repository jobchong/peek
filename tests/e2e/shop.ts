import { createServer } from 'node:http';
import { once } from 'node:events';

// Synthetic prices and private-looking fields. The fixtures exercise actual
// navigation, image loading, selections and DOM mutations, with no commerce API.
const products = `
  <h1>New arrivals</h1>
  <main>
    <article class="product-card" id="tudor">
      <a href="/details?private=example#cart"><img alt="Tudor Black Bay 58" src="/item.svg" width="208" height="200"></a>
      <h2>Tudor Black Bay 58</h2><span>M79030N-0001</span>
      <div class="price"><del>S$5,490</del> <span class="sale-price">S$4,820</span></div>
    </article>
    <article class="product-card" id="snow">
      <a href="/snow"><img alt="Grand Seiko Snowflake" src="/item.svg" width="208" height="200"></a>
      <h2>Grand Seiko Snowflake</h2><span>SBGA211</span><div class="price">$6,199</div>
    </article>
  </main>
  <p>Comparing a Rolex 124060 to the <span id="phrase">Grand Seiko SBGA211</span> this week.</p>
  <input aria-label="Private input" value="Do not read M79030N-0001">
  <button id="add">Add a product</button>
  <button id="change">Change price</button>
  <section data-private><span id="secret">Private Rolex 124060</span></section>
  <div id="extra"></div>
  <script src="/store.js"></script>
`;

const product = `
  <script type="application/ld+json">
    {"@type":"Product","name":"Orchid Camera","brand":{"name":"Violet"},"mpn":"VC-22",
     "image":"/item.svg","weight":{"value":450,"unitCode":"GRM"},
     "offers":{"priceCurrency":"EUR","price":"1999.00"},
     "additionalProperty":[{"name":"Sensor","value":"Full-frame"}]}
  </script>
  <main><section class="gallery">
    <h1>Orchid Camera</h1><img alt="Orchid Camera" src="/item.svg" width="208" height="200">
    <dl><dt>Resolution</dt><dd>22 MP</dd></dl>
  </section><article class="product-card">
    <a href="/strap"><img src="/strap.svg" alt="Camera strap" width="208" height="200"></a>
    <h2>Camera strap</h2><span class="price">€32</span>
  </article></main>
`;

const news = `
  <aside id="ad" aria-label="Advertisement">Advertisement
    <img src="/ad.svg" alt="Coastal weekend escapes" width="728" height="90">
  </aside>
  <header><h1>The Harbor Record</h1></header>
  <main>
    <section class="story-wrapper" id="lead">
      <a href="/local/night-ferry.html">
        <p class="indicate-hover">The Harbor Gets Its First Night Ferry</p>
        <p class="summary-class">Late shifts once meant a long bus ride home. A new crossing takes just twelve minutes.</p>
        <span>5 min read</span>
      </a>
      <a href="/local/night-ferry.html"><img src="/harbor.svg" alt="Moon above the harbor" width="420" height="290"></a>
    </section>
    <article id="side">
      <a href="/culture/lost-garden.html">
        <img src="/garden.svg" alt="A seed in a green field" width="310" height="190">
        <h2>A Lost Garden Opens Again</h2>
        <p>Volunteers uncovered a century of seeds beneath the old station.</p>
      </a>
      <button type="button" aria-label="Bookmark story">☆</button>
    </article>
    <a id="repeat" class="story-card" href="/local/night-ferry.html">
      <img src="/harbor.svg" alt="Moon above the harbor" width="156" height="102">
      <h2>The Harbor Gets Its First Night Ferry</h2>
    </a>
  </main>
`;

const slide = (n: number, title: string) => `
  <article class="story-wrapper"><a href="/story-${n}.html">
    <img src="/garden.svg" alt="" width="151" height="151"><p class="indicate-hover">${title}</p>
  </a></article>`;
const carousel = `
  <main id="page"><div id="window"><div id="strip">
    ${slide(1, 'How to Plan a Garden')}${slide(2, 'Soups for a Cold Week')}
    ${slide(3, 'Names From the Harbor')}${slide(4, 'The Last Lamplighter')}
  </div></div>
  <div id="split">
    <section class="story-wrapper"><a href="/bridge.html"><p class="indicate-hover">The Bridge at Noon</p></a></section>
    <a href="/bridge.html" aria-hidden="true" tabindex="-1"><img src="/harbor.svg" alt="A bridge" width="240" height="150"></a>
  </div>
  <a id="lazy" class="story-card" href="/late.html"><img alt="" width="200" height="150"><h2>A Late Arrival</h2></a>
  </main>`;

const newsCss = `
  #page{display:block}
  #window{width:337px;margin-left:300px;overflow:hidden}
  #strip{display:flex;gap:33px;transition:transform .3s}
  #strip.next{transform:translateX(-368px)}
  #strip article{flex:0 0 151px}
  #strip img{height:151px}
  #split{margin:30px 300px 0;width:240px}
  #split .hide{display:none}
  #lazy{margin:40px 300px}
  #lazy img{width:200px;height:150px}
  body{margin:16px auto;max-width:1060px;font:17px/1.35 Georgia,serif;color:#171717}
  a{display:block;color:inherit;text-decoration:none}
  img{display:block;width:100%;object-fit:cover}
  h1{font:bold 48px Georgia,serif;letter-spacing:-2px;text-align:center;margin:16px 0;border-bottom:4px double;padding-bottom:10px}
  h2{margin:12px 0 0;font-size:23px;line-height:1.1}
  p{margin:10px 0;color:#555}
  aside,span{font:10px/1.6 Arial,sans-serif;text-transform:uppercase;letter-spacing:1px;color:#666}
  aside{text-align:center}
  aside img{width:728px;margin:auto;filter:grayscale(1);opacity:.35}
  main{display:grid;grid-template-columns:705px 1fr;gap:24px}
  #lead{display:grid;grid-template-columns:1fr 420px;gap:18px}
  .indicate-hover{font:bold 32px/1.05 Georgia,serif;margin:0;color:inherit}
  #side{position:relative;grid-row:span 2;border-left:1px solid #ccc;padding-left:20px}
  #side img{filter:hue-rotate(-80deg)}
  button{position:absolute;top:6px;left:26px;width:36px;height:36px;background:white;border:none;border-radius:50%;font-size:22px}
  #repeat{display:flex;gap:18px;border-top:1px solid;padding-top:18px}
  #repeat img{width:156px}
`;

const script = `
  document.getElementById('change').addEventListener('click', () => {
    document.querySelector('.sale-price').textContent = 'S$4,690';
  });
  document.getElementById('add').addEventListener('click', () => {
    const el = document.createElement('article');
    el.className = 'product-card';
    el.innerHTML = '<img src="/item.svg" width="208" height="200" alt="Tissot PRX"><h2>Tissot PRX</h2><p>T137.407.11.041.00</p>';
    document.getElementById('extra').replaceChildren(el);
  });
`;

const css = `
  body{margin:20px;font:15px Arial,sans-serif}
  main{display:flex;flex-wrap:wrap;justify-content:space-between;max-width:950px}
  article{width:210px}
  h1{margin:0 0 12px}
  h2{margin:6px 0;font-size:15px}
  img{display:block;max-width:100%;background:#789}
  input,button{padding:6px}
  #extra{margin-top:10px}
  /* Competing site selectors must not reach into Peek's shadow tree. */
  .card,[role=dialog],.marker{display:none!important}
  .price{font-size:18px;color:#503050}
  .footer{position:absolute;left:-5000px}
`;

const thumbnail = `<svg xmlns="http://www.w3.org/2000/svg" width="208" height="200">
  <rect width="208" height="200" fill="#314f68"/>
  <circle cx="104" cy="100" r="56" fill="#dde6dd"/>
</svg>`;

const component = `
  <shop-product><template shadowrootmode="open">
    <article class="product-card">
      <a href="/details"><img src="/item.svg" width="208" height="200" alt="Tudor Black Bay 58"></a>
      <h2>Tudor Black Bay 58</h2><span>M79030N-0001</span><div class="price">S$4,820</div>
    </article>
  </template></shop-product>`;

export async function startShop() {
  const server = createServer((request, response) => {
    const path = new URL(request.url || '/', 'http://127.0.0.1').pathname;
    const send = (type: string, body: string) => {
      response.setHeader('Content-Type', type + '; charset=utf-8');
      response.setHeader('Cache-Control', 'no-store');
      response.end(body);
    };
    if (path.endsWith('.svg')) return send('image/svg+xml', thumbnail);
    if (path === '/store.js') return send('text/javascript', script);
    if (path === '/style.css') return send('text/css', css);
    if (path === '/news.css') return send('text/css', newsCss);
    if (path === '/favicon.ico') {
      response.writeHead(204);
      response.end();
      return;
    }
    response.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; img-src 'self' data:; style-src 'self'; script-src 'self'; base-uri 'none'; form-action 'none'",
    );
    if (path === '/news' || path === '/carousel')
      return send(
        'text/html',
        `<!doctype html><html lang="en"><head><title>The Harbor Record</title>
        <meta charset="utf-8"><link rel="stylesheet" href="/news.css"></head>
        <body>${path === '/news' ? news : carousel}</body></html>`,
      );
    send(
      'text/html',
      `<!doctype html><html lang="en"><head><title>Example shop</title>
      <meta charset="utf-8"><link rel="stylesheet" href="/style.css"></head>
      <body>${path === '/camera' ? product : path === '/component' ? component : products}</body></html>`,
    );
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('No local fixture port');
  return {
    origin: 'http://127.0.0.1:' + address.port,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
        server.closeAllConnections();
      }),
  };
}
