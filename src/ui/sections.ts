import { catalogWatch } from '../catalog';
import { marketGuide, watchChartsListings, type Quote } from '../market';
import type { Item, Reading } from '../shared/types';
import { compact, dateLabel, formatPrice, hostname, money, partitionQuotes } from '../shared/utils';
import { button, div, el, external, icon, text } from './dom';

export function details(item: Item) {
  const fields = Object.entries(item.specs);
  const dimensions = fields
    .filter(
      ([key, value]) =>
        ['Diameter', 'Case width', 'Width', 'Thickness', 'Lug to lug', 'Lug width', 'Height'].includes(
          key,
        ) && /^([≈~] ?)?[\d.,]+ mm$/.test(value),
    )
    .slice(0, 3);
  const shown = new Set<string>();
  const pieces: HTMLElement[] = [];
  if (dimensions.length >= 2) {
    const row = el('dl', 'measures');
    for (const [key, value] of dimensions) {
      shown.add(key);
      const amount = value.slice(0, -3).replace('≈ ', '≈');
      row.append(div('measure', el('dd', '', amount, text('unit', ' mm')), el('dt', '', key)));
    }
    pieces.push(row);
  }
  const rest = fields.filter(([k]) => !shown.has(k));
  const rows = (pairs: typeof fields) =>
    el(
      'dl',
      'specs',
      ...pairs.map(([key, value]) => div('detail', el('dt', '', key), el('dd', '', value))),
    );
  const count = shown.size ? 3 : 5;
  if (rest.length) pieces.push(rows(rest.slice(0, count)));
  if (rest.length > count)
    pieces.push(
      el(
        'details',
        'more',
        el(
          'summary',
          '',
          String(rest.length - count) + (rest.length - count === 1 ? ' more detail' : ' more details'),
        ),
        rows(rest.slice(count)),
      ),
    );
  return pieces;
}

export function sources(reading: Reading) {
  const { item, quotes } = reading;
  const pieces: HTMLElement[] = [];
  if (reading.fromFilter)
    pieces.push(
      el(
        'p',
        'notes',
        'This listing is in the reference filter. Confirm the exact reference on the seller’s page.',
      ),
    );
  if (reading.asking) pieces.push(external('Chrono24 · filtered results', reading.asking.url, 'source'));
  if (item.sources.length) {
    pieces.push(
      div('overline', item.confidence === 'topic' ? 'Article and data' : 'Specifications'),
      div('links', ...item.sources.map((s) => external(s.label, s.url))),
    );
  }
  if (item.url)
    pieces.push(
      div(
        'bordered',
        text('overline', item.price ? 'Page and listed price' : 'Original page'),
        external(hostname(item.url), item.url),
      ),
    );
  const unique = new Map(quotes.map((q) => [q.url, q]));
  if (unique.size)
    pieces.push(
      div(
        'bordered',
        text('overline', 'Prices'),
        ...Array.from(unique.values()).map((q) => external(q.source + ' · ' + dateLabel(q.date), q.url)),
      ),
    );
  if (!pieces.length)
    pieces.push(
      el('p', 'notes', 'These details come from the text and product information on this page.'),
    );
  if (item.confidence === 'name' || item.confidence === 'reference')
    pieces.push(
      el(
        'p',
        'helper',
        item.confidence === 'reference'
          ? 'The page contains this reference. A reference match can’t establish authenticity or condition.'
          : 'Suggested from a model name. Check the reference before relying on these details.',
      ),
    );
  if (item.confidence === 'suggestion' && !reading.fromFilter)
    pieces.push(
      el(
        'p',
        'helper',
        'Visually similar watches can have different references. Check the exact model before using these specifications.',
      ),
    );
  if (item.confidence === 'visual')
    pieces.push(
      el(
        'p',
        'helper',
        'This is a suggestion from the image. Confirm the model before using its specifications.',
      ),
    );
  return pieces;
}
export function pricePreview(reading: Reading, go: () => void) {
  const { item, quotes } = reading;
  const ranked = quotes.slice().sort((a, b) => b.date.localeCompare(a.date));
  const latest = ranked.find((q) => q.type === 'sale') ?? ranked[0];
  const cta = button('', go, undefined, 'price');
  cta.setAttribute('aria-label', 'Prices and history');
  if (item.price) {
    cta.append(div('', text('label', 'On this page'), el('strong', '', formatPrice(item.price))));
    if (reading.asking)
      cta.append(
        div(
          'aux',
          text('label', 'Median · ' + reading.asking.count + ' asks'),
          money(reading.asking.median, reading.asking.currency),
        ),
      );
    else if (latest)
      cta.append(
        div(
          'aux',
          text(
            'label',
            (latest.type === 'sale'
              ? 'Auction'
              : latest.type === 'retail'
                ? 'Retail'
                : typeName(latest.type)) +
              ' · ' +
              dateLabel(latest.date),
          ),
          money(latest.amount, latest.currency),
        ),
      );
    else cta.append(text('aux', reading.watchLike ? 'Check prices' : 'Price history'));
  } else if (latest) {
    cta.append(
      div(
        '',
        text('label', typeName(latest.type)),
        el('strong', '', money(latest.amount, latest.currency)),
      ),
      div(
        'aux',
        text('label', dateLabel(latest.date)),
        quotes.length > 1 ? quotes.length + ' records' : compact(latest.source, 23),
      ),
    );
  } else {
    cta.classList.add('small');
    cta.append(icon('clock', 15), text('', 'Check prices'), text('aux', 'Dials'));
  }
  const desc = [
    item.price ? 'On this page ' + formatPrice(item.price) : '',
    reading.asking
      ? 'Median of ' +
        reading.asking.count +
        ' asks ' +
        money(reading.asking.median, reading.asking.currency)
      : latest
        ? [typeName(latest.type), money(latest.amount, latest.currency), dateLabel(latest.date)].join(
            ' ',
          )
        : '',
  ];
  cta.setAttribute('aria-description', desc.filter(Boolean).join('. '));
  cta.append(icon('arrow', 14));
  return cta;
}
function typeName(type: string) {
  return type === 'retail'
    ? 'Retail price'
    : type === 'sale'
      ? 'Sold'
      : type === 'estimate'
        ? 'Estimate'
        : 'Asking price';
}
function priceChart(rows: Quote[]) {
  const samples = rows.slice().reverse();
  const dates = samples.map((r) => Date.parse(r.date));
  const unique = new Set(dates);
  if (unique.size < 3 || !dates.every(Number.isFinite)) return;
  const amounts = samples.map((r) => r.amount);
  const lo = Math.min(...amounts),
    hi = Math.max(...amounts);
  const x = (date: number) => 5 + ((date - dates[0]) * 250) / (dates.at(-1)! - dates[0]);
  const y = (v: number) => (hi === lo ? 22 : 41 - (36 * (v - lo)) / (hi - lo));
  const svgns = 'http://www.w3.org/2000/svg';
  const graph = document.createElementNS(svgns, 'svg');
  graph.setAttribute('class', 'miniChart');
  graph.setAttribute('viewBox', '0 0 260 46');
  graph.setAttribute('role', 'img');
  graph.setAttribute(
    'aria-label',
    typeName(rows[0].type) +
      ' records from ' +
      dateLabel(samples[0].date) +
      ' to ' +
      dateLabel(rows[0].date) +
      '. Values below.',
  );
  const path = document.createElementNS(svgns, 'polyline');
  const line = [...unique].map((date) => {
    const onDay = samples.filter((_, i) => dates[i] === date);
    return [x(date), y(onDay.reduce((sum, q) => sum + q.amount, 0) / onDay.length)].join(',');
  });
  path.setAttribute('points', line.join(' '));
  path.setAttribute('stroke', '#caff8d');
  path.setAttribute('stroke-opacity', '.7');
  path.setAttribute('stroke-width', '1.6');
  path.setAttribute('fill', 'none');
  graph.append(path);
  for (const [index, q] of samples.entries()) {
    const point = document.createElementNS(svgns, 'circle');
    point.setAttribute('cx', String(x(dates[index])));
    point.setAttribute('cy', String(y(q.amount)));
    point.setAttribute('r', '2.6');
    point.setAttribute('fill', '#caff8d');
    const title = document.createElementNS(svgns, 'title');
    title.textContent = money(q.amount, q.currency) + ' · ' + dateLabel(q.date);
    point.append(title);
    graph.append(point);
  }
  return graph;
}
export function prices(reading: Reading) {
  const { item, quotes } = reading;
  const groups = partitionQuotes(quotes);
  const pieces: HTMLElement[] = [];
  if (item.price) {
    pieces.push(div('around', div('notes', 'On this page'), el('strong', '', formatPrice(item.price))));
    if (!item.price.currency || item.price.currency === 'XXX')
      pieces.push(el('p', 'helper', 'Currency unclear. This quote is excluded from price history.'));
  }
  const watch = reading.watchLike && !reading.needsVariant && catalogWatch(item.brand, item.ref);
  const watchCharts = watch && watchChartsListings(watch.ref);
  if (reading.otherListings || watchCharts) {
    const links = div('listingLinks');
    if (reading.otherListings) links.append(external('Chrono24', reading.otherListings, 'btn well'));
    if (watchCharts) links.append(external('WatchCharts', watchCharts, 'btn well'));
    pieces.push(div('', div('overline', 'Listings for this reference'), links));
  }
  if (reading.asking) {
    const { count, currency, low, median, high, url } = reading.asking;
    pieces.push(
      div(
        'median',
        div('helper', 'Median of ' + count + ' asks on this results page'),
        div('marketAmount', money(median, currency)),
        text('helper', money(low, currency) + ' – ' + money(high, currency)),
        external('Chrono24 · excludes shipping', url),
      ),
    );
  }
  for (const { type, currency, rows, median, low, high } of groups) {
    const label =
      rows[0].source === 'Saved listing'
        ? 'Saved listings'
        : type === 'sale'
          ? 'Recorded sales'
          : type === 'ask'
            ? 'Asking prices'
            : type === 'retail'
              ? 'Retail prices'
              : 'Estimates';
    const group = div('bordered', div('overline', label + ' · ' + currency + ' (' + rows.length + ')'));
    if (rows.length >= 3) {
      const cap = div(
        'median',
        text('helper', 'Median of these records'),
        div('marketAmount', money(median, currency)),
        text('helper', money(low, currency) + ' – ' + money(high, currency)),
      );
      cap.style.marginTop = '8px';
      const chart = priceChart(rows);
      if (chart)
        cap.append(
          chart,
          div(
            'around helper axis',
            text('', dateLabel(rows.at(-1)!.date)),
            text('axisLabel', 'Daily mean'),
            text('', dateLabel(rows[0].date)),
          ),
        );
      group.append(cap);
    }
    const ledger = el('ul', 'ledger');
    for (const q of rows)
      ledger.append(
        el(
          'li',
          '',
          div('around', el('b', '', money(q.amount, q.currency)), text('notes', dateLabel(q.date))),
          external(q.source, q.url),
          q.note ? div('note', q.note) : null,
        ),
      );
    group.append(ledger);
    pieces.push(group);
  }
  if (!groups.length && !reading.asking && !reading.watchLike)
    pieces.push(
      el(
        'p',
        'notes',
        'Save this item to keep a local history. Pin it again later to record the next listed price.',
      ),
    );
  if (groups.length)
    pieces.push(
      el(
        'p',
        'helper',
        'Prices reflect specific examples. Condition, tax and fees vary. Listings can expire.',
      ),
    );
  const guide = watch && marketGuide(watch.ref);
  if (guide) pieces.push(external('Price history on Watch Markets', guide.url, 'source bordered'));
  return pieces;
}
