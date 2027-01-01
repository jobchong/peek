import { findTargets, storyFor } from '../extract';
import type { Story } from '../extract/story';
import type { Box } from '../shared/types';
import { button, div } from './dom';
import { previewSide, storyAnchor } from './placement';
import { attach, pageMotion, painted, visibleBox } from './visible';

type Point = { x: number; y: number };

function corners(rect: DOMRect, story?: Story) {
  const left = rect.left + 21;
  const right = rect.right - 21;
  const top = rect.top + Math.min(rect.height / 2, 21);
  const bottom = rect.bottom - 21;
  // Keep the eye close to the preview even on wide photos in the right column.
  const preferLeft = story && previewSide(rect, innerWidth) === 'left';
  const xs = preferLeft ? [left, right] : [right, left];
  const ys = rect.height >= 84 ? [top, bottom] : [top];
  return xs.flatMap((x) => ys.map((y) => ({ x, y })));
}

function clearAt(target: Element, point: Point, host: Element, story?: Story) {
  // Check the footprint, not just the center. A nearby bookmark or play
  // control often shares a link or figure with the photo.
  const { x, y } = point;
  if (target.localName === 'h1') {
    const range = document.createRange();
    range.selectNodeContents(target);
    for (const r of range.getClientRects()) {
      if (x + 18 > r.left && x - 18 < r.right && y + 18 > r.top && y - 18 < r.bottom) return false;
    }
  }
  for (const [dx, dy] of [
    [0, 0],
    [-10, -10],
    [10, -10],
    [-10, 10],
    [10, 10],
  ]) {
    const hit = document.elementsFromPoint(x + dx, y + dy).find((el) => el !== host);
    if (!hit) return false;
    const control = hit.closest('button,[role="button"],input,select,textarea,summary');
    if (control && !control.contains(target)) return false;
    if (hit === target || hit.contains(target)) continue;
    if (story && hit === story.headline.closest('a[href]')) continue;
    if (target.contains(hit) && !hit.closest('a[href]')) continue;
    if (target.closest('article.listing-item,article.wt-listing-item')?.contains(hit)) continue;
    return false;
  }
  return true;
}

export class Ambient {
  readonly node = div('markers');
  private markers = new Map<Element, HTMLElement>();
  private stories = new Map<Element, Story | undefined>();
  private observer: MutationObserver;
  private resize: ResizeObserver;
  private timer?: number;
  private active = false;
  private candidates: Element[] = [];
  private locked?: Element;
  private closeTimer?: number;
  private scrolling = new Set<Node>();
  private scrollTimer?: number;
  private loaded: (e: Event) => void;
  constructor(
    private inspect: (target: Element, pin: boolean) => void,
    private leave: () => void,
  ) {
    // Lazy photos finish loading without changing the DOM.
    this.loaded = (e) => {
      if (e.target instanceof HTMLImageElement) this.schedule();
    };
    this.observer = new MutationObserver(() => this.schedule());
    this.resize = new ResizeObserver(() => this.schedule());
  }
  start() {
    if (this.active) return;
    this.active = true;
    this.observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      characterData: true,
      attributeFilter: [
        'src',
        'srcset',
        'href',
        'hidden',
        'aria-hidden',
        'data-private',
        'data-sensitive',
      ],
    });
    if (document.body) this.resize.observe(document.body);
    document.addEventListener('load', this.loaded, true);
    this.scan();
  }
  stop() {
    this.active = false;
    clearTimeout(this.timer);
    this.timer = undefined;
    clearTimeout(this.closeTimer);
    clearTimeout(this.scrollTimer);
    this.scrolling.clear();
    this.observer.disconnect();
    this.resize.disconnect();
    document.removeEventListener('load', this.loaded, true);
    this.node.replaceChildren();
    this.markers.clear();
    this.stories.clear();
    this.candidates = [];
  }
  lock(target?: Element) {
    this.locked = target;
    if (this.active) this.position();
  }
  anchor(target: Element | undefined, photo: Box) {
    if (!target || !this.stories.get(target)) return;
    const eye = this.markers.get(target)?.getBoundingClientRect();
    if (eye) return storyAnchor(photo, eye, innerWidth);
  }
  // Only the document can carry a marker along. Inside any other scroller, or
  // on a sticky item, hide the marker until the movement ends.
  scrolled(container: Node) {
    if (!this.active) return;
    this.scrolling.add(container);
    for (const [target, marker] of this.markers)
      marker.classList.toggle('moving', this.adrift(target, pageMotion(target)));
    clearTimeout(this.scrollTimer);
    this.scrollTimer = window.setTimeout(() => {
      this.scrolling.clear();
      this.position();
    }, 140);
  }
  private adrift(target: Element, motion: ReturnType<typeof pageMotion>) {
    for (const container of this.scrolling)
      if (container === document ? motion === 'sticky' : container.contains(target)) return true;
    return false;
  }
  moves(container: Element) {
    return this.active && this.candidates.some((target) => container.contains(target));
  }
  private schedule() {
    if (!this.active || this.timer !== undefined) return;
    this.timer = window.setTimeout(() => {
      this.timer = undefined;
      this.scan();
    }, 220);
  }
  scan() {
    if (!this.active) return;
    this.candidates = findTargets();
    this.stories.clear();
    this.position();
  }
  private story(target: Element) {
    if (!this.stories.has(target)) this.stories.set(target, storyFor(target));
    return this.stories.get(target);
  }
  private mark(target: Element) {
    const marker = button('Peek at this item', () => this.inspect(target, true), 'eye', 'marker', true);
    marker.removeAttribute('title');
    marker.addEventListener('pointerenter', (e) => {
      if (!e.isTrusted) return;
      clearTimeout(this.closeTimer);
      this.closeTimer = window.setTimeout(() => {
        if (marker.isConnected && marker.matches(':hover')) this.inspect(target, false);
      }, 130);
    });
    marker.addEventListener('pointerleave', () => {
      clearTimeout(this.closeTimer);
      this.leave();
    });
    this.markers.set(target, marker);
    this.node.append(marker);
    return marker;
  }
  position() {
    if (!this.active) return;
    const visible = new Map<Element, Point>();
    const points: Point[] = [];
    const urls = new Set<string>();
    const locked = this.locked && this.story(this.locked);
    if (locked) urls.add(locked.url);
    const host = (this.node.getRootNode() as ShadowRoot).host;
    for (const target of this.candidates) {
      if (!target.isConnected || target === this.locked) continue;
      const full = target.getBoundingClientRect();
      if (full.bottom < 36 || full.top > innerHeight - 36) continue;
      const r = visibleBox(target);
      if (
        !r ||
        r.width < 100 ||
        r.height < (target.tagName === 'H1' ? 28 : 84) ||
        r.right < 64 ||
        r.left > innerWidth - 64 ||
        r.bottom < 36 ||
        r.top > innerHeight - 36
      )
        continue;
      // A background, role=img wrapper and its child can be the same picture.
      if (Array.from(visible.keys()).some((parent) => parent.contains(target))) continue;
      if (!painted(target) || Number(getComputedStyle(target).opacity) < 0.15) continue;
      const story = this.story(target);
      if (story && urls.has(story.url)) continue;
      const point = corners(r, story).find(
        ({ x, y }) =>
          x >= 18 &&
          x <= innerWidth - 18 &&
          y >= 18 &&
          y <= innerHeight - 18 &&
          !points.some((pt) => Math.abs(pt.x - x) < 48 && Math.abs(pt.y - y) < 48) &&
          clearAt(target, { x, y }, host, story),
      );
      if (!point) continue;
      if (story) urls.add(story.url);
      points.push(point);
      visible.set(target, point);
      if (visible.size >= 18) break;
    }
    const motions = new Map([...visible.keys()].map((target) => [target, pageMotion(target)]));
    // Finish reading page geometry before moving any of the markers.
    for (const [target, point] of visible) {
      const story = this.stories.get(target);
      const marker = this.markers.get(target) ?? this.mark(target);
      const motion = motions.get(target)!;
      attach(marker, host, point.x, point.y, motion === 'fixed');
      marker.classList.toggle('moving', this.adrift(target, motion));
      marker.classList.toggle('story', !!story);
      marker.setAttribute(
        'aria-label',
        story ? 'Peek at this item — ' + story.title : 'Peek at this item',
      );
    }
    for (const [target, marker] of this.markers)
      if (!visible.has(target)) {
        marker.remove();
        this.markers.delete(target);
      }
  }
}
