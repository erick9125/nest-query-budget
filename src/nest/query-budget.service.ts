import { Injectable } from '@nestjs/common';
import type { QueryBudget } from '../core/models/query-budget.js';
import type { QueryBudgetResult } from '../core/models/query-budget-result.js';
import { QueryMetricsCalculator } from '../core/analysis/query-metrics-calculator.js';
import { QueryBudgetEvaluator } from '../core/budget/query-budget-evaluator.js';
import type { QueryBudgetContext } from '../context/query-budget-context.js';
import { QueryBudgetExceededError } from '../testing/query-budget-exceeded.error.js';
import { QueryBudgetRunner } from '../testing/query-budget-runner.js';

export interface QueryBudgetModuleOptions {
  /** A partir de cuántos ms se clasifica una query como lenta. Por defecto 100. */
  readonly slowQueryThresholdMs?: number;
  /** Ejecuciones mínimas para considerar un patrón repetido. Por defecto 2. */
  readonly repeatedPatternThreshold?: number;
  /**
   * Ocultar los valores de los parámetros en los reportes. Activado por defecto:
   * los parámetros pueden llevar tokens o datos personales a la salida de CI.
   */
  readonly redactParameters?: boolean;
  /**
   * Con `false` el servicio no mide nada: ejecuta el callback tal cual y nunca falla.
   * Útil para dejar las llamadas puestas y activarlas solo en el entorno de test.
   */
  readonly enabled?: boolean;
}

export const QUERY_BUDGET_OPTIONS = Symbol('QUERY_BUDGET_OPTIONS');

@Injectable()
export class QueryBudgetService {
  private readonly runner: QueryBudgetRunner;

  constructor(
    private readonly context: QueryBudgetContext,
    private readonly calculator: QueryMetricsCalculator = new QueryMetricsCalculator(),
    private readonly evaluator: QueryBudgetEvaluator = new QueryBudgetEvaluator(),
    private readonly options: QueryBudgetModuleOptions = {},
  ) {
    this.runner = new QueryBudgetRunner(context, calculator, evaluator);
  }

  isEnabled(): boolean {
    return this.options.enabled !== false;
  }

  async measure<T>(
    callback: () => Promise<T> | T,
    budget: QueryBudget = {},
  ): Promise<QueryBudgetResult & { value: T }> {
    const merged = this.mergeBudget(budget);

    if (!this.isEnabled()) {
      return { ...this.disabledResult(merged), value: await callback() };
    }

    const { value, result } = await this.runner.measure(merged, callback);
    return { ...result, value };
  }

  async expect<T>(budget: QueryBudget, callback: () => Promise<T> | T): Promise<T> {
    if (!this.isEnabled()) {
      return callback();
    }

    const { value, result } = await this.runner.measure(this.mergeBudget(budget), callback);
    if (!result.passed) {
      throw new QueryBudgetExceededError(result);
    }
    return value;
  }

  getContext(): QueryBudgetContext {
    return this.context;
  }

  /** Resultado vacío y aprobado para cuando la medición está desactivada. */
  private disabledResult(budget: QueryBudget): QueryBudgetResult {
    return this.evaluator.evaluate(budget, this.calculator.calculate([], budget), []);
  }

  private mergeBudget(budget: QueryBudget): QueryBudget {
    return {
      ...budget,
      ...(budget.slowQueryThresholdMs === undefined &&
      this.options.slowQueryThresholdMs !== undefined
        ? { slowQueryThresholdMs: this.options.slowQueryThresholdMs }
        : {}),
      ...(budget.repeatedPatternThreshold === undefined &&
      this.options.repeatedPatternThreshold !== undefined
        ? { repeatedPatternThreshold: this.options.repeatedPatternThreshold }
        : {}),
      // La redacción del módulo manda: si está activa, ningún budget puede pedir
      // que los valores de los parámetros acaben en el reporte.
      ...(this.options.redactParameters === true ? { includeParameterDetails: false } : {}),
    };
  }
}
