import {
  attachPrismaQuerySource,
  instrumentPrismaClient,
  type PrismaQueryClientLike,
} from './prisma-query-adapter.js';
import type { QueryBudgetContext } from '../../context/query-budget-context.js';
import { defaultQueryBudgetContext } from '../../context/query-budget-context.js';

export class PrismaQuerySource {
  static bind(
    client: PrismaQueryClientLike,
    context: QueryBudgetContext = defaultQueryBudgetContext,
  ) {
    return attachPrismaQuerySource(client, context);
  }

  static instrument<T extends PrismaQueryClientLike>(
    client: T,
    context: QueryBudgetContext = defaultQueryBudgetContext,
  ): T {
    return instrumentPrismaClient(client, context);
  }
}
