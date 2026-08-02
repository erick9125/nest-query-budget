# Nest Query Budget

Define y aplica presupuestos de consultas a base de datos en tus pruebas NestJS.

Nest Query Budget captura consultas de Prisma dentro de scopes de ejecución
aislados y ayuda a detectar conteos excesivos, duplicados exactos, patrones
repetidos, posibles N+1, consultas lentas y regresiones de rendimiento antes
de producción.

## El problema

La comodidad de un ORM puede ocultar patrones costosos. Un endpoint que parece
correcto en desarrollo local puede emitir docenas de sentencias SQL con datos
reales, repetir la misma consulta con distintos identificadores o acumular
latencia que solo aparece en producción.

## Qué resuelve

La versión `0.1.0` se centra en medición y aserciones para Prisma:

- Capturar eventos de consulta de Prisma dentro de un scope aislado
- Contar consultas
- Detectar duplicados exactos
- Detectar patrones estructurales repetidos (posible N+1)
- Identificar consultas lentas
- Medir duración total y máxima
- Comparar métricas con un presupuesto opcional
- Fallar pruebas con un reporte accionable
- Medir sin fallar, para diagnóstico

## Instalación

```bash
npm install --save-dev @erickmorales91/nest-query-budget
```

## Configuración de Prisma

```ts
import { PrismaClient } from '@prisma/client';
import { instrumentPrismaClient } from '@erickmorales91/nest-query-budget';

const prisma = instrumentPrismaClient(
  new PrismaClient({
    log: [{ emit: 'event', level: 'query' }],
  }),
);
```

`instrumentPrismaClient()` devuelve el cliente extendido: hay que usar **ese**,
no el que se le pasó. Sin contexto explícito graba en el contexto compartido,
el mismo que usan `expectQueryBudget()`, `measureQueryBudget()` y
`QueryBudgetModule`.

## Cómo se atribuye cada consulta

Prisma emite sus eventos de query fuera del `AsyncLocalStorage` del llamador,
así que la atribución sigue tres pasos, del más exacto al menos:

1. **Ventana de operación.** El evento del engine llega antes de que resuelva la
   promesa de la operación; mientras haya una sola operación en vuelo, esa
   ventana identifica al dueño sin ambigüedad.
2. **Único scope activo.** Para consultas sin operación asociada (SQL crudo, o
   trabajo detrás de un límite HTTP) se usa el único scope de medición abierto.
3. **Nunca se adivina.** Con dos o más scopes abiertos, la consulta que no se
   puede ubicar se cuenta como *no atribuida* en todos ellos, y la extensión
   registra la operación con granularidad de operación (`prisma.post.findMany`)
   en vez de su SQL.

Las consultas no atribuidas **fallan el presupuesto por defecto**: una medición
que se perdió consultas no puede declararse aprobada. Con
`allowUnattributedQueries: true` se acepta el hueco; midiendo los scopes en
secuencia no aparece.

## Uso básico

```ts
import { expectQueryBudget } from '@erickmorales91/nest-query-budget';

await expectQueryBudget({
  maxQueries: 6,
  maxExactDuplicates: 0,
  maxTotalDurationMs: 120,
  scopeLabel: 'GET /orders',
}).run(async () => {
  await request(app.getHttpServer()).get('/orders').expect(200);
});
```

También puedes medir servicios directamente, sin HTTP:

```ts
const result = await measureQueryBudget(() =>
  ordersService.findAllWithAuthors(),
);
```

## Duplicados exactos vs patrones repetidos

- **Duplicado exacto:** mismo SQL normalizado y mismos parámetros.
- **Patrón repetido:** mismo SQL normalizado con distintos parámetros.

El reporte habla de `Possible N+1 query pattern`, nunca de N+1 confirmado.

## Parámetros sensibles

Los parámetros se usan para fingerprints, pero los reportes **nunca imprimen sus
valores por defecto**: solo conteos de sets distintos. En los parámetros viajan
tokens, correos y datos de negocio, y la salida de CI suele ser más pública que
la base de datos.

Para verlos al depurar, se pide por presupuesto:

```ts
await expectQueryBudget({
  maxQueries: 6,
  includeParameterDetails: true,
}).run(() => ordersService.findAll());
```

Y para que ningún test pueda filtrarlos, `redactParameters: true` en el módulo
manda sobre `includeParameterDetails` de cualquier presupuesto:

```ts
QueryBudgetModule.forRoot({ redactParameters: true });
```

Cuando Prisma no entrega parámetros legibles, el reporte lo dice en vez de dar
un conteo que no significa nada:

```text
Distinct parameter sets: unknown (Prisma did not report parameters for this query)
```

Esos grupos igual se reportan: un N+1 que nadie ve llega a producción, mientras
que un falso positivo solo cuesta una revisión.

## Integración NestJS

El módulo vive en el subpath `/nest`, para que importar la raíz no arrastre
`@nestjs/common`:

```ts
import { QueryBudgetModule } from '@erickmorales91/nest-query-budget/nest';

QueryBudgetModule.forRoot({
  slowQueryThresholdMs: 100,
  enabled: process.env.NODE_ENV === 'test',
});
```

Con `enabled: false` el servicio ejecuta el callback tal cual y nunca falla: se
pueden dejar las llamadas puestas y activarlas solo en el entorno de test.
También hay `forRootAsync()` cuando las opciones vienen de la configuración.

## Compatibilidad

- Node.js `>=20`
- ESM **y** CommonJS (build dual: funciona con un `nest new` por defecto + Jest)
- TypeScript, con tipos para ambos formatos de módulo

## Limitaciones

- Solo Prisma en `0.1.0`
- Scopes anidados no soportados
- Normalización SQL conservadora
- Los presupuestos de tiempo deben tolerar variabilidad de CI/Docker
- Sin monitoreo permanente en producción
- Los eventos de Prisma pierden el `AsyncLocalStorage`: operaciones solapadas
  bajan a granularidad de operación, y scopes solapados producen consultas no
  atribuidas que fallan el presupuesto

## Licencia

MIT
