// Chrome can load a page in the background before anyone visits it, such as
// from a new tab shortcut. Wait for the visit: until then the page has no tab
// of its own and the worker ignores its messages.
export function opened(doc: Document): Promise<void> {
  if (!(doc as Document & { prerendering?: boolean }).prerendering) return Promise.resolve();
  return new Promise((resolve) =>
    doc.addEventListener('prerenderingchange', () => resolve(), { once: true }),
  );
}
