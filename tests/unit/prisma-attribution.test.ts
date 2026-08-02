import { describe, expect, it } from 'vitest';
import {
  PrismaQueryAdapter,
  instrumentPrismaClient,
} from '../../src/adapters/prisma/prisma-query-adapter.js';
import { QueryBudgetContext } from '../../src/context/query-budget-context.js';
import { QueryBudgetRunner } from '../../src/testing/query-budget-runner.js';
import {
  createFakePrismaClient,
  outsideMeasurementScope,
  type FakePrismaClient,
} from '../fixtures/fake-prisma.js';

function setup() {
  const fake = createFakePrismaClient();
  const context = new QueryBudgetContext();
  const prisma = instrumentPrismaClient(fake.client, context) as FakePrismaClient;
  return { fake, context, prisma, runner: new QueryBudgetRunner(context) };
}

describe('atribución de queries de Prisma', () => {
  it('registra el SQL real cuando las operaciones no se solapan', async () => {
    const { prisma, runner } = setup();

    const { result } = await runner.measure({}, async () => {
      await prisma.author.findUnique({ id: 'A' });
    });

    expect(result.metrics.queryCount).toBe(1);
    expect(result.queries[0]?.sql).toBe('SELECT * FROM "Author" WHERE id = $1');
    expect(result.metrics.degradedAttributionCount).toBe(0);
    expect(result.metrics.unattributedQueryCount).toBe(0);
  });

  it('no duplica eventos al reattachar (Prisma no expone $off)', async () => {
    const fake = createFakePrismaClient();
    const context = new QueryBudgetContext();
    const adapter = new PrismaQueryAdapter(fake.client, context);

    adapter.attach();
    adapter.detach();
    adapter.attach();

    expect(fake.listenerCount()).toBe(1);

    await context.run(async () => {
      fake.emitOutOfBand('SELECT 1');
      expect(context.snapshot()).toHaveLength(1);
    });
  });

  it('deja de registrar tras detach y vuelve a registrar tras attach', async () => {
    const fake = createFakePrismaClient();
    const context = new QueryBudgetContext();
    const adapter = new PrismaQueryAdapter(fake.client, context);
    adapter.attach();

    await context.run(async () => {
      adapter.detach();
      fake.emitOutOfBand('SELECT 1');
      expect(context.snapshot()).toHaveLength(0);

      adapter.attach();
      fake.emitOutOfBand('SELECT 2');
      expect(context.snapshot()).toHaveLength(1);
    });
  });

  it('no mezcla queries entre scopes concurrentes', async () => {
    const { prisma, runner } = setup();

    const [first, second] = await Promise.all([
      runner.measure({}, async () => {
        await prisma.author.findUnique({ id: 'A', delayMs: 40 });
      }),
      runner.measure({}, async () => {
        await prisma.post.findMany({ delayMs: 1 });
      }),
    ]);

    expect(first.result.metrics.queryCount).toBe(1);
    expect(second.result.metrics.queryCount).toBe(1);
    expect(first.result.queries[0]?.sql).toContain('Author');
    expect(second.result.queries[0]?.sql).toContain('Post');
  });

  it('atribuye queries lanzadas fuera del scope cuando solo hay uno activo', async () => {
    const { prisma, runner } = setup();

    // Reproduce el caso de supertest: el handler corre en otro contexto asíncrono.
    const { result } = await runner.measure({}, async () => {
      await outsideMeasurementScope(() => prisma.author.findUnique({ id: 'A' }));
    });

    expect(result.metrics.queryCount).toBe(1);
    expect(result.queries[0]?.sql).toContain('Author');
  });

  it('cuenta como no atribuidas las queries huérfanas con varios scopes activos', async () => {
    const { fake, runner } = setup();
    const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

    const [first, second] = await Promise.all([
      runner.measure({}, async () => {
        // Esperamos a que el otro scope esté activo: solo entonces hay ambigüedad.
        await sleep(10);
        fake.emitOutOfBand('SELECT huerfana');
        await sleep(30);
      }),
      runner.measure({}, async () => {
        await sleep(30);
      }),
    ]);

    // Ninguno se la queda a ciegas, y ninguno pasa en silencio.
    expect(first.result.metrics.queryCount).toBe(0);
    expect(second.result.metrics.queryCount).toBe(0);
    expect(first.result.metrics.unattributedQueryCount).toBe(1);
    expect(second.result.metrics.unattributedQueryCount).toBe(1);
    expect(first.result.passed).toBe(false);
    expect(first.result.violations.map((violation) => violation.type)).toContain(
      'UNATTRIBUTED_QUERIES',
    );
  });

  it('permite aceptar explícitamente las queries no atribuidas', async () => {
    const { fake, runner } = setup();
    const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

    const [first] = await Promise.all([
      runner.measure({ allowUnattributedQueries: true }, async () => {
        await sleep(10);
        fake.emitOutOfBand('SELECT huerfana');
        await sleep(30);
      }),
      runner.measure({ allowUnattributedQueries: true }, async () => {
        await sleep(30);
      }),
    ]);

    expect(first.result.metrics.unattributedQueryCount).toBe(1);
    expect(first.result.passed).toBe(true);
  });

  it('registra la query aunque la operación acabe fallando', async () => {
    const { prisma, runner } = setup();

    const { result } = await runner.measure({}, async () => {
      await expect(prisma.author.findUnique({ id: 'A', fail: true })).rejects.toThrow();
    });

    expect(result.metrics.queryCount).toBe(1);
    expect(result.queries[0]?.sql).toContain('Author');
  });

  it('registra las operaciones solapadas que fallan, con granularidad de operación', async () => {
    const { prisma, runner } = setup();

    const [first] = await Promise.all([
      runner.measure({}, async () => {
        await expect(
          prisma.author.findUnique({ id: 'A', delayMs: 40, fail: true }),
        ).rejects.toThrow();
      }),
      runner.measure({}, async () => {
        await prisma.post.findMany({ delayMs: 1 });
      }),
    ]);

    expect(first.result.metrics.queryCount).toBe(1);
    expect(first.result.metrics.degradedAttributionCount).toBe(1);
  });
});
