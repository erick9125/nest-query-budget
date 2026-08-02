// Marca cada carpeta de salida con su formato de módulo. Sin estos archivos Node
// hereda el `"type": "module"` de la raíz y trata el build CommonJS como ESM.
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const distDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');

const variants = [
  ['esm', 'module'],
  ['cjs', 'commonjs'],
];

for (const [directory, type] of variants) {
  const target = path.join(distDir, directory);
  await mkdir(target, { recursive: true });
  await writeFile(path.join(target, 'package.json'), `${JSON.stringify({ type }, null, 2)}\n`);
}

console.log('dist/esm y dist/cjs marcados con su tipo de módulo');
