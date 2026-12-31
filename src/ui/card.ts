import { catalogWatch, watches, type Watch } from '../catalog';
import { lookupReference } from '../catalog/manufacturers';
import type { WatchSearchResult, LiveWatch } from '../market';
import type { Area, Box, Client, Item, Reading, Saved, Settings, Topic } from '../shared/types';
import { dateLabel, errorMessage, itemTitle, norm, compact } from '../shared/utils';
import { ranked, searchScore, watchQuery, withoutReference } from '../shared/search';
import {
  liveReading,
  manufacturerSource,
  topicReading,
  visualReading,
  watchReading,
} from '../shared/reading';
import { availability, inspectWithChrome, imageBlob } from '../shared/vision';
import { similarWatches, type VisualMatch } from '../visual';
import { button, div, el, external, icon, text } from './dom';
import { details, prices, pricePreview, sources } from './sections';

type View = 'main' | 'prices' | 'sources' | 'lookup' | 'visual';
type Result = Topic | WatchSearchResult;
type Notice = 'warning' | 'progress' | 'info';
const variantHint =
  'Several configurations share this number. Use Look up with the full dial or bracelet reference.';

interface Hooks {
  client: Client;
  settings: Settings;
  onClose: () => void;
  onPin: () => void;
  onLayout: () => void;
  onFrame: () => void;
  getArea: () => Area;
  capture: (area: Area) => Promise<string>;
}
const statusLabel: Record<Item['confidence'], string> = {
  reference: 'Reference match',
  name: 'Possible match',
  selected: 'Your selection',
  page: 'From page',
  visual: 'Visual guess',
  topic: 'Wikipedia',
  suggestion: 'Possible match',
};

export function placeCard(
  target: Box,
  width: number,
  height: number,
  viewport: { width: number; height: number },
) {
  const margin = 12,
    pad = 15;
  const right = target.x + target.width + pad;
  const left = target.x - pad - width;
  const spaceAfter = viewport.width - right - margin;
  const spaceBefore = target.x - pad - margin;
  const side = spaceAfter >= width || spaceAfter >= spaceBefore ? 'right' : 'left';
  let x = side === 'right' ? right : left;
  let y = target.y + Math.min(16, Math.max(0, (target.height - height) / 2));
  if (spaceAfter < width && spaceBefore < width) {
    if (target.y + target.height + pad + height < viewport.height - margin)
      y = target.y + target.height + pad;
    else if (target.y - pad - height >= margin) y = target.y - height - pad;
  }
  x = Math.max(margin, Math.min(x, viewport.width - width - margin));
  y = Math.max(margin, Math.min(y, viewport.height - height - margin));
  return { x: Math.round(x), y: Math.round(y) };
}

export class Card {
  readonly node = el('section', 'card');
  private head = div('head');
  private body = div('content');
  private foot = div('footer');
  private stamp = div('stamp');
  private reading: Reading;
  private original: Reading;
  private view: View = 'main';
  private pinned = false;
  private saved: Saved[] = [];
  private live?: LiveWatch;
  private query: string;
  private engine: 'watches' | 'topics';
  private results: Result[] = [];
  private notice?: { type: Notice; message: string };
  private jpeg?: string;
  private preview?: HTMLCanvasElement;
  private modelStatus?: Awaited<ReturnType<typeof availability>>;
  private similar: VisualMatch[] = [];

  private stampTimeout?: number;
  private lastRequest = 0;
  private active = new AbortController();
  private visionAbort?: AbortController;
  private manual?: { x: number; y: number };
  private lastActive?: HTMLElement;
  private altNames: string[] = [];
  private moreOpen = false;
  private autoLookupId?: string;
  private searchDone = false;

  constructor(
    reading: Reading,
    private hooks: Hooks,
  ) {
    this.original = this.reading = reading;
    this.query = this.defaultQuery();
    this.engine = reading.watchLike ? 'watches' : 'topics';
    this.node.setAttribute('aria-label', 'Peek details');
    this.node.setAttribute('role', 'dialog');
    this.node.tabIndex = -1;
    this.stamp.hidden = true;
    this.stamp.setAttribute('role', 'status');
    this.node.append(this.head, this.body, this.stamp, this.foot);
    this.node.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      if (e.isTrusted && !this.pinned && !this.head.contains(e.target as Node)) this.pin();
    });
    this.node.addEventListener('click', (e) => {
      e.stopPropagation();
      if (e.isTrusted && !this.pinned) this.pin();
    });
    for (const type of ['mousedown', 'mouseup', 'pointerup', 'dblclick', 'contextmenu'])
      this.node.addEventListener(type, (e) => e.stopPropagation());
    this.head.addEventListener('pointerdown', (e) => this.drag(e));
    this.node.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (this.view !== 'main') this.show('main');
        else this.hooks.onClose();
      }
      e.stopPropagation();
    });
    this.render();
  }
  get id() {
    return this.reading.item.id;
  }
  get locked() {
    return this.pinned;
  }
  get disposed() {
    return this.active.signal.aborted;
  }
  get isSaved() {
    return this.saved.find((row) => row.item.id === this.id);
  }
  get priceData(): Reading {
    return { ...this.reading, quotes: [...this.reading.quotes, ...(this.isSaved?.observations || [])] };
  }
  private defaultQuery() {
    const { item } = this.reading;
    if (item.title === 'Image' || item.title === 'Video' || item.title === 'Selected area') return '';
    if (this.reading.watchLike) return item.ref ? compact(item.ref) : this.modelName();
    return compact(itemTitle(item), 100);
  }
  private modelName() {
    const { item } = this.reading;
    // Keep the family name when the card also includes a dial or strap
    // description. Retrying the same failed SKU would miss other variants.
    const title = watchQuery(itemTitle(item));
    const name =
      item.confidence === 'page' ? title.replace(/\s[·/|]\s/g, ' ') : title.split(/\s[·/]\s/)[0];
    return compact(withoutReference(name, item.brand, item.ref));
  }
  private searchByName() {
    return button(
      'Search Dials by name',
      () => {
        this.query = this.modelName();
        this.engine = 'watches';
        this.show('lookup');
        void this.search();
      },
      'search',
      'btn well full',
    );
  }
  private drag(event: PointerEvent) {
    if (!event.isTrusted || event.button !== 0 || (event.target as Element).closest('button')) return;
    this.pin();
    const rect = this.node.getBoundingClientRect();
    const offsetX = event.clientX - rect.x,
      offsetY = event.clientY - rect.y;
    this.head.setPointerCapture(event.pointerId);
    this.head.onpointermove = (e) => {
      this.manual = { x: e.clientX - offsetX, y: e.clientY - offsetY };
      this.hooks.onLayout();
    };
    this.head.onlostpointercapture = () => {
      this.head.onpointermove = null;
    };
  }
  position(target: Box) {
    const { offsetWidth: width, offsetHeight: height } = this.node;
    const pos =
      this.manual ?? placeCard(target, width, height, { width: innerWidth, height: innerHeight });
    this.node.style.left = Math.max(12, Math.min(pos.x, innerWidth - width - 12)) + 'px';
    this.node.style.top = Math.max(12, Math.min(pos.y, innerHeight - height - 12)) + 'px';
  }
  setSettings(settings: Settings) {
    const changed =
      settings.vision !== this.hooks.settings.vision ||
      settings.currency !== this.hooks.settings.currency;
    this.hooks.settings = settings;
    if (changed && (this.view === 'visual' || this.view === 'prices')) {
      if (this.view === 'visual') void this.checkModel();
      this.content();
    }
  }
  async checkModel() {
    if (!this.jpeg || this.view !== 'visual' || this.hooks.settings.vision !== 'chrome') return;
    const jpeg = this.jpeg;
    const status = await availability();
    if (!this.disposed && this.jpeg === jpeg && this.view === 'visual' && status !== this.modelStatus) {
      this.modelStatus = status;
      this.content();
    }
  }
  async refreshSaved(observe = false) {
    const { item } = this.reading;
    try {
      const updated =
        observe && item.price
          ? await this.hooks.client.send('change', { action: 'observe', item })
          : await this.hooks.client.send('library', null);
      if (this.disposed || this.id !== item.id) return;
      const old = this.isSaved;
      this.saved = updated;
      if (old !== this.isSaved) {
        this.actions();
        if (this.view === 'prices' || this.view === 'main') this.content();
      }
    } catch (e) {
      if (!this.disposed) this.flash(errorMessage(e));
    }
  }
  pin(focus = false, record = true) {
    if (this.disposed) return;
    if (!this.pinned) {
      this.pinned = true;
      this.body.querySelector('.quick .subtle')?.replaceWith(this.savedButton());
      this.header();
      this.hooks.onPin();
      void this.refreshSaved(record);
      if (record) this.autoLookup();
    }
    if (focus) {
      if (document.activeElement instanceof HTMLElement) this.lastActive = document.activeElement;
      this.node.focus({ preventScroll: true });
    }
  }
  private autoLookup() {
    if (
      this.hooks.settings.autoMarket &&
      this.pinned &&
      this.view === 'main' &&
      this.reading.item.confidence === 'reference' &&
      !this.reading.fromFilter &&
      this.autoLookupId !== this.id
    ) {
      this.autoLookupId = this.id;
      void this.checkOffers();
    }
  }
  destroy() {
    this.active.abort();
    this.visionAbort?.abort();
    this.clearPhoto();
    this.node.remove();
    clearTimeout(this.stampTimeout);

    if (this.lastActive?.isConnected && document.activeElement === document.body)
      this.lastActive.focus({ preventScroll: true });
  }
  private flash(message: string) {
    this.stamp.textContent = message;
    this.stamp.hidden = false;
    clearTimeout(this.stampTimeout);
    this.stampTimeout = window.setTimeout(() => {
      this.stamp.hidden = true;
    }, 2600);
  }
  private next() {
    this.notice = undefined;
    this.visionAbort?.abort();
    return ++this.lastRequest;
  }
  private current(i: number) {
    return this.lastRequest === i && !this.disposed;
  }
  private setNotice(type: Notice, message: string) {
    this.notice = { type, message };
    this.content();
  }
  private show(view: View) {
    this.next();
    this.pin();
    if (view !== 'visual') this.clearPhoto();
    this.view = view;
    this.body.scrollTop = 0;
    this.render();
    if (view === 'lookup') {
      const input = this.body.querySelector('input');
      input?.focus({ preventScroll: true });
      input?.select();
    } else if (this.pinned) this.node.focus({ preventScroll: true });
  }
  private switchReading(reading: Reading, live?: LiveWatch) {
    this.reading = reading;
    this.moreOpen = false;
    this.live = live;
    this.results = [];
    this.searchDone = false;
    this.query = this.defaultQuery();
    this.engine = reading.watchLike ? 'watches' : 'topics';
    this.show('main');
    void this.refreshSaved();
  }
  private header() {
    const { item } = this.reading;
    const kind = this.reading.choices.length
      ? 'maybe'
      : item.confidence === 'reference'
        ? 'exact'
        : item.confidence === 'name' || item.confidence === 'visual' || item.confidence === 'suggestion'
          ? 'maybe'
          : '';
    const status =
      this.view === 'visual'
        ? 'Image crop'
        : this.reading.choices.length
          ? 'Choose a match'
          : this.reading.fromFilter
            ? 'Search filter'
            : statusLabel[item.confidence];
    const tools = div('tools');
    if (this.reading.isMedia && this.view !== 'visual') {
      tools.append(button('Identify image', () => void this.frame(), 'focus', 'iconbtn', true));
    }
    tools.append(
      button(
        this.pinned ? 'Unpin' : 'Pin card',
        () => {
          if (!this.pinned) this.pin(true);
          else this.hooks.onClose();
        },
        'pin',
        'iconbtn' + (this.pinned ? ' pressed' : ''),
        true,
      ),
      button('Close Peek', this.hooks.onClose, 'x', 'iconbtn', true),
    );
    this.head.replaceChildren(div('logo', icon('eye', 22), 'Peek'), div('pill ' + kind, status), tools);
  }
  private actions() {
    const saved = !!this.isSaved;
    const save = button(
      saved ? 'Saved' : 'Save',
      () => void this.toggleSave(),
      'bookmark',
      'btn' + (saved ? ' selected' : ''),
    );
    save.setAttribute('aria-pressed', String(saved));
    if (saved) save.title = 'Remove from saved';
    const compare = button('Compare', () => void this.compare(), 'columns', 'btn');
    const lookup = button(
      'Look up',
      () => {
        if (this.view !== 'lookup' && this.reading.watchLike && this.reading.item.ref) {
          this.query = this.defaultQuery();
          this.engine = 'watches';
          this.results = [];
          this.searchDone = false;
        }
        this.show('lookup');
      },
      'search',
      'btn' + (this.view === 'lookup' ? ' selected' : ''),
    );
    this.foot.replaceChildren(save, compare, lookup);
    this.foot.append(
      button(
        'Settings',
        () => void this.hooks.client.send('open', 'settings'),
        'settings',
        'iconbtn',
        true,
      ),
    );
  }
  private async toggleSave() {
    this.pin();
    const removing = !!this.isSaved;
    const { item } = this.reading;
    try {
      this.saved = await this.hooks.client.send('change', {
        action: removing ? 'remove' : 'save',
        item,
      });
      if (this.disposed) return;
      this.flash(removing ? 'Removed from saved' : 'Saved on this device');
      this.actions();
      if (this.view === 'prices' || this.view === 'main') this.content();
    } catch (err) {
      this.flash(errorMessage(err));
    }
  }
  private async compare() {
    this.pin();
    try {
      await this.hooks.client.send('compare', this.reading.item);
    } catch (err) {
      this.flash(errorMessage(err));
    }
  }
  private back(title: string) {
    return div(
      'screenHead',
      button('Back to details', () => this.show('main'), 'back', 'square', true),
      el('h3', '', title),
    );
  }
  private identity() {
    const { item } = this.reading;
    const name = item.title;
    const label = item.brand && !norm(name).startsWith(norm(item.brand)) ? item.brand : item.category;
    return div(
      'identity',
      div('', div('brand', label), el('h2', name.length > 34 ? 'long' : '', name), this.reference()),
    );
  }
  private reference() {
    const { item } = this.reading;
    if (!item.ref) return null;
    const maker = manufacturerSource(item);
    if (!maker) return div('ref', item.ref);
    const label = maker.url.includes('.pdf#') ? 'Catalogue (PDF)' : 'Official page';
    const link = external(label, maker.url, 'link maker');
    link.title = maker.label + ' · ' + item.ref;
    return div('around ref', text('', item.ref), link);
  }
  private choice(title: string, subtitle: string, act: () => void) {
    const b = button('', act, undefined, 'choice');
    b.append(
      div('', el('strong', '', title), subtitle ? el('small', '', subtitle) : null),
      icon('arrow', 15),
    );
    return b;
  }
  private choose(w: Watch, ref?: string) {
    const { item } = this.reading;
    if (
      this.view === 'lookup' &&
      !this.reading.needsVariant &&
      catalogWatch(item.brand, item.ref) === w
    ) {
      this.show('main');
      return;
    }
    const prev =
      this.view === 'main' &&
      this.reading.choices.includes(w) &&
      this.reading.item.confidence !== 'visual'
        ? this.reading
        : undefined;
    const reading = watchReading(w, prev);
    if (ref) reading.item.ref = ref;
    this.switchReading(reading);
  }
  private modelOptions(watches: Watch[], ref?: string) {
    return div(
      'results',
      ...watches.map((w) =>
        this.choice(
          w.brand + ' ' + w.name,
          (ref || w.ref) +
            ' · ' +
            (w.specs.Diameter || w.specs.Width || w.specs['Case width'] || 'Details'),
          () => this.choose(w, ref),
        ),
      ),
    );
  }
  private savedButton() {
    return button(
      'Saved items',
      () => void this.hooks.client.send('open', 'library'),
      'bookmark',
      'link',
    );
  }
  private main() {
    const { item, choices, isMedia, watchLike } = this.reading;
    const priceData = this.priceData;
    const pieces: HTMLElement[] = [this.identity()];
    if (item.description) pieces.push(el('p', 'description', item.description));
    if (item.confidence === 'visual') {
      pieces.push(el('p', 'helper', 'Image suggestion only. Check a source to confirm.'));
      if (this.altNames.length)
        pieces.push(div('notes', 'Other possibilities · ' + this.altNames.join(' / ')));
    }
    if (choices.length) {
      if (item.price) pieces.push(pricePreview(priceData, () => this.show('prices')));
      pieces.push(
        el(
          'p',
          'notes',
          choices.length === 1
            ? 'One possible match. Check its reference.'
            : 'Several references may fit. Pick one to see its specifications.',
        ),
        this.modelOptions(choices.slice(0, 6)),
      );
    } else {
      pieces.push(...details(item));
      const maker = manufacturerSource(item);
      if (this.reading.needsVariant) pieces.push(el('p', 'notes', variantHint));
      else if (!Object.keys(item.specs).length && !item.description && !item.price) {
        pieces.push(
          el(
            'p',
            'notes',
            maker
              ? 'Open the official page for specifications from ' + maker.label + '.'
              : isMedia
                ? 'This page has few identifying details. Frame an object or try a name.'
                : 'Look up this phrase to find related facts and sources.',
          ),
        );
      }
      if (isMedia && (!item.ref || !Object.keys(item.specs).length)) {
        pieces.push(button('Identify image', () => void this.frame(), 'focus', 'btn well full'));
      }
      if (
        watchLike &&
        item.ref &&
        item.confidence === 'page' &&
        !this.reading.needsVariant &&
        !maker &&
        !this.live &&
        (!item.specs.Diameter || !item.specs.Thickness)
      ) {
        const lookup = button(
          'Find specs on Dials',
          () => void this.checkOffers(),
          'watch',
          'btn well full',
        );
        lookup.disabled = this.notice?.type === 'progress';
        pieces.push(lookup, el('p', 'helper', 'Checks this reference and any available asking prices.'));
      }
      if (watchLike && this.live && !this.live.source) pieces.push(this.searchByName());
      if (
        item.price ||
        priceData.quotes.length ||
        (watchLike && item.ref && !this.reading.needsVariant)
      ) {
        pieces.push(pricePreview(priceData, () => this.show('prices')));
      } else if (!Object.keys(item.specs).length && item.confidence !== 'topic') {
        pieces.push(
          button(
            watchLike ? 'Find a watch' : 'Find context',
            () => this.show('lookup'),
            'search',
            'solid full',
          ),
        );
      }
    }
    if (item.confidence === 'topic')
      pieces.push(
        div('inline', ...item.sources.slice(0, 2).map((s) => external(s.label, s.url, 'helper'))),
      );
    const sourcesBtn = button('Sources', () => this.show('sources'), 'link', 'link');
    const quick = div('quick', sourcesBtn);
    if (this.reading !== this.original)
      quick.append(button('Original item', () => this.switchReading(this.original), 'back', 'link'));
    else if (this.pinned) quick.append(this.savedButton());
    else quick.append(text('subtle', 'Click to pin'));
    pieces.push(quick);
    return pieces;
  }
  private priceView() {
    const { item, watchLike } = this.reading;
    const pieces = [
      this.back('Prices'),
      div('', div('notes', itemTitle(item)), this.reference()),
      ...prices(this.priceData),
    ];
    if (this.reading.needsVariant) pieces.push(el('p', 'notes', variantHint));
    else if (watchLike && item.ref) {
      const btn = button(
        'Check Dials · ' + this.hooks.settings.currency,
        () => void this.checkOffers(),
        'search',
        'btn well full',
      );
      btn.disabled = this.notice?.type === 'progress';
      if (!this.live)
        pieces.push(
          btn,
          el(
            'p',
            'helper',
            'Checks this reference on Dials for dealer asking prices in ' +
              this.hooks.settings.currency +
              '.',
          ),
        );
      else if (this.live.source)
        pieces.push(external('Listings via Dials', this.live.source.url, 'source'));
    }
    if (this.live && !this.live.quotes.length)
      pieces.push(
        el(
          'p',
          'notes',
          this.live.source
            ? 'No asking prices for ' + item.ref + ' on Dials.'
            : 'No exact reference match on Dials.',
        ),
      );
    if (watchLike && (!item.ref || (this.live && !this.live.quotes.length)))
      pieces.push(this.searchByName());
    return pieces;
  }
  private async checkOffers() {
    const { item } = this.reading;
    if (!item.ref) return;
    const request = this.next();
    this.setNotice('progress', 'Checking Dials…');
    try {
      const live = await this.hooks.client.send('offers', {
        ref: item.ref,
        brand: item.brand,
        currency: this.hooks.settings.currency,
      });
      if (!this.current(request)) return;
      this.live = live;
      this.notice =
        !live.source && this.view === 'main'
          ? { type: 'info', message: 'No exact reference match on Dials.' }
          : undefined;
      if (live.source) {
        if (item.confidence === 'page' || !Object.keys(item.specs).length) {
          const next = liveReading(live, this.reading);
          if (next) {
            this.reading = next;
            this.header();
            this.actions();
            void this.refreshSaved();
          }
        } else {
          this.reading = {
            ...this.reading,
            quotes: [...this.reading.quotes.filter((q) => !q.url.includes('dials.co/')), ...live.quotes],
            item: {
              ...item,
              sources: [...item.sources.filter((s) => s.url !== live.source!.url), live.source],
            },
          };
        }
      }
      this.content();
    } catch (e) {
      if (this.current(request)) this.setNotice('warning', errorMessage(e));
    }
  }

  private currentReference(q: string) {
    const { item } = this.reading;
    return !!item.ref && this.reading.watchLike && norm(q) === norm(item.ref);
  }

  private async search() {
    const q = compact(this.query, 100);
    if (q.length < 2) {
      this.setNotice('warning', 'Type a name or reference first.');
      return;
    }
    if (this.engine === 'watches') {
      const { item } = this.reading;
      const current = this.currentReference(q);
      const match = lookupReference(q, current ? item.brand : undefined);
      if (match?.needsVariant) {
        this.body.querySelector('input')?.focus();
        return;
      }
      if (current) {
        if (manufacturerSource(item) || catalogWatch(item.brand, item.ref)) {
          this.show('main');
        } else {
          this.show('prices');
          if (!this.live) await this.checkOffers();
        }
        return;
      }
      if (match?.watch) {
        this.choose(match.watch, match.ref);
        return;
      }
      if (match?.product) {
        const { brand, url } = match.product;
        this.switchReading(
          watchReading({
            brand,
            ref: match.ref,
            name: brand,
            specs: {},
            sources: [{ label: brand, url }],
          }),
        );
        return;
      }
    }
    const request = this.next();
    this.results = [];
    this.searchDone = false;
    this.setNotice('progress', 'Searching ' + (this.engine === 'topics' ? 'Wikipedia' : 'Dials') + '…');
    try {
      const results = await this.hooks.client.send(this.engine, q);
      if (!this.current(request)) return;
      this.results = results;
      this.searchDone = true;
      this.notice = undefined;
      this.content();
    } catch (e) {
      if (this.current(request)) this.setNotice('warning', errorMessage(e));
    }
  }
  private async pickRemote(result: Result) {
    const request = this.next();
    this.setNotice('progress', 'Loading details…');
    try {
      if ('summary' in result) {
        const facts = result.wikidata
          ? await this.hooks.client.send('facts', result.wikidata).catch(() => ({}))
          : {};
        if (this.current(request)) this.switchReading(topicReading(result, facts));
      } else {
        const live = await this.hooks.client.send('offers', {
          modelId: result.id,
          currency: this.hooks.settings.currency,
        });
        if (!this.current(request)) return;
        const reading = liveReading(live);
        if (reading) this.switchReading(reading, live);
        else this.setNotice('info', 'This model is unavailable. Check the link on Dials.');
      }
    } catch (e) {
      if (this.current(request)) this.setNotice('warning', errorMessage(e));
    }
  }
  private localResults(q: string) {
    const score = searchScore(watchQuery(q));
    return ranked(watches, (w) => score(w.brand + ' ' + w.name, w.ref)).slice(0, 6);
  }
  private lookup() {
    const radio = (engine: typeof this.engine, label: string) =>
      button(
        label,
        () => {
          this.engine = engine;
          this.results = [];
          this.searchDone = false;
          this.show('lookup');
        },
        engine === 'topics' ? 'stack' : 'watch',
        'btn' + (this.engine === engine ? ' selected' : ''),
      );
    const input = el('input');
    input.type = 'text';
    input.maxLength = 100;
    input.value = this.query;
    input.spellcheck = false;
    input.autocomplete = 'off';
    input.placeholder = this.engine === 'watches' ? 'Watch name or reference' : 'Name or phrase';
    input.setAttribute('aria-label', 'Lookup query');
    const local = div('results');
    const online = div('results');
    const search = button('Search', () => void this.search(), undefined, 'solid');
    const helper = div(
      'helper',
      this.engine === 'topics'
        ? 'Search sends this text to Wikipedia.'
        : 'Exact matches open here. Other searches use Dials.',
    );
    const fill = () => {
      input.title = input.value;
      local.replaceChildren();
      if (this.engine !== 'watches') return;
      const current = this.currentReference(input.value);
      const exact = lookupReference(input.value, current ? this.reading.item.brand : undefined);
      search.disabled = !!exact?.needsVariant;
      if (exact?.needsVariant) {
        local.append(
          el('p', 'notes', 'Enter the full reference, including the dial or bracelet suffix.'),
        );
        return;
      }
      if (exact?.product) {
        local.append(external(exact.product.brand + ' · ' + exact.ref, exact.product.url));
        return;
      }
      const matches = exact?.watch ? [exact.watch] : current ? [] : this.localResults(input.value);
      if (matches.length)
        local.append(div('overline', 'On this device'), this.modelOptions(matches, exact?.ref));
    };
    fill();
    input.addEventListener('input', () => {
      this.query = input.value;
      this.next();
      this.body.querySelector('.status')?.remove();
      this.searchDone = false;
      this.results = [];
      online.replaceChildren();
      fill();
    });
    const form = div('searchBox', icon('search', 16), input, search);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        void this.search();
      }
    });
    const service = this.engine === 'topics' ? 'Wikipedia' : 'Dials';
    if (this.results.length) {
      online.append(div('overline', this.engine === 'watches' ? 'Dials · Choose a reference' : service));
      for (const r of this.results) {
        const model = 'ref' in r;
        const count = model ? r.listingCount : undefined;
        const availability =
          count === undefined
            ? ''
            : ' · ' + (count === 0 ? 'No listings' : count + (count === 1 ? ' listing' : ' listings'));
        const row = this.choice(
          model ? r.brand + ' ' + r.name : r.title,
          model ? r.ref + availability : r.description,
          () => void this.pickRemote(r),
        );
        online.append(div('around', row, external('', r.url, 'square')));
        const link = online.lastElementChild?.querySelector('a');
        if (link) {
          link.title = 'Open on ' + service;
          link.setAttribute('aria-label', link.title);
        }
      }
    } else if (this.searchDone)
      online.append(el('p', 'notes', 'No matches on ' + service + '. Try a shorter name.'));
    return [
      this.back('Look up'),
      div('options', radio('watches', 'Watches'), radio('topics', 'Topics')),
      form,
      helper,
      online,
      local,
    ];
  }
  private clearPhoto() {
    this.jpeg = undefined;
    this.preview = undefined;
    this.similar = [];
    this.modelStatus = undefined;
  }
  async frame(area?: Area) {
    this.clearPhoto();
    this.show('visual');
    const region = area ?? this.hooks.getArea();
    const request = this.next();
    this.setNotice('progress', 'Preparing this crop…');
    try {
      const jpeg = await this.hooks.capture(region);
      if (!this.current(request)) return;
      const bitmap = await createImageBitmap(imageBlob(jpeg));
      try {
        if (!this.current(request)) return;
        const canvas = el('canvas', 'preview');
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        canvas.setAttribute('role', 'img');
        canvas.setAttribute('aria-label', 'Preview of your selection');
        const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
        if (!ctx) throw new Error('Preview unavailable. Try a smaller selection.');
        ctx.drawImage(bitmap, 0, 0);
        this.jpeg = jpeg;
        this.preview = canvas;
        void this.checkModel();
        this.notice = undefined;
        this.content();
        // Give the preview a chance to paint before comparing sparse features.
        await new Promise<void>((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
        if (!this.current(request)) return;
        this.similar = similarWatches(ctx.getImageData(0, 0, canvas.width, canvas.height));
        if (this.similar.length) this.content();
      } finally {
        bitmap.close();
      }
    } catch (e) {
      if (this.current(request)) this.setNotice('warning', errorMessage(e));
    }
  }
  private pickDesign(match: VisualMatch, w: Watch) {
    const reading = watchReading(w, undefined, 'suggestion');
    reading.item.url = this.original.item.url;
    reading.item.sources = [
      ...w.sources.filter((s) => s.url !== match.url),
      { label: 'Dials · image comparison', url: match.url },
    ];
    this.switchReading(reading);
  }
  private visualView() {
    const pieces: HTMLElement[] = [this.back('Identify an object')];
    const usingStudio = this.hooks.settings.vision === 'studio';
    if (this.preview && this.jpeg) {
      pieces.push(this.preview);
      const { item } = this.reading;
      if (item.ref || item.price || Object.keys(item.specs).length) {
        pieces.push(
          div('overline', this.reading.fromFilter ? 'From the search filter' : 'From the page'),
          this.choice(
            itemTitle(item),
            [item.ref, item.specs.Diameter, item.specs.Thickness && item.specs.Thickness + ' thick']
              .filter(Boolean)
              .join(' · '),
            () => this.show('main'),
          ),
        );
      }
      if (this.similar.length) {
        pieces.push(
          div('overline', 'Similar watch designs'),
          div('helper', 'Compared on this device. Check the exact reference.'),
        );
        const options = div('results');
        for (const match of this.similar) {
          const w = watches.find((w) => w.ref === match.ref && norm(w.brand) === norm(match.brand));
          if (w)
            options.append(
              div(
                'around',
                this.choice(match.brand + ' ' + match.name, match.ref, () => this.pickDesign(match, w)),
                external('Dials', match.url, 'link'),
              ),
            );
        }
        pieces.push(options);
      }
      if (!usingStudio && this.hooks.settings.vision === 'chrome' && this.modelStatus !== 'available') {
        const note = !this.modelStatus
          ? 'Checking Chrome AI…'
          : this.modelStatus === 'downloadable'
            ? 'Chrome AI needs a download. You can start it in Vision settings.'
            : this.modelStatus === 'downloading'
              ? 'Chrome AI is downloading.'
              : 'Chrome AI is unavailable here. Try a name or connect LM Studio in Vision settings.';
        pieces.push(el('p', 'helper', note));
      } else if (this.hooks.settings.vision !== 'off') {
        const identify = button(
          usingStudio ? 'Identify with LM Studio' : 'Identify on device',
          () => void this.identify(),
          'focus',
          'solid full',
        );
        identify.disabled = this.notice?.type === 'progress';
        pieces.push(
          el(
            'p',
            'helper',
            usingStudio
              ? 'Only this crop goes to your local LM Studio server.'
              : 'Chrome analyses this crop on device. No image upload.',
          ),
          identify,
        );
      }
    }
    pieces.push(
      div(
        'around',
        button('Draw a box', this.hooks.onFrame, 'focus', 'btn well'),
        button(
          'Vision settings',
          () => void this.hooks.client.send('open', 'settings'),
          'settings',
          'link',
        ),
      ),
      button('Look up a name instead', () => this.show('lookup'), 'search', 'btn full'),
    );
    return pieces;
  }
  private async identify() {
    if (!this.jpeg) return;
    const request = this.next();
    this.visionAbort = new AbortController();
    const signal = AbortSignal.any([this.visionAbort.signal, AbortSignal.timeout(35000)]);
    this.setNotice('progress', 'Looking at your selection…');
    try {
      const guess =
        this.hooks.settings.vision === 'studio'
          ? await this.hooks.client.send('studio', this.jpeg)
          : await inspectWithChrome(this.jpeg, signal);
      if (!this.current(request)) return;
      this.altNames = guess.alternatives;
      this.switchReading(visualReading(guess, this.reading));
      this.query = guess.query;
    } catch (error) {
      if (this.current(request)) this.setNotice('warning', errorMessage(error));
    }
  }
  private content() {
    const y = this.body.scrollTop;
    const pieces =
      this.view === 'main'
        ? this.main()
        : this.view === 'sources'
          ? [this.back('Sources'), ...sources(this.priceData)]
          : this.view === 'prices'
            ? this.priceView()
            : this.view === 'visual'
              ? this.visualView()
              : this.lookup();
    if (this.notice) {
      const status = div('status ' + this.notice.type, this.notice.message);
      status.setAttribute('role', 'status');
      pieces.splice(this.view === 'lookup' ? 3 : 1, 0, status);
    }
    this.body.replaceChildren(...pieces);
    const more = this.body.querySelector('details');
    if (more) {
      more.open = this.moreOpen;
      more.addEventListener('toggle', () => {
        this.moreOpen = more.open;
        this.hooks.onLayout();
      });
    }
    this.body.scrollTop = y;
    this.hooks.onLayout();
  }
  private render() {
    this.header();
    this.actions();
    this.content();
  }
}
