// Keep all reads local. In particular do not use a container's unrestricted
// textContent / innerText: it can include scripts, forms and hidden content.
export const PRIVATE =
  'input, textarea, select, option, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="searchbox"], [data-private], [data-sensitive], [data-1p-ignore]';
const SKIP =
  PRIVATE +
  ', script, style, template, noscript, svg:not([role="img"]):not([aria-label]), iframe, [hidden], [inert], [aria-hidden="true"], del, s, strike';

export function ignored(el: Element): boolean {
  const style = (el as HTMLElement).style;
  return el.matches(SKIP) || style?.display === 'none' || style?.visibility === 'hidden';
}

export function blocked(el: Element): boolean {
  let node: Element | null = el;
  while (node) {
    if (ignored(node)) return true;
    node = node.parentElement || (node.getRootNode() as ShadowRoot).host || null;
  }
  return false;
}

export function clean(text: string | null | undefined, limit = 150): string {
  return (text ?? '')
    .slice(0, limit * 4)
    .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, limit);
}

export function read(el: Element | null | undefined, limit = 150): string {
  if (!el || ignored(el)) return '';
  let remaining = 240;
  let result = '';
  function visit(node: Node, depth: number) {
    if (node.nodeType === 3) {
      result += ' ' + clean(node.nodeValue, limit);
      return;
    }
    if (depth > 18 || node.nodeType !== 1 || ignored(node as Element)) return;
    for (
      let item = node.firstChild;
      item && --remaining > 0 && result.length < limit;
      item = item.nextSibling
    ) {
      visit(item, depth + 1);
    }
  }
  visit(el, 0);
  return clean(result, limit);
}

export function field(el: Element | null | undefined, limit = 150): string {
  if (!el || el.closest(PRIVATE)) return '';
  return (
    clean(el.getAttribute('content'), limit) ||
    read(el, limit) ||
    clean(el.getAttribute('aria-label'), limit)
  );
}

export function webUrl(raw: string | null | undefined, doc: Document): string | undefined {
  if (!raw?.trim() || raw.length > 2048 || raw.startsWith('#')) return;
  try {
    const url = new URL(raw, doc.baseURI);
    if (url.username || url.password || !['https:', 'http:'].includes(url.protocol)) return;
    return url.href;
  } catch {
    return;
  }
}

export function imageUrl(el: Element | null): string | undefined {
  if (!el) return;
  const doc = el.ownerDocument;
  if (el.localName === 'video') return webUrl(el.getAttribute('poster'), doc);
  const background = (el as HTMLElement).style?.backgroundImage?.match(/^url\(["']?(.+?)["']?\)$/i)?.[1];
  return (
    webUrl((el as HTMLImageElement).currentSrc, doc) ||
    webUrl(el.getAttribute('data-src'), doc) ||
    webUrl(el.getAttribute('src'), doc) ||
    webUrl(background, doc)
  );
}

export function uniqueText(parts: (string | undefined)[], limit = 650): string {
  const seen = new Set<string>();
  return clean(
    parts
      .filter((part) => {
        const key = part?.toLowerCase();
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .join(' · '),
    limit,
  );
}
