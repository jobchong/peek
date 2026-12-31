import type { Area } from '../shared/types';

export function cropGeometry(area: Area, imageWidth: number, imageHeight: number) {
  const { x, y, width, height, viewportWidth: vw, viewportHeight: vh } = area;
  if (
    ![x, y, width, height, vw, vh, imageWidth, imageHeight].every(Number.isFinite) ||
    vw < 1 ||
    vh < 1 ||
    imageWidth < 1 ||
    imageHeight < 1 ||
    Math.abs(imageWidth / imageHeight / (vw / vh) - 1) > 0.03
  ) {
    throw new Error('The tab changed size. Please draw the box again.');
  }
  const x1 = Math.max(x, 0),
    y1 = Math.max(y, 0),
    x2 = Math.min(vw, x + width),
    y2 = Math.min(vh, y + height);
  if (x2 - x1 < 24 || y2 - y1 < 24) throw new Error('Choose an area at least 24 pixels wide and tall.');
  const sx = Math.ceil((x1 * imageWidth) / vw),
    sy = Math.ceil((y1 * imageHeight) / vh);
  const sw = Math.floor((x2 * imageWidth) / vw) - sx,
    sh = Math.floor((y2 * imageHeight) / vh) - sy;
  if (sw < 1 || sh < 1) throw new Error('Choose a larger area.');
  const scale = Math.min(1, 768 / Math.max(sw, sh));
  return {
    sx,
    sy,
    sw,
    sh,
    w: Math.max(1, Math.round(sw * scale)),
    h: Math.max(1, Math.round(sh * scale)),
  };
}

async function verifyActive(tab: chrome.tabs.Tab) {
  const [active] = await chrome.tabs.query({ windowId: tab.windowId, active: true });
  if (
    active?.id !== tab.id ||
    active.url !== tab.url ||
    !tab.active ||
    !/^https?:/.test(tab.url || '')
  ) {
    throw new Error('Keep the original web page active and try again.');
  }
}

// The full screenshot stays in the worker for this operation only. Neither
// chrome.storage nor the page ever sees it. Only a bounded crop is returned.
export async function capture(tab: chrome.tabs.Tab, area: Area) {
  await verifyActive(tab);
  let screen: string;
  try {
    screen = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
  } catch {
    throw new Error('Open the Peek toolbar button on this tab first, then try again.');
  }
  await verifyActive(tab);
  const bytes = Uint8Array.from(atob(screen.split(',')[1]), (c) => c.charCodeAt(0));
  const img = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
  try {
    const { sx, sy, sw, sh, w, h } = cropGeometry(area, img.width, img.height);
    const canvas = new OffscreenCanvas(w, h);
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('The browser couldn’t prepare this image.');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
    const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.89 });
    const data = new Uint8Array(await blob.arrayBuffer());
    let encoded = '';
    for (let i = 0; i < data.length; i += 16384)
      encoded += String.fromCharCode(...data.subarray(i, i + 16384));
    return 'data:image/jpeg;base64,' + btoa(encoded);
  } finally {
    img.close();
  }
}
