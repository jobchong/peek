import { extractSelection, extractTarget, type Evidence } from '../extract';
import { blocked } from '../extract/dom';
import { readEvidence } from '../shared/reading';
import type { Area, Box, Client, LocalCommand, Settings } from '../shared/types';

import css from './overlay.css';
import { Ambient } from './ambient';
import { Card } from './card';
import { button, div, el, icon } from './dom';
import { attach, pageMotion, visibleBox } from './visible';

const edge = (n: number, min: number, max: number) => Math.max(min, Math.min(n, max));
function frameBox(node: HTMLElement, r: Box) {
  node.style.left = r.x + 'px';
  node.style.top = r.y + 'px';
  node.style.width = r.width + 'px';
  node.style.height = r.height + 'px';
}
function readBox(r: Box): Area {
  return {
    x: r.x,
    y: r.y,
    width: r.width,
    height: r.height,
    viewportWidth: innerWidth,
    viewportHeight: innerHeight,
  };
}
function elementAt(x: number, y: number): Element | null {
  let target = document.elementFromPoint(x, y);
  while (target?.shadowRoot) {
    const inner = target.shadowRoot.elementFromPoint(x, y);
    if (!inner || inner === target) break;
    target = inner;
  }
  return target;
}
// DOM events are retargeted at each shadow boundary. Track the actual item
// from pointer movement through click, including on storefront web components.
function eventItem(event: Event): Element | null {
  const first = event.composedPath()[0];
  if (first instanceof Element) return first;
  return event.target instanceof Element ? event.target : null;
}
function editable(node: Element | null) {
  return !!node && blocked(node);
}
function twoFrames() {
  return new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
  );
}
const MOVES = /^(?:transform|translate|scale|opacity|visibility|left|right|top|margin-left)$/;
const mediaSelector = 'img,video,picture,canvas,[role="img"]';

export class Overlay {
  readonly host = el('div');
  private root = div('root');
  private targetOutline = div('target');
  private ambient = new Ambient(
    (node, pin) => this.inspect(node, pin),
    () => this.delayClose(),
  );
  private card?: Card;
  private cardTarget?: Element;
  private chosenArea?: Box;
  private lastRect?: Box;
  private lastPoint?: { x: number; y: number };
  private pointerOver?: Element;
  private overCard = false;
  private lastContext?: Element;
  private alt = false;
  private skipClick?: Element;
  private busy = false;
  private paused = false;
  private abort = new AbortController();
  private screenLock?: HTMLElement;
  private message?: HTMLElement;
  private timer?: number;
  private hideTimer?: number;
  private layoutId?: number;
  private hintTimer?: number;
  private appUrl = location.href;
  private followUntil = 0;
  private resize = new ResizeObserver(() => this.position());

  constructor(
    private client: Client,
    private settings: Settings,
  ) {
    const shadow = this.host.attachShadow({ mode: __PEEK_TEST__ ? 'open' : 'closed' });
    this.host.dataset.peekOverlay = '';
    const style = el('style', '', css);
    // A constructable style sheet also works under strict page CSP.
    try {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(css);
      shadow.adoptedStyleSheets = [sheet];
    } catch {
      shadow.append(style);
    }
    this.host.style.cssText =
      'all:initial!important;display:block!important;position:absolute!important;top:0!important;left:0!important;width:0!important;height:0!important;z-index:2147483647!important;pointer-events:none!important;visibility:visible!important;background:none!important;color-scheme:dark!important;isolation:isolate!important;';
    shadow.append(this.root);
    this.targetOutline.hidden = true;
    this.root.append(this.ambient.node, this.targetOutline);
    this.mount();
    const signal = this.abort.signal;
    const opts = { capture: true, signal };
    window.addEventListener('keydown', (e) => this.keydown(e), opts);
    window.addEventListener('keyup', (e) => this.keyup(e), opts);
    window.addEventListener('pointermove', (e) => this.move(e), { ...opts, passive: true });
    window.addEventListener('pointerdown', (e) => this.down(e), opts);
    window.addEventListener('click', (e) => this.click(e), opts);
    window.addEventListener(
      'contextmenu',
      (e) => {
        if (e.isTrusted && e.target !== this.host) this.lastContext = eventItem(e) ?? undefined;
      },
      opts,
    );
    window.addEventListener('blur', () => this.release(), { signal });
    window.addEventListener('resize', () => this.schedule(), { signal });
    window.addEventListener(
      'scroll',
      (e) => {
        if (e.target instanceof Node) this.ambient.scrolled(e.target);
        this.schedule();
      },
      { ...opts, passive: true },
    );
    // Carousels usually slide with a CSS transition, which fires no scroll event.
    for (const type of ['transitionrun', 'transitionend', 'transitioncancel'] as const)
      document.addEventListener(type, (e) => this.follow(e), opts);
    document.addEventListener('mouseleave', () => this.release(), { signal });
    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.hidden) this.release();
        else {
          this.schedule();
          void this.card?.checkModel();
        }
      },
      { signal },
    );
    document.addEventListener(
      'fullscreenchange',
      () => {
        this.mount();
        this.schedule();
      },
      { signal },
    );
    window.addEventListener('popstate', () => this.schedule(), { signal });
    this.refreshAmbient();
  }
  private mount() {
    const parent = document.fullscreenElement ?? document.documentElement;
    if (this.host.parentElement !== parent) parent.append(this.host);
  }
  private refreshAmbient() {
    if (this.settings.ambient && !this.paused) this.ambient.start();
    else this.ambient.stop();
  }
  configure(prefs: Settings) {
    this.settings = prefs;
    this.card?.setSettings(prefs);
    this.refreshAmbient();
    if (this.card?.locked) void this.card.refreshSaved();
  }
  destroy() {
    this.close();
    this.abort.abort();
    this.ambient.stop();
    this.host.remove();
    if (this.layoutId) cancelAnimationFrame(this.layoutId);
  }
  get isPaused() {
    return this.paused;
  }
  command(cmd: LocalCommand) {
    if (cmd.action === 'refresh') return;
    if (cmd.action === 'pause') {
      this.close();
      this.paused = true;
      this.refreshAmbient();
      return;
    }
    this.paused = false;
    this.mount();
    this.refreshAmbient();
    if (cmd.action === 'wake') return;
    const selected = extractSelection();
    if (selected) {
      this.show(selected, true, true);
      return;
    }
    if (cmd.action === 'fromMenu') {
      let target = this.lastContext;
      if (!target?.isConnected) target = undefined;
      if (!target && (cmd.srcUrl || cmd.linkUrl)) {
        target = Array.from(document.querySelectorAll('img,video,a')).find((el) =>
          el instanceof HTMLAnchorElement
            ? el.href === cmd.linkUrl
            : (el as HTMLImageElement).currentSrc === cmd.srcUrl,
        );
      }
      if (target && this.inspect(target, true, true)) return;
    }
    this.startFrame();
  }
  private keydown(e: KeyboardEvent) {
    if (this.paused || !e.isTrusted) return;
    if (e.key === 'Escape' && (this.screenLock || this.card || this.message)) {
      if (e.target === this.host && this.card) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      this.alt = false;
      this.close();
      return;
    }
    if (e.target === this.host || editable(eventItem(e)) || e.isComposing) return;
    if (e.key === 'Alt' && !e.repeat && !e.shiftKey && !e.metaKey && !e.ctrlKey && !this.screenLock) {
      this.alt = true;
      if (this.card?.locked) return;
      const point = this.lastPoint;
      const target = point
        ? elementAt(point.x, point.y)
        : Array.from(document.querySelectorAll(':hover')).at(-1);
      if (target && target !== this.host) this.defer(target);
    } else if (e.key !== 'Alt' && this.alt) this.release();
  }
  private keyup(e: KeyboardEvent) {
    if (!e.isTrusted || e.key !== 'Alt') return;
    this.release();
  }
  private release() {
    if (!this.alt) return;
    this.alt = false;
    clearTimeout(this.timer);
    this.pointerOver = undefined;
    if (!this.card?.locked) this.close();
  }
  private move(e: PointerEvent) {
    if (!e.isTrusted || this.paused || this.busy || e.pointerType === 'touch' || this.screenLock) return;
    this.lastPoint = { x: e.clientX, y: e.clientY };
    if (!this.alt || this.card?.locked || e.target === this.host || !(e.target instanceof Element))
      return;
    if (!e.altKey) {
      this.release();
      return;
    }
    const target = eventItem(e) ?? e.target;
    if (this.pointerOver !== target) this.defer(target);
  }
  private defer(target: Element) {
    clearTimeout(this.timer);
    this.pointerOver = target;
    this.timer = window.setTimeout(() => {
      if (!this.alt || this.paused || !target.isConnected || this.overCard || this.card?.locked) return;
      if (!this.inspect(target, false)) this.delayClose();
    }, 85);
  }
  private down(e: PointerEvent) {
    if (
      !e.isTrusted ||
      this.paused ||
      e.target === this.host ||
      this.screenLock ||
      e.button !== 0 ||
      !(e.target instanceof Element)
    )
      return;
    const target = eventItem(e);
    if (!target) return;
    // inspect() refuses private and hidden elements itself.
    if (e.altKey && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
      if (this.inspect(target, true)) {
        this.skipClick = target;
        e.preventDefault();
        e.stopImmediatePropagation();
        window.setTimeout(() => {
          if (this.skipClick === target) this.skipClick = undefined;
        }, 1000);
      }
    }
  }
  private click(e: MouseEvent) {
    if (!e.isTrusted || e.target === this.host) return;
    const clicked = this.skipClick;
    this.skipClick = undefined;
    const target = eventItem(e);
    if (
      clicked &&
      target &&
      (target === clicked || clicked.contains(target) || target.contains(clicked))
    ) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }
  private schedule() {
    if (this.layoutId || this.paused || (!this.card && !this.settings.ambient && !this.screenLock))
      return;
    this.layoutId = requestAnimationFrame(() => {
      this.layoutId = undefined;
      if (this.appUrl !== location.href) {
        this.appUrl = location.href;
        this.close();
        this.ambient.scan();
      }
      this.ambient.position();
      this.position();
      if (performance.now() < this.followUntil) this.schedule();
    });
  }
  private follow(e: TransitionEvent) {
    const moving = e.target;
    if (!MOVES.test(e.propertyName) || !(moving instanceof Element)) return;
    if (!(this.cardTarget && moving.contains(this.cardTarget)) && !this.ambient.moves(moving)) return;
    if (e.type === 'transitionrun') this.followUntil = performance.now() + 700;
    this.schedule();
  }
  private box(): Box | undefined {
    if (this.chosenArea) return this.chosenArea;
    return this.cardTarget?.isConnected ? visibleBox(this.cardTarget) : undefined;
  }
  private position() {
    if (!this.card) return;
    const b = this.box();
    if (!b || b.width <= 0 || b.height <= 0 || b.y > innerHeight || b.y + b.height < 0) {
      this.targetOutline.hidden = true;
      if (!this.card.locked) this.close();
      return;
    }
    this.targetOutline.hidden = false;
    // A drawn area belongs to the screen, and an outline belongs to its item.
    const fixed = !!this.chosenArea || !this.cardTarget || pageMotion(this.cardTarget) === 'fixed';
    // Stay within the document so the outline never adds a scrollbar.
    const page = document.documentElement;
    const right = Math.min(b.x + b.width + 3, Math.max(page.clientWidth, b.x + b.width));
    const bottom = Math.min(
      b.y + b.height + 3,
      Math.max(innerHeight, page.getBoundingClientRect().bottom, b.y + b.height),
    );
    attach(this.targetOutline, this.host, b.x - 3, b.y - 3, fixed);
    this.targetOutline.style.width = right - b.x + 3 + 'px';
    this.targetOutline.style.height = bottom - b.y + 3 + 'px';
    if (!this.card.locked || !this.lastRect) {
      const anchor = !this.chosenArea && this.ambient.anchor(this.cardTarget, b);
      this.lastRect = readBox(anchor || b);
    }
    this.card.position(this.lastRect);
  }
  private delayClose() {
    clearTimeout(this.hideTimer);
    this.hideTimer = window.setTimeout(() => {
      if (!this.card?.locked && !this.overCard) this.close();
    }, 260);
  }
  private messageFor(message: string) {
    clearTimeout(this.hintTimer);
    this.message?.remove();
    this.message = div(
      'guide',
      icon('info'),
      message,
      button('Dismiss', () => this.message?.remove(), 'x', 'iconbtn', true),
    );
    this.root.append(this.message);
    this.hintTimer = window.setTimeout(() => {
      this.message?.remove();
      this.message = undefined;
    }, 3400);
  }
  close() {
    clearTimeout(this.timer);
    clearTimeout(this.hideTimer);
    clearTimeout(this.hintTimer);
    this.resize.disconnect();
    this.card?.destroy();
    this.card = undefined;
    this.ambient.lock();
    this.cardTarget = undefined;
    this.chosenArea = undefined;
    this.lastRect = undefined;
    this.targetOutline.hidden = true;
    this.pointerOver = undefined;
    this.overCard = false;
    this.screenLock?.remove();
    this.screenLock = undefined;
    this.message?.remove();
    this.message = undefined;
  }
  inspect(target: Element, pin = true, focus = false): boolean {
    if (!target.isConnected || this.paused || target === this.host || this.busy) return false;
    if (this.card?.locked && !pin) return false;
    const e = extractTarget(target);
    if (!e) return false;
    if (
      !pin &&
      !e.selected &&
      e.kind === 'text' &&
      !target.closest('h1,h2,h3,h4,h5,a,figure,article,[itemprop],[role=heading]') &&
      e.title.length > 115
    )
      return false;
    if (this.card && this.cardTarget === e.target && !this.chosenArea) {
      clearTimeout(this.hideTimer);
      if (pin) this.card.pin(focus);
      return true;
    }
    this.show(e, pin, focus);
    return true;
  }
  private show(e: Evidence, pin: boolean, focus: boolean, area?: Area) {
    this.close();
    this.appUrl = location.href;
    this.mount();
    this.cardTarget = e.target;
    this.chosenArea = area;
    const reading = readEvidence(e, location.href);
    const card = new Card(reading, {
      client: this.client,
      settings: this.settings,
      onClose: () => this.close(),
      onPin: () => {
        this.ambient.lock(e.target);
        clearTimeout(this.hideTimer);
      },
      onLayout: () => this.position(),
      onFrame: () => this.startFrame(),
      getArea: () => {
        // Crop the whole carousel viewport, even when the first slide is hidden.
        const media = e.target.matches(mediaSelector + ',.listing-item-image')
          ? e.target
          : e.target.querySelector(mediaSelector);
        const item = media || e.target;
        return readBox(this.chosenArea ?? visibleBox(item) ?? item.getBoundingClientRect());
      },
      capture: (area) => this.capture(area),
    });
    this.card = card;
    this.root.append(card.node);
    this.resize.observe(card.node);
    card.node.addEventListener('pointerenter', () => {
      this.overCard = true;
      clearTimeout(this.hideTimer);
    });
    card.node.addEventListener('pointerleave', () => {
      this.overCard = false;
      if (!this.alt && !card.locked) this.delayClose();
    });
    this.position();
    if (pin) card.pin(focus, !area);
    if (area) void card.frame(area);
  }
  private async capture(area: Area) {
    if (this.busy) throw new Error('A capture is already in progress.');
    this.busy = true;
    this.root.hidden = true;
    try {
      await twoFrames();
      if (document.hidden || innerWidth !== area.viewportWidth || innerHeight !== area.viewportHeight)
        throw new Error('The page moved. Try this crop again.');
      return await this.client.send('capture', area);
    } finally {
      this.root.hidden = false;
      this.busy = false;
    }
  }
  private startFrame() {
    this.close();
    this.alt = false;
    const shield = div('shield'),
      zone = div('zone'),
      guide = div(
        'guide',
        icon('focus', 20),
        'Click to inspect or drag around an object',
        button('Cancel', () => this.close(), 'x', 'iconbtn', true),
      );
    zone.hidden = true;
    shield.append(zone, guide);
    this.root.append(shield);
    this.screenLock = shield;
    let start: { x: number; y: number } | undefined;
    const rect = (e: PointerEvent) => {
      const x = edge(e.clientX, 0, innerWidth),
        y = edge(e.clientY, 0, innerHeight);
      return {
        x: Math.min(x, start!.x),
        y: Math.min(y, start!.y),
        width: Math.abs(x - start!.x),
        height: Math.abs(y - start!.y),
      };
    };
    shield.addEventListener('pointerdown', (e) => {
      if (!e.isTrusted || e.button !== 0 || guide.contains(e.target as Node)) return;
      e.preventDefault();
      e.stopPropagation();
      start = { x: e.clientX, y: e.clientY };
      shield.setPointerCapture(e.pointerId);
      guide.hidden = true;
    });
    shield.addEventListener('pointermove', (e) => {
      if (!start || !e.isTrusted) return;
      const box = rect(e);
      zone.hidden = box.width < 5 && box.height < 5;
      frameBox(zone, box);
    });
    shield.addEventListener('pointercancel', () => this.close());
    shield.addEventListener('pointerup', (e) => {
      if (!e.isTrusted || !start) return;
      e.preventDefault();
      e.stopPropagation();
      const area = rect(e);
      start = undefined;
      shield.style.pointerEvents = 'none';
      guide.hidden = true;
      zone.hidden = true;
      const target = elementAt(area.x + area.width / 2, area.y + area.height / 2);
      this.close();
      if (area.width >= 24 && area.height >= 24) {
        // A drawn box may be part of a larger scene. Keep the listing at its
        // centre as a labelled option, separate from any visual suggestion.
        const context = target && extractTarget(target);
        const selected =
          context && (context.kind === 'product' || context.watch || context.image)
            ? { ...context, kind: 'image' as const }
            : {
                target: target || document.body,
                kind: 'image' as const,
                title: 'Selected area',
                text: '',
                facts: {},
              };
        this.show(selected, true, true, readBox(area));
      } else if (!target || !this.inspect(target, true, true)) {
        this.messageFor('No details here. Try a product image, heading or selected text.');
      }
    });
  }
}
