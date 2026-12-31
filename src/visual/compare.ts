import { features, type Point } from './features';

interface Pair {
  source: Point;
  target: Point;
  distance: number;
}

function bitCount(n: number) {
  n -= (n >>> 1) & 0x55555555;
  n = (n & 0x33333333) + ((n >>> 2) & 0x33333333);
  return Math.imul((n + (n >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24;
}

function correspondences(source: Point[], target: Point[]): Pair[] {
  const matches: Pair[] = [];
  for (const p of source) {
    let best = 25;
    let qBest: Point | undefined;
    for (const q of target) {
      const bits = bitCount(p.a ^ q.a) + bitCount(p.b ^ q.b) + bitCount(p.c ^ q.c);
      if (bits >= best) continue;
      const d = bits + Math.min(14, (Math.abs(p.warm - q.warm) + Math.abs(p.cool - q.cool)) / 4);
      if (d < best) {
        best = d;
        qBest = q;
      }
    }
    if (qBest) matches.push({ source: p, target: qBest, distance: best });
  }
  return matches;
}

// Two corresponding corners define a candidate similarity transform. Accept
// it only if independent corners distributed across the dial agree. This is
// what prevents a few repeated lines on a bracelet or label from winning.
function agree(pairs: Pair[]) {
  let best = 0;
  if (pairs.length < 6) return best;
  for (let i = 0; i < pairs.length; i++) {
    const { source: p, target: q } = pairs[i];
    for (let j = 0; j < i; j++) {
      const dx = pairs[j].source.x - p.x,
        dy = pairs[j].source.y - p.y;
      const span = dx * dx + dy * dy;
      if (span < 30 * 30) continue;
      const u = pairs[j].target.x - q.x,
        v = pairs[j].target.y - q.y;
      const a = (u * dx + v * dy) / span,
        b = (v * dx - u * dy) / span;
      if (a < 0.82 || a > 1.22 || Math.abs(b) > 0.2) continue;
      let count = 0,
        score = 0,
        sectors = 0;
      for (const { source, target, distance } of pairs) {
        const x = source.x - p.x,
          y = source.y - p.y;
        const rx = q.x + a * x - b * y - target.x,
          ry = q.y + b * x + a * y - target.y;
        if (rx * rx + ry * ry > 12) continue;
        count++;
        score += 1 - distance / 36;
        sectors |= 1 << (Number(source.x >= 96) + 2 * Number(source.y >= 93));
      }
      if (count >= 6 && bitCount(sectors) >= 3 && score > best) best = score;
    }
  }
  return best;
}

export function scores(image: ImageData, models: Point[][]) {
  const result = new Float32Array(models.length);
  if (
    Math.min(image.width, image.height) < 48 ||
    !image.data.length ||
    image.data.BYTES_PER_ELEMENT !== 1
  )
    return result;
  for (const size of [200, 156, 120, 252, 315, 96]) {
    const observed = features(image, size);
    if (observed.length < 6) continue;
    for (let i = 0; i < models.length; i++) {
      const score = agree(correspondences(models[i], observed));
      if (score > result[i]) result[i] = score;
    }
    if (result.some((score) => score >= 20)) break;
  }
  return result;
}
