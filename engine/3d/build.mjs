import { build } from 'esbuild';
import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';

const require = createRequire(import.meta.url);
const output = resolve('vendor/engine3d');
await mkdir(output, { recursive: true });

await build({
  entryPoints: ['engine/3d/studio.js'],
  outfile: join(output, 'studio.js'),
  bundle: true,
  minify: true,
  format: 'esm',
  platform: 'browser',
  target: ['es2022'],
  legalComments: 'eof',
  sourcemap: false,
  loader: { '.wasm': 'file' },
  assetNames: '[name]',
  treeShaking: true,
  logLevel: 'info'
});

const wasm = join(process.cwd(), 'node_modules', '@babylonjs/havok', 'lib/esm/HavokPhysics.wasm');
await copyFile(wasm, join(output, 'HavokPhysics.wasm'));
const packages = [
  '@babylonjs/addons', '@babylonjs/core', '@babylonjs/gui', '@babylonjs/havok',
  '@babylonjs/loaders', '@babylonjs/materials', '@babylonjs/post-processes',
  '@babylonjs/procedural-textures', '@babylonjs/serializers',
  '@dimforge/rapier3d-compat', 'cannon-es', 'esbuild'
];
const notices = await Promise.all(packages.map(async name => {
  const packagePath = join(process.cwd(), 'node_modules', name, 'package.json');
  const metadata = JSON.parse(await readFile(packagePath, 'utf8'));
  const directory = dirname(packagePath);
  const legalFiles = (await readdir(directory)).filter(file => /^(?:license(?:[-_.].*)?|notice(?:[-_.].*)?)$/i.test(file));
  const legalText = await Promise.all(legalFiles.map(async file =>
    `${file}\n${(await readFile(join(directory, file), 'utf8')).replace(/\r\n?/g, '\n').trim()}`
  ));
  return `${metadata.name} ${metadata.version}\nLicense: ${metadata.license || 'see package distribution'}\n${legalText.join('\n\n') || 'Consult the package license in its npm distribution.'}`;
}));
await writeFile(join(output, 'THIRD-PARTY-NOTICES.txt'), notices.join('\n\n' + '='.repeat(72) + '\n\n') + '\n');
