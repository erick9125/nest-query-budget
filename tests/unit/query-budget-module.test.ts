import { describe, expect, it } from 'vitest';
import { Test } from '@nestjs/testing';
import { QueryBudgetModule } from '../../src/nest/query-budget.module.js';
import { QueryBudgetService } from '../../src/nest/query-budget.service.js';
import {
  QueryBudgetContext,
  defaultQueryBudgetContext,
} from '../../src/context/query-budget-context.js';
import { instrumentPrismaClient } from '../../src/adapters/prisma/prisma-query-adapter.js';
import { createRecordedQuery } from '../fixtures/recorded-query.js';
import { createFakePrismaClient } from '../fixtures/fake-prisma.js';

describe('QueryBudgetModule', () => {
  it('exports context and service through forRoot', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        QueryBudgetModule.forRoot({
          slowQueryThresholdMs: 50,
          enabled: true,
        }),
      ],
    }).compile();

    const service = moduleRef.get(QueryBudgetService);
    const context = moduleRef.get(QueryBudgetContext);

    expect(service.isEnabled()).toBe(true);
    expect(service.getContext()).toBe(context);

    const result = await service.measure(async () => {
      context.record(createRecordedQuery({ sql: 'SELECT 1', durationMs: 5 }));
      return 42;
    });

    expect(result.value).toBe(42);
    expect(result.metrics.queryCount).toBe(1);
  });

  // Regresión: `forRoot()` creaba su propio contexto mientras `instrumentPrismaClient()`
  // grababa en el compartido. El módulo medía siempre 0 y todo budget pasaba en falso.
  it('shares the default context with instrumentPrismaClient by default', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [QueryBudgetModule.forRoot()],
    }).compile();

    const service = moduleRef.get(QueryBudgetService);
    expect(service.getContext()).toBe(defaultQueryBudgetContext);

    const prisma = instrumentPrismaClient(createFakePrismaClient().client);

    const result = await service.measure(async () => {
      await prisma.author.findUnique({ id: '1' });
      return 'done';
    });

    expect(result.metrics.queryCount).toBe(1);
    expect(result.metrics.unattributedQueryCount).toBe(0);
  });

  it('uses an explicitly provided context instead of the shared one', async () => {
    const context = new QueryBudgetContext();
    const moduleRef = await Test.createTestingModule({
      imports: [QueryBudgetModule.forRoot({ context })],
    }).compile();

    expect(moduleRef.get(QueryBudgetContext)).toBe(context);
    expect(moduleRef.get(QueryBudgetService).getContext()).toBe(context);
  });

  it('builds options through forRootAsync', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        QueryBudgetModule.forRootAsync({
          useFactory: () => ({ enabled: false, slowQueryThresholdMs: 25 }),
        }),
      ],
    }).compile();

    expect(moduleRef.get(QueryBudgetService).isEnabled()).toBe(false);
  });

  describe('enabled: false', () => {
    const disabledModule = () =>
      Test.createTestingModule({
        imports: [QueryBudgetModule.forRoot({ enabled: false })],
      }).compile();

    it('runs the callback without measuring', async () => {
      const moduleRef = await disabledModule();
      const service = moduleRef.get(QueryBudgetService);
      const context = moduleRef.get(QueryBudgetContext);

      expect(service.isEnabled()).toBe(false);

      const result = await service.measure(async () => {
        context.record(createRecordedQuery({ sql: 'SELECT 1', durationMs: 5 }));
        return 42;
      }, { maxQueries: 0 });

      expect(result.value).toBe(42);
      expect(result.metrics.queryCount).toBe(0);
      expect(result.passed).toBe(true);
    });

    it('never throws from expect()', async () => {
      const moduleRef = await disabledModule();
      const service = moduleRef.get(QueryBudgetService);
      const context = moduleRef.get(QueryBudgetContext);

      const value = await service.expect({ maxQueries: 0 }, async () => {
        context.record(createRecordedQuery({ sql: 'SELECT 1' }));
        context.record(createRecordedQuery({ sql: 'SELECT 2' }));
        return 'ok';
      });

      expect(value).toBe('ok');
    });
  });

  // La opción del módulo manda sobre el budget: si el proyecto redacta parámetros,
  // ningún test puede pedir que los valores acaben en la salida de CI.
  it('forces includeParameterDetails off when redactParameters is set', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [QueryBudgetModule.forRoot({ redactParameters: true })],
    }).compile();

    const result = await moduleRef
      .get(QueryBudgetService)
      .measure(async () => undefined, { includeParameterDetails: true });

    expect(result.budget.includeParameterDetails).toBe(false);
  });

  it('applies module defaults only when the budget leaves them unset', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        QueryBudgetModule.forRoot({ slowQueryThresholdMs: 50, repeatedPatternThreshold: 5 }),
      ],
    }).compile();

    const service = moduleRef.get(QueryBudgetService);

    const withDefaults = await service.measure(async () => undefined);
    expect(withDefaults.budget.slowQueryThresholdMs).toBe(50);
    expect(withDefaults.budget.repeatedPatternThreshold).toBe(5);

    const withOverride = await service.measure(async () => undefined, {
      slowQueryThresholdMs: 10,
    });
    expect(withOverride.budget.slowQueryThresholdMs).toBe(10);
    expect(withOverride.budget.repeatedPatternThreshold).toBe(5);
  });
});
