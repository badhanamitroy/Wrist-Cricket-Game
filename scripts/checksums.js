import { readdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { join, relative, extname } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const rootFiles = ['.gitattributes', '.gitignore', 'LICENSE', 'README.md', 'index.html',
  'style.css', 'server.js', 'platform.js', 'package.json', 'package-lock.json', 'render.yaml'];
const textExtensions = new Set(['.js','.json','.html','.css','.md','.yaml','.yml','.svg']);
const paths = [...rootFiles];
async function walk(dir) {
  for (const entry of await readdir(join(root, dir), { withFileTypes: true })) {
    const name = dir + '/' + entry.name;
    if (entry.isDirectory()) await walk(name);
    else if (entry.isFile()) paths.push(name);
  }
}
for (const dir of ['assets', 'src', 'server', 'test', 'scripts']) await walk(dir);
for (const entry of await readdir(root, { withFileTypes: true }))
  if (entry.isFile() && /\.png$/i.test(entry.name)) paths.push(entry.name);
paths.sort();
const write = process.argv.includes('--write');
if (!write && !process.argv.includes('--check')) throw Error('Use --write or --check.');
const lines = [];
for (const name of paths) {
  const file = join(root, name);
  let data = await readFile(file);
  if (write && (textExtensions.has(extname(name).toLowerCase()) ||
      ['LICENSE','.gitattributes','.gitignore'].includes(name))) {
    const normalized = Buffer.from(data.toString('utf8').replace(/\r\n/g, '\n'));
    if (!data.equals(normalized)) await writeFile(file, normalized);
    data = normalized;
  }
  lines.push(createHash('sha256').update(data).digest('hex') + '  ' + name);
}
const manifest = lines.join('\n') + '\n';
const manifestPath = join(root, 'SHA256SUMS');
if (write) {
  await writeFile(manifestPath, manifest);
  console.log('Wrote SHA256SUMS for ' + paths.length + ' files.');
} else {
  const actual = await readFile(manifestPath, 'utf8');
  if (actual !== manifest) { console.error('Checksum mismatch. Review changes before regenerating SHA256SUMS.'); process.exitCode = 1; }
  else console.log('Verified ' + paths.length + ' files.');
}
