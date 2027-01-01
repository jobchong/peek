import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { extractTarget, findTargets } from '../src/extract';

function page(html: string) {
  return new JSDOM(html, { url: 'https://news.example/' }).window.document;
}

test('split story links share the headline, visible metadata and summary without parsing incidental prices', () => {
  const doc = page(`<section class="story-wrapper">
    <a href="/city/plan.html?utm_source=home">
      <p class="indicate-hover">Watch the $500 Million Plan Take Shape</p>
      <p class="summary-class">The riverfront will reopen next fall.<span hidden>private text</span></p>
      <span class="byline">By Kim Lee</span><time>2 hours ago</time><span>5 MIN READ</span>
    </a>
    <a href="/city/plan.html#photo"><picture role="presentation"><img alt="" src="/city.jpg"></picture></a>
  </section>`);
  const img = doc.querySelector('img')!;
  assert.deepEqual(findTargets(doc), [img]);
  for (const node of [img, doc.querySelector('p')!]) {
    const ev = extractTarget(node)!;
    assert.equal(ev.target, node);
    assert.equal(ev.kind, 'article');
    assert.equal(ev.price, undefined);
    assert.equal(ev.title, 'Watch the $500 Million Plan Take Shape');
    assert.equal(ev.description, 'The riverfront will reopen next fall.');
    assert.equal(ev.url, 'https://news.example/city/plan.html');
    assert.deepEqual(ev.facts, {
      Author: 'Kim Lee',
      Published: '2 hours ago',
      'Read time': '5 min read',
    });
  }
});

test('a shared wrapper cannot lend a story the next link’s summary or timestamp', () => {
  const doc = page(`<article>
    <h3><a href="/one">A city park reopens</a></h3><img alt="Lake">
    <a href="/two"><p class="summary">A separate story in another city.</p>
    <time>22 minutes ago</time>7 min read</a>
  </article>`);
  const ev = extractTarget(doc.querySelector('img')!)!;
  assert.equal(ev.title, 'A city park reopens');
  assert.equal(ev.description, undefined);
  assert.deepEqual(ev.facts, {});
  const link = doc.createElement('a');
  link.href = '/different';
  doc.querySelector('article')!.append(link);
  link.append(doc.querySelector('img')!);
  const other = extractTarget(doc.querySelector('img')!)!;
  assert.equal(other.title, 'Lake');
  assert.equal(other.url, 'https://news.example/different');
});

test('private and hidden story details stay out of previews and ads and mastheads get no markers', () => {
  const doc = page(`<div id="masthead"><h1>Newspaper</h1><img></div>
    <aside aria-label="Advertisement"><img></aside>
    <article><a href="/public"><h2>Public story</h2><img alt="">
      <div data-private><p class="summary">Secret details that never belong on the card.</p></div>
      <div hidden><time>5 minutes ago</time><span>9 min read</span></div>
    </a></article>`);
  const target = doc.querySelector('article img')!;
  assert.deepEqual(findTargets(doc), [target]);
  const ev = extractTarget(target)!;
  assert.equal(ev.title, 'Public story');
  assert.equal(ev.description, undefined);
  assert.deepEqual(ev.facts, {});
});

test('a linked heading is insufficient to turn a shop listing into news', () => {
  for (const html of [
    '<a href="/kit"><img><h3>Camera Kit</h3><span class="sale-price">USD 999</span></a>',
    '<article><a href="/kit"><img><h3>Camera Kit</h3></a><span data-price="USD 999"></span></article>',
    `<article><a href="/kit"><img><h3>Camera Kit</h3></a></article>
     <script type="application/ld+json">{"@type":"Product","name":"Camera Kit","url":"/kit","offers":{"price":999,"priceCurrency":"USD"}}</script>`,
  ]) {
    const evidence = extractTarget(page(html).querySelector('img')!)!;
    assert.equal(evidence.kind, 'product');
    assert.equal(evidence.price?.amount, 999);
  }
});

const lead = (headline: string, photo = '<img alt="Harbor at dusk" src="/harbor.jpg">', attrs = '') =>
  page(`<main><div>${headline}</div>
    <figure><a href="/city/ferry.html" aria-hidden="true" tabindex="-1" ${attrs}>${photo}</a></figure></main>`);
const headline = `<section class="story-wrapper"><a href="/city/ferry.html?smid=home">
  <p class="indicate-hover">Night Ferry Opens</p><p class="summary-class">Twelve minutes to cross.</p></a></section>`;

test('a photo with a hidden duplicate link borrows the visible headline for the same article', () => {
  const doc = lead(headline);
  const img = doc.querySelector('img')!;
  assert.deepEqual(findTargets(doc), [img]);
  for (const node of [img, img.closest('a')!]) {
    const ev = extractTarget(node)!;
    assert.equal(ev.target, img);
    assert.equal(ev.kind, 'article');
    assert.equal(ev.title, 'Night Ferry Opens');
    assert.equal(ev.description, 'Twelve minutes to cross.');
    assert.equal(ev.url, 'https://news.example/city/ferry.html');
  }
});

test('a decorative photo inside its hidden link still follows the headline', () => {
  const doc = lead(headline, '<picture><img aria-hidden="true" alt="" src="/harbor.jpg"></picture>');
  const img = doc.querySelector('img')!;
  assert.deepEqual(findTargets(doc), [img]);
  assert.equal(extractTarget(img)!.title, 'Night Ferry Opens');
});

test('a hidden photo link stays private without a visible headline for the same article', () => {
  for (const doc of [
    lead(''),
    lead(headline.replace('/city/ferry.html', '/city/other.html')),
    lead(headline.replace('<section', '<section hidden')),
    lead(headline.replace('<section', '<section aria-hidden="true"')),
    lead('<p>Read <a href="/city/ferry.html">more here</a></p>'),
    lead(`<nav>${headline}</nav>`),
    lead(headline, undefined, 'hidden'),
    lead(headline, undefined, 'data-private'),
    lead(headline, undefined, 'data-1p-ignore'),
    lead(headline, undefined, 'contenteditable'),
    lead('', '<img aria-hidden="true" alt="Secret">'),
    lead(headline, '<img hidden alt="Secret">'),
    lead(headline, '<img data-private aria-hidden="true" alt="Secret">'),
    lead(headline, '<img style="display:none" alt="Secret">'),
    lead(headline, '<span aria-hidden="true"><img alt="Secret"></span>'),
    lead(headline, '<span data-private><img alt="Secret"></span>'),
    page(`${headline}<div aria-hidden="true"><a href="/city/ferry.html"><img alt="Secret"></a></div>`),
  ]) {
    assert.deepEqual(findTargets(doc), []);
    assert.equal(extractTarget(doc.querySelector('img')!), null);
  }
});
