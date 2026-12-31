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
    if (path === '/favicon.ico') {
      response.writeHead(204);
      response.end();
      return;
    }
    response.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; img-src 'self' data:; style-src 'self'; script-src 'self'; base-uri 'none'; form-action 'none'",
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
