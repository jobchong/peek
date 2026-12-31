// Sparse local features for upright catalogue photos. Coordinates describe
// where a corner occurred, the bits record comparisons of nearby intensities.
// There are no image pixels or hand-authored watch classifications in a point.
export interface Point {
  x: number;
  y: number;
  warm: number;
  cool: number;
  a: number;
  b: number;
  c: number;
}
export const trainSize = 200;
const margin = 12;

// The same 96 pairs are sampled during catalogue generation and recognition.
// The sum of two uniforms places more sample points near the corner.
const pattern = (() => {
  const values = new Int8Array(96 * 4);
  let state = 11235813;
  const coordinate = () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return (state >>> 16) / 65536;
  };
  for (let i = 0; i < values.length; i++) values[i] = Math.round((coordinate() + coordinate() - 1) * 11);
  return values;
})();

function sample(image: ImageData, width: number, height: number) {
  const { data } = image;
  const sx = image.width / width,
    sy = image.height / height;
  const raw = new Float32Array(width * height);
  const lum = new Float32Array(raw.length);
  const red = new Float32Array(raw.length);
  const blue = new Float32Array(raw.length);
  // Four taps per cell, compositing transparent padding against white.
  // Work is bounded by the pyramid size, even on a high-DPI screen.
  for (let y = 0, k = 0; y < height; y++) {
    const row1 = Math.floor((y + 0.25) * sy) * image.width,
      row2 = Math.floor((y + 0.75) * sy) * image.width;
    for (let x = 0; x < width; x++, k++) {
      const col1 = Math.floor((x + 0.25) * sx),
        col2 = Math.floor((x + 0.75) * sx);
      let r = 0,
        g = 0,
        b = 0;
      for (let j = 0; j < 4; j++) {
        const i = ((j & 2 ? row2 : row1) + (j & 1 ? col2 : col1)) * 4;
        const alpha = data[i + 3] / 255;
        r += 255 - (255 - data[i]) * alpha;
        g += 255 - (255 - data[i + 1]) * alpha;
        b += 255 - (255 - data[i + 2]) * alpha;
      }
      raw[k] = (0.299 * r + 0.587 * g + 0.114 * b) / 4;
      red[k] = (r - g) / 4;
      blue[k] = (b - g) / 4;
    }
  }
  for (let i = width + 1; i < raw.length - width - 1; i++) {
    const north = i - width,
      south = i + width;
    lum[i] =
      (4 * raw[i] +
        2 * (raw[i - 1] + raw[i + 1] + raw[north] + raw[south]) +
        raw[north - 1] +
        raw[north + 1] +
        raw[south - 1] +
        raw[south + 1]) /
      16;
  }
  return { lum, red, blue };
}

function corners(lum: Float32Array, width: number, height: number, train: boolean) {
  // det / trace of the local gradient matrix, a corner response that
  // suppresses long straight edges such as product-card borders.
  const locations: { x: number; y: number; score: number }[] = [];
  const borderX = train ? 35 : margin,
    borderY = train ? 28 : margin;
  for (let top = borderY; top < height - borderY; top += 5) {
    for (let left = borderX; left < width - borderX; left += 5) {
      let best = 420,
        bx = 0,
        by = 0;
      for (let y = top; y < Math.min(top + 5, height - borderY); y++) {
        for (let x = left; x < Math.min(left + 5, width - borderX); x++) {
          const index = y * width + x;
          let xx = 0,
            yy = 0,
            xy = 0;
          for (let j = index - width; j <= index + width; j += width) {
            for (let i = j - 1; i <= j + 1; i++) {
              const dx = lum[i + 1] - lum[i - 1],
                dy = lum[i + width] - lum[i - width];
              xx += dx * dx;
              yy += dy * dy;
              xy += dx * dy;
            }
          }
          const score = (xx * yy - xy * xy) / (xx + yy + 1);
          if (score > best) {
            best = score;
            bx = x;
            by = y;
          }
        }
      }
      if (!bx) continue;
      if (train) {
        const dist = ((bx - 96) ** 2 + (by - 93) ** 2) / 4200;
        best /= 1 + dist * dist;
      }
      locations.push({ x: bx, y: by, score: best });
    }
  }
  locations.sort((a, b) => b.score - a.score);
  const taken = new Uint8Array(lum.length);
  const selected: typeof locations = [];
  const spacing = train ? 7 : 4;
  for (const point of locations) {
    const { x, y } = point;
    if (taken[y * width + x]) continue;
    selected.push(point);
    if (selected.length >= (train ? 40 : 144)) break;
    for (let j = y - spacing; j <= y + spacing; j++)
      taken.fill(1, j * width + x - spacing, j * width + x + spacing + 1);
  }
  return selected;
}

export function features(image: ImageData, size: number, train = false): Point[] {
  const scale = size / Math.max(image.width, image.height);
  const width = Math.round(image.width * scale),
    height = Math.round(image.height * scale);
  if (width < 2 * margin + 1 || height < 2 * margin + 1) return [];
  const { lum, red, blue } = sample(image, width, height);
  const positions = corners(lum, width, height, train);
  const offsets = new Int32Array(192);
  for (let i = 0; i < offsets.length; i++) offsets[i] = pattern[i * 2] + pattern[i * 2 + 1] * width;
  return positions.map(({ x, y }) => {
    const p = y * width + x;
    const bits = (start: number) => {
      let result = 0;
      for (let i = start; i < start + 64; i += 2) {
        result = (result << 1) | Number(lum[p + offsets[i]] > lum[p + offsets[i + 1]] + 1);
      }
      return result;
    };
    let r = 0,
      b = 0;
    for (let j = p - 5 * width; j <= p + 5 * width; j += width) {
      for (let i = j - 5; i <= j + 5; i++) {
        r += red[i];
        b += blue[i];
      }
    }
    const tone = (sum: number) => Math.max(-128, Math.min(127, Math.round(sum / 121)));
    return { x, y, warm: tone(r), cool: tone(b), a: bits(0), b: bits(64), c: bits(128) };
  });
}

// 16 bytes per corner, including its position and two chroma offsets.
export function encode(points: Point[]): string {
  const buffer = new Uint8Array(points.length * 16);
  const view = new DataView(buffer.buffer);
  points.forEach((point, i) => {
    const offset = i * 16;
    buffer.set([point.x, point.y, point.warm + 128, point.cool + 128], offset);
    view.setInt32(offset + 4, point.a);
    view.setInt32(offset + 8, point.b);
    view.setInt32(offset + 12, point.c);
  });
  return btoa(String.fromCharCode(...buffer));
}

export function decode(input: string): Point[] {
  const bytes = Uint8Array.from(atob(input), (v) => v.charCodeAt(0));
  const view = new DataView(bytes.buffer);
  const points: Point[] = [];
  for (let i = 0; i < bytes.length; i += 16) {
    points.push({
      x: bytes[i],
      y: bytes[i + 1],
      warm: bytes[i + 2] - 128,
      cool: bytes[i + 3] - 128,
      a: view.getInt32(i + 4),
      b: view.getInt32(i + 8),
      c: view.getInt32(i + 12),
    });
  }
  return points;
}
