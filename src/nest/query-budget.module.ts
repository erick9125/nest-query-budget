import {
  type DynamicModule,
  type FactoryProvider,
  Module,
  type ModuleMetadata,
  type Provider,
} from '@nestjs/common';
import { QueryMetricsCalculator } from '../core/analysis/query-metrics-calculator.js';
import { QueryBudgetEvaluator } from '../core/budget/query-budget-evaluator.js';
import {
  QueryBudgetContext,
  defaultQueryBudgetContext,
} from '../context/query-budget-context.js';
import {
  QUERY_BUDGET_OPTIONS,
  QueryBudgetService,
  type QueryBudgetModuleOptions,
} from './query-budget.service.js';

export interface QueryBudgetRootOptions extends QueryBudgetModuleOptions {
  /**
   * Contexto de medición a usar. Por defecto el compartido, que es el mismo que
   * `instrumentPrismaClient()` usa cuando no se le pasa uno: si aquí se inyectara un
   * contexto propio, el cliente grabaría en otro sitio y el servicio no vería nada.
   */
  readonly context?: QueryBudgetContext;
}

export interface QueryBudgetModuleAsyncOptions {
  readonly imports?: ModuleMetadata['imports'];
  readonly inject?: FactoryProvider['inject'];
  readonly useFactory: (
    ...args: never[]
  ) => QueryBudgetRootOptions | Promise<QueryBudgetRootOptions>;
}

@Module({})
export class QueryBudgetModule {
  static forRoot(options: QueryBudgetRootOptions = {}): DynamicModule {
    return {
      module: QueryBudgetModule,
      providers: [
        { provide: QUERY_BUDGET_OPTIONS, useValue: options },
        ...QueryBudgetModule.coreProviders(),
      ],
      exports: [QueryBudgetContext, QueryBudgetService],
    };
  }

  static forRootAsync(options: QueryBudgetModuleAsyncOptions): DynamicModule {
    return {
      module: QueryBudgetModule,
      ...(options.imports ? { imports: options.imports } : {}),
      providers: [
        {
          provide: QUERY_BUDGET_OPTIONS,
          useFactory: options.useFactory,
          inject: options.inject ?? [],
        } as Provider,
        ...QueryBudgetModule.coreProviders(),
      ],
      exports: [QueryBudgetContext, QueryBudgetService],
    };
  }

  private static coreProviders(): Provider[] {
    return [
      {
        provide: QueryBudgetContext,
        useFactory: (moduleOptions: QueryBudgetRootOptions) =>
          moduleOptions.context ?? defaultQueryBudgetContext,
        inject: [QUERY_BUDGET_OPTIONS],
      },
      { provide: QueryMetricsCalculator, useFactory: () => new QueryMetricsCalculator() },
      { provide: QueryBudgetEvaluator, useFactory: () => new QueryBudgetEvaluator() },
      {
        provide: QueryBudgetService,
        useFactory: (
          context: QueryBudgetContext,
          calculator: QueryMetricsCalculator,
          evaluator: QueryBudgetEvaluator,
          moduleOptions: QueryBudgetModuleOptions,
        ) => new QueryBudgetService(context, calculator, evaluator, moduleOptions),
        inject: [
          QueryBudgetContext,
          QueryMetricsCalculator,
          QueryBudgetEvaluator,
          QUERY_BUDGET_OPTIONS,
        ],
      },
    ];
  }
}
