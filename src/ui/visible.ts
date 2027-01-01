// The part of an element that is actually painted. getBoundingClientRect()
// also reports carousel slides and scroller content that an ancestor clips.
export function visibleBox(el: Element): DOMRect | undefined {
  const rect = el.getBoundingClientRect();
  let { left, top, right, bottom } = rect;
  let position = getComputedStyle(el).position;
  for (let node = parentOf(el); node; node = parentOf(node)) {
    // Overflow on these two applies to the viewport instead of their own box.
    if (node === document.body || node === document.documentElement) break;
    const style = getComputedStyle(node);
    if (style.display === 'contents') continue;
    // Positioned content escapes clips between it and its containing block.
    const holdsFixed =
      style.transform !== 'none' ||
      style.translate !== 'none' ||
      style.scale !== 'none' ||
      style.rotate !== 'none' ||
      style.perspective !== 'none' ||
      style.filter !== 'none' ||
      /transform|filter|perspective/.test(style.willChange) ||
      /paint|layout|strict|content/.test(style.contain);
    if (position === 'fixed' && !holdsFixed) continue;
    if (position === 'absolute' && style.position === 'static' && !holdsFixed) continue;
    position = style.position;
    if (style.display === 'inline') continue;
    const paint = /paint|strict|content/.test(style.contain);
    const clipX = paint || style.overflowX !== 'visible';
    const clipY = paint || style.overflowY !== 'visible';
    if (!clipX && !clipY) continue;
    const box = node.getBoundingClientRect();
    if (clipX) {
      left = Math.max(left, box.left + parseFloat(style.borderLeftWidth));
      right = Math.min(right, box.right - parseFloat(style.borderRightWidth));
    }
    if (clipY) {
      top = Math.max(top, box.top + parseFloat(style.borderTopWidth));
      bottom = Math.min(bottom, box.bottom - parseFloat(style.borderBottomWidth));
    }
    if (right - left < 1 || bottom - top < 1) return;
  }
  if (right <= left || bottom <= top) return;
  return new DOMRect(left, top, right - left, bottom - top);
}

function parentOf(el: Element): Element | null {
  return el.assignedSlot || el.parentElement || (el.getRootNode() as ShadowRoot).host || null;
}

// A lazy photo reserves its space before there is anything to look at.
export function painted(el: Element) {
  if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
  return !(el instanceof HTMLImageElement) || (el.complete && el.naturalWidth > 1);
}
