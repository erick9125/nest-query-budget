import type { ReportFormatter } from '../core/contracts/report-formatter.js';
import type { QueryBudgetResult } from '../core/models/query-budget-result.js';
import type { QueryGroup } from '../core/models/query-metrics.js';
import { normalizeParameters } from '../core/analysis/default-query-fingerprinter.js';

const MAX_GROUPS_PER_SECTION = 3;
const MAX_SQL_LENGTH = 300;
const MAX_PARAMETERS_LENGTH = 200;

export class ConsoleReportFormatter implements ReportFormatter {
  format(result: QueryBudgetResult): string {
    const lines: string[] = [
      result.passed ? 'Database query budget met' : 'Database query budget exceeded',
    ];

    if (result.budget.scopeLabel) {
      lines.push(`Scope: ${result.budget.scopeLabel}`);
    }

    lines.push('');

    for (const violation of result.violations) {
      lines.push(violation.message, '');
    }

    const includeDetails = result.budget.includeParameterDetails === true;
    const { repeatedPatternGroups, exactDuplicateGroups } = result.metrics;

    // Los dos tipos de hallazgo se reportan juntos: son problemas distintos y
    // arreglar uno no dice nada del otro.
    lines.push(
      ...this.formatSection(
        'Possible N+1 query pattern',
        repeatedPatternGroups,
        includeDetails,
      ),
      ...this.formatSection('Repeated exact query', exactDuplicateGroups, includeDetails),
      ...this.formatAttributionNotes(result),
    );

    return lines.join('\n').trimEnd();
  }

  private formatSection(
    title: string,
    groups: readonly QueryGroup[],
    includeDetails: boolean,
  ): string[] {
    if (groups.length === 0) {
      return [];
    }

    const lines: string[] = [];

    for (const group of groups.slice(0, MAX_GROUPS_PER_SECTION)) {
      lines.push(title, truncate(group.normalizedSql, MAX_SQL_LENGTH));
      lines.push(`Executions: ${group.executionCount}`);

      if (group.parametersAvailable) {
        lines.push(`Distinct parameter sets: ${group.distinctParameterSetCount}`);
      } else {
        lines.push(
          'Distinct parameter sets: unknown (Prisma did not report parameters for this query)',
        );
      }

      if (includeDetails) {
        lines.push(`First parameters: ${formatParameters(group.sampleParameters)}`);
      }

      lines.push('');
    }

    const hidden = groups.length - MAX_GROUPS_PER_SECTION;
    if (hidden > 0) {
      lines.push(`... and ${hidden} more group${hidden === 1 ? '' : 's'}`, '');
    }

    return lines;
  }

  private formatAttributionNotes(result: QueryBudgetResult): string[] {
    const lines: string[] = [];
    const { unattributedQueryCount, degradedAttributionCount, parametersAvailable } =
      result.metrics;

    if (unattributedQueryCount > 0) {
      lines.push(
        `Note: ${unattributedQueryCount} quer${unattributedQueryCount === 1 ? 'y' : 'ies'} ` +
          'could not be attributed to this scope because several scopes were active.',
        '',
      );
    }

    if (degradedAttributionCount > 0) {
      lines.push(
        `Note: ${degradedAttributionCount} operation${degradedAttributionCount === 1 ? '' : 's'} ` +
          'recorded at operation level instead of raw SQL (overlapping Prisma operations).',
        '',
      );
    }

    if (!parametersAvailable) {
      lines.push(
        'Note: some queries arrived without readable parameters, so duplicate and',
        'pattern detection could not tell them apart.',
        '',
      );
    }

    if (!result.budget.includeParameterDetails) {
      lines.push(
        'Parameter values are hidden. Set `includeParameterDetails: true` to show them',
        '(they may contain tokens or personal data).',
      );
    }

    return lines;
  }
}

function truncate(value: string, maximum: number): string {
  return value.length <= maximum ? value : `${value.slice(0, maximum)}...`;
}

function formatParameters(parameters: readonly unknown[]): string {
  if (parameters.length === 0) {
    return '(none)';
  }

  try {
    return truncate(JSON.stringify(normalizeParameters(parameters)), MAX_PARAMETERS_LENGTH);
  } catch {
    return '(not serialisable)';
  }
}
