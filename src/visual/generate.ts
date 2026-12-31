// Developer-only, never bundled in the extension. Requires a Chromium browser
// installed by Playwright and network access to the public Dials catalogue.
// npx tsx src/visual/generate.ts          regenerates the local descriptors
// npx tsx src/visual/generate.ts --check  verifies them without writing files
// Add --ref 126334 (repeatable) to update or verify individual references.
// Source images are decoded in memory, never persisted or hotlinked.
import { writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { chromium, type Page } from '@playwright/test';
import { format, resolveConfig } from 'prettier';
import { features, encode, trainSize } from './features';
import { models, type VisualMatch } from './models';
import { similarWatches } from './index';
import { templates } from './templates';

async function get(url: string) {
  const response = await fetch(url, {
    credentials: 'omit',
    redirect: 'error',
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error('Dials returned ' + response.status + ' for ' + url);
  return response;
}

async function photograph(model: VisualMatch): Promise<string> {
  const path = new URL(model.url).pathname.split('/');
  const [brand, series, slug] = path.slice(2);
  const metadata = await get('https://api.dials.co/v1/models/' + brand + '/' + slug);
  const row = (await metadata.json()) as {
    brand: { slug: string };
    series: { slug: string };
    slug: string;
    pictures: { type: string; url: string; croppedUrl?: string }[];
  };
  if (row.brand.slug !== brand || row.series.slug !== series || row.slug !== slug) {
    throw new Error('Check the Dials source for ' + model.ref);
  }
  const front = row.pictures.find((p) => p.type === 'FRONT');
  const src = front?.croppedUrl || front?.url;
  if (!src || new URL(src).origin !== 'https://images.dials.co')
    throw new Error('Missing front view for ' + model.ref);
  const photo = await get(src);
  const type = photo.headers.get('content-type')?.split(';')[0];
  if (!type || !['image/png', 'image/jpeg', 'image/webp'].includes(type))
    throw new Error('Invalid image for ' + model.ref);
  return 'data:' + type + ';base64,' + Buffer.from(await photo.arrayBuffer()).toString('base64');
}

async function pixels(
  page: Page,
  src: string,
  variant: 'native' | 'small' | 'zoom' = 'native',
): Promise<ImageData> {
  const result = await page.evaluate(
    async ({ src, variant }) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = variant === 'native' ? img.width : variant === 'small' ? 164 : 240;
      canvas.height = variant === 'native' ? img.height : canvas.width;
      const ctx = canvas.getContext('2d')!;
      if (variant === 'native') ctx.drawImage(img, 0, 0);
      else {
        const width = canvas.width;
        ctx.fillStyle = variant === 'small' ? '#20282e' : '#efdcca';
        ctx.fillRect(0, 0, width, width);
        const size = width * (variant === 'small' ? 0.85 : 1.4);
        const offset = (width - size) / 2;
        ctx.drawImage(img, offset - 3, offset + 6, size, size);
      }
      const rgba = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let raw = '';
      for (let i = 0; i < rgba.length; i += 16384)
        raw += String.fromCharCode(...rgba.subarray(i, i + 16384));
      return { width: canvas.width, height: canvas.height, bytes: btoa(raw) };
    },
    { src, variant },
  );
  return {
    width: result.width,
    height: result.height,
    data: new Uint8ClampedArray(Buffer.from(result.bytes, 'base64')),
  } as ImageData;
}

const {
  values: { check, ref },
} = parseArgs({
  options: {
    check: { type: 'boolean', default: false },
    ref: { type: 'string', multiple: true, default: [] },
  },
});
const selected = ref.length ? models.filter((model) => ref.includes(model.ref)) : models;
for (const id of ref) {
  if (!selected.some((model) => model.ref === id)) throw new Error('Unknown visual reference ' + id);
}
const browser = await chromium.launch({ headless: true });
const generated: Record<string, string> = ref.length ? { ...templates } : {};
try {
  const page = await browser.newPage();
  await page.route('**/*', (route) => route.abort());
  for (const model of selected) {
    const src = await photograph(model);
    const image = await pixels(page, src);
    const points = features(image, trainSize, true);
    if (points.length < 24) throw new Error('Not enough optical detail for ' + model.ref);
    generated[model.ref] = encode(points);
    if (!check) continue;
    if (templates[model.ref] !== generated[model.ref])
      throw new Error('Changed descriptor for ' + model.ref);
    for (const variant of ['native', 'small', 'zoom'] as const) {
      const query = variant === 'native' ? image : await pixels(page, src, variant);
      const rank = similarWatches(query).findIndex((m) => m.ref === model.ref);
      if (rank < 0 || (variant === 'native' && rank > 0))
        throw new Error('No reliable ' + variant + ' match for ' + model.ref);
    }
  }
} finally {
  await browser.close();
}
if (!check) {
  const dest = new URL('./templates.ts', import.meta.url);
  const body =
    '// Generated by src/visual/generate.ts from the Dials model links in models.ts.\n' +
    'export const templates:Record<string,string>=' +
    JSON.stringify(generated, null, 2) +
    ';\n';
  await writeFile(
    dest,
    await format(body, { ...(await resolveConfig(dest.pathname)), parser: 'typescript' }),
  );
}
console.log((check ? 'Verified ' : 'Generated ') + selected.length + ' Dials watch descriptors.');
