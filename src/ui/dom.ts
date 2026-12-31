import { safeLink } from '../shared/utils';

const paths = {
  eye: 'M2 12C5 6.8 8.2 5 12 5s7 1.8 10 7c-3 5.2-6.2 7-10 7s-7-1.8-10-7ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  x: 'M6 6l12 12M18 6 6 18',
  pin: 'm14 3 7 7-4 1-4 5-1 4-8-8 4-1 5-4 1-4ZM8 16l-5 5',
  bookmark: 'M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1Z',
  columns: 'M4 4h6v16H4zM14 4h6v16h-6z',
  link: 'M9 15l6-6m-5-2 2-2a5 5 0 0 1 7 7l-2 2M14 17l-2 2a5 5 0 0 1-7-7l2-2',
  search: 'M18 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5',
  focus:
    'M9 3H5a2 2 0 0 0-2 2v4M15 3h4a2 2 0 0 1 2 2v4M3 15v4a2 2 0 0 0 2 2h4M21 15v4a2 2 0 0 1-2 2h-4M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0Z',
  arrow: 'm9 6 6 6-6 6',
  upRight: 'M6 18 18 6M6 6h12v12',
  back: 'M20 12H4M11 5l-7 7 7 7',
  check: 'm4 12 5 5L20 6',
  settings:
    'M3 6h9M18 6h3M3 18h3M12 18h9M18 6a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM12 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  watch: 'M5 12a7 7 0 1 0 14 0 7 7 0 1 0-14 0ZM8 6l1-4h6l1 4M8 18l1 4h6l1-4M12 8v4l2 1',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 7v5l3 2',
  stack: 'm3 7 9-4 9 4-9 4-9-4Zm0 5 9 4 9-4M3 17l9 4 9-4',
  plus: 'M12 4V20M4 12H20',
  info: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 16v-5M12 8v.1',
  mouse: 'M5 3l15 10-7 1-3 7L5 3Z',
  beam: 'M12 2v4m0 12v4M2 12h4m12 0h4M5 5l3 3m8 8 3 3M5 19l3-3m8-8 3-3',
};
export type Icon = keyof typeof paths;
export function icon(kind: Icon, size = 16) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const path = document.createElementNS(svg.namespaceURI, 'path');
  for (const [key, val] of Object.entries({
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': kind === 'eye' ? 2.2 : 1.75,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true',
  })) {
    svg.setAttribute(key, String(val));
  }
  path.setAttribute('d', paths[kind]);
  svg.append(path);
  return svg;
}
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls = '',
  ...children: (Node | string | null | undefined | false)[]
) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  for (const child of children) if (child) node.append(child);
  return node;
}
export const div = (cls: string, ...children: (Node | string | null | undefined | false)[]) =>
  el('div', cls, ...children);
export const text = (cls: string, value: string) => el('span', cls, value);
export function button(
  label: string,
  cb: (event: MouseEvent) => unknown,
  glyph?: Icon,
  cls = 'btn',
  iconOnly = false,
) {
  const btn = el('button', cls, glyph ? icon(glyph, iconOnly ? 17 : 15) : null, iconOnly ? null : label);
  btn.type = 'button';
  if (iconOnly) {
    btn.title = label;
    btn.setAttribute('aria-label', label);
  }
  btn.addEventListener('click', (event) => {
    event.stopPropagation();
    if (event.isTrusted) cb(event);
  });
  return btn;
}
export function external(label: string, url: string, cls = 'source') {
  const a = el('a', cls, label, icon('upRight', 14));
  const link = safeLink(url);
  if (link) a.href = link;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.referrerPolicy = 'no-referrer';
  a.addEventListener('click', (event) => event.stopPropagation());
  return a;
}
