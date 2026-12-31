// Build with npm run package. The zip contains only extension files at its
// root, regardless of what else lives in the working tree.
import { execFileSync } from 'node:child_process';
import { readFile, rm, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const root = resolve('dist');
const json = await readFile(resolve(root, 'manifest.json'), 'utf8');
const manifest = JSON.parse(json);
assert.deepEqual(manifest, JSON.parse(await readFile('static/manifest.json', 'utf8')));
assert.deepEqual(manifest.host_permissions, ['https://api.dials.co/*']);
assert.equal(manifest.content_scripts, undefined);
const files = [
  'manifest.json',
  'peek.svg',
  ...Object.values(manifest.icons),
  'background.js',
  'content.js',
  'popup.html',
  'popup.js',
  'app.css',
  'dashboard.html',
  'dashboard.js',
  'dashboard.css',
].sort();
for (const file of files) {
  assert.match(file, /^[a-zA-Z0-9-]+\.(?:html|js|svg|png|css|json)$/);
  assert.ok((await stat(resolve(root, file))).size > 0, file);
}
const out = 'build/Peek-' + manifest.version + '.zip';
const archive = resolve(out);
await rm(archive, { force: true });
execFileSync('zip', ['-X', '-q', archive, ...files], { cwd: root, stdio: 'inherit' });
console.log('Packaged ' + out);
