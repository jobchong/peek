import { build } from 'esbuild';
import { Resvg } from '@resvg/resvg-js';
import { readFile, writeFile, cp, mkdir, mkdtemp, rm, readdir } from 'node:fs/promises';
import { resolve, join } from 'node:path';

const testing = process.argv.includes('--test');
const target = resolve(testing ? 'build/test' : 'dist');
const version = JSON.parse(await readFile('package.json', 'utf8')).version;
const manifest = JSON.parse(await readFile('static/manifest.json', 'utf8'));
if (manifest.version !== version) throw new Error('Sync package.json and manifest versions.');
await mkdir('build', { recursive: true });
const outdir = await mkdtemp(resolve('build/staging-'));
try {
  await cp('static', outdir, { recursive: true, filter: (path) => !path.endsWith('.DS_Store') });
  const svg = await readFile('static/peek.svg', 'utf8');
  for (const size of [16, 32, 48, 128]) {
    const icon = new Resvg(svg, { fitTo: { mode: 'width', value: size } }).render().asPng();
    await writeFile(join(outdir, 'icon' + size + '.png'), icon);
  }
  await build({
    entryPoints: {
      background: 'src/background/index.ts',
      content: 'src/content.ts',
      popup: 'src/popup.ts',
      dashboard: 'src/dashboard.ts',
    },
    outdir,
    define: { __PEEK_TEST__: String(testing) },
    bundle: true,
    platform: 'browser',
    target: 'chrome120',
    format: 'iife',
    legalComments: 'none',
    charset: 'utf8',
    loader: { '.css': 'text' },
  });
  if (testing) {
    // Only the isolated test profile grants the local fixture server access.
    manifest.host_permissions.push('http://127.0.0.1/*');
    await writeFile(join(outdir, 'manifest.json'), JSON.stringify(manifest, null, 2));
  }
  // Preserve the directory Chrome has loaded. A failed build leaves it intact.
  await mkdir(target, { recursive: true });
  const files = await readdir(outdir);
  await cp(outdir, target, { recursive: true, force: true });
  for (const entry of await readdir(target, { withFileTypes: true })) {
    if (
      entry.isFile() &&
      !files.includes(entry.name) &&
      /\.(?:html|js|css|svg|png|json)$/.test(entry.name)
    )
      await rm(join(target, entry.name));
  }
} finally {
  await rm(outdir, { recursive: true, force: true });
}
console.log('Built Peek in ' + (testing ? 'build/test' : 'dist'));
