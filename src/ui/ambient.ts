import { findTargets } from '../extract';
import { button, div } from './dom';
export class Ambient {
  readonly node = div('markers');
  private markers = new Map<Element, HTMLElement>();
  private observer: MutationObserver;
  private resize: ResizeObserver;
  private timer?: number;
  private active = false;
  private candidates: Element[] = [];
  private locked?: Element;
  private closeTimer?: number;
  constructor(
    private inspect: (target: Element, pin: boolean) => void,
    private leave: () => void,
  ) {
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
      attributeFilter: ['src', 'srcset', 'hidden'],
    });
    if (document.body) this.resize.observe(document.body);
    this.scan();
  }
  stop() {
    this.active = false;
    clearTimeout(this.timer);
    this.timer = undefined;
    clearTimeout(this.closeTimer);
    this.observer.disconnect();
    this.resize.disconnect();
    this.node.replaceChildren();
    this.markers.clear();
    this.candidates = [];
  }
  lock(target?: Element) {
    this.locked = target;
    if (this.active) this.position();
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
    this.position();
  }
  private mark(target: Element) {
    const marker = button('Peek at this item', () => this.inspect(target, true), 'eye', 'marker', true);
    marker.addEventListener('pointerenter', (e) => {
      if (!e.isTrusted) return;
      clearTimeout(this.closeTimer);
      this.closeTimer = window.setTimeout(() => this.inspect(target, false), 130);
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
    const visible = new Set<Element>(),
      points: { x: number; y: number }[] = [];
    for (const target of this.candidates) {
      if (!target.isConnected || target === this.locked) continue;
      const r = target.getBoundingClientRect();
      if (
        r.width < 100 ||
        r.height < (target.tagName === 'H1' ? 28 : 84) ||
        r.right < 64 ||
        r.left > innerWidth - 64 ||
        r.bottom < 36 ||
        r.top > innerHeight - 36 ||
        r.top < -30
      )
        continue;
      const x = Math.round(r.right - 21),
        y = Math.round(r.top + Math.min(r.height / 2, 21));
      if (
        x < 20 ||
        x > innerWidth - 18 ||
        y < 17 ||
        y > innerHeight - 17 ||
        points.some((pt) => Math.abs(pt.x - x) < 48 && Math.abs(pt.y - y) < 48)
      )
        continue;
      // Ignore hidden carousel slides and targets behind modal dialogs.
      const stack = document.elementsFromPoint(x, y);
      const visibleElement = stack.find((el) => el !== (this.node.getRootNode() as ShadowRoot).host);
      if (
        !visibleElement ||
        (!target.contains(visibleElement) &&
          !visibleElement.contains(target) &&
          !target
            .closest('a,picture,figure,article.listing-item,article.wt-listing-item')
            ?.contains(visibleElement))
      )
        continue;
      if (
        getComputedStyle(target).visibility !== 'visible' ||
        Number(getComputedStyle(target).opacity) < 0.15
      )
        continue;
      const marker = this.markers.get(target) ?? this.mark(target);
      marker.style.left = x + 'px';
      marker.style.top = y + 'px';
      points.push({ x, y });
      visible.add(target);
      if (visible.size >= 18) break;
    }
    for (const [target, marker] of this.markers)
      if (!visible.has(target)) {
        marker.remove();
        this.markers.delete(target);
      }
  }
}
