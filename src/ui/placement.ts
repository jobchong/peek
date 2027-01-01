import type { Box } from '../shared/types';

const margin = 12;
const pad = 15;
const cardWidth = 352; // .card in overlay.css

export function previewSide(target: Box, viewportWidth: number, width = cardWidth) {
  const right = viewportWidth - target.x - target.width;
  return right >= width + pad + margin || right >= target.x ? 'right' : 'left';
}

// Keep the panel outside the photo when possible. For a wide lead photo
// with no adjacent space, keep it within reach of the eye instead.
export function storyAnchor(photo: Box, eye: Box, viewportWidth: number): Box {
  const side = previewSide(photo, viewportWidth);
  const space = side === 'right' ? viewportWidth - photo.x - photo.width : photo.x;
  const onLeft = eye.x < photo.x + photo.width / 2;
  if (space < cardWidth + pad + margin || onLeft !== (side === 'left')) return eye;
  return { x: photo.x, width: photo.width, y: eye.y, height: eye.height };
}

export function placeCard(
  target: Box,
  width: number,
  height: number,
  viewport: { width: number; height: number },
) {
  const right = target.x + target.width + pad;
  const left = target.x - pad - width;
  const spaceAfter = viewport.width - right - margin;
  const spaceBefore = target.x - pad - margin;
  const side = previewSide(target, viewport.width, width);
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
