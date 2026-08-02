// Punto de entrada principal. El módulo de NestJS vive en el subpath `/nest` para
// que importar esto no arrastre `@nestjs/common`, que es una peer opcional.

export type { RecordedQuery } from './core/models/recorded-query.js';
export type { QueryBudget } from './core/models/query-budget.js';
export type { QueryGroup, QueryMetrics } from './core/models/query-metrics.js';
export type { QueryBudgetViolationType, QueryViolation } from './core/models/query-violation.js';
export type { QueryBudgetResult } from './core/models/query-budget-result.js';

export type { QueryNormalizer } from './core/contracts/query-normalizer.js';
export type { QueryFingerprinter } from './core/contracts/query-fingerprinter.js';
export type { ReportFormatter } from './core/contracts/report-formatter.js';
export type {
  QuerySourceAdapter,
  QueryEventRecorder,
} from './core/contracts/query-source-adapter.js';

export { DefaultQueryNormalizer } from './core/analysis/default-query-normalizer.js';
export {
  DefaultQueryFingerprinter,
  normalizeParameters,
  parameterSetKey,
} from './core/analysis/default-query-fingerprinter.js';
export { ExactDuplicateDetector } from './core/analysis/exact-duplicate-detector.js';
export { RepeatedPatternDetector } from './core/analysis/repeated-pattern-detector.js';
export { SlowQueryDetector } from './core/analysis/slow-query-detector.js';
export { QueryMetricsCalculator } from './core/analysis/query-metrics-calculator.js';
export type { AttributionSummary } from './core/analysis/query-metrics-calculator.js';
export { QueryGrouper } from './core/analysis/query-grouper.js';
export type {
  GroupingOptions,
  MutableQueryGroup,
  QueryFingerprintStrategy,
} from './core/analysis/query-grouper.js';

export { QueryBudgetEvaluator } from './core/budget/query-budget-evaluator.js';
export { QueryBudgetViolationFactory } from './core/budget/query-budget-violation-factory.js';

export {
  QueryBudgetContext,
  NestedQueryBudgetScopeError,
  defaultQueryBudgetContext,
} from './context/query-budget-context.js';
export type { QueryBudgetStore } from './context/query-budget-store.js';

export { PrismaQueryEventMapper } from './adapters/prisma/prisma-query-event-mapper.js';
export type { PrismaQueryEventLike } from './adapters/prisma/prisma-query-event-mapper.js';
export {
  PrismaQueryAdapter,
  attachPrismaQuerySource,
  instrumentPrismaClient,
} from './adapters/prisma/prisma-query-adapter.js';
export type { PrismaQueryClientLike } from './adapters/prisma/prisma-query-adapter.js';
export { PrismaOperationRegistry } from './adapters/prisma/prisma-operation-registry.js';
export type { PrismaOperation } from './adapters/prisma/prisma-operation-registry.js';
export { PrismaQuerySource } from './adapters/prisma/prisma-query-source.js';

export { ConsoleReportFormatter } from './reporting/console-report-formatter.js';

export { expectQueryBudget } from './testing/expect-query-budget.js';
export type { ExpectQueryBudgetHandle } from './testing/expect-query-budget.js';
export { measureQueryBudget } from './testing/measure-query-budget.js';
export { QueryBudgetExceededError } from './testing/query-budget-exceeded.error.js';
export { QueryBudgetRunner, defaultQueryBudgetRunner } from './testing/query-budget-runner.js';
