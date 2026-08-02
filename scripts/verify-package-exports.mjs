// Comprueba que el paquete construido se pueda consumir de verdad, que es lo que
// ningún test dentro del repo cubre: los tests importan `src/`, no `dist/`, así que
// un `exports` mal escrito pasaba desapercibido hasta que alguien lo instalaba.
//
// Verifica tres cosas:
//   1. `require()` de la raíz y de `/nest` desde un proyecto CommonJS (lo que crea
//      `nest new` por defecto).
//   2. `import` de ambos desde un proyecto ESM.
//   3. Que importar la raíz no cargue `@nestjs/*`: es una peer opcional, y quien
//      solo mide queries no tiene por qué tenerla instalada.
//
// El consumidor se monta en el directorio temporal del sistema, nunca dentro del
// repo: enlaza el paquete y un borrado que siguiera el enlace haría mucho daño.

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const packageName = JSON.parse(
  fs.readFileSync(path.join(packageRoot, 'package.json'), 'utf8'),
).name;

if (!fs.existsSync(path.join(packageRoot, 'dist'))) {
  console.error('No hay dist/. Ejecuta `npm run build` antes de verificar.');
  process.exit(1);
}

const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'nest-query-budget-consumer-'));
const linkPath = path.join(workspace, 'node_modules', ...packageName.split('/'));

const CJS_ENTRY = `
const root = require(${JSON.stringify(packageName)});
const nest = require(${JSON.stringify(`${packageName}/nest`)});
if (typeof root.expectQueryBudget !== 'function') throw new Error('raiz sin expectQueryBudget');
if (typeof nest.QueryBudgetModule.forRoot !== 'function') throw new Error('/nest sin forRoot');
console.log('  require() raiz y /nest: OK');
`;

const CJS_ISOLATION = `
require(${JSON.stringify(packageName)});
const loaded = Object.keys(require.cache).filter((id) => id.includes('@nestjs'));
if (loaded.length > 0) {
  throw new Error('la raiz arrastro ' + loaded.length + ' modulos @nestjs');
}
console.log('  la raiz no carga @nestjs: OK');
`;

const ESM_ENTRY = `
import { expectQueryBudget, instrumentPrismaClient } from ${JSON.stringify(packageName)};
import { QueryBudgetModule } from ${JSON.stringify(`${packageName}/nest`)};
if (typeof expectQueryBudget !== 'function') throw new Error('raiz sin expectQueryBudget');
if (typeof instrumentPrismaClient !== 'function') throw new Error('raiz sin instrumentPrismaClient');
if (typeof QueryBudgetModule.forRoot !== 'function') throw new Error('/nest sin forRoot');
console.log('  import de raiz y /nest: OK');
`;

function removeLink(target) {
  if (!fs.existsSync(target)) {
    return;
  }
  // Nunca `rm -r` sobre el enlace: apunta a la raíz del repo. Se quita el enlace,
  // que en Windows es un directorio y necesita `rmdir`, no `unlink`.
  try {
    fs.unlinkSync(target);
  } catch {
    fs.rmdirSync(target);
  }
}

function run(label, dir, entry) {
  console.log(label);
  execFileSync(process.execPath, [entry], { cwd: dir, stdio: 'inherit' });
}

try {
  fs.mkdirSync(path.dirname(linkPath), { recursive: true });
  fs.symlinkSync(packageRoot, linkPath, 'junction');

  const cjsDir = path.join(workspace, 'cjs');
  const esmDir = path.join(workspace, 'esm');
  fs.mkdirSync(cjsDir);
  fs.mkdirSync(esmDir);

  fs.writeFileSync(path.join(cjsDir, 'package.json'), '{"name":"consumer-cjs"}');
  fs.writeFileSync(path.join(cjsDir, 'index.js'), CJS_ENTRY);
  fs.writeFileSync(path.join(cjsDir, 'isolation.js'), CJS_ISOLATION);
  fs.writeFileSync(
    path.join(esmDir, 'package.json'),
    '{"name":"consumer-esm","type":"module"}',
  );
  fs.writeFileSync(path.join(esmDir, 'index.mjs'), ESM_ENTRY);

  run('CommonJS:', cjsDir, 'index.js');
  run('Aislamiento de peers:', cjsDir, 'isolation.js');
  run('ESM:', esmDir, 'index.mjs');

  console.log('\nEl paquete se consume correctamente en CommonJS y en ESM.');
} finally {
  removeLink(linkPath);
  fs.rmSync(workspace, { recursive: true, force: true });
}
